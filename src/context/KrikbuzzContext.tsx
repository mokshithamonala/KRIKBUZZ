import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  adminUsers,
  allMatches,
  cameraSources,
  queuedCatchUpDeliveriesM1,
  quizCatalog,
  rewardsCatalog,
  seedAIMonitorRecords,
  seedAnomalies,
  seedAuditLogs,
  seedChatMessages,
  seedChatReports,
  seedNotifications,
  seedPolls,
  seedPredictions,
  seedRewardTransactions,
} from "@/data/platform-data";
import {
  DEMO_INNINGS_1_SCRIPT,
  DEMO_INNINGS_2_SCRIPT,
  DEMO_MATCH_ID,
  createFreshDemoMatchState,
  createSecondInningsDemoState,
  getBowlerForOver,
  getMatchResultText,
} from "@/data/demo-match-sequence";
import {
  applyDeliveryToState,
  formatOvers,
  scorePrediction,
  type DeliveryInput,
} from "@/lib/cricket-engine";
import { estimateWinProbability } from "@/lib/win-probability";
import {
  authApi,
  demoSessionApi,
  hackathonApi,
  isBackendConfigured,
  MatchWebSocketClient,
  notificationsApi,
  pollsApi,
  predictionsApi,
  quizzesApi,
  rewardsApi,
  setAccessToken,
  usersApi,
  type AuthUser,
  type DashboardAchievement,
  type DashboardStats,
  type DemoActivityEntry,
  type UserDashboardResponse,
} from "@/lib/api";
import { sharedLiveClient } from "@/services/live-event-client";
import type {
  AdminAuditLog,
  AIMonitorRecord,
  AnomalyAlert,
  CameraSource,
  ChatMessage,
  ChatReport,
  ConnectionStatus,
  DeliveryEvent,
  DetailedMatchStatus,
  EngineMatchState,
  MatchInfo,
  NotificationItem,
  Poll,
  PredictionBucket,
  PredictionRecord,
  Quiz,
  RewardItem,
  RewardTransaction,
  Role,
  User,
  UserPreferences,
} from "@/types/cricket";

const DEFAULT_PREFERENCES: UserPreferences = {
  spoiler: {
    enabled: false,
    hideLiveScores: true,
    hideWickets: true,
    hideResults: true,
    hideBoundaries: true,
    hideSummaries: true,
    delayMinutes: 0,
  },
  commentaryStyle: "expert",
  commentaryLanguage: "en",
  explanationLevel: "beginner",
  connectivityMode: "NORMAL",
  timelineDelaySeconds: 0,
  quietMode: false,
  notificationCategories: {
    wicket: true,
    boundary: true,
    milestone: true,
    "match-start": true,
    "match-result": true,
    prediction: true,
    quiz: true,
    reward: true,
    community: true,
    team: true,
  },
};

const PREFS_KEY = "krikbuzz:preferences:v1";
const DEMO_MATCH_STORAGE_KEY = "krikbuzz:demo-match:v2";
const DEMO_SESSION_ID_KEY = "krikbuzz:demo_session_id:v1";
const DEMO_STATE_PREFIX = "krikbuzz:demo_state:";

export type VoiceAssistantState = "idle" | "listening" | "processing" | "speaking";

export interface WinProbPoint {
  seq: number;
  over: string;
  innings: 1 | 2;
  hbhPct: number;
  cpcPct: number;
  label: string;
}

interface PersistedDemoSnapshot {
  cycleId?: string;
  matchState: EngineMatchState;
  innings1State: EngineMatchState | null;
  scriptIdx: number;
  winProbHistory: WinProbPoint[];
  demoPaused: boolean;
}

interface IsolatedDemoUserState {
  profilePatch?: Partial<
    Pick<User, "displayName" | "username" | "bio" | "favouriteTeams" | "favouritePlayers">
  >;
  predictions: PredictionRecord[];
  quizScores: Record<string, number>;
  rewardBalance: number;
  totalEarned: number;
  totalRedeemed: number;
  rewardTransactions: RewardTransaction[];
  notifications: NotificationItem[];
  recentActivity: DemoActivityEntry[];
}

function makeFreshDemoFanUser(): User {
  return {
    ...adminUsers[0]!,
    id: "demo-fan",
    username: "demo_fan",
    displayName: "Demo Fan",
    email: "fan@krikbuzz.demo",
    avatarInitials: "DF",
    role: "FAN",
    verifiedEmail: false,
  };
}

function buildInitialActivity(): DemoActivityEntry[] {
  const now = new Date().toISOString();
  return [
    {
      id: "act-init-1",
      type: "prediction",
      title: "Over 18 Prediction Settled (+10 pts)",
      detail: "Exact bucket 11+ matched on HBH vs CPC demo fixture.",
      timestamp: now,
    },
    {
      id: "act-init-2",
      type: "quiz",
      title: "Quiz Score Recorded",
      detail: "Completed Death Overs Blitz trivia challenge.",
      timestamp: now,
    },
    {
      id: "act-init-3",
      type: "reward",
      title: "Skyline Oval Founder Badge",
      detail: "Demo virtual goodie unlocked in rewards wallet.",
      timestamp: now,
    },
  ];
}

function computeRecentWindow(events: DeliveryEvent[]): { runs: number; wickets: number } {
  let legalSeen = 0;
  let runs = 0;
  let wickets = 0;
  for (const e of events) {
    if (legalSeen >= 12) break;
    runs += e.runsOffBat + e.extras;
    if (e.isWicket) wickets += 1;
    if (e.isLegal) legalSeen += 1;
  }
  return { runs, wickets };
}

function buildDemoMatchInfo(state: EngineMatchState, innings1: EngineMatchState | null): MatchInfo {
  const isInn1 = state.innings === 1;
  const hbhScore = isInn1
    ? `${state.totalRuns}/${state.wickets}`
    : innings1
      ? `${innings1.totalRuns}/${innings1.wickets}`
      : "0/0";
  const hbhOvers = isInn1
    ? formatOvers(state.legalBalls)
    : innings1
      ? formatOvers(innings1.legalBalls)
      : "0.0";
  const cpcScore = isInn1 ? undefined : `${state.totalRuns}/${state.wickets}`;
  const cpcOvers = isInn1 ? undefined : formatOvers(state.legalBalls);
  const resultText = state.status === "COMPLETED" ? getMatchResultText(innings1, state) : null;
  const statusNote =
    resultText ??
    (state.status === "INNINGS_BREAK"
      ? `Innings break · Capital Chargers need ${state.totalRuns + 1} runs to win`
      : state.innings === 2 && state.target !== null
        ? `Target ${state.target} · Need ${Math.max(0, state.target - state.totalRuns)} off ${Math.max(0, state.maxOvers * 6 - state.legalBalls)} balls`
        : state.legalBalls === 0 && state.totalRuns === 0 && state.events.length === 0
          ? "Harbour Hurricanes won the toss and elected to bat first"
          : `${state.battingTeam} ${state.totalRuns}/${state.wickets} (${formatOvers(state.legalBalls)} ov)`);

  return {
    id: DEMO_MATCH_ID,
    series: "Demo Premier League · Match 24",
    format: "T20",
    venue: "Skyline Oval",
    city: "Harbour City (Demo)",
    dateLabel: "LIVE · Dec 26, 2026",
    toss: "Harbour Hurricanes won the toss and elected to bat first",
    status: state.status,
    statusNote,
    home: "HBH",
    away: "CPC",
    homeScore: hbhScore,
    homeOvers: hbhOvers,
    ...(cpcScore ? { awayScore: cpcScore } : {}),
    ...(cpcOvers ? { awayOvers: cpcOvers } : {}),
    maxOvers: 20,
    ...(state.target !== null ? { target: state.target } : {}),
    umpires: ["R. Krishnan", "M. Davies"],
    pitchReport:
      "Balanced T20 demo surface with true bounce and gentle grip through the middle overs.",
    weather: "Clear evening · 24°C (Simulated)",
    isDemoData: true,
  };
}

function initialWinProbPoint(): WinProbPoint {
  return { seq: 0, over: "0.0", innings: 1, hbhPct: 50, cpcPct: 50, label: "Evenly poised" };
}

function loadDemoSnapshot(): PersistedDemoSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DEMO_MATCH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedDemoSnapshot>;
    if (!parsed.matchState || parsed.matchState.matchId !== DEMO_MATCH_ID) return null;
    return {
      ...(typeof parsed.cycleId === "string" && parsed.cycleId ? { cycleId: parsed.cycleId } : {}),
      matchState: parsed.matchState,
      innings1State: parsed.innings1State ?? null,
      scriptIdx: typeof parsed.scriptIdx === "number" ? parsed.scriptIdx : 0,
      winProbHistory:
        Array.isArray(parsed.winProbHistory) && parsed.winProbHistory.length > 0
          ? parsed.winProbHistory
          : [initialWinProbPoint()],
      demoPaused: Boolean(parsed.demoPaused),
    };
  } catch {
    return null;
  }
}

