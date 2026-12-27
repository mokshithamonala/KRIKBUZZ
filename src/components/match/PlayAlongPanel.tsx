import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  AlertCircle,
  BarChart2,
  CheckCircle2,
  Flame,
  Gauge,
  HelpCircle,
  MessageSquare,
  Send,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Vote,
  XCircle,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import {
  hackathonApi,
  type MatchPollItem,
  type MatchPulseResponse,
  type ReactionKey,
} from "@/lib/api/hackathon";
import { buildDynamicQuizQuestions, type DynamicQuizQuestion } from "@/lib/dynamic-quiz";
import type { RealMatchDisplayMeta } from "@/lib/real-match-adapter";
import { cn } from "@/lib/utils";
import type { EngineMatchState, PredictionBucket } from "@/types/cricket";

type RailTab = "predict" | "quiz" | "pulse" | "chat";

const TABS: { id: RailTab; label: string; icon: typeof Target }[] = [
  { id: "predict", label: "Predict", icon: Target },
  { id: "quiz", label: "Quiz", icon: HelpCircle },
  { id: "pulse", label: "Pulse", icon: BarChart2 },
  { id: "chat", label: "Chat", icon: MessageSquare },
];

const BUCKETS: { value: PredictionBucket; label: string; hint: string }[] = [
  { value: "0-5", label: "0–5", hint: "Tight over" },
  { value: "6-10", label: "6–10", hint: "Steady" },
  { value: "11+", label: "11+", hint: "Big over" },
];

const PULSE_REACTIONS: ReadonlyArray<{
  key: ReactionKey;
  label: string;
  icon: typeof Zap;
  activeClass: string;
  idleClass: string;
}> = [
  {
    key: "six",
    label: "SIX!",
    icon: Zap,
    activeClass: "border-[#173D32] bg-[#173D32] text-[#F5D67B]",
    idleClass: "border-[#E1E7E3] bg-[#F4F7F5] text-[#173D32] hover:border-[#173D32]/50",
  },
  {
    key: "four",
    label: "FOUR!",
    icon: Sparkles,
    activeClass: "border-[#087F5B] bg-[#087F5B] text-white",
    idleClass: "border-[#E1E7E3] bg-[#F4F7F5] text-[#087F5B] hover:border-[#087F5B]/50",
  },
  {
    key: "wicket",
    label: "WICKET!",
    icon: Flame,
    activeClass: "border-[#C83C49] bg-[#C83C49] text-white",
    idleClass: "border-[#E1E7E3] bg-[#F4F7F5] text-[#C83C49] hover:border-[#C83C49]/50",
  },
  {
    key: "amazing",
    label: "AMAZING!",
    icon: Trophy,
    activeClass: "border-[#A57E12] bg-[#D4A72C]/20 text-[#7A5B0B]",
    idleClass: "border-[#E1E7E3] bg-[#F4F7F5] text-[#7A5B0B] hover:border-[#D4A72C]/60",
  },
  {
    key: "pressure",
    label: "PRESSURE!",
    icon: Gauge,
    activeClass: "border-[#173D32] bg-[#173D32]/12 text-[#173D32]",
    idleClass: "border-[#E1E7E3] bg-[#F4F7F5] text-[#18231F] hover:border-[#173D32]/40",
  },
  {
    key: "comeback",
    label: "COMEBACK!",
    icon: TrendingUp,
    activeClass: "border-[#087F5B] bg-[#087F5B]/15 text-[#087F5B]",
    idleClass: "border-[#E1E7E3] bg-[#F4F7F5] text-[#087F5B] hover:border-[#087F5B]/40",
  },
];

function computeCricketMomentum(state: EngineMatchState): {
  score: number;
  label: string;
  detail: string;
} {
  if (!state.events || state.events.length === 0) {
    return {
      score: 50,
      label: "Balanced",
      detail: "Updates deterministically from released match deliveries.",
    };
  }
  const recent = state.events.slice(0, 12);
  let runs = 0;
  let boundaries = 0;
  let wickets = 0;
  let dots = 0;
  for (const e of recent) {
    runs += e.runsOffBat + e.extras;
    if (e.runsOffBat === 4 || e.runsOffBat === 6) boundaries += 1;
    if (e.isWicket) wickets += 1;
    if (e.outcome === "dot") dots += 1;
  }
  const score = Math.max(
    5,
    Math.min(98, Math.round(50 + (runs - 12) * 2.1 + boundaries * 5 - wickets * 16 - dots * 1.5)),
  );
  const label = score >= 70 ? "Batting surge" : score <= 35 ? "Bowling pressure" : "Balanced";
  return {
    score,
    label,
    detail: `Last ${recent.length} balls: ${runs}r, ${boundaries} bnd, ${wickets}w.`,
  };
}

