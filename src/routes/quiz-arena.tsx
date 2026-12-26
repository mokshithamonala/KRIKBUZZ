import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { CheckCircle2, Clock, Trophy, XCircle } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { ApiError, isBackendConfigured, quizzesApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Quiz } from "@/types/cricket";

export const Route = createFileRoute("/quiz-arena")({
  head: () => ({
    meta: [
      { title: "Quiz Arena | KRIKBUZZ LIVE" },
      {
        name: "description",
        content: "Timed cricket quizzes and daily challenges with XP rewards.",
      },
    ],
  }),
  component: QuizArenaPage,
});

function QuizArenaPage() {
  const { quizzes, quizScores, recordQuizScore } = useKrikbuzz();
  const [activeQuiz, setActiveQuiz] = useState<Quiz | null>(null);
  const [qIndex, setQIndex] = useState(0);
  const [answered, setAnswered] = useState<number | null>(null);
  const [timer, setTimer] = useState(15);
  const [score, setScore] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [submitNote, setSubmitNote] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const backendReady = isBackendConfigured();

  useEffect(() => {
    if (!activeQuiz || finished || answered !== null) return;
    const id = window.setInterval(() => setTimer((t) => (t > 0 ? t - 1 : 0)), 1000);
    return () => window.clearInterval(id);
  }, [activeQuiz, answered, finished]);

  function startQuiz(quiz: Quiz) {
    setActiveQuiz(quiz);
    setQIndex(0);
    setAnswered(null);
    setAnswers([]);
    setSubmitNote(null);
    setScore(0);
    setFinished(false);
    setTimer(quiz.questions[0]?.timeLimitSec ?? 15);
  }

  function submitAnswer(optionIdx: number) {
    if (!activeQuiz || answered !== null) return;
    setAnswered(optionIdx);
    setAnswers((prev) => [...prev, optionIdx]);
    const q = activeQuiz.questions[qIndex]!;
    if (optionIdx === q.correctIndex) setScore((s) => s + q.points);
  }

  async function nextQuestion() {
    if (!activeQuiz) return;
    if (qIndex + 1 >= activeQuiz.questions.length) {
      setFinished(true);
      recordQuizScore(activeQuiz.id, score);
      if (backendReady) {
        try {
          await quizzesApi.submitAttempt(activeQuiz.id, answers);
          setSubmitNote("Quiz attempt saved to backend.");
        } catch (err) {
          if (err instanceof ApiError && err.status === 401) {
            setSubmitNote("Saved locally — sign in to persist quiz XP on backend.");
          } else {
            setSubmitNote("Saved in demo session (backend quiz record not matched).");
          }
        }
      }
    } else {
      const next = qIndex + 1;
      setQIndex(next);
      setAnswered(null);
      setTimer(activeQuiz.questions[next]?.timeLimitSec ?? 15);
    }
  }

  const currentQ = activeQuiz?.questions[qIndex];
  const maxTime = currentQ?.timeLimitSec ?? 15;
  const timerPct = Math.max(0, Math.min(100, (timer / maxTime) * 100));

  return (
    <div className="shell py-8 sm:py-10 space-y-8">
      <div>
        <h1 className="font-sans text-3xl font-extrabold tracking-tight sm:text-4xl">Quiz Arena</h1>
        <p className="mt-1.5 text-base text-muted-foreground">
          Timed cricket challenges — single attempt per quiz to earn virtual XP cleanly.{" "}
          {submitNote ? <span className="text-primary">{submitNote}</span> : null}
        </p>
      </div>

      {!activeQuiz ? (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {quizzes.map((quiz) => {
            const doneScore = quizScores[quiz.id];
            return (
              <article key={quiz.id} className="ott-panel flex flex-col rounded-2xl p-6">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wider">
                  <span className="text-primary">{quiz.category}</span>
                  <span className={quiz.status === "live" ? "text-pitch" : "text-muted-foreground"}>
                    {quiz.status}
                  </span>
                </div>
                <h2 className="mt-3 text-xl font-bold tracking-tight">{quiz.title}</h2>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  {quiz.questions.length} questions · {quiz.scheduledFor}
                </p>
                {doneScore !== undefined ? (
                  <p className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-gold">
                    <Trophy className="size-4" />
                    Completed: +{doneScore} XP
                  </p>
                ) : null}
                <Button
                  size="lg"
                  className="mt-auto pt-0 mt-6 w-full font-semibold"
                  variant={quiz.status === "live" && doneScore === undefined ? "default" : "glass"}
                  disabled={quiz.status === "scheduled" || doneScore !== undefined}
                  onClick={() => startQuiz(quiz)}
                >
                  {doneScore !== undefined
                    ? "Completed"
                    : quiz.status === "live"
                      ? "Start Quiz"
                      : "Scheduled"}
                </Button>
              </article>
            );
          })}
        </div>
      ) : finished ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="ott-panel mx-auto max-w-xl rounded-2xl p-10 text-center"
        >
          <Trophy className="mx-auto size-14 text-gold" />
          <h2 className="mt-4 text-3xl font-extrabold tracking-tight">Quiz Complete</h2>
          <p className="mt-2 text-lg font-semibold text-pitch">
            +{score} virtual XP added to your wallet
          </p>
          <Button size="lg" className="mt-7" onClick={() => setActiveQuiz(null)}>
            Back to Quiz Arena
          </Button>
        </motion.div>
      ) : currentQ ? (
        <div className="ott-panel mx-auto max-w-3xl space-y-6 rounded-2xl p-6 sm:p-8">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 text-sm tabular-nums">
              <span className="font-medium text-muted-foreground">
                Question <strong className="text-foreground">{qIndex + 1}</strong> of{" "}
                {activeQuiz.questions.length} · Score{" "}
                <strong className="text-primary-glow">{score}</strong>
              </span>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 font-bold",
                  timer <= 5 ? "text-live" : "text-gold",
                )}
              >
                <Clock className="size-4" />
                {timer}s
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-elevated">
              <div
                className={cn(
                  "h-full transition-all duration-1000 linear",
                  timer <= 5 ? "bg-live" : "bg-gold",
                )}
                style={{ width: `${timerPct}%` }}
              />
            </div>
          </div>

          <h2 className="text-2xl font-bold leading-snug tracking-tight sm:text-3xl">
            {currentQ.prompt}
          </h2>

          <div className="grid gap-3">
            {currentQ.options.map((opt, idx) => {
              const isCorrect = idx === currentQ.correctIndex;
              const isPicked = answered === idx;
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={answered !== null}
                  onClick={() => submitAnswer(idx)}
                  className={cn(
                    "flex items-center justify-between rounded-xl border px-5 py-4 text-left text-base font-medium transition-colors",
                    answered === null &&
                      "border-border bg-background/60 hover:border-primary/60 hover:bg-surface-elevated",
                    answered !== null && isCorrect && "border-pitch bg-pitch/15 text-pitch",
                    answered !== null &&
                      isPicked &&
                      !isCorrect &&
                      "border-live bg-live/15 text-live",
                  )}
                >
                  <span>{opt}</span>
                  {answered !== null && isCorrect ? (
                    <CheckCircle2 className="size-5 shrink-0" />
                  ) : null}
                  {answered !== null && isPicked && !isCorrect ? (
                    <XCircle className="size-5 shrink-0" />
                  ) : null}
                </button>
              );
            })}
          </div>

          {answered !== null ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border/70 bg-surface-elevated p-5 text-sm">
              <p className="max-w-xl leading-relaxed text-foreground/90">{currentQ.explanation}</p>
              <Button size="lg" onClick={nextQuestion}>
                {qIndex + 1 >= activeQuiz.questions.length ? "Finish Quiz" : "Next Question"}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