interface KrikbuzzContextValue {
  // Backend integration status & session (access tokens remain in JS memory only)
  apiMode: "backend" | "demo";
  authReady: boolean;
  backendUser: AuthUser | null;
  backendError: string | null;
  isDemoAccount: boolean;
  demoSessionId: string | null;
  leaderboardRank: number;
  dashboardStats: DashboardStats | null;
  quizAttempts: Array<Record<string, unknown>>;
  userAchievements: DashboardAchievement[];
  schemaNotice: string | null;
  refreshUserDashboard: () => Promise<void>;
  accountCreatedAt: string | null;
  recentActivity: DemoActivityEntry[];
  recordDemoActivity: (
    entry: Omit<DemoActivityEntry, "id" | "timestamp"> & { xpDelta?: number },
  ) => void;
  loginWithBackend: (email: string, password: string) => Promise<AuthUser>;
  registerWithBackend: (payload: {
    email: string;
    password: string;
    username: string;
    display_name: string;
  }) => Promise<{ verificationRequired: boolean; message?: string; user: AuthUser }>;
  completeCallbackSession: (accessToken: string, refreshToken?: string | null) => Promise<AuthUser>;
  logoutSession: () => Promise<void>;

  // User & isolated demo session
  user: User;
  isAuthenticated: boolean;
  loginDemo: (email: string, role?: Role) => void;
  logoutDemo: () => void;
  updateProfile: (
    patch: Partial<
      Pick<User, "displayName" | "username" | "bio" | "favouriteTeams" | "favouritePlayers">
    >,
  ) => void;

  // Preferences (persisted locally)
  preferences: UserPreferences;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  updateSpoiler: (patch: Partial<UserPreferences["spoiler"]>) => void;
  manualRevealedIds: Set<string>;
  revealMatch: (matchId: string) => void;
  resetReveals: () => void;

  // Live Match Engine & Never Miss a Ball Continuity
  matchState: EngineMatchState;
  demoCycleId: string;
  isRestartingDemo: boolean;
  innings1State: EngineMatchState | null;
  winProbHistory: WinProbPoint[];
  demoPaused: boolean;
  setDemoPaused: (paused: boolean) => void;
  advanceDemoStep: () => void;
  connectionStatus: ConnectionStatus;
  lastUpdatedAt: string;
  missedDeliveries: DeliveryEvent[];
  catchUpOpen: boolean;
  setCatchUpOpen: (open: boolean) => void;
  simulateAwayAndMissBalls: () => void;
  replayMissedBalls: () => Promise<void>;
  jumpToLatestBall: () => void;
  markCatchUpRead: () => void;
  lastDeliveredHighlight: { kind: "wicket" | "four" | "six"; label: string } | null;
  clearHighlight: () => void;

  // Matches & Admin Ball Simulator
  matches: MatchInfo[];
  addMatch: (m: MatchInfo) => void;
  updateMatchStatus: (matchId: string, status: DetailedMatchStatus, note?: string) => void;
  applySimulatorDelivery: (input: DeliveryInput) => DeliveryEvent;
  resetDemoMatch: () => Promise<{
    ok: boolean;
    mode?: "global" | "personal_practice" | "sandbox";
    matchCycleId?: string;
    upstreamSynced?: boolean;
    message?: string;
    error?: string;
  }>;

  // Predictions
  predictions: PredictionRecord[];
  submitPrediction: (over: number, bucket: PredictionBucket) => { ok: boolean; message: string };
  settlePrediction: (over: number, actualRuns: number) => void;

  // Quizzes
  quizzes: Quiz[];
  quizScores: Record<string, number>;
  addQuiz: (quiz: Quiz) => void;
  recordQuizScore: (quizId: string, earned: number) => void;
  toggleQuizStatus: (quizId: string, status: Quiz["status"]) => void;

  // Chat & Moderation
  chatMessages: ChatMessage[];
  postChatMessage: (
    roomId: string,
    text: string,
    replyTo?: ChatMessage["replyTo"],
  ) => { ok: boolean; reason?: string };
  reactChatMessage: (msgId: string, reaction: string) => void;
  reportChatMessage: (msgId: string, reason: string) => void;
  mutedUserIds: string[];
  blockedUserIds: string[];
  toggleMuteUser: (userId: string) => void;
  toggleBlockUser: (userId: string) => void;
  chatReports: ChatReport[];
  resolveReport: (reportId: string, status: ChatReport["status"], note?: string) => void;

  // Polls
  polls: Poll[];
  pollVotes: Record<string, string>;
  votePoll: (pollId: string, optionId: string) => boolean;
  addPoll: (question: string, options: string[]) => void;
  closePoll: (pollId: string) => void;

  // Rewards & Wallet
  rewards: RewardItem[];
  rewardBalance: number;
  totalEarned: number;
  totalRedeemed: number;
  rewardTransactions: RewardTransaction[];
  redeemReward: (rewardId: string) => { ok: boolean; message: string };
  verifyTransaction: (txId: string, status: "approved" | "rejected", note?: string) => void;
  addRewardItem: (item: RewardItem) => void;

  // Notifications
  notifications: NotificationItem[];
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  deleteNotification: (id: string) => void;
  pushNotification: (item: Omit<NotificationItem, "id" | "read" | "timestamp">) => void;

  // Cameras & Admin Monitoring
  cameras: CameraSource[];
  toggleCameraActive: (camId: string) => void;
  updateCameraName: (camId: string, name: string) => void;
  usersList: User[];
  updateUserStatus: (userId: string, status: User["status"]) => void;
  aiLogs: AIMonitorRecord[];
  logAIQuery: (record: AIMonitorRecord) => void;
  anomalies: AnomalyAlert[];
  updateAnomalyStatus: (id: string, status: AnomalyAlert["status"]) => void;
  auditLogs: AdminAuditLog[];
  appendAuditLog: (
    action: string,
    resource: string,
    result: AdminAuditLog["result"],
    note?: string,
    prev?: string,
    next?: string,
  ) => void;

  // Drawer & Global Voice Assistant state
  notificationDrawerOpen: boolean;
  setNotificationDrawerOpen: (open: boolean) => void;
  voiceModalOpen: boolean;
  setVoiceModalOpen: (open: boolean) => void;
  voiceState: VoiceAssistantState;
  setVoiceState: (state: VoiceAssistantState) => void;
}

const KrikbuzzContext = createContext<KrikbuzzContextValue | null>(null);

