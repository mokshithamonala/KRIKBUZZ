import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, Clock, Trophy, XCircle } from "lucide-react";
import { useEffect, useState } from "react";

import { DemoBadge, SectionHeading } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { cn } from "@/lib/utils";
import type { Quiz } from "@/types/cricket";

export const Route = createFileRoute("/quiz-arena")({
  head: () => ({
    meta: [
      { title: "Live Quiz Arena | KRIKBUZZ LIVE" },
      { name: "description", content: "Timed cricket quizzes, daily challenges, and instant answer verification (demo)." },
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
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (!activeQuiz || finished || answered !== null) return;
    const id = window.setInterval(() => {
      setTimer((t) => (t > 0 ? t - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeQuiz, answered, finished]);

  function startQuiz(quiz: Quiz) {
    setActiveQuiz(quiz);
    setQIndex(0);
    setAnswered(null);
    setScore(0);
    setFinished(false);
    setTimer(quiz.questions[0]?.timeLimitSec ?? 15);
  }

  function submitAnswer(optionIdx: number) {
    if (!activeQuiz || answered !== null) return;
    setAnswered(optionIdx);
    const q = activeQuiz.questions[qIndex]!;
    if (optionIdx === q.correctIndex) {
      setScore((s) => s + q.points);
    }
  }

  function nextQuestion() {
    if (!activeQuiz) return;
    if (qIndex + 1 >= activeQuiz.questions.length) {
      setFinished(true);
      recordQuizScore(activeQuiz.id, score);
    } else {
      const next = qIndex + 1;
      setQIndex(next);
      setAnswered(null);
      setTimer(activeQuiz.questions[next]?.timeLimitSec ?? 15);
    }
  }

  const currentQ = activeQuiz?.questions[qIndex];

  return (
    <div className="shell py-10 sm:py-14 space-y-6">
      <SectionHeading
        eyebrow="Live Quiz Arena"
        title="Test Your Cricket IQ"
        text="Join timed match quizzes and daily challenges. Answers lock once submitted (single attempt per question)."
        action={<DemoBadge label="Demo quiz engine" />}
      />

      {!activeQuiz ? (
        <div className="grid gap-5 md:grid-cols-3">
          {quizzes.map((quiz) => {
            const doneScore = quizScores[quiz.id];
            return (
              <article key={quiz.id} className="glass flex flex-col rounded-3xl p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-purple/20 px-2.5 py-0.5 text-[0.65rem] font-semibold uppercase text-purple">
                    {quiz.category}
                  </span>
                  <span className={cn("text-xs font-semibold uppercase", quiz.status === "live" ? "text-pitch" : "text-muted-foreground")}>
                    {quiz.status}
                  </span>
                </div>
                <h2 className="mt-3 font-display text-2xl font-bold uppercase">{quiz.title}</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {quiz.questions.length} questions · {quiz.participants.toLocaleString("en-US")} players · {quiz.scheduledFor}
                </p>
                {doneScore !== undefined ? (
                  <p className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-gold">
                    <Trophy className="size-4" />
                    Completed: {doneScore} pts earned
                  </p>
                ) : null}
                <Button
                  variant={quiz.status === "live" ? "hero" : "glass"}
                  className="mt-auto pt-2"
                  disabled={quiz.status === "scheduled" || doneScore !== undefined}
                  onClick={() => startQuiz(quiz)}
                >
                  {doneScore !== undefined ? "Attempt Locked" : quiz.status === "live" ? "Join Quiz" : "Scheduled"}
                </Button>
              </article>
            );
          })}
        </div>
      ) : finished ? (
        <div className="glass mx-auto max-w-lg rounded-3xl p-8 text-center">
          <Trophy className="mx-auto size-12 text-gold" />
          <h2 className="mt-3 font-display text-4xl font-bold uppercase">Quiz Complete!</h2>
          <p className="mt-2 text-lg font-semibold text-pitch">+{score} demo points added to your Rewards wallet</p>
          <Button variant="hero" className="mt-6" onClick={() => setActiveQuiz(null)}>
            Back to Quiz Arena
          </Button>
        </div>
      ) : currentQ ? (
        <div className="glass mx-auto max-w-2xl rounded-3xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold uppercase tracking-widest text-muted-foreground">
              Question {qIndex + 1} of {activeQuiz.questions.length} · Score {score}
            </span>
            <span className={cn("inline-flex items-center gap-1 font-bold tabular-nums", timer <= 5 ? "text-live" : "text-gold")}>
              <Clock className="size-3.5" />
              {timer}s
            </span>
          </div>
          <h2 className="font-display text-3xl font-bold leading-tight">{currentQ.prompt}</h2>
          <div className="grid gap-2.5">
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
                    "flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors",
                    answered === null && "bg-background/50 hover:border-primary",
                    answered !== null && isCorrect && "border-pitch bg-pitch/15 text-pitch",
                    answered !== null && isPicked && !isCorrect && "border-live bg-live/15 text-live",
                  )}
                >
                  <span>{opt}</span>
                  {answered !== null && isCorrect ? <CheckCircle2 className="size-4" /> : null}
                  {answered !== null && isPicked && !isCorrect ? <XCircle className="size-4" /> : null}
                </button>
              );
            })}
          </div>
          {answered !== null ? (
            <div className="space-y-3 rounded-xl bg-secondary/60 p-4 text-sm">
              <p className="text-muted-foreground">{currentQ.explanation}</p>
              <Button variant="hero" onClick={nextQuestion}>
                {qIndex + 1 >= activeQuiz.questions.length ? "Finish Quiz" : "Next Question"}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
