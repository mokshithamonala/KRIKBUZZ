// Typed frontend service interfaces prepared for FastAPI + PostgreSQL + Redis + WebSocket + Gemini backend.
// Currently wired to clearly labelled development fixture implementations.

import {
  adminUsers,
  allMatches,
  cameraSources,
  leaderboardData,
  playersCatalog,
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
  calculateEconomy,
  calculateRequiredRunRate,
  calculateRunRate,
  formatOvers,
  getRemainingInfo,
  scorePrediction,
} from "@/lib/cricket-engine";
import { teams } from "@/lib/demo-data";
import type {
  AdminAuditLog,
  AIRequest,
  AIResponse,
  AnomalyAlert,
  CameraSource,
  ChatMessage,
  ChatReport,
  EngineMatchState,
  LeaderboardEntry,
  MatchInfo,
  NotificationItem,
  PlayerProfile,
  Poll,
  PredictionBucket,
  PredictionRecord,
  Quiz,
  RewardItem,
  RewardTransaction,
  User,
} from "@/types/cricket";

export interface AuthService {
  getCurrentUser(): Promise<User | null>;
  login(email: string): Promise<{ user: User; mode: "demo" }>;
  logout(): Promise<void>;
}

export interface MatchService {
  listMatches(): Promise<MatchInfo[]>;
  getMatchById(id: string): Promise<MatchInfo | undefined>;
  listPlayers(): Promise<PlayerProfile[]>;
}

export interface PredictionService {
  getHistory(): Promise<PredictionRecord[]>;
  evaluateBucket(bucket: PredictionBucket, actualRuns: number): ReturnType<typeof scorePrediction>;
}

export interface LeaderboardService {
  getEntries(scope?: LeaderboardEntry["scope"]): Promise<LeaderboardEntry[]>;
}

export interface ChatService {
  getMessages(roomId: string): Promise<ChatMessage[]>;
  getReports(): Promise<ChatReport[]>;
}

export interface PollService {
  listPolls(): Promise<Poll[]>;
}

export interface QuizService {
  listQuizzes(): Promise<Quiz[]>;
}

export interface RewardService {
  listRewards(): Promise<RewardItem[]>;
  getTransactions(): Promise<RewardTransaction[]>;
}

export interface NotificationService {
  listNotifications(): Promise<NotificationItem[]>;
}

export interface AIService {
  ask(request: AIRequest, state: EngineMatchState): Promise<AIResponse>;
}

export interface AdminService {
  listUsers(): Promise<User[]>;
  listCameras(): Promise<CameraSource[]>;
  listAIMonitor(): Promise<typeof seedAIMonitorRecords>;
  listAnomalies(): Promise<AnomalyAlert[]>;
  listAuditLogs(): Promise<AdminAuditLog[]>;
}

// ---- API Contract Registry (future FastAPI integration points) ----
export const API_CONTRACTS = {
  auth: {
    register: "POST /auth/register",
    login: "POST /auth/login",
    refresh: "POST /auth/refresh",
    logout: "POST /auth/logout",
    me: "GET /auth/me",
  },
  matches: {
    list: "GET /matches",
    detail: "GET /matches/{match_id}",
    scorecard: "GET /matches/{match_id}/scorecard",
    events: "GET /matches/{match_id}/events",
    summary: "GET /matches/{match_id}/summary",
    ws: "WS /ws/matches/{match_id}",
  },
  predictions: {
    submit: "POST /matches/{match_id}/predictions",
    mine: "GET /matches/{match_id}/predictions/me",
    leaderboard: "GET /leaderboard",
  },
  chat: {
    list: "GET /matches/{match_id}/chat",
    post: "POST /matches/{match_id}/chat",
    report: "POST /chat/{message_id}/report",
  },
  ai: {
    ask: "POST /ai/ask",
    explain: "POST /ai/explain",
    summarize: "POST /ai/summarize",
  },
  rewards: {
    list: "GET /rewards",
    wallet: "GET /rewards/wallet",
    redeem: "POST /rewards/redeem",
  },
  quizzes: {
    list: "GET /quizzes",
    join: "POST /quizzes/{quiz_id}/join",
    answer: "POST /quizzes/{quiz_id}/answers",
  },
  admin: {
    overview: "GET /admin/overview",
    matches: "POST /admin/matches",
    simulator: "POST /admin/simulator/events",
    auditLogs: "GET /admin/audit-logs",
  },
} as const;