export function KrikbuzzProvider({ children }: { children: ReactNode }) {
  const apiMode: "backend" | "demo" = isBackendConfigured() ? "backend" : "demo";
  const [authReady, setAuthReady] = useState(false);
  const [backendUser, setBackendUser] = useState<AuthUser | null>(null);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [user, setUser] = useState<User>(() => makeFreshDemoFanUser());
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [demoSessionId, setDemoSessionId] = useState<string | null>(null);
  const [leaderboardRank, setLeaderboardRank] = useState<number>(4);
  const [dashboardStats, setDashboardStats] = useState<DashboardStats | null>(null);
  const [quizAttempts, setQuizAttempts] = useState<Array<Record<string, unknown>>>([]);
  const [userAchievements, setUserAchievements] = useState<DashboardAchievement[]>([]);
  const [schemaNotice, setSchemaNotice] = useState<string | null>(null);
  const [accountCreatedAt, setAccountCreatedAt] = useState<string | null>(null);
  const [recentActivity, setRecentActivity] = useState<DemoActivityEntry[]>(() =>
    buildInitialActivity(),
  );
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [voiceState, setVoiceState] = useState<VoiceAssistantState>("idle");
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [manualRevealedIds, setManualRevealedIds] = useState<Set<string>>(new Set());

  const [matchState, setMatchState] = useState<EngineMatchState>(() => createFreshDemoMatchState());
  const [demoCycleId, setDemoCycleId] = useState<string>(
    () => `demo-c-${Math.random().toString(36).slice(2, 10)}`,
  );
  const [isRestartingDemo, setIsRestartingDemo] = useState(false);
  const [innings1State, setInnings1State] = useState<EngineMatchState | null>(null);
  const [winProbHistory, setWinProbHistory] = useState<WinProbPoint[]>(() => [
    initialWinProbPoint(),
  ]);
  const [demoPaused, setDemoPaused] = useState(false);
  const [hydratedDemo, setHydratedDemo] = useState(false);
  const scriptIdxRef = useRef(0);
  const innings1Ref = useRef<EngineMatchState | null>(null);
  const inningsBreakTicksRef = useRef(0);
  const completedTicksRef = useRef(0);
  const restartingRef = useRef(false);

  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>("LIVE_DEMO");
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string>("0.0 overs · Ready");
  const [missedDeliveries, setMissedDeliveries] = useState<DeliveryEvent[]>([]);
  const [catchUpOpen, setCatchUpOpen] = useState(false);
  const [lastDeliveredHighlight, setLastDeliveredHighlight] = useState<{
    kind: "wicket" | "four" | "six";
    label: string;
  } | null>(null);
  const queuedIdxRef = useRef(0);

  const [matches, setMatches] = useState<MatchInfo[]>(() => [
    buildDemoMatchInfo(createFreshDemoMatchState(), null),
    ...allMatches.filter((m) => m.id !== "m1" && m.id !== DEMO_MATCH_ID),
  ]);
  const [predictions, setPredictions] = useState<PredictionRecord[]>(seedPredictions);
  const [quizzes, setQuizzes] = useState<Quiz[]>(quizCatalog);
  const [quizScores, setQuizScores] = useState<Record<string, number>>({});
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(seedChatMessages);
  const [chatReports, setChatReports] = useState<ChatReport[]>(seedChatReports);
  const [mutedUserIds, setMutedUserIds] = useState<string[]>([]);
  const [blockedUserIds, setBlockedUserIds] = useState<string[]>([]);
  const [polls, setPolls] = useState<Poll[]>(seedPolls);
  const [pollVotes, setPollVotes] = useState<Record<string, string>>({});
  const [rewards, setRewards] = useState<RewardItem[]>(rewardsCatalog);
  const [rewardTransactions, setRewardTransactions] =
    useState<RewardTransaction[]>(seedRewardTransactions);
  const [rewardBalance, setRewardBalance] = useState(1875);
  const [totalEarned, setTotalEarned] = useState(2225);
  const [totalRedeemed, setTotalRedeemed] = useState(350);
  const [notifications, setNotifications] = useState<NotificationItem[]>(seedNotifications);
  const [cameras, setCameras] = useState<CameraSource[]>(cameraSources);
  const [usersList, setUsersList] = useState<User[]>(adminUsers);
  const [aiLogs, setAiLogs] = useState<AIMonitorRecord[]>(seedAIMonitorRecords);
  const [anomalies, setAnomalies] = useState<AnomalyAlert[]>(seedAnomalies);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>(seedAuditLogs);
  const [notificationDrawerOpen, setNotificationDrawerOpen] = useState(false);
  const demoHydratedRef = useRef(false);

  const initIsolatedDemoSession = useCallback(async (preferredId?: string | null) => {
    let resolvedId = preferredId ?? null;
    let remoteSession: Awaited<ReturnType<typeof demoSessionApi.init>> | null = null;
    try {
      remoteSession = await demoSessionApi.init(preferredId ?? undefined);
      resolvedId = remoteSession.sessionId;
    } catch {
      if (!resolvedId) {
        resolvedId =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? `demo-${crypto.randomUUID()}`
            : `demo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      }
    }

    setDemoSessionId(resolvedId);
    try {
      window.localStorage.setItem(DEMO_SESSION_ID_KEY, resolvedId);
    } catch {
      // ignore storage errors
    }

    // Restore this visitor's isolated demo state if stored for this sessionId
    let restored: IsolatedDemoUserState | null = null;
    try {
      const raw = window.localStorage.getItem(`${DEMO_STATE_PREFIX}${resolvedId}`);
      if (raw) {
        restored = JSON.parse(raw) as IsolatedDemoUserState;
      }
    } catch {
      restored = null;
    }

    const baseUser = makeFreshDemoFanUser();
    if (restored) {
      setUser({ ...baseUser, ...(restored.profilePatch ?? {}) });
      setPredictions(restored.predictions ?? seedPredictions);
      setQuizScores(restored.quizScores ?? {});
      setRewardBalance(typeof restored.rewardBalance === "number" ? restored.rewardBalance : 1875);
      setTotalEarned(typeof restored.totalEarned === "number" ? restored.totalEarned : 2225);
      setTotalRedeemed(typeof restored.totalRedeemed === "number" ? restored.totalRedeemed : 350);
      setRewardTransactions(restored.rewardTransactions ?? seedRewardTransactions);
      setNotifications(restored.notifications ?? seedNotifications);
      setRecentActivity(restored.recentActivity ?? buildInitialActivity());
    } else {
      setUser(baseUser);
      setPredictions(seedPredictions);
      setQuizScores({});
      setRewardBalance(remoteSession?.xpPoints ?? 1875);
      setTotalEarned(2225);
      setTotalRedeemed(350);
      setRewardTransactions(seedRewardTransactions);
      setNotifications(seedNotifications);
      setRecentActivity(
        remoteSession?.recentActivity?.length
          ? remoteSession.recentActivity
          : buildInitialActivity(),
      );
    }
    setLeaderboardRank(remoteSession?.leaderboardPosition ?? 4);
    setAccountCreatedAt(remoteSession?.createdAt ?? new Date().toISOString());
    demoHydratedRef.current = true;
  }, []);

  // Hydrate persisted preferences & running demo match state safely on client
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<UserPreferences>;
        setPreferences((p) => ({
          ...p,
          ...parsed,
          spoiler: { ...p.spoiler, ...(parsed.spoiler ?? {}) },
          notificationCategories: {
            ...p.notificationCategories,
            ...(parsed.notificationCategories ?? {}),
          },
        }));
      }
    } catch {
      // ignore corrupted storage
    }

    const snap = loadDemoSnapshot();
    if (snap) {
      if (snap.cycleId) setDemoCycleId(snap.cycleId);
      setMatchState(snap.matchState);
      setInnings1State(snap.innings1State);
      innings1Ref.current = snap.innings1State;
      scriptIdxRef.current = snap.scriptIdx;
      setWinProbHistory(snap.winProbHistory);
      // Never leave a completed match permanently paused across refreshes
      setDemoPaused(snap.matchState.status === "COMPLETED" ? false : snap.demoPaused);
      setMatches((prev) => [
        buildDemoMatchInfo(snap.matchState, snap.innings1State),
        ...prev.filter((m) => m.id !== DEMO_MATCH_ID && m.id !== "m1"),
      ]);
      sharedLiveClient.seedKnownSequence(
        DEMO_MATCH_ID,
        snap.matchState.sequence,
        snap.matchState.events.map((e) => e.eventId),
      );
      setLastUpdatedAt(`${formatOvers(snap.matchState.legalBalls)} ov · Live`);
    } else {
      sharedLiveClient.seedKnownSequence(DEMO_MATCH_ID, 0, []);
    }
    setHydratedDemo(true);

    // Hydrate either real authenticated user OR isolated Demo Fan session (never overwrite real auth)
    void (async () => {
      try {
        const session = await authApi.session();
        setBackendUser(session.user);
        setUser(mapBackendUser(session.user));
        setIsAuthenticated(true);
        setAccountCreatedAt(session.user.created_at ?? null);
        try {
          const dash = await usersApi.dashboard();
          applyDashboardPayload(dash, session.user);
        } catch {
          setRewardBalance(session.user.points_balance ?? 0);
          setTotalEarned(session.user.points_balance ?? 0);
          setTotalRedeemed(0);
          setLeaderboardRank(0);
          setDashboardStats(null);
          setQuizAttempts([]);
          setUserAchievements([]);
          setPredictions([]);
          setQuizScores({});
          setRewardTransactions([]);
          setNotifications([]);
          setRecentActivity([]);
        }
        return;
      } catch {
        // No authenticated session — initialize or restore isolated Demo Fan session
      } finally {
        setAuthReady(true);
      }
      let savedDemoId: string | null = null;
      try {
        savedDemoId = window.localStorage.getItem(DEMO_SESSION_ID_KEY);
      } catch {
        savedDemoId = null;
      }
      await initIsolatedDemoSession(savedDemoId);
    })();

    const unsub = sharedLiveClient.subscribe(
      DEMO_MATCH_ID,
      () => {
        setLastUpdatedAt(
          new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          }),
        );
      },
      (status) => setConnectionStatus(status),
    );
    const onOffline = () => {
      sharedLiveClient.setOffline();
      setConnectionStatus("OFFLINE");
    };
    const onOnline = () => {
      sharedLiveClient.setOnline();
      setConnectionStatus("LIVE_DEMO");
    };
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);

    // Connect live WebSocket when a FastAPI backend URL is configured
    let wsClient: MatchWebSocketClient | null = null;
    if (isBackendConfigured()) {
      wsClient = new MatchWebSocketClient({
        matchId: matchState.matchId,
        sinceSeq: matchState.sequence,
        onStatusChange: (status) => {
          if (status === "connected") setConnectionStatus("CONNECTED");
          else if (status === "connecting") setConnectionStatus("RECONNECTING");
          else setConnectionStatus("OFFLINE");
        },
        onEvent: (evt) => {
          setLastUpdatedAt(
            new Date().toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            }),
          );
          if (evt.type === "STATUS_CHANGED" && typeof evt.payload["status"] === "string") {
            setMatchState((prev) => ({
              ...prev,
              status: evt.payload["status"] as DetailedMatchStatus,
            }));
          }
        },
      });
      wsClient.connect();
    }

    return () => {
      unsub();
      wsClient?.close();
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist preferences
  useEffect(() => {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(preferences));
    } catch {
      // ignore quota errors
    }
  }, [preferences]);

  // Keep running demo match continuous across refreshes, tabs, and route transitions
  useEffect(() => {
    if (!hydratedDemo) return;
    try {
      const snapshot: PersistedDemoSnapshot = {
        cycleId: demoCycleId,
        matchState,
        innings1State,
        scriptIdx: scriptIdxRef.current,
        winProbHistory: winProbHistory.slice(-260),
        demoPaused,
      };
      window.localStorage.setItem(DEMO_MATCH_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // ignore quota errors
    }
    setMatches((prev) => [
      buildDemoMatchInfo(matchState, innings1State),
      ...prev.filter((m) => m.id !== DEMO_MATCH_ID && m.id !== "m1"),
    ]);
  }, [demoCycleId, demoPaused, hydratedDemo, innings1State, matchState, winProbHistory]);

  // Persist isolated Demo Fan account state per demoSessionId (never mixes with authenticated user)
  useEffect(() => {
    if (isAuthenticated || !demoSessionId || !demoHydratedRef.current) return;
    try {
      const payload: IsolatedDemoUserState = {
        profilePatch: {
          displayName: user.displayName,
          username: user.username,
          bio: user.bio,
          favouriteTeams: user.favouriteTeams,
          favouritePlayers: user.favouritePlayers,
        },
        predictions,
        quizScores,
        rewardBalance,
        totalEarned,
        totalRedeemed,
        rewardTransactions,
        notifications,
        recentActivity: recentActivity.slice(0, 40),
      };
      window.localStorage.setItem(`${DEMO_STATE_PREFIX}${demoSessionId}`, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }, [
    demoSessionId,
    isAuthenticated,
    notifications,
    predictions,
    quizScores,
    recentActivity,
    rewardBalance,
    rewardTransactions,
    totalEarned,
    totalRedeemed,
    user.bio,
    user.displayName,
    user.favouritePlayers,
    user.favouriteTeams,
    user.username,
  ]);

  const appendAuditLog = useCallback(
    (
      action: string,
      resource: string,
      result: AdminAuditLog["result"],
      note?: string,
      prev?: string,
      next?: string,
    ) => {
      setAuditLogs((logs) => [
        {
          id: `aud-${Date.now()}`,
          actor: user.username,
          action,
          resource,
          timestamp: new Date().toISOString().slice(0, 19).replace("T", " "),
          result,
          ...(note ? { note } : {}),
          ...(prev ? { previousState: prev } : {}),
          ...(next ? { newState: next } : {}),
        },
        ...logs,
      ]);
    },
    [user.username],
  );

  const pushNotification = useCallback(
    (item: Omit<NotificationItem, "id" | "read" | "timestamp">) => {
      setNotifications((list) => [
        {
          ...item,
          id: `n-${Date.now()}`,
          read: false,
          timestamp: "Just now",
        },
        ...list,
      ]);
    },
    [],
  );

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setPreferences((p) => ({ ...p, ...patch }));
  }, []);

  const updateSpoiler = useCallback((patch: Partial<UserPreferences["spoiler"]>) => {
    setPreferences((p) => ({ ...p, spoiler: { ...p.spoiler, ...patch } }));
  }, []);

  const revealMatch = useCallback((matchId: string) => {
    setManualRevealedIds((s) => new Set(s).add(matchId));
  }, []);

  const resetReveals = useCallback(() => {
    setManualRevealedIds(new Set());
  }, []);

  const mapBackendUser = useCallback((u: AuthUser): User => {
    const isAdmin = u.roles.some((r) => r === "ADMIN" || r === "SUPER_ADMIN" || r === "MODERATOR");
    const extra = u as unknown as Record<string, unknown>;
    return {
      id: u.id,
      email: u.email,
      username: u.username,
      displayName: u.display_name,
      bio: u.bio || "",
      avatarInitials: u.avatar_initials,
      role: isAdmin ? "ADMIN" : "FAN",
      status: u.status === "suspended" ? "suspended" : u.status === "warned" ? "warned" : "active",
      level: u.level || "Rookie",
      predictionPoints: Number(u.points_balance ?? 0),
      accuracy: Number(extra["prediction_accuracy"] ?? 0),
      winningStreak: Number(extra["winning_streak"] ?? 0),
      quizzesCompleted: Number(extra["quizzes_completed"] ?? 0),
      messagesPosted: 0,
      favouriteTeams: Array.isArray(u.favourite_teams)
        ? (u.favourite_teams as User["favouriteTeams"])
        : [],
      favouritePlayers: Array.isArray(u.favourite_players) ? u.favourite_players : [],
      verifiedEmail: Boolean(u.verified_email),
      joinedAt: u.created_at ?? new Date().toISOString(),
      lastActive: "Online now",
    };
  }, []);

  const applyDashboardPayload = useCallback(
    (dash: UserDashboardResponse, fallbackUser: AuthUser) => {
      const dashUser = dash.user ?? dash.profile ?? fallbackUser;
      const totalXp = Number(
        dash.xp_points ?? dash.stats?.total_xp ?? dashUser.points_balance ?? 0,
      );
      const earned = Number(dash.stats?.total_earned ?? totalXp);
      const redeemed = Number(dash.stats?.total_redeemed ?? 0);
      const rankVal = dash.leaderboard_rank ?? dash.stats?.leaderboard_rank ?? null;

      setBackendUser(dashUser);
      setUser(mapBackendUser(dashUser));
      setAccountCreatedAt(dashUser.created_at ?? fallbackUser.created_at ?? null);
      setRewardBalance(totalXp);
      setTotalEarned(earned);
      setTotalRedeemed(redeemed);
      setLeaderboardRank(rankVal ?? 0);
      setSchemaNotice(dash.schema_notice ?? null);

      const preds = Array.isArray(dash.predictions)
        ? (dash.predictions as unknown as PredictionRecord[])
        : [];
      setPredictions(preds);

      const attempts = Array.isArray(dash.quiz_attempts) ? dash.quiz_attempts : [];
      setQuizAttempts(attempts);
      const nextQuizScores: Record<string, number> = {};
      for (const a of attempts) {
        const key = String(a["quiz_id"] ?? a["id"] ?? "");
        if (key) nextQuizScores[key] = Number(a["score"] ?? 0);
      }
      setQuizScores(nextQuizScores);

      setRewardTransactions(
        Array.isArray(dash.transactions)
          ? (dash.transactions as unknown as RewardTransaction[])
          : [],
      );
      setNotifications(
        Array.isArray(dash.notifications)
          ? (dash.notifications as unknown as NotificationItem[])
          : [],
      );
      const achList = Array.isArray(dash.achievements) ? dash.achievements : [];
      setUserAchievements(achList);

      const acts = Array.isArray(dash.activities)
        ? dash.activities.map((a) => ({
            id: a.id,
            type:
              a.type === "prediction" || a.type === "quiz" || a.type === "reward"
                ? a.type
                : ("session" as const),
            title: a.title,
            detail: a.detail,
            timestamp: a.timestamp,
          }))
        : [];
      setRecentActivity(acts);

      setDashboardStats({
        total_xp: totalXp,
        leaderboard_rank: rankVal,
        predictions_count: Number(dash.stats?.predictions_count ?? preds.length),
        settled_predictions_count: Number(
          dash.stats?.settled_predictions_count ??
            preds.filter((p) => p.actualRuns !== undefined).length,
        ),
        correct_predictions: Number(
          dash.stats?.correct_predictions ?? preds.filter((p) => p.status === "CORRECT").length,
        ),
        prediction_accuracy:
          dash.stats?.prediction_accuracy !== undefined ? dash.stats.prediction_accuracy : null,
        prediction_points: Number(dash.stats?.prediction_points ?? 0),
        quiz_attempts_count: Number(dash.stats?.quiz_attempts_count ?? attempts.length),
        quiz_xp: Number(dash.stats?.quiz_xp ?? 0),
        goodies_collected: Number(dash.stats?.goodies_collected ?? 0),
        rewards_unlocked: Number(dash.stats?.rewards_unlocked ?? 0),
        achievements_unlocked: Number(
          dash.stats?.achievements_unlocked ?? achList.filter((a) => a.unlocked).length,
        ),
        total_earned: earned,
        total_redeemed: redeemed,
        unread_notifications: Number(dash.stats?.unread_notifications ?? 0),
      });
    },
    [mapBackendUser],
  );

  const recordDemoActivity = useCallback(
    (entry: Omit<DemoActivityEntry, "id" | "timestamp"> & { xpDelta?: number }) => {
      const timestamp = new Date().toISOString();
      const next: DemoActivityEntry = {
        id: `act-${Date.now()}`,
        type: entry.type,
        title: entry.title,
        detail: entry.detail,
        timestamp,
      };
      setRecentActivity((prev) => [next, ...prev.slice(0, 39)]);
      if (!isAuthenticated && demoSessionId) {
        void demoSessionApi
          .recordAction(demoSessionId, {
            action_type: entry.type,
            title: entry.title,
            detail: entry.detail,
            ...(typeof entry.xpDelta === "number" ? { xp_delta: entry.xpDelta } : {}),
          })
          .catch(() => undefined);
      }
    },
    [demoSessionId, isAuthenticated],
  );

  const hydrateAuthenticatedUser = useCallback(
    async (authUser: AuthUser) => {
      setBackendUser(authUser);
      setUser(mapBackendUser(authUser));
      setAccountCreatedAt(authUser.created_at ?? null);
      setIsAuthenticated(true);
      // Do NOT auto-transfer Demo Fan rewards/predictions into a real account
      try {
        const dash = await usersApi.dashboard();
        applyDashboardPayload(dash, authUser);
      } catch {
        setRewardBalance(authUser.points_balance ?? 0);
        setTotalEarned(authUser.points_balance ?? 0);
        setTotalRedeemed(0);
        setLeaderboardRank(0);
        setDashboardStats({
          total_xp: authUser.points_balance ?? 0,
          leaderboard_rank: null,
          predictions_count: 0,
          settled_predictions_count: 0,
          correct_predictions: 0,
          prediction_accuracy: null,
          prediction_points: 0,
          quiz_attempts_count: 0,
          quiz_xp: 0,
          goodies_collected: 0,
          rewards_unlocked: 0,
          achievements_unlocked: 0,
          total_earned: authUser.points_balance ?? 0,
          total_redeemed: 0,
          unread_notifications: 0,
        });
        setQuizAttempts([]);
        setUserAchievements([]);
        setPredictions([]);
        setQuizScores({});
        setRewardTransactions([]);
        setNotifications([]);
        setRecentActivity([]);
      }
    },
    [applyDashboardPayload, mapBackendUser],
  );

  const refreshUserDashboard = useCallback(async () => {
    if (!isAuthenticated || !backendUser) return;
    try {
      const dash = await usersApi.dashboard();
      applyDashboardPayload(dash, backendUser);
    } catch {
      // keep existing state on transient error
    }
  }, [applyDashboardPayload, backendUser, isAuthenticated]);

  const loginWithBackend = useCallback(
    async (email: string, password: string): Promise<AuthUser> => {
      setBackendError(null);
      try {
        const session = await authApi.login({ email, password });
        await hydrateAuthenticatedUser(session.user);
        return session.user;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Sign-in failed";
        setBackendError(message);
        throw err;
      }
    },
    [hydrateAuthenticatedUser],
  );

  const registerWithBackend = useCallback(
    async (payload: {
      email: string;
      password: string;
      username: string;
      display_name: string;
    }) => {
      setBackendError(null);
      try {
        const res = await authApi.register(payload);
        if (res.access_token) {
          setAccessToken(res.access_token);
          await hydrateAuthenticatedUser(res.user);
        }
        return {
          verificationRequired: Boolean(res.verification_required),
          ...(res.message ? { message: res.message } : {}),
          user: res.user,
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : "Registration failed";
        setBackendError(message);
        throw err;
      }
    },
    [hydrateAuthenticatedUser],
  );

  const completeCallbackSession = useCallback(
    async (accessToken: string, refreshToken?: string | null): Promise<AuthUser> => {
      setBackendError(null);
      try {
        const session = await authApi.callback({
          access_token: accessToken,
          refresh_token: refreshToken ?? null,
        });
        await hydrateAuthenticatedUser(session.user);
        return session.user;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Verification callback failed";
        setBackendError(message);
        throw err;
      }
    },
    [hydrateAuthenticatedUser],
  );

  const logoutSession = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // ignore offline logout error
    }
    setAccessToken(null);
    setBackendUser(null);
    setIsAuthenticated(false);
    setDashboardStats(null);
    setQuizAttempts([]);
    setUserAchievements([]);
    setSchemaNotice(null);
    try {
      window.localStorage.removeItem(DEMO_SESSION_ID_KEY);
    } catch {
      // ignore storage error
    }
    await initIsolatedDemoSession(null);
  }, [initIsolatedDemoSession]);

  const loginDemo = useCallback((email: string, role?: Role) => {
    const found = adminUsers.find((u) => u.email.toLowerCase() === email.toLowerCase());
    setUser(found ?? { ...makeFreshDemoFanUser(), email, role: role ?? "FAN" });
  }, []);

  const logoutDemo = useCallback(() => {
    void logoutSession();
  }, [logoutSession]);

  const updateProfile = useCallback(
    (
      patch: Partial<
        Pick<User, "displayName" | "username" | "bio" | "favouriteTeams" | "favouritePlayers">
      >,
    ) => {
      setUser((u) => ({ ...u, ...patch }));
    },
    [],
  );

  const triggerHighlight = useCallback((event: DeliveryEvent) => {
    if (event.isWicket) {
      setLastDeliveredHighlight({
        kind: "wicket",
        label: `WICKET! ${event.batter} out (${event.overLabel})`,
      });
    } else if (event.runsOffBat === 6) {
      setLastDeliveredHighlight({
        kind: "six",
        label: `SIX! ${event.batter} (${event.overLabel})`,
      });
    } else if (event.runsOffBat === 4) {
      setLastDeliveredHighlight({
        kind: "four",
        label: `FOUR! ${event.batter} (${event.overLabel})`,
      });
    }
  }, []);

  const clearHighlight = useCallback(() => setLastDeliveredHighlight(null), []);

  const recordWinProbPoint = useCallback((state: EngineMatchState) => {
    const recent = computeRecentWindow(state.events);
    const est = estimateWinProbability({
      innings: state.innings,
      runs: state.totalRuns,
      wickets: state.wickets,
      legalBalls: state.legalBalls,
      maxOvers: state.maxOvers,
      target: state.target,
      recentRunsLast12: recent.runs,
      recentWicketsLast12: recent.wickets,
      status: state.status,
    });
    const hbhPct = state.battingTeam === "HBH" ? est.battingWinPct : est.bowlingWinPct;
    const cpcPct = 100 - hbhPct;
    setWinProbHistory((prev) => {
      if (prev.some((p) => p.seq === state.sequence)) return prev;
      return [
        ...prev.slice(-259),
        {
          seq: state.sequence,
          over: formatOvers(state.legalBalls),
          innings: state.innings,
          hbhPct,
          cpcPct,
          label: est.label,
        },
      ];
    });
  }, []);

  const applySimulatorDelivery = useCallback(
    (input: DeliveryInput): DeliveryEvent => {
      let emitted!: DeliveryEvent;
      let nextSnapshot!: EngineMatchState;
      setMatchState((prev) => {
        const result = applyDeliveryToState(prev, input);
        let updated = result.state;
        // Rotate bowler when an over completes and innings is still live
        if (
          updated.status === "LIVE" &&
          result.event.isLegal &&
          updated.legalBalls > 0 &&
          updated.legalBalls % 6 === 0
        ) {
          const nextBowler = getBowlerForOver(updated.innings, updated.legalBalls);
          updated = { ...updated, currentBowler: nextBowler };
        }
        emitted = result.event;
        nextSnapshot = updated;
        sharedLiveClient.ingestSingleEvent(result.event);
        return updated;
      });
      setLastUpdatedAt(
        new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
      );
      if (nextSnapshot) {
        recordWinProbPoint(nextSnapshot);
        if (nextSnapshot.innings === 1 && nextSnapshot.status === "INNINGS_BREAK") {
          innings1Ref.current = nextSnapshot;
          setInnings1State(nextSnapshot);
        }
      }
      if (emitted) {
        triggerHighlight(emitted);
        if (emitted.isWicket) {
          pushNotification({
            category: "wicket",
            title: `WICKET · ${emitted.overLabel}`,
            body: emitted.commentary,
            spoilerBody: "Major event recorded in Match 24 (hidden by Spoiler Shield).",
            matchId: emitted.matchId,
          });
        } else if (emitted.runsOffBat >= 4) {
          pushNotification({
            category: "boundary",
            title: `${emitted.runsOffBat === 6 ? "SIX" : "FOUR"} · ${emitted.overLabel}`,
            body: emitted.commentary,
            spoilerBody: "Boundary event recorded (hidden by Spoiler Shield).",
            matchId: emitted.matchId,
          });
        }
        appendAuditLog(
          "SIMULATOR_DELIVERY",
          `match:${emitted.matchId}:seq:${emitted.sequence}`,
          "success",
          emitted.outcome,
        );
      }
      return emitted;
    },
    [appendAuditLog, pushNotification, recordWinProbPoint, triggerHighlight],
  );

  // Advance one delivery in the deterministic HBH vs CPC 2-innings demo match
  const advanceDemoStep = useCallback(() => {
    setMatchState((prev) => {
      if (prev.status === "COMPLETED") {
        // Show final completed result briefly (2 ticks = 6s), then start next always-live cycle at 0/0
        if (completedTicksRef.current < 1) {
          completedTicksRef.current += 1;
          return prev;
        }
        completedTicksRef.current = 0;
        scriptIdxRef.current = 0;
        innings1Ref.current = null;
        inningsBreakTicksRef.current = 0;
        const fresh = createFreshDemoMatchState();
        const nextCycle = `demo-c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        queueMicrotask(() => {
          setDemoCycleId(nextCycle);
          setInnings1State(null);
          setWinProbHistory([initialWinProbPoint()]);
          setLastUpdatedAt("0.0 overs · New simulated cycle");
        });
        try {
          window.localStorage.removeItem(DEMO_MATCH_STORAGE_KEY);
        } catch {
          // ignore storage errors
        }
        sharedLiveClient.seedKnownSequence(DEMO_MATCH_ID, 0, []);
        return fresh;
      }

      if (prev.status === "INNINGS_BREAK") {
        // Pause briefly (2 ticks = 6s) during innings break before starting the chase
        if (inningsBreakTicksRef.current < 2) {
          inningsBreakTicksRef.current += 1;
          return prev;
        }
        inningsBreakTicksRef.current = 0;
        const inn1Snapshot = innings1Ref.current ?? prev;
        innings1Ref.current = inn1Snapshot;
        setInnings1State(inn1Snapshot);
        scriptIdxRef.current = 0;
        const inn2 = createSecondInningsDemoState(inn1Snapshot);
        pushNotification({
          category: "match-start",
          title: "2nd Innings Underway · Target " + inn2.target,
          body: `Capital Chargers need ${inn2.target} runs to beat Harbour Hurricanes.`,
          spoilerBody: "2nd innings has started in Match 24.",
          matchId: DEMO_MATCH_ID,
        });
        recordWinProbPoint(inn2);
        setLastUpdatedAt(
          new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          }),
        );
        return inn2;
      }

      if (prev.status !== "LIVE") return prev;

      const script = prev.innings === 1 ? DEMO_INNINGS_1_SCRIPT : DEMO_INNINGS_2_SCRIPT;
      const spec = script[scriptIdxRef.current];
      if (!spec) {
        return prev.innings === 1
          ? { ...prev, status: "INNINGS_BREAK" }
          : { ...prev, status: "COMPLETED" };
      }

      scriptIdxRef.current += 1;
      const { state: applied, event } = applyDeliveryToState(prev, spec);
      let nextState = applied;

      if (
        nextState.status === "LIVE" &&
        event.isLegal &&
        nextState.legalBalls > 0 &&
        nextState.legalBalls % 6 === 0
      ) {
        const nextBowler = getBowlerForOver(nextState.innings, nextState.legalBalls);
        nextState = { ...nextState, currentBowler: nextBowler };
      }

      if (nextState.innings === 1 && nextState.status === "INNINGS_BREAK") {
        innings1Ref.current = nextState;
        setInnings1State(nextState);
        inningsBreakTicksRef.current = 0;
      }

      if (nextState.innings === 2 && nextState.status === "COMPLETED") {
        completedTicksRef.current = 0;
        const res = getMatchResultText(innings1Ref.current, nextState);
        pushNotification({
          category: "match-result",
          title: "Match Completed · Demo Premier League",
          body: res ?? "Match 24 completed.",
          spoilerBody: "Match 24 has finished (hidden by Spoiler Shield).",
          matchId: DEMO_MATCH_ID,
        });
      }

      sharedLiveClient.ingestSingleEvent(event);
      recordWinProbPoint(nextState);
      triggerHighlight(event);
      setLastUpdatedAt(
        new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
      );

      return nextState;
    });
  }, [pushNotification, recordWinProbPoint, triggerHighlight]);

  // Single global 3-second progression clock (lives in Provider so route switches never reset or pause it)
  useEffect(() => {
    if (!hydratedDemo || demoPaused) return;
    if (matchState.status === "ABANDONED") return;
    const timer = window.setInterval(() => {
      advanceDemoStep();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [advanceDemoStep, demoPaused, hydratedDemo, matchState.status]);

  const simulateAwayAndMissBalls = useCallback(() => {
    setConnectionStatus("RECONNECTING");
    window.setTimeout(() => {
      const slice = queuedCatchUpDeliveriesM1.slice(queuedIdxRef.current);
      const next = slice.length > 0 ? slice : queuedCatchUpDeliveriesM1;
      setMissedDeliveries(next);
      setConnectionStatus("LIVE_DEMO");
      setCatchUpOpen(true);
    }, 650);
  }, []);

  const replayMissedBalls = useCallback(async () => {
    if (missedDeliveries.length === 0) return;
    await sharedLiveClient.replayMissingEvents(missedDeliveries, (evt) => {
      setMatchState((prev) => {
        if (prev.events.some((e) => e.sequence === evt.sequence)) return prev;
        return applyDeliveryToState(prev, {
          runsOffBat: evt.runsOffBat,
          extras: evt.extras,
          extraType: evt.extraType,
          isWicket: evt.isWicket,
          ...(evt.dismissalType ? { dismissalType: evt.dismissalType } : {}),
          commentary: evt.commentary,
          ...(evt.tacticalNote ? { tacticalNote: evt.tacticalNote } : {}),
          speedKmh: evt.speedKmh ?? 138,
          ...(evt.line ? { line: evt.line } : {}),
          ...(evt.length ? { length: evt.length } : {}),
          ...(evt.shotZone !== undefined ? { shotZone: evt.shotZone } : {}),
          ...(evt.shotDistance !== undefined ? { shotDistance: evt.shotDistance } : {}),
          ...(evt.shotType ? { shotType: evt.shotType } : {}),
          ...(evt.variation ? { variation: evt.variation } : {}),
          timestamp: evt.timestamp,
        }).state;
      });
      triggerHighlight(evt);
    });
    queuedIdxRef.current = queuedCatchUpDeliveriesM1.length;
    setLastUpdatedAt(
      new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    );
  }, [missedDeliveries, triggerHighlight]);

  const jumpToLatestBall = useCallback(() => {
    void replayMissedBalls();
    setCatchUpOpen(false);
    setMissedDeliveries([]);
  }, [replayMissedBalls]);

  const markCatchUpRead = useCallback(() => {
    setMissedDeliveries([]);
    setCatchUpOpen(false);
  }, []);

  const resetDemoMatch = useCallback(async () => {
    if (restartingRef.current) {
      return { ok: false, error: "Restart already in progress." };
    }
    restartingRef.current = true;
    setIsRestartingDemo(true);
    try {
      const isAdminRole = Boolean(
        backendUser?.roles.some((r) => r === "ADMIN" || r === "SUPER_ADMIN"),
      );
      const scope = isAdminRole ? "global" : isAuthenticated ? "personal" : "sandbox";
      const res = await hackathonApi.restartMatch(DEMO_MATCH_ID, { scope });
      if (!res?.ok || !res.matchCycleId) {
        return {
          ok: false,
          error: "Restart request was not confirmed by the server.",
        };
      }

      const fresh = createFreshDemoMatchState();
      scriptIdxRef.current = 0;
      innings1Ref.current = null;
      inningsBreakTicksRef.current = 0;
      completedTicksRef.current = 0;
      setDemoCycleId(res.matchCycleId);
      setMatchState(fresh);
      setInnings1State(null);
      setWinProbHistory([initialWinProbPoint()]);
      setDemoPaused(false);
      queuedIdxRef.current = 0;
      setMissedDeliveries([]);
      // Reset only local demo-cycle predictions; preserve accumulated points/XP/history
      if (!isAuthenticated) {
        setPredictions((prev) =>
          prev.filter((p) => p.matchId !== DEMO_MATCH_ID && p.matchId !== "m1"),
        );
      }
      try {
        window.localStorage.removeItem(DEMO_MATCH_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
      sharedLiveClient.seedKnownSequence(DEMO_MATCH_ID, 0, []);
      setLastUpdatedAt("0.0 overs · Restarted");
      appendAuditLog(
        "SIMULATOR_RESET",
        `match:${DEMO_MATCH_ID}:${res.mode}`,
        "success",
        `Reset HBH vs CPC (${res.mode}) cycle ${res.matchCycleId} to 0/0 (0.0 overs)`,
      );
      return {
        ok: true,
        mode: res.mode,
        matchCycleId: res.matchCycleId,
        ...(res.upstreamSynced !== undefined ? { upstreamSynced: res.upstreamSynced } : {}),
        ...(res.message ? { message: res.message } : {}),
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to restart match simulation.";
      appendAuditLog("SIMULATOR_RESET", `match:${DEMO_MATCH_ID}`, "failure", msg);
      return { ok: false, error: msg };
    } finally {
      restartingRef.current = false;
      setIsRestartingDemo(false);
    }
  }, [appendAuditLog, backendUser?.roles, isAuthenticated]);

  const addMatch = useCallback(
    (m: MatchInfo) => {
      setMatches((list) => [m, ...list]);
      appendAuditLog("MATCH_CREATE", `match:${m.id}`, "success", m.series);
    },
    [appendAuditLog],
  );

  const updateMatchStatus = useCallback(
    (matchId: string, status: DetailedMatchStatus, note?: string) => {
      setMatches((list) =>
        list.map((m) =>
          m.id === matchId ? { ...m, status, ...(note ? { statusNote: note } : {}) } : m,
        ),
      );
      if (matchId === DEMO_MATCH_ID || matchId === "m1") {
        setMatchState((s) => ({ ...s, status }));
      }
      appendAuditLog("MATCH_STATUS_UPDATE", `match:${matchId}`, "success", note, undefined, status);
    },
    [appendAuditLog],
  );

  const submitPrediction = useCallback(
    (over: number, bucket: PredictionBucket) => {
      const existing = predictions.find(
        (p) =>
          (p.matchId === DEMO_MATCH_ID || p.matchId === "m1" || p.over === over) && p.over === over,
      );
      if (existing) {
        return { ok: false, message: `Prediction already locked for over ${over}.` };
      }
      const next: PredictionRecord = {
        id: `pred-${over}-${Date.now()}`,
        matchId: DEMO_MATCH_ID,
        matchLabel: "HBH vs CPC",
        over,
        bucket,
        locked: true,
        status: "LOCKED",
        submittedAt: new Date().toISOString(),
      };
      setPredictions((list) => [next, ...list]);
      pushNotification({
        category: "prediction",
        title: `Prediction Locked · Over ${over}`,
        body: `Picked ${bucket} runs. Will settle when over completes.`,
        spoilerBody: `Prediction locked for over ${over}.`,
        matchId: DEMO_MATCH_ID,
      });
      if (isAuthenticated) {
        void predictionsApi
          .submit({ match_id: "m1", over_number: over, bucket })
          .then(() => refreshUserDashboard())
          .catch(() => undefined);
      } else {
        recordDemoActivity({
          type: "prediction",
          title: `Locked Over ${over} Prediction`,
          detail: `Picked ${bucket} runs on HBH vs CPC`,
        });
      }
      return { ok: true, message: `Locked ${bucket} runs for over ${over}.` };
    },
    [isAuthenticated, predictions, pushNotification, recordDemoActivity, refreshUserDashboard],
  );

  const settlePrediction = useCallback(
    (over: number, actualRuns: number) => {
      const targetPred = predictions.find((p) => p.over === over && p.actualRuns === undefined);
      setPredictions((list) =>
        list.map((p) => {
          if (p.over !== over || p.actualRuns !== undefined) return p;
          const result = scorePrediction(p.bucket, actualRuns);
          if (result.points > 0) {
            setRewardBalance((b) => b + result.points);
            setTotalEarned((e) => e + result.points);
            setRewardTransactions((txs) => [
              {
                id: `tx-pred-${Date.now()}`,
                userId: user.id,
                username: user.username,
                type: "earn",
                rewardName: `Over ${over} Prediction (${result.status})`,
                points: result.points,
                date: new Date().toISOString().slice(0, 10),
                verificationStatus: "verified",
              },
              ...txs,
            ]);
          }
          return {
            ...p,
            actualRuns,
            actualBucket: result.actualBucket,
            pointsAwarded: result.points,
            status: result.status,
          };
        }),
      );
      if (isAuthenticated && targetPred) {
        void predictionsApi
          .settle({
            match_id: "m1",
            over_number: over,
            bucket: targetPred.bucket,
            actual_runs: actualRuns,
          })
          .then(() => refreshUserDashboard())
          .catch(() => undefined);
      }
    },
    [isAuthenticated, predictions, refreshUserDashboard, user.id, user.username],
  );

  const addQuiz = useCallback(
    (quiz: Quiz) => {
      setQuizzes((list) => [quiz, ...list]);
      appendAuditLog("QUIZ_CREATE", `quiz:${quiz.id}`, "success", quiz.title);
    },
    [appendAuditLog],
  );

  const recordQuizScore = useCallback(
    (quizId: string, earned: number) => {
      if (isAuthenticated && quizScores[quizId] !== undefined) {
        return;
      }
      setQuizScores((prev) => ({ ...prev, [quizId]: earned }));
      if (earned > 0) {
        setRewardBalance((b) => b + earned);
        setTotalEarned((e) => e + earned);
        setRewardTransactions((txs) => [
          {
            id: `tx-quiz-${Date.now()}`,
            userId: user.id,
            username: user.username,
            type: "earn",
            rewardName: `Quiz Score (${quizId})`,
            points: earned,
            date: new Date().toISOString().slice(0, 10),
            verificationStatus: "verified",
          },
          ...txs,
        ]);
      }
      if (isAuthenticated) {
        const quizMeta = quizzes.find((q) => q.id === quizId);
        const totalQuestions = Math.max(1, quizMeta?.questions.length ?? 1);
        const approxCorrect = Math.min(totalQuestions, Math.round(earned / 20));
        void quizzesApi
          .submitAttempt(quizId, {
            score: earned,
            correct_count: approxCorrect,
            total_questions: totalQuestions,
          })
          .then(() => refreshUserDashboard())
          .catch(() => undefined);
      } else {
        recordDemoActivity({
          type: "quiz",
          title: `Completed Quiz (${quizId})`,
          detail: `Earned +${earned} XP points`,
          xpDelta: earned,
        });
      }
    },
    [
      isAuthenticated,
      quizScores,
      quizzes,
      recordDemoActivity,
      refreshUserDashboard,
      user.id,
      user.username,
    ],
  );

  const toggleQuizStatus = useCallback(
    (quizId: string, status: Quiz["status"]) => {
      setQuizzes((list) => list.map((q) => (q.id === quizId ? { ...q, status } : q)));
      appendAuditLog("QUIZ_STATUS", `quiz:${quizId}`, "success", undefined, undefined, status);
    },
    [appendAuditLog],
  );

  const postChatMessage = useCallback(
    (roomId: string, text: string, replyTo?: ChatMessage["replyTo"]) => {
      const cleaned = text.trim();
      if (!cleaned) return { ok: false, reason: "Message cannot be empty." };
      const banned = ["spam", "scam", "free coins", "idiot"];
      const flagged = banned.some((word) => cleaned.toLowerCase().includes(word));
      const duplicate = chatMessages
        .slice(0, 3)
        .some((m) => m.authorId === user.id && m.text.toLowerCase() === cleaned.toLowerCase());
      const msg: ChatMessage = {
        id: `cm-${Date.now()}`,
        roomId,
        authorId: user.id,
        authorName: user.username,
        initials: user.avatarInitials,
        text: cleaned,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        ...(replyTo ? { replyTo } : {}),
        reactions: {},
        flagged: flagged || duplicate,
        ...(flagged
          ? { flagReason: "Keyword review queued" }
          : duplicate
            ? { flagReason: "Repeated message detected" }
            : {}),
        reportedCount: 0,
      };
      setChatMessages((list) => [...list, msg]);
      if (flagged || duplicate) {
        setChatReports((r) => [
          {
            id: `rep-${Date.now()}`,
            messageId: msg.id,
            roomId,
            authorId: user.id,
            authorName: user.username,
            messageText: cleaned,
            reason: duplicate ? "Automated duplicate detection" : "Automated content filter flag",
            reportedBy: "Auto-Guard (Review Required)",
            reportedAt: new Date().toISOString().slice(0, 16).replace("T", " "),
            status: "pending",
            priorWarnings: 0,
          },
          ...r,
        ]);
      }
      return { ok: true };
    },
    [chatMessages, user],
  );

  const reactChatMessage = useCallback((msgId: string, reaction: string) => {
    setChatMessages((list) =>
      list.map((m) =>
        m.id === msgId
          ? { ...m, reactions: { ...m.reactions, [reaction]: (m.reactions[reaction] ?? 0) + 1 } }
          : m,
      ),
    );
  }, []);

  const reportChatMessage = useCallback(
    (msgId: string, reason: string) => {
      const found = chatMessages.find((m) => m.id === msgId);
      if (!found) return;
      setChatMessages((list) =>
        list.map((m) => (m.id === msgId ? { ...m, reportedCount: m.reportedCount + 1 } : m)),
      );
      setChatReports((r) => [
        {
          id: `rep-${Date.now()}`,
          messageId: msgId,
          roomId: found.roomId,
          authorId: found.authorId,
          authorName: found.authorName,
          messageText: found.text,
          reason,
          reportedBy: user.username,
          reportedAt: new Date().toISOString().slice(0, 16).replace("T", " "),
          status: "pending",
          priorWarnings: 0,
        },
        ...r,
      ]);
    },
    [chatMessages, user.username],
  );

  const toggleMuteUser = useCallback((userId: string) => {
    setMutedUserIds((list) =>
      list.includes(userId) ? list.filter((i) => i !== userId) : [...list, userId],
    );
  }, []);

  const toggleBlockUser = useCallback((userId: string) => {
    setBlockedUserIds((list) =>
      list.includes(userId) ? list.filter((i) => i !== userId) : [...list, userId],
    );
  }, []);

  const resolveReport = useCallback(
    (reportId: string, status: ChatReport["status"], note?: string) => {
      setChatReports((list) => list.map((r) => (r.id === reportId ? { ...r, status } : r)));
      appendAuditLog("CHAT_MODERATION", `report:${reportId}`, "success", note, "pending", status);
    },
    [appendAuditLog],
  );

  const votePoll = useCallback(
    (pollId: string, optionId: string) => {
      if (pollVotes[pollId]) return false;
      setPollVotes((v) => ({ ...v, [pollId]: optionId }));
      setPolls((list) =>
        list.map((p) =>
          p.id === pollId
            ? {
                ...p,
                options: p.options.map((o) =>
                  o.id === optionId ? { ...o, votes: o.votes + 1 } : o,
                ),
              }
            : p,
        ),
      );
      if (isAuthenticated) {
        void pollsApi.vote(pollId, optionId).catch(() => undefined);
      }
      return true;
    },
    [isAuthenticated, pollVotes],
  );

  const addPoll = useCallback(
    (question: string, options: string[]) => {
      const cleanOptions = options.map((o) => o.trim()).filter(Boolean);
      if (!question.trim() || cleanOptions.length < 2) return;
      setPolls((list) => [
        {
          id: `poll-${Date.now()}`,
          matchId: "m1",
          question: question.trim(),
          status: "open",
          closesInLabel: "Closes at end of over",
          options: cleanOptions.map((label, i) => ({
            id: `opt-${Date.now()}-${i}`,
            label,
            votes: 0,
          })),
        },
        ...list,
      ]);
      appendAuditLog("POLL_CREATE", "polls", "success", question.trim());
    },
    [appendAuditLog],
  );

  const closePoll = useCallback(
    (pollId: string) => {
      setPolls((list) =>
        list.map((p) =>
          p.id === pollId ? { ...p, status: "closed", closesInLabel: "Closed" } : p,
        ),
      );
      appendAuditLog("POLL_CLOSE", `poll:${pollId}`, "success");
    },
    [appendAuditLog],
  );

  const redeemReward = useCallback(
    (rewardId: string) => {
      const item = rewards.find((r) => r.id === rewardId);
      if (!item) return { ok: false, message: "Reward not found." };
      if (item.stock <= 0) return { ok: false, message: "Out of stock." };
      if (rewardBalance < item.pointsCost) {
        return { ok: false, message: `Need ${item.pointsCost - rewardBalance} more points.` };
      }
      const alreadyClaimed = rewardTransactions.some(
        (t) =>
          t.userId === user.id && t.rewardId === rewardId && t.verificationStatus !== "rejected",
      );
      if (alreadyClaimed) {
        return { ok: false, message: "Already claimed (duplicate redemption prevented)." };
      }
      setRewardBalance((b) => Math.max(0, b - item.pointsCost));
      setTotalRedeemed((r) => r + item.pointsCost);
      setRewards((list) =>
        list.map((r) => (r.id === rewardId ? { ...r, stock: Math.max(0, r.stock - 1) } : r)),
      );
      setRewardTransactions((txs) => [
        {
          id: `tx-${Date.now()}`,
          userId: user.id,
          username: user.username,
          rewardId,
          rewardName: item.name,
          type: "redeem",
          points: item.pointsCost,
          date: new Date().toISOString().slice(0, 10),
          verificationStatus: "pending",
          notes: "Demo claim — awaiting admin verification.",
        },
        ...txs,
      ]);
      pushNotification({
        category: "reward",
        title: "Reward Claim Submitted",
        body: `${item.name} (${item.pointsCost} pts) is pending verification.`,
        spoilerBody: `${item.name} claim is pending verification.`,
      });
      if (isAuthenticated) {
        const idemKey = `redeem:${user.id}:${rewardId}`;
        void rewardsApi
          .redeem(rewardId, idemKey)
          .then(() => refreshUserDashboard())
          .catch(() => undefined);
      } else {
        recordDemoActivity({
          type: "reward",
          title: `Claimed ${item.name}`,
          detail: `Redeemed ${item.pointsCost} XP points`,
          xpDelta: -item.pointsCost,
        });
      }
      return { ok: true, message: `${item.name} claimed!` };
    },
    [
      isAuthenticated,
      pushNotification,
      recordDemoActivity,
      refreshUserDashboard,
      rewardBalance,
      rewardTransactions,
      rewards,
      user.id,
      user.username,
    ],
  );

  const verifyTransaction = useCallback(
    (txId: string, status: "approved" | "rejected", note?: string) => {
      setRewardTransactions((list) =>
        list.map((t) =>
          t.id === txId
            ? { ...t, verificationStatus: status, ...(note ? { notes: note } : {}) }
            : t,
        ),
      );
      appendAuditLog("REWARD_VERIFY", `tx:${txId}`, "success", note, "pending", status);
    },
    [appendAuditLog],
  );

  const addRewardItem = useCallback(
    (item: RewardItem) => {
      setRewards((list) => [item, ...list]);
      appendAuditLog("REWARD_ADD", `reward:${item.id}`, "success", item.name);
    },
    [appendAuditLog],
  );

  const markNotificationRead = useCallback(
    (id: string) => {
      setNotifications((list) => list.map((n) => (n.id === id ? { ...n, read: true } : n)));
      if (isAuthenticated) {
        void notificationsApi.markRead(id).catch(() => undefined);
      }
    },
    [isAuthenticated],
  );

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((list) => {
      if (isAuthenticated) {
        for (const n of list) {
          if (!n.read) void notificationsApi.markRead(n.id).catch(() => undefined);
        }
      }
      return list.map((n) => ({ ...n, read: true }));
    });
  }, [isAuthenticated]);

  const deleteNotification = useCallback(
    (id: string) => {
      setNotifications((list) => list.filter((n) => n.id !== id));
      if (isAuthenticated) {
        void notificationsApi.remove(id).catch(() => undefined);
      }
    },
    [isAuthenticated],
  );

  const toggleCameraActive = useCallback(
    (camId: string) => {
      setCameras((list) => list.map((c) => (c.id === camId ? { ...c, active: !c.active } : c)));
      appendAuditLog("CAMERA_TOGGLE", `camera:${camId}`, "success");
    },
    [appendAuditLog],
  );

  const updateCameraName = useCallback(
    (camId: string, name: string) => {
      setCameras((list) => list.map((c) => (c.id === camId ? { ...c, name } : c)));
      appendAuditLog("CAMERA_RENAME", `camera:${camId}`, "success", name);
    },
    [appendAuditLog],
  );

  const updateUserStatus = useCallback(
    (userId: string, status: User["status"]) => {
      setUsersList((list) => list.map((u) => (u.id === userId ? { ...u, status } : u)));
      appendAuditLog("USER_STATUS", `user:${userId}`, "success", undefined, undefined, status);
    },
    [appendAuditLog],
  );

  const logAIQuery = useCallback((record: AIMonitorRecord) => {
    setAiLogs((list) => [record, ...list]);
  }, []);

  const updateAnomalyStatus = useCallback(
    (id: string, status: AnomalyAlert["status"]) => {
      setAnomalies((list) => list.map((a) => (a.id === id ? { ...a, status } : a)));
      appendAuditLog("ANOMALY_STATUS", `anomaly:${id}`, "success", undefined, undefined, status);
    },
    [appendAuditLog],
  );

  const value = useMemo<KrikbuzzContextValue>(
    () => ({
      apiMode,
      authReady,
      backendUser,
      backendError,
      isDemoAccount: !isAuthenticated,
      demoSessionId,
      leaderboardRank,
      dashboardStats,
      quizAttempts,
      userAchievements,
      schemaNotice,
      refreshUserDashboard,
      accountCreatedAt,
      recentActivity,
      recordDemoActivity,
      loginWithBackend,
      registerWithBackend,
      completeCallbackSession,
      logoutSession,
      user,
      isAuthenticated,
      loginDemo,
      logoutDemo,
      updateProfile,
      preferences,
      updatePreferences,
      updateSpoiler,
      manualRevealedIds,
      revealMatch,
      resetReveals,
      matchState,
      demoCycleId,
      isRestartingDemo,
      innings1State,
      winProbHistory,
      demoPaused,
      setDemoPaused,
      advanceDemoStep,
      connectionStatus,
      lastUpdatedAt,
      missedDeliveries,
      catchUpOpen,
      setCatchUpOpen,
      simulateAwayAndMissBalls,
      replayMissedBalls,
      jumpToLatestBall,
      markCatchUpRead,
      lastDeliveredHighlight,
      clearHighlight,
      matches,
      addMatch,
      updateMatchStatus,
      applySimulatorDelivery,
      resetDemoMatch,
      predictions,
      submitPrediction,
      settlePrediction,
      quizzes,
      quizScores,
      addQuiz,
      recordQuizScore,
      toggleQuizStatus,
      chatMessages,
      postChatMessage,
      reactChatMessage,
      reportChatMessage,
      mutedUserIds,
      blockedUserIds,
      toggleMuteUser,
      toggleBlockUser,
      chatReports,
      resolveReport,
      polls,
      pollVotes,
      votePoll,
      addPoll,
      closePoll,
      rewards,
      rewardBalance,
      totalEarned,
      totalRedeemed,
      rewardTransactions,
      redeemReward,
      verifyTransaction,
      addRewardItem,
      notifications,
      markNotificationRead,
      markAllNotificationsRead,
      deleteNotification,
      pushNotification,
      cameras,
      toggleCameraActive,
      updateCameraName,
      usersList,
      updateUserStatus,
      aiLogs,
      logAIQuery,
      anomalies,
      updateAnomalyStatus,
      auditLogs,
      appendAuditLog,
      notificationDrawerOpen,
      setNotificationDrawerOpen,
      voiceModalOpen,
      setVoiceModalOpen,
      voiceState,
      setVoiceState,
    }),
    [
      accountCreatedAt,
      apiMode,
      authReady,
      backendUser,
      backendError,
      dashboardStats,
      demoSessionId,
      leaderboardRank,
      quizAttempts,
      userAchievements,
      schemaNotice,
      refreshUserDashboard,
      recentActivity,
      recordDemoActivity,
      loginWithBackend,
      registerWithBackend,
      completeCallbackSession,
      logoutSession,
      user,
      isAuthenticated,
      loginDemo,
      logoutDemo,
      updateProfile,
      preferences,
      updatePreferences,
      updateSpoiler,
      manualRevealedIds,
      revealMatch,
      resetReveals,
      matchState,
      demoCycleId,
      isRestartingDemo,
      innings1State,
      winProbHistory,
      demoPaused,
      advanceDemoStep,
      connectionStatus,
      lastUpdatedAt,
      missedDeliveries,
      catchUpOpen,
      simulateAwayAndMissBalls,
      replayMissedBalls,
      jumpToLatestBall,
      markCatchUpRead,
      lastDeliveredHighlight,
      clearHighlight,
      matches,
      addMatch,
      updateMatchStatus,
      applySimulatorDelivery,
      resetDemoMatch,
      predictions,
      submitPrediction,
      settlePrediction,
      quizzes,
      quizScores,
      addQuiz,
      recordQuizScore,
      toggleQuizStatus,
      chatMessages,
      postChatMessage,
      reactChatMessage,
      reportChatMessage,
      mutedUserIds,
      blockedUserIds,
      toggleMuteUser,
      toggleBlockUser,
      chatReports,
      resolveReport,
      polls,
      pollVotes,
      votePoll,
      addPoll,
      closePoll,
      rewards,
      rewardBalance,
      totalEarned,
      totalRedeemed,
      rewardTransactions,
      redeemReward,
      verifyTransaction,
      addRewardItem,
      notifications,
      markNotificationRead,
      markAllNotificationsRead,
      deleteNotification,
      pushNotification,
      cameras,
      toggleCameraActive,
      updateCameraName,
      usersList,
      updateUserStatus,
      aiLogs,
      logAIQuery,
      anomalies,
      updateAnomalyStatus,
      auditLogs,
      appendAuditLog,
      notificationDrawerOpen,
      voiceModalOpen,
      voiceState,
    ],
  );

  return <KrikbuzzContext.Provider value={value}>{children}</KrikbuzzContext.Provider>;
}

export function useKrikbuzz() {
  const ctx = useContext(KrikbuzzContext);
  if (!ctx) throw new Error("useKrikbuzz must be used inside KrikbuzzProvider");
  return ctx;
}
