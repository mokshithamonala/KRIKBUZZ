import { createFileRoute } from "@tanstack/react-router";
import { HelpCircle, Play, Plus, Square } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import type { Quiz } from "@/types/cricket";

export const Route = createFileRoute("/admin/quizzes")({
  component: AdminQuizzesPage,
});

function AdminQuizzesPage() {
  const { quizzes, addQuiz, toggleQuizStatus } = useKrikbuzz();

  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [optA, setOptA] = useState("");
  const [optB, setOptB] = useState("");
  const [optC, setOptC] = useState("");
  const [optD, setOptD] = useState("");
  const [correctIndex, setCorrectIndex] = useState(0);
  const [timeLimitSec, setTimeLimitSec] = useState(15);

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
      <div className="glass space-y-4 rounded-3xl p-6">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold uppercase">
            <Plus className="size-5 text-pitch" /> Create New Quiz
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
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="qz-prompt">Question Prompt</Label>
            <Input
              id="qz-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Enter cricket question..."
            />
          </div>
          <Input value={optA} onChange={(e) => setOptA(e.target.value)} placeholder="Option 1" />
          <Input value={optB} onChange={(e) => setOptB(e.target.value)} placeholder="Option 2" />
          <Input
            value={optC}
            onChange={(e) => setOptC(e.target.value)}
            placeholder="Option 3 (optional)"
          />
          <Input
            value={optD}
            onChange={(e) => setOptD(e.target.value)}
            placeholder="Option 4 (optional)"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-2 text-sm">
            <Label htmlFor="qz-correct">Correct Option #:</Label>
            <select
              id="qz-correct"
              value={correctIndex}
              onChange={(e) => setCorrectIndex(Number(e.target.value))}
              className="rounded-lg border border-border bg-background px-2.5 py-1 text-sm"
            >
              <option value={0}>Option 1</option>
              <option value={1}>Option 2</option>
              <option value={2}>Option 3</option>
              <option value={3}>Option 4</option>
            </select>
          </div>
          <Button onClick={handleCreate}>
            <HelpCircle className="size-4" />
            Publish Quiz
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {quizzes.map((q) => (
          <div key={q.id} className="glass flex flex-col justify-between rounded-2xl p-5">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-widest">
                  {q.category} · {q.status}
                </span>
                <span className="text-xs text-muted-foreground">
                  {q.questions.length} question(s)
                </span>
              </div>
              <h3 className="font-display text-2xl font-bold uppercase">{q.title}</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {q.participants} participants · {q.scheduledFor}
              </p>
            </div>
            <div className="mt-4 flex gap-2">
              {q.status !== "live" ? (
                <Button size="sm" onClick={() => toggleQuizStatus(q.id, "live")}>
                  <Play className="size-3.5" /> Start Live
                </Button>
              ) : (
                <Button
                  variant="glass"
                  size="sm"
                  onClick={() => toggleQuizStatus(q.id, "completed")}
                >
                  <Square className="size-3.5" /> End Quiz
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