// ---- Grounded Demo AI Responder (never invents scorecard numbers!) ----
export const demoAIService: AIService = {
  async ask(req: AIRequest, state: EngineMatchState): Promise<AIResponse> {
    const q = req.question.toLowerCase();
    const battersList = Object.values(state.batters);
    const bowlersList = Object.values(state.bowlers);
    const topBatter = [...battersList].sort((a, b) => b.runs - a.runs)[0];
    const bestSrBatter = [...battersList]
      .filter((b) => b.balls >= 5)
      .sort((a, b) => b.strikeRate - a.strikeRate)[0];
    const mostEconBowler = [...bowlersList]
      .filter((b) => b.legalBalls >= 6)
      .sort((a, b) => a.economy - b.economy)[0];
    const activePartnership = state.partnerships.find((p) => p.active);
    const lastWicket = state.fallOfWickets[state.fallOfWickets.length - 1];
    const latestEvent = state.events[0];
    const rem = getRemainingInfo(state.target, state.totalRuns, state.legalBalls, state.maxOvers);
    const crr = calculateRunRate(state.totalRuns, state.legalBalls);
    const rrr = calculateRequiredRunRate(
      state.target,
      state.totalRuns,
      state.legalBalls,
      state.maxOvers,
    );
    const batName = teams[state.battingTeam].name;
    const bowlName = teams[state.bowlingTeam].name;
    const overs = formatOvers(state.legalBalls);

    let answer = "";
    const verifiedFacts: string[] = [
      `${batName}: ${state.totalRuns}/${state.wickets} (${overs} overs)`,
      `Current run rate: ${crr.toFixed(2)}${rrr !== null ? ` · Required rate: ${rrr.toFixed(2)}` : ""}`,
    ];
    let tacticalInterpretation =
      "Interpretation based on the active demo match state. Verify against live feed once connected.";
    let grounded = true;

    if (req.actionType === "explain-field" || q.includes("field") || q.includes("leg side")) {
      answer =
        req.level === "beginner"
          ? "Captains place extra fielders on the leg side to stop big hits toward the shorter boundary and encourage batters to hit toward the longer side."
          : req.level === "expert"
            ? `With ${rem ? `${rem.runsNeeded} needed from ${rem.ballsRemaining}` : "pressure building"}, packing the leg-side boundary cuts off pull and flick zones while bowling wide-off slower deliveries.`
            : "Extra leg-side boundary riders protect the shorter 62 m side and reduce risk of conceding sixes in the death overs.";
      tacticalInterpretation =
        "Field placements shown here are illustrative tactical context; live Hawkeye/fielding coordinates require an external tracking feed.";
    } else if (
      q.includes("highest scorer") ||
      q.includes("top scorer") ||
      q.includes("most runs")
    ) {
      answer = topBatter
        ? `${topBatter.name} is the highest scorer with ${topBatter.runs} runs off ${topBatter.balls} balls (SR ${topBatter.strikeRate.toFixed(1)}, ${topBatter.fours} fours, ${topBatter.sixes} sixes).`
        : "No batting records are available yet.";
      if (topBatter) verifiedFacts.push(`${topBatter.name}: ${topBatter.runs}(${topBatter.balls})`);
    } else if (
      q.includes("need") ||
      q.includes("required") ||
      q.includes("win") ||
      q.includes("target")
    ) {
      answer = rem
        ? `${batName} need ${rem.runsNeeded} more run(s) from ${rem.ballsRemaining} legal ball(s) to reach the target of ${state.target}. Required run rate is ${(rrr ?? 0).toFixed(2)}.`
        : `No chase target is set yet in innings ${state.innings}.`;
      if (rem) verifiedFacts.push(`Need ${rem.runsNeeded} off ${rem.ballsRemaining} balls`);
    } else if (q.includes("econom") || q.includes("best bowler")) {
      answer = mostEconBowler
        ? `${mostEconBowler.name} is currently the most economical bowler (min 1 over): ${mostEconBowler.overs}-${mostEconBowler.maidens}-${mostEconBowler.runs}-${mostEconBowler.wickets}, economy ${calculateEconomy(mostEconBowler.runs, mostEconBowler.legalBalls).toFixed(2)}.`
        : "No bowler has completed an over yet.";
      if (mostEconBowler)
        verifiedFacts.push(`${mostEconBowler.name} econ: ${mostEconBowler.economy.toFixed(2)}`);
    } else if (q.includes("strike rate")) {
      answer = bestSrBatter
        ? `${bestSrBatter.name} leads in strike rate (min 5 balls) at ${bestSrBatter.strikeRate.toFixed(2)} (${bestSrBatter.runs} off ${bestSrBatter.balls}).`
        : "Not enough deliveries faced for a strike-rate comparison.";
    } else if (q.includes("partnership") || req.actionType === "explain-partnership") {
      answer = activePartnership
        ? `The current partnership between ${activePartnership.batter1} and ${activePartnership.batter2} is ${activePartnership.runs} runs off ${activePartnership.balls} balls (RR ${activePartnership.runRate.toFixed(2)}).`
        : "No active partnership data is available.";
      if (activePartnership)
        verifiedFacts.push(`Partnership: ${activePartnership.runs}(${activePartnership.balls})`);
    } else if (q.includes("last wicket") || q.includes("wicket fall")) {
      answer = lastWicket
        ? `Wicket #${lastWicket.wicketNumber} fell at ${lastWicket.score} (${lastWicket.overLabel} overs): ${lastWicket.batter} — ${lastWicket.dismissal}.`
        : "No wickets have fallen yet in this innings.";
    } else if (
      q.includes("last over") ||
      q.includes("this over") ||
      req.actionType === "explain-over" ||
      req.actionType === "explain-ball"
    ) {
      answer = latestEvent
        ? `Latest recorded delivery is ${latestEvent.overLabel}: ${latestEvent.commentary}${latestEvent.tacticalNote ? ` Tactical note: ${latestEvent.tacticalNote}` : ""}`
        : "No recent ball events are recorded.";
      if (latestEvent)
        verifiedFacts.push(
          `Seq #${latestEvent.sequence} · ${latestEvent.overLabel} (${latestEvent.outcome})`,
        );
    } else if (q.includes("compare") || q.includes("both teams")) {
      answer = `${batName} are ${state.totalRuns}/${state.wickets} (${overs} ov, CRR ${crr.toFixed(2)}) chasing ${bowlName}'s total of ${state.target ? state.target - 1 : "N/A"}.`;
    } else if (
      q.includes("speed of") ||
      q.includes("weather tomorrow") ||
      q.includes("umpire salary")
    ) {
      answer =
        "I don't have verified data for that question in the current match context, so I won't guess or invent a figure.";
      tacticalInterpretation = "Missing context flagged honestly instead of hallucinating.";
      grounded = true;
    } else {
      answer = `${batName} are ${state.totalRuns}/${state.wickets} after ${overs} overs against ${bowlName}.${rem ? ` They need ${rem.runsNeeded} runs from ${rem.ballsRemaining} balls (RRR ${(rrr ?? 0).toFixed(2)}).` : ""} ${topBatter ? `${topBatter.name} leads with ${topBatter.runs}(${topBatter.balls}).` : ""}`;
    }

    if (req.language !== "en") {
      answer = `[${req.language.toUpperCase()} preview] ${answer}`;
    }

    return {
      id: `ai-${Date.now()}`,
      answer,
      verifiedFacts,
      tacticalInterpretation,
      followUps: [
        "Who is the highest scorer?",
        "Who is the most economical bowler?",
        "What is the current partnership?",
        "Why has the captain placed three fielders on the leg side?",
      ],
      grounded,
      sourceLabel: "Demo grounded engine (no LLM API connected)",
      latencyMs: 320,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };
  },
};

