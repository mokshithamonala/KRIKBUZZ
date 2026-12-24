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
  createInitialEngineStateM1,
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
  applyDeliveryToState,
  scorePrediction,
  type DeliveryInput,
} from "@/lib/cricket-engine";
import {
  authApi,
  isBackendConfigured,
  MatchWebSocketClient,
  setAccessToken,
  type AuthUser,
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

interface KrikbuzzContextValue {
  // Backend integration status & session (access tokens remain in JS memory only)
  apiMode: "backend" | "demo";
  backendUser: AuthUser | null;
  backendError: string | null;
  loginWithBackend: (email: string, password: string) => Promise<AuthUser>;
  registerWithBackend: (payload: {
    email: string;
    password: string;
    username: string;
    display_name: string;
  }) => Promise<{ verificationRequired: boolean; message?: string; user: AuthUser }>;
  logoutSession: () => Promise<void>;

  // User & demo session (fallback when VITE_API_URL is unset)
  user: User;
  isAuthenticated: boolean;
  loginDemo: (email: string, role?: Role) => void;
  logoutDemo: () => void;
  updateProfile: (patch: Partial<Pick<User, "displayName" | "username" | "bio" | "favouriteTeams" | "favouritePlayers">>) => void;

  // Preferences (persisted locally)
  preferences: UserPreferences;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  updateSpoiler: (patch: Partial<UserPreferences["spoiler"]>) => void;
  manualRevealedIds: Set<string>;
  revealMatch: (matchId: string) => void;
  resetReveals: () => void;

  // Live Match Engine & Never Miss a Ball Continuity
  matchState: EngineMatchState;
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
  resetDemoMatch: () => void;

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
  postChatMessage: (roomId: string, text: string, replyTo?: ChatMessage["replyTo"]) => { ok: boolean; reason?: string };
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
  appendAuditLog: (action: string, resource: string, result: AdminAuditLog["result"], note?: string, prev?: string, next?: string) => void;

  // Drawer state
  notificationDrawerOpen: boolean;
  setNotificationDrawerOpen: (open: boolean) => void;
}

const KrikbuzzContext = createContext<KrikbuzzContextValue | null>(null);

export function KrikbuzzProvider({ children }: { children: ReactNode }) {
  const apiMode: "backend" | "demo" = isBackendConfigured() ? "backend" : "demo";
  const [backendUser, setBackendUser] = useState<AuthUser | null>(null);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [user, setUser] = useState<User>(adminUsers[0]!);
  const [isAuthenticated, setIsAuthenticated] = useState(() => !isBackendConfigured());
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [manualRevealedIds, setManualRevealedIds] = useState<Set<string>>(new Set());

  const [matchState, setMatchState] = useState<EngineMatchState>(() => createInitialEngineStateM1());
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>("LIVE_DEMO");
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string>("Just now (Demo)");
  const [missedDeliveries, setMissedDeliveries] = useState<DeliveryEvent[]>([]);
  const [catchUpOpen, setCatchUpOpen] = useState(false);
  const [lastDeliveredHighlight, setLastDeliveredHighlight] = useState<{ kind: "wicket" | "four" | "six"; label: string } | null>(null);
  const queuedIdxRef = useRef(0);

  const [matches, setMatches] = useState<MatchInfo[]>(allMatches);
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
  const [rewardTransactions, setRewardTransactions] = useState<RewardTransaction[]>(seedRewardTransactions);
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

  // Hydrate persisted preferences safely on client
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<UserPreferences>;
        setPreferences((p) => ({
          ...p,
          ...parsed,
          spoiler: { ...p.spoiler, ...(parsed.spoiler ?? {}) },
          notificationCategories: { ...p.notificationCategories, ...(parsed.notificationCategories ?? {}) },
        }));
      }
    } catch {
      // ignore corrupted storage
    }
    sharedLiveClient.seedKnownSequence(
      "m1",
      110,
      matchState.events.map((e) => e.eventId),
    );
    const unsub = sharedLiveClient.subscribe(
      "m1",
      () => {
        setLastUpdatedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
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
            new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
          );
          if (evt.type === "STATUS_CHANGED" && typeof evt.payload["status"] === "string") {
            setMatchState((prev) => ({ ...prev, status: evt.payload["status"] as DetailedMatchStatus }));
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

  const appendAuditLog = useCallback(
    (action: string, resource: string, result: AdminAuditLog["result"], note?: string, prev?: string, next?: string) => {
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
    return {
      ...adminUsers[0]!,
      id: u.id,
      email: u.email,
      username: u.username,
      displayName: u.display_name,
      bio: u.bio,
      avatarInitials: u.avatar_initials,
      role: isAdmin ? "ADMIN" : "FAN",
      status: u.status === "suspended" ? "suspended" : u.status === "warned" ? "warned" : "active",
      favouriteTeams: u.favourite_teams as User["favouriteTeams"],
      favouritePlayers: u.favourite_players,
      verifiedEmail: u.verified_email,
    };
  }, []);

  const loginWithBackend = useCallback(
    async (email: string, password: string): Promise<AuthUser> => {
      setBackendError(null);
      try {
        const session = await authApi.login({ email, password });
        setBackendUser(session.user);
        setUser(mapBackendUser(session.user));
        setRewardBalance(session.user.points_balance);
        setIsAuthenticated(true);
        return session.user;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Sign-in failed";
        setBackendError(message);
        throw err;
      }
    },
    [mapBackendUser],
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
          setBackendUser(res.user);
          setUser(mapBackendUser(res.user));
          setIsAuthenticated(true);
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
    [mapBackendUser],
  );

  const logoutSession = useCallback(async () => {
    if (isBackendConfigured()) {
      await authApi.logout();
    }
    setAccessToken(null);
    setBackendUser(null);
    setIsAuthenticated(false);
  }, []);

  const loginDemo = useCallback((email: string, role?: Role) => {
    const found = adminUsers.find((u) => u.email.toLowerCase() === email.toLowerCase());
    setUser(found ?? { ...adminUsers[0]!, email, role: role ?? "FAN" });
    setIsAuthenticated(true);
  }, []);

  const logoutDemo = useCallback(() => {
    setAccessToken(null);
    setBackendUser(null);
    setIsAuthenticated(false);
  }, []);

  const updateProfile = useCallback(
    (patch: Partial<Pick<User, "displayName" | "username" | "bio" | "favouriteTeams" | "favouritePlayers">>) => {
      setUser((u) => ({ ...u, ...patch }));
    },
    [],
  );

  const triggerHighlight = useCallback((event: DeliveryEvent) => {
    if (event.isWicket) {
      setLastDeliveredHighlight({ kind: "wicket", label: `WICKET! ${event.batter} out (${event.overLabel})` });
    } else if (event.runsOffBat === 6) {
      setLastDeliveredHighlight({ kind: "six", label: `SIX! ${event.batter} (${event.overLabel})` });
    } else if (event.runsOffBat === 4) {
      setLastDeliveredHighlight({ kind: "four", label: `FOUR! ${event.batter} (${event.overLabel})` });
    }
  }, []);

  const clearHighlight = useCallback(() => setLastDeliveredHighlight(null), []);

  const applySimulatorDelivery = useCallback(
    (input: DeliveryInput): DeliveryEvent => {
      let emitted!: DeliveryEvent;
      setMatchState((prev) => {
        const result = applyDeliveryToState(prev, input);
        emitted = result.event;
        sharedLiveClient.ingestSingleEvent(result.event);
        return result.state;
      });
      setLastUpdatedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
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
        appendAuditLog("SIMULATOR_DELIVERY", `match:${emitted.matchId}:seq:${emitted.sequence}`, "success", emitted.outcome);
      }
      return emitted;
    },
    [appendAuditLog, pushNotification, triggerHighlight],
  );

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
    setLastUpdatedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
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

  const resetDemoMatch = useCallback(() => {
    const fresh = createInitialEngineStateM1();
    setMatchState(fresh);
    queuedIdxRef.current = 0;
    setMissedDeliveries([]);
    sharedLiveClient.seedKnownSequence("m1", fresh.sequence, fresh.events.map((e) => e.eventId));
    appendAuditLog("SIMULATOR_RESET", "match:m1", "success", "Reset demo fixture to 18.2 overs");
  }, [appendAuditLog]);

  const addMatch = useCallback((m: MatchInfo) => {
    setMatches((list) => [m, ...list]);
    appendAuditLog("MATCH_CREATE", `match:${m.id}`, "success", m.series);
  }, [appendAuditLog]);

  const updateMatchStatus = useCallback((matchId: string, status: DetailedMatchStatus, note?: string) => {
    setMatches((list) =>
      list.map((m) => (m.id === matchId ? { ...m, status, ...(note ? { statusNote: note } : {}) } : m)),
    );
    if (matchId === "m1") {
      setMatchState((s) => ({ ...s, status }));
    }
    appendAuditLog("MATCH_STATUS_UPDATE", `match:${matchId}`, "success", note, undefined, status);
  }, [appendAuditLog]);

  const submitPrediction = useCallback(
    (over: number, bucket: PredictionBucket) => {
      const existing = predictions.find((p) => p.matchId === "m1" && p.over === over);
      if (existing) {
        return { ok: false, message: `Prediction already locked for over ${over}.` };
      }
      const next: PredictionRecord = {
        id: `pred-${over}-${Date.now()}`,
        matchId: "m1",
        matchLabel: "CPC vs HBH",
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
        body: `Picked ${bucket} runs. Will settle when over completes (demo rule engine).`,
        spoilerBody: `Prediction locked for over ${over}.`,
        matchId: "m1",
      });
      return { ok: true, message: `Locked ${bucket} runs for over ${over}.` };
    },
    [predictions, pushNotification],
  );

  const settlePrediction = useCallback((over: number, actualRuns: number) => {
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
  }, [user.id, user.username]);

  const addQuiz = useCallback((quiz: Quiz) => {
    setQuizzes((list) => [quiz, ...list]);
    appendAuditLog("QUIZ_CREATE", `quiz:${quiz.id}`, "success", quiz.title);
  }, [appendAuditLog]);

  const recordQuizScore = useCallback((quizId: string, earned: number) => {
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
  }, [user.id, user.username]);

  const toggleQuizStatus = useCallback((quizId: string, status: Quiz["status"]) => {
    setQuizzes((list) => list.map((q) => (q.id === quizId ? { ...q, status } : q)));
    appendAuditLog("QUIZ_STATUS", `quiz:${quizId}`, "success", undefined, undefined, status);
  }, [appendAuditLog]);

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
        ...(flagged ? { flagReason: "Keyword review queued" } : duplicate ? { flagReason: "Repeated message detected" } : {}),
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

  const reportChatMessage = useCallback((msgId: string, reason: string) => {
    const found = chatMessages.find((m) => m.id === msgId);
    if (!found) return;
    setChatMessages((list) => list.map((m) => (m.id === msgId ? { ...m, reportedCount: m.reportedCount + 1 } : m)));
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
  }, [chatMessages, user.username]);

  const toggleMuteUser = useCallback((userId: string) => {
    setMutedUserIds((list) => (list.includes(userId) ? list.filter((i) => i !== userId) : [...list, userId]));
  }, []);

  const toggleBlockUser = useCallback((userId: string) => {
    setBlockedUserIds((list) => (list.includes(userId) ? list.filter((i) => i !== userId) : [...list, userId]));
  }, []);

  const resolveReport = useCallback((reportId: string, status: ChatReport["status"], note?: string) => {
    setChatReports((list) => list.map((r) => (r.id === reportId ? { ...r, status } : r)));
    appendAuditLog("CHAT_MODERATION", `report:${reportId}`, "success", note, "pending", status);
  }, [appendAuditLog]);

  const votePoll = useCallback((pollId: string, optionId: string) => {
    if (pollVotes[pollId]) return false;
    setPollVotes((v) => ({ ...v, [pollId]: optionId }));
    setPolls((list) =>
      list.map((p) =>
        p.id === pollId
          ? { ...p, options: p.options.map((o) => (o.id === optionId ? { ...o, votes: o.votes + 1 } : o)) }
          : p,
      ),
    );
    return true;
  }, [pollVotes]);

  const addPoll = useCallback((question: string, options: string[]) => {
    const cleanOptions = options.map((o) => o.trim()).filter(Boolean);
    if (!question.trim() || cleanOptions.length < 2) return;
    setPolls((list) => [
      {
        id: `poll-${Date.now()}`,
        matchId: "m1",
        question: question.trim(),
        status: "open",
        closesInLabel: "Closes at end of over",
        options: cleanOptions.map((label, i) => ({ id: `opt-${Date.now()}-${i}`, label, votes: 0 })),
      },
      ...list,
    ]);
    appendAuditLog("POLL_CREATE", "polls", "success", question.trim());
  }, [appendAuditLog]);

  const closePoll = useCallback((pollId: string) => {
    setPolls((list) => list.map((p) => (p.id === pollId ? { ...p, status: "closed", closesInLabel: "Closed" } : p)));
    appendAuditLog("POLL_CLOSE", `poll:${pollId}`, "success");
  }, [appendAuditLog]);

  const redeemReward = useCallback(
    (rewardId: string) => {
      const item = rewards.find((r) => r.id === rewardId);
      if (!item) return { ok: false, message: "Reward not found." };
      if (item.stock <= 0) return { ok: false, message: "Out of stock." };
      if (rewardBalance < item.pointsCost) {
        return { ok: false, message: `Need ${item.pointsCost - rewardBalance} more points.` };
      }
      const alreadyClaimed = rewardTransactions.some(
        (t) => t.userId === user.id && t.rewardId === rewardId && t.verificationStatus !== "rejected",
      );
      if (alreadyClaimed) {
        return { ok: false, message: "Already claimed (duplicate redemption prevented)." };
      }
      setRewardBalance((b) => Math.max(0, b - item.pointsCost));
      setTotalRedeemed((r) => r + item.pointsCost);
      setRewards((list) => list.map((r) => (r.id === rewardId ? { ...r, stock: Math.max(0, r.stock - 1) } : r)));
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
        body: `${item.name} (${item.pointsCost} pts) is pending admin verification.`,
        spoilerBody: `${item.name} claim is pending verification.`,
      });
      return { ok: true, message: `${item.name} claimed! Pending verification.` };
    },
    [pushNotification, rewardBalance, rewardTransactions, rewards, user.id, user.username],
  );

  const verifyTransaction = useCallback((txId: string, status: "approved" | "rejected", note?: string) => {
    setRewardTransactions((list) =>
      list.map((t) => (t.id === txId ? { ...t, verificationStatus: status, ...(note ? { notes: note } : {}) } : t)),
    );
    appendAuditLog("REWARD_VERIFY", `tx:${txId}`, "success", note, "pending", status);
  }, [appendAuditLog]);

  const addRewardItem = useCallback((item: RewardItem) => {
    setRewards((list) => [item, ...list]);
    appendAuditLog("REWARD_ADD", `reward:${item.id}`, "success", item.name);
  }, [appendAuditLog]);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((list) => list.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((list) => list.map((n) => ({ ...n, read: true })));
  }, []);

  const deleteNotification = useCallback((id: string) => {
    setNotifications((list) => list.filter((n) => n.id !== id));
  }, []);

  const toggleCameraActive = useCallback((camId: string) => {
    setCameras((list) => list.map((c) => (c.id === camId ? { ...c, active: !c.active } : c)));
    appendAuditLog("CAMERA_TOGGLE", `camera:${camId}`, "success");
  }, [appendAuditLog]);

  const updateCameraName = useCallback((camId: string, name: string) => {
    setCameras((list) => list.map((c) => (c.id === camId ? { ...c, name } : c)));
    appendAuditLog("CAMERA_RENAME", `camera:${camId}`, "success", name);
  }, [appendAuditLog]);

  const updateUserStatus = useCallback((userId: string, status: User["status"]) => {
    setUsersList((list) => list.map((u) => (u.id === userId ? { ...u, status } : u)));
    appendAuditLog("USER_STATUS", `user:${userId}`, "success", undefined, undefined, status);
  }, [appendAuditLog]);

  const logAIQuery = useCallback((record: AIMonitorRecord) => {
    setAiLogs((list) => [record, ...list]);
  }, []);

  const updateAnomalyStatus = useCallback((id: string, status: AnomalyAlert["status"]) => {
    setAnomalies((list) => list.map((a) => (a.id === id ? { ...a, status } : a)));
    appendAuditLog("ANOMALY_STATUS", `anomaly:${id}`, "success", undefined, undefined, status);
  }, [appendAuditLog]);

  const value = useMemo<KrikbuzzContextValue>(
    () => ({
      apiMode,
      backendUser,
      backendError,
      loginWithBackend,
      registerWithBackend,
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
    }),
    [
      apiMode,
      backendUser,
      backendError,
      loginWithBackend,
      registerWithBackend,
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
    ],
  );

  return <KrikbuzzContext.Provider value={value}>{children}</KrikbuzzContext.Provider>;
}

export function useKrikbuzz() {
  const ctx = useContext(KrikbuzzContext);
  if (!ctx) throw new Error("useKrikbuzz must be used inside KrikbuzzProvider");
  return ctx;
}
