import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, HelpCircle, Play, Plus, Square, Target, Trophy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { leaderboardData } from "@/data/platform-data";
import type { Quiz } from "@/types/cricket";

export const Route = createFileRoute("/admin/quizzes")({
  component: AdminQuizzesPage,
});

function AdminQuizzesPage() {
  const { quizzes, addQuiz, toggleQuizStatus, predictions, settlePrediction } = useKrikbuzz();

  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [optA, setOptA] = useState("");
  const [optB, setOptB] = useState("");
  const [optC, setOptC] = useState("");
  const [optD, setOptD] = useState("");
  const [correctIndex, setCorrectIndex] = useState(0);
  const [timeLimitSec, setTimeLimitSec] = useState(15);
  const [actualRunsInput, setActualRunsInput] = useState<Record<number, number>>({});

  const handleCreate = () => {
    const options = [optA, optB, optC, optD].map((o) => o.trim()).filter(Boolean);
    if (!title.trim() || !prompt.trim() || options.length < 2) {
      toast.error("Title, question prompt, and at least 2 options are required.");
      return;
    }
    const created: Quiz = {
      id: `quiz-${Date.now()}`,
      title: title.trim(),
      category: "match",
      matchId: "m1",
      status: "live",
      participants: 0,
      scheduledFor: "Live now (Admin)",
      questions: [
        {
          id: `q-${Date.now()}`,
          prompt: prompt.trim(),
          options,
          correctIndex: Math.min(correctIndex, options.length - 1),
          timeLimitSec,
          points: 20,
          explanation: "Created in Admin Quiz Management.",
        },
      ],
    };
    addQuiz(created);
    setTitle("");
    setPrompt("");
    setOptA("");
    setOptB("");
    setOptC("");
    setOptD("");
    toast.success(`Published quiz: ${created.title}`);
  };

  return (
    <div className="space-y-6">
      {/* Predictions Management & Settlement */}
      <div className="ott-panel space-y-4 rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold uppercase text-[#18231F]">
            <Target className="size-5 text-[#087F5B]" /> Predictions &amp; Over Settlement
          </h2>
          <DemoBadge label={`${predictions.length} predictions`} />
        </div>
        <div className="divide-y divide-[#E1E7E3]">
          {predictions.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
            >
              <div>
                <p className="font-bold text-[#18231F]">
                  {p.matchLabel} · Over {p.over} · Picked {p.bucket}
                </p>
                <p className="text-xs text-[#68756F]">
                  Status: <strong>{p.status}</strong>
                  {p.actualRuns !== undefined
                    ? ` · Actual: ${p.actualRuns} runs (+${p.pointsAwarded ?? 0} pts)`
                    : ""}
                </p>
              </div>
              {p.actualRuns === undefined ? (
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min={0}
                    max={36}
                    placeholder="Runs"
                    value={actualRunsInput[p.over] ?? 9}
                    onChange={(e) =>
                      setActualRunsInput((prev) => ({
                        ...prev,
                        [p.over]: Number(e.target.value) || 0,
                      }))
                    }
                    className="h-8 w-20 border-[#D3DCD6] text-xs"
                  />
                  <Button
                    size="sm"
                    className="bg-[#087F5B] text-white hover:bg-[#06684A]"
                    onClick={() => {
                      const runs = actualRunsInput[p.over] ?? 9;
                      settlePrediction(p.over, runs);
                      toast.success(`Settled Over ${p.over} with ${runs} runs`);
                    }}
                  >
                    <CheckCircle2 className="size-3.5" />
                    Settle
                  </Button>
                </div>
              ) : (
                <span className="rounded-full bg-[#E8F3EE] px-2.5 py-0.5 text-xs font-bold text-[#087F5B]">
                  Settled
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Create New Quiz */}
      <div className="ott-panel space-y-4 rounded-2xl p-6">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold uppercase text-[#18231F]">
            <Plus className="size-5 text-[#087F5B]" /> Create New Quiz
          </h2>
          <DemoBadge label="Publishes to Quiz Arena" />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="qz-title">Quiz Title</Label>
            <Input
              id="qz-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Powerplay Trivia"
              className="border-[#D3DCD6]"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="qz-time">Time Limit (seconds)</Label>
            <Input
              id="qz-time"
              type="number"
              min={5}
              max={60}
              value={timeLimitSec}
              onChange={(e) => setTimeLimitSec(Number(e.target.value) || 15)}
              className="border-[#D3DCD6]"
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="qz-prompt">Question Prompt</Label>
            <Input
              id="qz-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Enter cricket question..."
              className="border-[#D3DCD6]"
            />
          </div>
          <Input
            value={optA}
            onChange={(e) => setOptA(e.target.value)}
            placeholder="Option 1"
            className="border-[#D3DCD6]"
          />
          <Input
            value={optB}
            onChange={(e) => setOptB(e.target.value)}
            placeholder="Option 2"
            className="border-[#D3DCD6]"
          />
          <Input
            value={optC}
            onChange={(e) => setOptC(e.target.value)}
            placeholder="Option 3 (optional)"
            className="border-[#D3DCD6]"
          />
          <Input
            value={optD}
            onChange={(e) => setOptD(e.target.value)}
            placeholder="Option 4 (optional)"
            className="border-[#D3DCD6]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-2 text-sm">
            <Label htmlFor="qz-correct">Correct Option #:</Label>
            <select
              id="qz-correct"
              value={correctIndex}
              onChange={(e) => setCorrectIndex(Number(e.target.value))}
              className="rounded-lg border border-[#D3DCD6] bg-white px-2.5 py-1 text-sm"
            >
              <option value={0}>Option 1</option>
              <option value={1}>Option 2</option>
              <option value={2}>Option 3</option>
              <option value={3}>Option 4</option>
            </select>
          </div>
          <Button onClick={handleCreate} className="bg-[#087F5B] text-white hover:bg-[#06684A]">
            <HelpCircle className="size-4" />
            Publish Quiz
          </Button>
        </div>
      </div>

      {/* Quiz Catalog */}
      <div className="grid gap-4 md:grid-cols-2">
        {quizzes.map((q) => (
          <div key={q.id} className="ott-panel flex flex-col justify-between rounded-2xl p-5">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="rounded-full bg-[#F4F7F5] px-2.5 py-0.5 text-[0.65rem] font-bold uppercase tracking-widest text-[#173D32]">
                  {q.category} · {q.status}
                </span>
                <span className="text-xs text-[#68756F]">{q.questions.length} question(s)</span>
              </div>
              <h3 className="font-display text-2xl font-bold uppercase text-[#18231F]">
                {q.title}
              </h3>
              <p className="mt-1 text-xs text-[#68756F]">
                {q.participants} participants · {q.scheduledFor}
              </p>
            </div>
            <div className="mt-4 flex gap-2">
              {q.status !== "live" ? (
                <Button
                  size="sm"
                  className="bg-[#087F5B] text-white hover:bg-[#06684A]"
                  onClick={() => toggleQuizStatus(q.id, "live")}
                >
                  <Play className="size-3.5" /> Start Live
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  className="border-[#D3DCD6]"
                  onClick={() => toggleQuizStatus(q.id, "completed")}
                >
                  <Square className="size-3.5" /> End Quiz
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Leaderboard Snapshot */}
      <div className="ott-panel rounded-2xl p-6">
        <h3 className="mb-3 flex items-center gap-2 font-display text-2xl font-bold uppercase text-[#18231F]">
          <Trophy className="size-5 text-[#B58918]" /> Top Leaderboard Standings
        </h3>
        <div className="divide-y divide-[#E1E7E3]">
          {leaderboardData.slice(0, 5).map((entry) => (
            <div key={entry.userId} className="flex items-center justify-between py-2.5 text-sm">
              <span className="font-semibold text-[#18231F]">
                #{entry.rank} · {entry.username}
              </span>
              <span className="font-mono text-xs font-bold text-[#087F5B]">
                {entry.points} XP · {entry.accuracy}% acc
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