export const demoServices = {
  auth: {
    async getCurrentUser() {
      return adminUsers[0] ?? null;
    },
    async login(email: string) {
      const match = adminUsers.find((u) => u.email.toLowerCase() === email.toLowerCase());
      return { user: match ?? adminUsers[0]!, mode: "demo" as const };
    },
    async logout() {
      return undefined;
    },
  } satisfies AuthService,

  matches: {
    async listMatches() {
      return allMatches;
    },
    async getMatchById(id: string) {
      return allMatches.find((m) => m.id === id);
    },
    async listPlayers() {
      return playersCatalog;
    },
  } satisfies MatchService,

  predictions: {
    async getHistory() {
      return seedPredictions;
    },
    evaluateBucket: scorePrediction,
  } satisfies PredictionService,

  leaderboard: {
    async getEntries(scope) {
      if (!scope || scope === "global" || scope === "all-time") return leaderboardData;
      return leaderboardData.filter((l) => l.scope === scope || l.isCurrentUser);
    },
  } satisfies LeaderboardService,

  chat: {
    async getMessages(roomId: string) {
      return seedChatMessages.filter((m) => m.roomId === roomId);
    },
    async getReports() {
      return seedChatReports;
    },
  } satisfies ChatService,

  polls: {
    async listPolls() {
      return seedPolls;
    },
  } satisfies PollService,

  quizzes: {
    async listQuizzes() {
      return quizCatalog;
    },
  } satisfies QuizService,

  rewards: {
    async listRewards() {
      return rewardsCatalog;
    },
    async getTransactions() {
      return seedRewardTransactions;
    },
  } satisfies RewardService,

  notifications: {
    async listNotifications() {
      return seedNotifications;
    },
  } satisfies NotificationService,

  ai: demoAIService,

  admin: {
    async listUsers() {
      return adminUsers;
    },
    async listCameras() {
      return cameraSources;
    },
    async listAIMonitor() {
      return seedAIMonitorRecords;
    },
    async listAnomalies() {
      return seedAnomalies;
    },
    async listAuditLogs() {
      return seedAuditLogs;
    },
  } satisfies AdminService,
};