export function PlayAlongPanel({
  matchId,
  realDisplay,
  realMatchState,
  realInnings1State,
}: {
  matchId: string;
  realDisplay?: RealMatchDisplayMeta;
  realMatchState?: EngineMatchState | null;
  realInnings1State?: EngineMatchState | null;
}) {
  const reduce = useReducedMotion();
  const {
    matchState: contextMatchState,
    innings1State: contextInnings1State,
    predictions,
    submitPrediction,
    chatMessages,
    postChatMessage,
    connectionStatus,
    isAuthenticated,
    recordQuizScore,
    demoCycleId,
  } = useKrikbuzz();

  const matchState = realDisplay && realMatchState ? realMatchState : contextMatchState;
  const innings1State = realDisplay ? (realInnings1State ?? null) : contextInnings1State;
  const providerLabel = realDisplay
    ? realDisplay.provider === "sportmonks"
      ? "Sportmonks"
      : "SportScore"
    : "";
  const predictUnavailableReason = realDisplay
    ? realDisplay.resultText
      ? "Match completed — over predictions are closed."
      : !realDisplay.hasBallByBall
        ? `Live over-run picks are paused because ${providerLabel} has not published ball-by-ball timing for this match.`
        : `Over-run picks for REAL_LIVE matches are paused while ${providerLabel} delivery lock timing is verified.`
    : null;
  const quizUnavailableReason =
    realDisplay && !realDisplay.hasScorecard && !realDisplay.hasBallByBall && !realDisplay.hasScores
      ? "Quiz questions are generated strictly from verified scores, scorecards, or deliveries. No match data is available yet."
      : null;

  const [tab, setTab] = useState<RailTab>("predict");
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket | null>(null);
  const [predFeedback, setPredFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Dynamic match-event quiz state (stable question lock while answering)
  const [lockedQuestion, setLockedQuestion] = useState<DynamicQuizQuestion | null>(null);
  const [answeredIds, setAnsweredIds] = useState<Record<string, number>>({});
  const [quizXpEarned, setQuizXpEarned] = useState(0);
  const [eduAnswered, setEduAnswered] = useState<Record<string, number>>({});

  // Pulse: server-backed polls & reactions
  const [polls, setPolls] = useState<MatchPollItem[]>([]);
  const [pollFeedback, setPollFeedback] = useState<string | null>(null);
  const [votingPollId, setVotingPollId] = useState<string | null>(null);
  const [pulse, setPulse] = useState<MatchPulseResponse | null>(null);
  const [sendingReaction, setSendingReaction] = useState<ReactionKey | null>(null);
  const [reactionBurst, setReactionBurst] = useState<string | null>(null);
  const [reactionError, setReactionError] = useState<string | null>(null);

  // Chat state
  const [chatText, setChatText] = useState("");
  const [chatFeedback, setChatFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const scopedCycleId = realDisplay ? null : demoCycleId;
  const cycleKey = realDisplay
    ? `${matchId}-i${matchState.innings}`
    : `${matchId}-${demoCycleId}-i${matchState.innings}`;
  const isCompleted = matchState.status === "COMPLETED";
  const nextOver = Math.floor(matchState.legalBalls / 6) + 2;
  const currentPrediction = predictions.find(
    (p) => (p.matchId === matchId || (!realDisplay && p.matchId === "m1")) && p.over === nextOver,
  );
  const userMatchPredictions = useMemo(
    () =>
      predictions
        .filter((p) => p.matchId === matchId || (!realDisplay && p.matchId === "m1"))
        .slice(0, 6),
    [predictions, matchId, realDisplay],
  );
  const scopedChatMessages = useMemo(
    () =>
      chatMessages.filter((m) =>
        realDisplay
          ? m.roomId === matchId
          : m.roomId === matchId ||
            m.roomId === "demo" ||
            m.roomId === "m1" ||
            m.roomId === "global",
      ),
    [chatMessages, matchId, realDisplay],
  );

  // Reset per-match / per-cycle transient UI state (preserving earned XP/history)
  useEffect(() => {
    setLockedQuestion(null);
    setAnsweredIds({});
    setEduAnswered({});
    setSelectedBucket(null);
    setPredFeedback(null);
    setPolls([]);
    setPulse(null);
    setPollFeedback(null);
    setReactionError(null);
    setReactionBurst(null);
    setChatFeedback(null);
  }, [matchId, scopedCycleId]);

  // Dynamic live quiz generation from strictly verified real data or released demo events
  const realQuizMeta = useMemo(
    () =>
      realDisplay
        ? {
            battingTeamName: realDisplay.battingName,
            bowlingTeamName: realDisplay.bowlingName,
            homeName: realDisplay.homeName,
            awayName: realDisplay.awayName,
            statusText: realDisplay.statusText,
            resultText: realDisplay.resultText,
            winner: realDisplay.winner,
            currentRunRate: realDisplay.currentRunRate,
            hasPerBallPlayers: realDisplay.hasPerBallPlayers,
          }
        : undefined,
    [realDisplay],
  );

  const generatedQuestions = useMemo(
    () =>
      quizUnavailableReason
        ? []
        : buildDynamicQuizQuestions(matchState, innings1State, cycleKey, realQuizMeta),
    [matchState, innings1State, cycleKey, quizUnavailableReason, realQuizMeta],
  );

  useEffect(() => {
    // Keep currently displayed question stable until user answers it
    if (lockedQuestion && answeredIds[lockedQuestion.id] === undefined) return;
    const nextUnanswered = generatedQuestions.find((q) => answeredIds[q.id] === undefined);
    if (nextUnanswered && (!lockedQuestion || lockedQuestion.id !== nextUnanswered.id)) {
      setLockedQuestion(nextUnanswered);
    }
  }, [generatedQuestions, lockedQuestion, answeredIds]);

  const loadPulseAndPolls = useCallback(async () => {
    const [pulseRes, pollsRes] = await Promise.allSettled([
      hackathonApi.pulse(matchId, scopedCycleId),
      hackathonApi.polls(matchId, scopedCycleId),
    ]);
    if (pulseRes.status === "fulfilled") setPulse(pulseRes.value);
    if (pollsRes.status === "fulfilled" && Array.isArray(pollsRes.value)) setPolls(pollsRes.value);
  }, [matchId, scopedCycleId]);

  useEffect(() => {
    void loadPulseAndPolls();
    const timer = window.setInterval(() => {
      void loadPulseAndPolls();
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [loadPulseAndPolls]);

  function handlePredict() {
    if (!selectedBucket || isCompleted) return;
    const res = submitPrediction(nextOver, selectedBucket);
    setPredFeedback({ ok: res.ok, msg: res.message });
    if (res.ok) setSelectedBucket(null);
  }

  function handleAnswerQuiz(optionIdx: number) {
    if (!lockedQuestion || answeredIds[lockedQuestion.id] !== undefined) return;
    setAnsweredIds((prev) => ({ ...prev, [lockedQuestion.id]: optionIdx }));
    if (optionIdx === lockedQuestion.correctIndex) {
      setQuizXpEarned((x) => x + lockedQuestion.points);
      recordQuizScore(lockedQuestion.id, lockedQuestion.points);
    }
  }

  function handleNextQuiz() {
    const next = generatedQuestions.find((q) => answeredIds[q.id] === undefined);
    setLockedQuestion(next ?? null);
  }

  async function handleVote(pollId: string, optionId: string) {
    setVotingPollId(pollId);
    setPollFeedback(null);
    try {
      const updated = await hackathonApi.votePoll(
        matchId,
        pollId,
        optionId,
        scopedCycleId,
        matchState.status,
      );
      setPolls((list) => list.map((p) => (p.id === updated.id ? updated : p)));
      void loadPulseAndPolls();
    } catch (err) {
      setPollFeedback(
        err instanceof Error ? err.message : "Sign in to cast your vote in live polls.",
      );
    } finally {
      setVotingPollId(null);
    }
  }

  async function handleReaction(key: ReactionKey, label: string) {
    if (isCompleted) return;
    setSendingReaction(key);
    setReactionError(null);
    try {
      const updated = await hackathonApi.sendReaction(matchId, key, {
        cycleId: scopedCycleId,
        matchStatus: matchState.status,
      });
      setPulse(updated);
      setReactionBurst(label);
      window.setTimeout(() => setReactionBurst((cur) => (cur === label ? null : cur)), 1400);
    } catch (err) {
      setReactionError(err instanceof Error ? err.message : "Could not record reaction right now.");
    } finally {
      setSendingReaction(null);
    }
  }

  function handleSendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!chatText.trim()) return;
    const res = postChatMessage(matchId, chatText.trim());
    if (res.ok) {
      setChatText("");
      setChatFeedback(null);
    } else {
      setChatFeedback({ ok: false, msg: res.reason ?? "Message could not be posted." });
    }
  }

  const reactionCounts = useMemo<Record<ReactionKey, number>>(
    () =>
      pulse?.counts ?? {
        six: 0,
        four: 0,
        wicket: 0,
        amazing: 0,
        pressure: 0,
        comeback: 0,
      },
    [pulse?.counts],
  );
  const totalReactions = pulse?.totalReactions ?? 0;
  const momentum = useMemo(() => computeCricketMomentum(matchState), [matchState]);
  const sentiment = useMemo(() => {
    const pos =
      (reactionCounts.six ?? 0) + (reactionCounts.four ?? 0) + (reactionCounts.amazing ?? 0);
    const tense =
      (reactionCounts.wicket ?? 0) +
      (reactionCounts.pressure ?? 0) +
      (reactionCounts.comeback ?? 0);
    const sum = pos + tense;
    if (sum === 0) return { posPct: 50, tensePct: 50, hasData: false };
    const posPct = Math.round((pos / sum) * 100);
    return { posPct, tensePct: 100 - posPct, hasData: true };
  }, [reactionCounts]);

  const pickedOpt = lockedQuestion ? answeredIds[lockedQuestion.id] : undefined;
  const unansweredCount = generatedQuestions.filter((q) => answeredIds[q.id] === undefined).length;
  const openPollsCount = polls.filter((p) => p.status === "open").length;

  return (
    <aside
      aria-label="Play Along interactive panel"
      className="flex h-full flex-col overflow-hidden rounded-2xl border border-[#E1E7E3] bg-white shadow-[var(--shadow-card)]"
    >
      {/* Tab Bar: Predict | Quiz | Pulse | Chat */}
      <div
        role="tablist"
        aria-label="Interactive match panel"
        className="grid grid-cols-4 border-b border-[#E1E7E3] bg-[#F4F7F5] p-1"
      >
        {TABS.map((t) => {
          const active = tab === t.id;
          const badge =
            t.id === "quiz" && unansweredCount > 0
              ? unansweredCount
              : t.id === "pulse" && openPollsCount > 0
                ? openPollsCount
                : 0;
          return (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={cn(
                "relative flex items-center justify-center gap-1 rounded-lg py-2 text-xs font-semibold transition-colors",
                active ? "text-[#087F5B]" : "text-[#68756F] hover:text-[#18231F]",
              )}
            >
              {active ? (
                <motion.span
                  layoutId="play-along-tab"
                  transition={{ duration: reduce ? 0 : 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute inset-0 rounded-lg border border-[#E1E7E3] bg-white shadow-sm"
                />
              ) : null}
              <t.icon className={cn("relative z-10 size-3.5", active && "text-[#087F5B]")} />
              <span className="relative z-10">{t.label}</span>
              {badge > 0 && !active ? (
                <span
                  aria-label={`${badge} active`}
                  className="relative z-10 inline-flex size-4 items-center justify-center rounded-full bg-[#087F5B] text-[9px] font-bold text-white"
                >
                  {badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="max-h-[42rem] flex-1 overflow-y-auto p-4">
        <AnimatePresence mode="wait">
          {/* 1. PREDICT TAB */}
          {tab === "predict" ? (
            <motion.div
              key="predict"
              initial={reduce ? { opacity: 1 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: reduce ? 0 : 0.16 }}
              className="space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#18231F]">
                    {predictUnavailableReason
                      ? realDisplay?.resultText
                        ? "Match Recap · Edu Mode"
                        : "Play Along · Edu Mode"
                      : `Inn ${matchState.innings} · Over ${nextOver} runs`}
                  </p>
                  <p className="text-[11px] text-[#68756F]">
                    {predictUnavailableReason
                      ? "Non-monetary cricket knowledge · verified facts"
                      : "Exact +10 pts · Adjacent +3 pts (virtual)"}
                  </p>
                </div>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10px] font-bold",
                    isCompleted
                      ? "bg-[#E1E7E3] text-[#68756F]"
                      : predictUnavailableReason
                        ? "bg-[#173D32]/10 text-[#173D32]"
                        : currentPrediction
                          ? "bg-[#D4A72C]/15 text-[#7A5B0B]"
                          : "bg-[#087F5B]/12 text-[#087F5B]",
                  )}
                >
                  {isCompleted
                    ? "Closed"
                    : predictUnavailableReason
                      ? "Paused"
                      : currentPrediction
                        ? "Locked"
                        : "Open"}
                </span>
              </div>

              {predictUnavailableReason ? (
                <div className="space-y-3">
                  <div className="rounded-xl border border-dashed border-[#E1E7E3] bg-[#F4F7F5] px-4 py-3 text-left">
                    <div className="flex items-start gap-2.5">
                      <Target className="mt-0.5 size-4 shrink-0 text-[#68756F]" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#18231F]">Over predictions paused</p>
                        <p className="mt-0.5 text-[11px] text-[#68756F]">
                          {predictUnavailableReason}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Non-monetary educational cricket questions derived from verified match facts & rules */}
                  {(() => {
                    const eduList: Array<{
                      id: string;
                      prompt: string;
                      options: string[];
                      correctIdx: number;
                      explanation: string;
                    }> = [];
                    if (realDisplay?.hasScores && realDisplay.inningsTabs.length > 0) {
                      const activeInn =
                        realDisplay.inningsTabs[realDisplay.inningsTabs.length - 1]!;
                      const crrVal = realDisplay.currentRunRate;
                      if (crrVal !== null && Number.isFinite(crrVal)) {
                        const rounded = crrVal.toFixed(2);
                        eduList.push({
                          id: `${matchId}-edu-crr-${activeInn.inningNumber}-${rounded}`,
                          prompt: `How is the Current Run Rate (${rounded}) calculated for ${activeInn.teamShort} (${activeInn.runs}/${activeInn.wickets} in ${activeInn.oversText} ov)?`,
                          options: [
                            "Total runs divided by overs bowled (in legal balls ÷ 6)",
                            "Boundaries divided by wickets lost",
                            "Total runs divided by total wickets remaining",
                          ],
                          correctIdx: 0,
                          explanation: `CRR = runs ÷ (legal balls / 6). Every partial over counts as exact legal balls.`,
                        });
                      }
                      if (realDisplay.leadTrailText) {
                        eduList.push({
                          id: `${matchId}-edu-lead-${activeInn.inningNumber}`,
                          prompt: `Current match situation: "${realDisplay.leadTrailText}". What must happen for a Test result?`,
                          options: [
                            "A team wins outright after up to 4 innings (or draw/tie)",
                            "Highest 1st-innings score automatically wins after Day 2",
                            "Super Over decides the match at Stumps",
                          ],
                          correctIdx: 0,
                          explanation:
                            "Test matches allow up to 4 innings over 5 days; if time expires without a result, the match is drawn.",
                        });
                      }
                    }
                    eduList.push({
                      id: `${matchId}-edu-rule-nb`,
                      prompt:
                        "When a batter hits a SIX off a no-ball in cricket, how are the runs and ball count recorded?",
                      options: [
                        "7 total runs (1 NB + 6 bat) and ball is re-bowled",
                        "6 total runs and counts as a legal delivery",
                        "1 total run only (six does not count)",
                      ],
                      correctIdx: 0,
                      explanation:
                        "A no-ball adds 1 extra plus any runs off the bat (6) and does not count as one of the 6 legal balls.",
                    });

                    const activeEdu =
                      eduList.find((q) => eduAnswered[q.id] === undefined) ?? eduList[0];
                    if (!activeEdu) return null;
                    const chosen = eduAnswered[activeEdu.id];
                    return (
                      <div className="space-y-2.5 rounded-xl border border-[#E1E7E3] bg-white p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#087F5B]">
                            Educational Question
                          </span>
                          <span className="text-[10px] font-semibold text-[#68756F]">
                            Free · No stakes
                          </span>
                        </div>
                        <p className="text-xs font-semibold leading-snug text-[#18231F]">
                          {activeEdu.prompt}
                        </p>
                        <div className="space-y-1.5">
                          {activeEdu.options.map((opt, idx) => {
                            const isPicked = chosen === idx;
                            const isRight = activeEdu.correctIdx === idx;
                            return (
                              <button
                                key={opt}
                                type="button"
                                disabled={chosen !== undefined}
                                onClick={() => {
                                  setEduAnswered((prev) => ({ ...prev, [activeEdu.id]: idx }));
                                  if (idx === activeEdu.correctIdx) {
                                    recordQuizScore(activeEdu.id, 10);
                                  }
                                }}
                                className={cn(
                                  "w-full rounded-lg border px-2.5 py-2 text-left text-[11px] font-medium transition-colors",
                                  chosen === undefined
                                    ? "border-[#E1E7E3] bg-[#F4F7F5] text-[#18231F] hover:border-[#087F5B]/50"
                                    : isRight
                                      ? "border-[#087F5B] bg-[#087F5B]/10 text-[#173D32]"
                                      : isPicked
                                        ? "border-[#C83C49] bg-[#C83C49]/10 text-[#C83C49]"
                                        : "border-[#E1E7E3] bg-[#F4F7F5] text-[#68756F] opacity-70",
                                )}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                        {chosen !== undefined ? (
                          <p className="rounded-lg bg-[#F4F7F5] px-2.5 py-1.5 text-[11px] text-[#173D32]">
                            {chosen === activeEdu.correctIdx ? "Correct! +10 XP · " : "Good try · "}
                            {activeEdu.explanation}
                          </p>
                        ) : null}
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    {BUCKETS.map((b) => {
                      const chosen =
                        currentPrediction?.bucket === b.value || selectedBucket === b.value;
                      return (
                        <button
                          key={b.value}
                          type="button"
                          disabled={isCompleted || Boolean(currentPrediction)}
                          onClick={() => setSelectedBucket(b.value)}
                          className={cn(
                            "rounded-xl border px-2 py-3 text-center transition-all",
                            chosen
                              ? "border-[#087F5B] bg-[#087F5B]/10 text-[#173D32]"
                              : "border-[#E1E7E3] bg-[#F4F7F5] text-[#68756F] hover:border-[#087F5B]/50 hover:text-[#18231F]",
                            (isCompleted || (currentPrediction && !chosen)) && "opacity-50",
                          )}
                        >
                          <span className="block font-display text-2xl font-extrabold leading-none tabular-nums">
                            {b.label}
                          </span>
                          <span className="mt-1 block text-[10px] font-medium">{b.hint}</span>
                        </button>
                      );
                    })}
                  </div>

                  <Button
                    className="w-full bg-[#087F5B] text-white hover:bg-[#173D32]"
                    size="sm"
                    disabled={isCompleted || !selectedBucket || Boolean(currentPrediction)}
                    onClick={handlePredict}
                  >
                    {isCompleted
                      ? "Match Completed"
                      : currentPrediction
                        ? `Locked: ${currentPrediction.bucket} runs`
                        : "Lock Prediction"}
                  </Button>
                </>
              )}

              {predFeedback ? (
                <p
                  role="status"
                  className={cn(
                    "flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium",
                    predFeedback.ok
                      ? "border-[#087F5B]/30 bg-[#087F5B]/10 text-[#173D32]"
                      : "border-[#C83C49]/30 bg-[#C83C49]/10 text-[#C83C49]",
                  )}
                >
                  {predFeedback.ok ? (
                    <CheckCircle2 className="size-3.5 shrink-0 text-[#087F5B]" />
                  ) : (
                    <AlertCircle className="size-3.5 shrink-0 text-[#C83C49]" />
                  )}
                  {predFeedback.msg}
                </p>
              ) : null}

              <div className="border-t border-[#E1E7E3] pt-3">
                <p className="mb-2 text-[11px] font-bold text-[#18231F]">Recent Picks</p>
                {userMatchPredictions.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[#E1E7E3] bg-[#F4F7F5] px-3 py-4 text-center text-xs text-[#68756F]">
                    No predictions yet. Lock your first over prediction above.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {userMatchPredictions.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-lg border border-[#E1E7E3] bg-[#F4F7F5] px-2.5 py-1.5 text-xs tabular-nums"
                      >
                        <span className="text-[#18231F]">
                          Ov {p.over} · <strong>{p.bucket}</strong>
                        </span>
                        <span
                          className={cn(
                            "font-bold",
                            p.status === "CORRECT"
                              ? "text-[#087F5B]"
                              : p.status === "ADJACENT"
                                ? "text-[#7A5B0B]"
                                : p.status === "INCORRECT"
                                  ? "text-[#C83C49]"
                                  : "text-[#68756F]",
                          )}
                        >
                          {p.status === "CORRECT"
                            ? `Correct +${p.pointsAwarded ?? 10}`
                            : p.status === "ADJACENT"
                              ? `Close +${p.pointsAwarded ?? 3}`
                              : p.status === "INCORRECT"
                                ? "0 pts"
                                : "Locked"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          ) : tab === "quiz" ? (
            /* 2. QUIZ TAB — Event-grounded dynamic match questions */
            <motion.div
              key="quiz"
              initial={reduce ? { opacity: 1 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: reduce ? 0 : 0.16 }}
              className="space-y-3"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#18231F]">Live Match Quiz</span>
                <span className="rounded-full bg-[#D4A72C]/15 px-2 py-0.5 text-[10px] font-bold tabular-nums text-[#7A5B0B]">
                  +{quizXpEarned} session XP
                </span>
              </div>

              {quizUnavailableReason ? (
                <div className="rounded-xl border border-dashed border-[#E1E7E3] bg-[#F4F7F5] px-4 py-8 text-center">
                  <HelpCircle className="mx-auto size-6 text-[#68756F]" />
                  <p className="mt-2 text-xs font-bold text-[#18231F]">Quiz Unavailable</p>
                  <p className="mt-1 text-[11px] text-[#68756F]">{quizUnavailableReason}</p>
                </div>
              ) : !lockedQuestion ? (
                <div className="rounded-xl border border-dashed border-[#E1E7E3] bg-[#F4F7F5] px-4 py-8 text-center">
                  <HelpCircle className="mx-auto size-6 text-[#087F5B]" />
                  <p className="mt-2 text-xs font-bold text-[#18231F]">
                    Waiting for next match milestone
                  </p>
                  <p className="mt-1 text-[11px] text-[#68756F]">
                    Questions publish automatically from actual overs, wickets, and leaders — zero
                    fabricated stats.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between text-[11px] text-[#68756F]">
                    <span className="font-semibold text-[#087F5B]">{lockedQuestion.trigger}</span>
                    <span className="font-bold tabular-nums text-[#7A5B0B]">
                      {lockedQuestion.points} XP
                    </span>
                  </div>
                  <p className="text-sm font-bold leading-snug text-[#18231F]">
                    {lockedQuestion.prompt}
                  </p>
                  <div className="space-y-2">
                    {lockedQuestion.options.map((opt, idx) => {
                      const isCorrect = idx === lockedQuestion.correctIndex;
                      const isPicked = pickedOpt === idx;
                      const resolved = pickedOpt !== undefined;
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={resolved}
                          onClick={() => handleAnswerQuiz(idx)}
                          className={cn(
                            "flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors",
                            !resolved &&
                              "border-[#E1E7E3] bg-[#F4F7F5] text-[#18231F] hover:border-[#087F5B]",
                            resolved &&
                              isCorrect &&
                              "border-[#087F5B] bg-[#087F5B]/12 text-[#173D32] font-bold",
                            resolved &&
                              isPicked &&
                              !isCorrect &&
                              "border-[#C83C49] bg-[#C83C49]/10 text-[#C83C49]",
                            resolved && !isCorrect && !isPicked && "border-[#E1E7E3] opacity-55",
                          )}
                        >
                          <span>{opt}</span>
                          {resolved && isCorrect ? (
                            <CheckCircle2 className="size-3.5 shrink-0 text-[#087F5B]" />
                          ) : null}
                          {resolved && isPicked && !isCorrect ? (
                            <XCircle className="size-3.5 shrink-0 text-[#C83C49]" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                  {pickedOpt !== undefined ? (
                    <div className="space-y-2">
                      <p className="rounded-lg border border-[#E1E7E3] bg-[#F4F7F5] px-3 py-2 text-[11px] text-[#18231F]">
                        {lockedQuestion.explanation}
                      </p>
                      <Button
                        size="sm"
                        className="w-full bg-[#087F5B] text-white hover:bg-[#173D32]"
                        onClick={handleNextQuiz}
                      >
                        Next Live Question
                      </Button>
                    </div>
                  ) : null}
                </>
              )}
            </motion.div>
          ) : tab === "pulse" ? (
            /* 3. PULSE TAB — BOTH Live Fan Voting AND Match Pulse + Tap Your Reaction */
            <motion.div
              key="pulse"
              initial={reduce ? { opacity: 1 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: reduce ? 0 : 0.16 }}
              className="space-y-4"
            >
              {/* A. Live Fan Voting */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#173D32]">
                    <Vote className="size-3.5 text-[#087F5B]" /> Live Fan Voting
                  </h4>
                  <span className="text-[10px] font-semibold text-[#68756F]">
                    {openPollsCount} open
                  </span>
                </div>

                {polls.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[#E1E7E3] bg-[#F4F7F5] px-3 py-3 text-center text-[11px] text-[#68756F]">
                    No active polls for this match yet.
                  </p>
                ) : (
                  polls.map((poll) => {
                    const hasVoted = Boolean(poll.userVoteOptionId);
                    const disabled = poll.status !== "open" || hasVoted || votingPollId === poll.id;
                    return (
                      <div
                        key={poll.id}
                        className="rounded-xl border border-[#E1E7E3] bg-[#F4F7F5]/60 p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-bold leading-snug text-[#18231F]">
                            {poll.question}
                          </p>
                          <span
                            className={cn(
                              "shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase",
                              poll.status === "open"
                                ? "bg-[#087F5B]/12 text-[#087F5B]"
                                : "bg-[#E1E7E3] text-[#68756F]",
                            )}
                          >
                            {poll.status}
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {poll.options.map((opt) => {
                            const chosen = poll.userVoteOptionId === opt.id;
                            const showPct = poll.totalVotes > 0;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                disabled={disabled}
                                onClick={() => void handleVote(poll.id, opt.id)}
                                className={cn(
                                  "relative w-full overflow-hidden rounded-lg border bg-white px-2.5 py-1.5 text-left text-xs transition-colors disabled:cursor-default",
                                  chosen
                                    ? "border-[#087F5B]"
                                    : "border-[#E1E7E3] hover:border-[#087F5B]/50",
                                )}
                              >
                                <motion.span
                                  initial={false}
                                  animate={{ width: `${showPct ? opt.percentage : 0}%` }}
                                  transition={{ duration: reduce ? 0 : 0.35 }}
                                  className={cn(
                                    "absolute inset-y-0 left-0",
                                    chosen ? "bg-[#087F5B]/18" : "bg-[#087F5B]/8",
                                  )}
                                />
                                <span className="relative z-10 flex items-center justify-between gap-2">
                                  <span className="font-medium text-[#18231F]">{opt.label}</span>
                                  <span className="tabular-nums text-[11px] font-bold text-[#173D32]">
                                    {poll.totalVotes === 0 ? "0" : `${opt.percentage}%`}
                                  </span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        <p className="text-[10px] text-[#68756F] tabular-nums">
                          {poll.totalVotes} vote{poll.totalVotes === 1 ? "" : "s"}
                          {hasVoted
                            ? " · Your vote recorded"
                            : !isAuthenticated
                              ? " · Sign in to vote"
                              : ""}
                        </p>
                      </div>
                    );
                  })
                )}

                {pollFeedback ? (
                  <p className="text-[11px] font-medium text-[#C83C49]">{pollFeedback}</p>
                ) : null}
              </div>

              {/* B. Tap Your Reaction (6 categories, 3×2 grid) */}
              <div className="space-y-2.5 border-t border-[#E1E7E3] pt-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#173D32]">
                    <Activity className="size-3.5 text-[#087F5B]" /> Tap Your Reaction
                  </h4>
                  <span className="rounded-full border border-[#E1E7E3] bg-[#F4F7F5] px-2 py-0.5 text-[10px] font-bold tabular-nums text-[#173D32]">
                    {totalReactions} recorded
                  </span>
                </div>

                {reactionBurst ? (
                  <p className="text-[11px] font-bold text-[#087F5B]">
                    +1 {reactionBurst} recorded!
                  </p>
                ) : null}

                {isCompleted ? (
                  <p className="rounded-lg border border-[#D4A72C]/40 bg-[#D4A72C]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#7A5B0B]">
                    Match ended — showing final recorded reaction summary.
                  </p>
                ) : null}

                <div className="grid grid-cols-3 gap-2">
                  {PULSE_REACTIONS.map((r) => {
                    const Icon = r.icon;
                    const count = reactionCounts[r.key] ?? 0;
                    const active = sendingReaction === r.key;
                    return (
                      <motion.button
                        key={r.key}
                        type="button"
                        whileTap={reduce || isCompleted ? undefined : { scale: 0.94 }}
                        disabled={isCompleted || active}
                        onClick={() => void handleReaction(r.key, r.label)}
                        className={cn(
                          "flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-center transition-colors disabled:opacity-60",
                          active ? r.activeClass : r.idleClass,
                        )}
                      >
                        <Icon className="size-3.5" />
                        <span className="text-[9px] font-extrabold tracking-wide">{r.label}</span>
                        <span className="font-display text-base font-extrabold leading-none tabular-nums">
                          {count}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>

                {reactionError ? (
                  <p className="text-[11px] font-medium text-[#C83C49]">{reactionError}</p>
                ) : null}
              </div>

              {/* C. Cricket Momentum & Fan Sentiment (kept strictly separate) */}
              <div className="space-y-3 border-t border-[#E1E7E3] pt-3">
                <div>
                  <div className="flex justify-between text-[11px] font-semibold">
                    <span className="text-[#18231F]">Cricket Momentum</span>
                    <span className="tabular-nums text-[#087F5B]">
                      {momentum.label} · {momentum.score}/100
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#F4F7F5]">
                    <motion.div
                      className="h-full rounded-full bg-[#087F5B]"
                      animate={{ width: `${momentum.score}%` }}
                      transition={{ duration: reduce ? 0 : 0.35 }}
                    />
                  </div>
                  <p className="mt-0.5 text-[10px] text-[#68756F]">{momentum.detail}</p>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] font-semibold">
                    <span className="text-[#18231F]">Fan Sentiment</span>
                    <span className="tabular-nums text-[#173D32]">
                      {sentiment.hasData
                        ? `${sentiment.posPct}% hype · ${sentiment.tensePct}% tense`
                        : "0 reactions yet"}
                    </span>
                  </div>
                  <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-[#F4F7F5]">
                    {!sentiment.hasData ? (
                      <div className="h-full w-full bg-[#E1E7E3]" />
                    ) : (
                      <>
                        <motion.div
                          className="h-full bg-[#087F5B]"
                          animate={{ width: `${sentiment.posPct}%` }}
                          transition={{ duration: reduce ? 0 : 0.35 }}
                        />
                        <motion.div
                          className="h-full bg-[#C83C49]"
                          animate={{ width: `${sentiment.tensePct}%` }}
                          transition={{ duration: reduce ? 0 : 0.35 }}
                        />
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* D. Recent Fan Activity */}
              <div className="border-t border-[#E1E7E3] pt-3">
                <p className="mb-1.5 text-[11px] font-bold text-[#18231F]">Recent Fan Activity</p>
                {(pulse?.recentActivity ?? []).length === 0 ? (
                  <p className="text-[11px] text-[#68756F]">
                    No fan reactions or votes recorded yet.
                  </p>
                ) : (
                  <ul className="space-y-1 text-[11px] text-[#68756F]">
                    {(pulse?.recentActivity ?? []).slice(0, 5).map((act) => (
                      <li key={act.id} className="truncate">
                        • {act.label}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </motion.div>
          ) : (
            /* 4. CHAT TAB */
            <motion.div
              key="chat"
              initial={reduce ? { opacity: 1 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: reduce ? 0 : 0.16 }}
              className="flex h-full flex-col gap-3"
            >
              <div className="flex items-center justify-between text-[11px] text-[#68756F]">
                <span className="font-bold text-[#18231F]">Fan Room</span>
                <span>{connectionStatus} · 5 msgs / 10s</span>
              </div>
              <div className="max-h-72 flex-1 space-y-2 overflow-y-auto pr-1">
                {scopedChatMessages.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[#E1E7E3] bg-[#F4F7F5] py-6 text-center text-xs text-[#68756F]">
                    No messages yet. Start the conversation respectfully.
                  </p>
                ) : (
                  scopedChatMessages.slice(-20).map((m) => (
                    <div
                      key={m.id}
                      className="rounded-lg border border-[#E1E7E3] bg-[#F4F7F5] px-2.5 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#087F5B]">{m.authorName}</span>
                        <span className="text-[10px] text-[#68756F]">{m.timestamp}</span>
                      </div>
                      <p className="mt-0.5 leading-snug text-[#18231F]">{m.text}</p>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={handleSendChat} className="flex gap-2">
                <Input
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Say something respectful..."
                  className="h-9 border-[#E1E7E3] bg-white text-xs"
                  aria-label="Send chat message"
                />
                <Button
                  type="submit"
                  size="icon"
                  className="size-9 shrink-0 bg-[#087F5B] text-white hover:bg-[#173D32]"
                  aria-label="Send"
                >
                  <Send className="size-3.5" />
                </Button>
              </form>
              {chatFeedback ? (
                <p role="alert" className="text-[11px] font-medium text-[#C83C49]">
                  {chatFeedback.msg}
                </p>
              ) : null}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </aside>
  );
}
