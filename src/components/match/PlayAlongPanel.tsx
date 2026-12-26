import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  BarChart2,
  CheckCircle2,
  Clock,
  HelpCircle,
  MessageSquare,
  Send,
  Target,
  Trophy,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { cn } from "@/lib/utils";
import type { PredictionBucket } from "@/types/cricket";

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

export function PlayAlongPanel({ matchId }: { matchId: string }) {
  const {
    matchState,
    predictions,
    submitPrediction,
    quizzes,
    quizScores,
    recordQuizScore,
    polls,
    pollVotes,
    votePoll,
    chatMessages,
    postChatMessage,
    connectionStatus,
  } = useKrikbuzz();

  const [tab, setTab] = useState<RailTab>("predict");
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket | null>(null);
  const [predFeedback, setPredFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Quick Quiz state
  const liveQuiz = quizzes.find((q) => q.status === "live") ?? quizzes[0];
  const [qIdx, setQIdx] = useState(0);
  const [pickedOpt, setPickedOpt] = useState<number | null>(null);
  const [qScore, setQScore] = useState(0);
  const [qTimer, setQTimer] = useState(15);
  const [qDone, setQDone] = useState(false);

  // Chat state
  const [chatText, setChatText] = useState("");
  const [chatFeedback, setChatFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const nextOver = Math.floor(matchState.legalBalls / 6) + 2;
  const currentPrediction = predictions.find((p) => p.matchId === matchId && p.over === nextOver);
  const matchPolls = polls.filter((p) => p.matchId === matchId || p.status === "open").slice(0, 2);

  useEffect(() => {
    if (tab !== "quiz" || qDone || pickedOpt !== null || !liveQuiz) return;
    const id = window.setInterval(() => setQTimer((t) => (t > 0 ? t - 1 : 0)), 1000);
    return () => window.clearInterval(id);
  }, [tab, qDone, pickedOpt, liveQuiz]);

  function handlePredict() {
    if (!selectedBucket) return;
    const res = submitPrediction(nextOver, selectedBucket);
    setPredFeedback({ ok: res.ok, msg: res.message });
    if (res.ok) setSelectedBucket(null);
  }

  function handleAnswer(idx: number) {
    if (!liveQuiz || pickedOpt !== null) return;
    setPickedOpt(idx);
    const q = liveQuiz.questions[qIdx];
    if (q && idx === q.correctIndex) {
      setQScore((s) => s + q.points);
    }
  }

  function handleNextQuestion() {
    if (!liveQuiz) return;
    if (qIdx + 1 >= liveQuiz.questions.length) {
      setQDone(true);
      recordQuizScore(liveQuiz.id, qScore);
    } else {
      const next = qIdx + 1;
      setQIdx(next);
      setPickedOpt(null);
      setQTimer(liveQuiz.questions[next]?.timeLimitSec ?? 15);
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

  const currentQ = liveQuiz?.questions[qIdx];
  const quizAlreadyClaimed = liveQuiz ? quizScores[liveQuiz.id] !== undefined : false;

  return (
    <aside
      aria-label="Play Along interactive panel"
      className="ott-panel flex h-full flex-col overflow-hidden rounded-2xl"
    >
      {/* Tab Bar */}
      <div className="grid grid-cols-4 border-b border-border/70 bg-background/40 p-1">
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "relative flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors",
                active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {active ? (
                <motion.span
                  layoutId="play-along-tab"
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute inset-0 rounded-lg bg-surface-elevated border border-border/80"
                />
              ) : null}
              <t.icon className={cn("relative z-10 size-3.5", active && "text-primary")} />
              <span className="relative z-10">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-4">
        <AnimatePresence mode="wait">
          {tab === "predict" ? (
            <motion.div
              key="predict"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              className="space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-foreground">Over {nextOver} runs</p>
                  <p className="text-[0.72rem] text-muted-foreground">
                    Exact 10 pts · Adjacent 3 pts
                  </p>
                </div>
                <span className="text-[0.7rem] font-medium tabular-nums text-gold">
                  {currentPrediction ? "Locked" : "Open"}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {BUCKETS.map((b) => {
                  const chosen =
                    currentPrediction?.bucket === b.value || selectedBucket === b.value;
                  return (
                    <button
                      key={b.value}
                      type="button"
                      disabled={Boolean(currentPrediction)}
                      onClick={() => setSelectedBucket(b.value)}
                      className={cn(
                        "rounded-xl border px-2 py-3 text-center transition-all",
                        chosen
                          ? "border-primary bg-primary/15 text-foreground"
                          : "border-border bg-background/45 text-muted-foreground hover:border-primary/50 hover:text-foreground",
                        currentPrediction && !chosen && "opacity-50",
                      )}
                    >
                      <span className="block font-display text-2xl font-bold leading-none tabular-nums">
                        {b.label}
                      </span>
                      <span className="mt-1 block text-[0.65rem]">{b.hint}</span>
                    </button>
                  );
                })}
              </div>

              <Button
                className="w-full"
                size="sm"
                disabled={!selectedBucket || Boolean(currentPrediction)}
                onClick={handlePredict}
              >
                {currentPrediction ? `Locked: ${currentPrediction.bucket} runs` : "Lock Prediction"}
              </Button>

              {predFeedback ? (
                <p
                  role="status"
                  className={cn(
                    "flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs",
                    predFeedback.ok
                      ? "border-pitch/40 bg-pitch/10 text-pitch"
                      : "border-live/40 bg-live/10 text-live",
                  )}
                >
                  {predFeedback.ok ? (
                    <CheckCircle2 className="size-3.5 shrink-0" />
                  ) : (
                    <AlertCircle className="size-3.5 shrink-0" />
                  )}
                  {predFeedback.msg}
                </p>
              ) : null}

              <div className="border-t border-border/70 pt-3">
                <p className="mb-2 text-[0.7rem] font-medium text-muted-foreground">Recent Picks</p>
                <div className="space-y-1.5">
                  {predictions.slice(0, 4).map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg bg-background/45 px-2.5 py-1.5 text-xs tabular-nums"
                    >
                      <span>
                        Ov {p.over} · <strong>{p.bucket}</strong>
                      </span>
                      <span
                        className={cn(
                          "font-semibold",
                          p.status === "CORRECT"
                            ? "text-pitch"
                            : p.status === "ADJACENT"
                              ? "text-gold"
                              : p.status === "INCORRECT"
                                ? "text-live"
                                : "text-muted-foreground",
                        )}
                      >
                        {p.status === "OPEN" || p.status === "LOCKED"
                          ? p.status === "LOCKED"
                            ? "Locked"
                            : "Open"
                          : `${p.pointsAwarded ?? 0} pts`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          ) : tab === "quiz" ? (
            <motion.div
              key="quiz"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              className="space-y-3"
            >
              {!liveQuiz ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  No quiz available for this match.
                </p>
              ) : quizAlreadyClaimed || qDone ? (
                <div className="flex flex-col items-center py-6 text-center">
                  <Trophy className="size-9 text-gold" />
                  <p className="mt-2 font-display text-2xl font-bold">
                    +{quizScores[liveQuiz.id] ?? qScore} XP Earned
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{liveQuiz.title} complete</p>
                </div>
              ) : currentQ ? (
                <>
                  <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                    <span>
                      Q{qIdx + 1}/{liveQuiz.questions.length} · {qScore} pts
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 font-semibold",
                        qTimer <= 5 ? "text-live" : "text-gold",
                      )}
                    >
                      <Clock className="size-3" />
                      {qTimer}s
                    </span>
                  </div>
                  <p className="text-sm font-semibold leading-snug text-foreground">
                    {currentQ.prompt}
                  </p>
                  <div className="space-y-2">
                    {currentQ.options.map((opt, idx) => {
                      const correct = idx === currentQ.correctIndex;
                      const picked = pickedOpt === idx;
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={pickedOpt !== null}
                          onClick={() => handleAnswer(idx)}
                          className={cn(
                            "flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors",
                            pickedOpt === null &&
                              "border-border bg-background/50 hover:border-primary/60",
                            pickedOpt !== null &&
                              correct &&
                              "border-pitch/70 bg-pitch/15 text-pitch",
                            pickedOpt !== null &&
                              picked &&
                              !correct &&
                              "border-live/70 bg-live/15 text-live",
                          )}
                        >
                          <span>{opt}</span>
                          {pickedOpt !== null && correct ? (
                            <CheckCircle2 className="size-3.5 shrink-0" />
                          ) : null}
                          {pickedOpt !== null && picked && !correct ? (
                            <XCircle className="size-3.5 shrink-0" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                  {pickedOpt !== null ? (
                    <Button size="sm" className="w-full" onClick={handleNextQuestion}>
                      {qIdx + 1 >= liveQuiz.questions.length ? "Finish Quiz" : "Next Question"}
                    </Button>
                  ) : null}
                </>
              ) : null}
            </motion.div>
          ) : tab === "pulse" ? (
            <motion.div
              key="pulse"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              className="space-y-4"
            >
              {matchPolls.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">No active polls.</p>
              ) : (
                matchPolls.map((poll) => {
                  const total = Math.max(
                    1,
                    poll.options.reduce((s, o) => s + o.votes, 0),
                  );
                  const userVoteId = pollVotes[poll.id];
                  return (
                    <div
                      key={poll.id}
                      className="space-y-2.5 border-b border-border/60 pb-4 last:border-b-0 last:pb-0"
                    >
                      <p className="text-xs font-semibold leading-snug text-foreground">
                        {poll.question}
                      </p>
                      <div className="space-y-2">
                        {poll.options.map((opt) => {
                          const pct = Math.round((opt.votes / total) * 100);
                          const voted = userVoteId === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={Boolean(userVoteId)}
                              onClick={() => votePoll(poll.id, opt.id)}
                              className={cn(
                                "relative w-full overflow-hidden rounded-lg border px-3 py-2 text-left text-xs transition-colors",
                                voted
                                  ? "border-primary/70"
                                  : "border-border hover:border-primary/40",
                              )}
                            >
                              <motion.span
                                initial={{ width: 0 }}
                                animate={{ width: `${userVoteId ? pct : 0}%` }}
                                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                                className={cn(
                                  "absolute inset-y-0 left-0",
                                  voted ? "bg-primary/25" : "bg-secondary/70",
                                )}
                              />
                              <span className="relative z-10 flex items-center justify-between gap-2">
                                <span className="font-medium">{opt.label}</span>
                                {userVoteId ? (
                                  <span className="tabular-nums text-muted-foreground">{pct}%</span>
                                ) : null}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[0.68rem] text-muted-foreground tabular-nums">
                        {poll.options.reduce((s, o) => s + o.votes, 0).toLocaleString("en-US")}{" "}
                        votes
                        {userVoteId ? " · Recorded" : ""}
                      </p>
                    </div>
                  );
                })
              )}
            </motion.div>
          ) : (
            <motion.div
              key="chat"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              className="flex h-full flex-col gap-3"
            >
              <div className="flex items-center justify-between text-[0.68rem] text-muted-foreground">
                <span>Fan Room</span>
                <span>{connectionStatus} · 5 msgs / 10s</span>
              </div>
              <div className="max-h-64 flex-1 space-y-2 overflow-y-auto pr-1">
                {chatMessages.slice(-20).map((m) => (
                  <div key={m.id} className="rounded-lg bg-background/50 px-2.5 py-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-primary-glow">{m.authorName}</span>
                      <span className="text-[0.65rem] text-muted-foreground">{m.timestamp}</span>
                    </div>
                    <p className="mt-0.5 leading-snug text-foreground/90">{m.text}</p>
                  </div>
                ))}
              </div>
              <form onSubmit={handleSendChat} className="flex gap-2">
                <Input
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Say something respectful..."
                  className="h-9 text-xs"
                  aria-label="Send chat message"
                />
                <Button type="submit" size="icon" className="size-9 shrink-0" aria-label="Send">
                  <Send className="size-3.5" />
                </Button>
              </form>
              {chatFeedback ? (
                <p role="alert" className="text-[0.7rem] text-live">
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
