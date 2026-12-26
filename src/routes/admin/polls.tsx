import { createFileRoute } from "@tanstack/react-router";
import { Lock, Plus, Vote } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useKrikbuzz } from "@/context/KrikbuzzContext";

export const Route = createFileRoute("/admin/polls")({
  component: AdminPollsPage,
});

function AdminPollsPage() {
  const { polls, addPoll, closePoll } = useKrikbuzz();
  const [question, setQuestion] = useState("");
  const [opt1, setOpt1] = useState("");
  const [opt2, setOpt2] = useState("");
  const [opt3, setOpt3] = useState("");

  const handlePublish = () => {
    const opts = [opt1, opt2, opt3].map((o) => o.trim()).filter(Boolean);
    if (!question.trim() || opts.length < 2) {
      toast.error("Enter a question and at least 2 options.");
      return;
    }
    addPoll(question, opts);
    setQuestion("");
    setOpt1("");
    setOpt2("");
    setOpt3("");
    toast.success("Poll published to Fan Polls");
  };

  return (
    <div className="space-y-6">
      <div className="glass space-y-4 rounded-3xl p-6">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold uppercase">
            <Plus className="size-5 text-primary-glow" /> Publish Live Poll
          </h2>
          <DemoBadge label="Syncs with /polls" />
        </div>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="pl-q">Poll Question</Label>
            <Input
              id="pl-q"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g., Who bowls the final over?"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input value={opt1} onChange={(e) => setOpt1(e.target.value)} placeholder="Option 1" />
            <Input value={opt2} onChange={(e) => setOpt2(e.target.value)} placeholder="Option 2" />
            <Input
              value={opt3}
              onChange={(e) => setOpt3(e.target.value)}
              placeholder="Option 3 (optional)"
            />
          </div>
          <div className="flex justify-end">
            <Button onClick={handlePublish}>
              <Vote className="size-4" />
              Publish Poll
            </Button>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {polls.map((poll) => {
          const total = poll.options.reduce((s, o) => s + o.votes, 0);
          return (
            <div key={poll.id} className="glass space-y-4 rounded-2xl p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-widest">
                    {poll.status}
                  </span>
                  <h3 className="mt-2 font-display text-xl font-bold uppercase leading-tight">
                    {poll.question}
                  </h3>
                </div>
                {poll.status === "open" ? (
                  <Button
                    variant="glass"
                    size="sm"
                    onClick={() => {
                      closePoll(poll.id);
                      toast.success("Poll closed");
                    }}
                  >
                    <Lock className="size-3.5" /> Close
                  </Button>
                ) : null}
              </div>

              <div className="space-y-2">
                {poll.options.map((o) => {
                  const pct = total > 0 ? Math.round((o.votes / total) * 100) : 0;
                  return (
                    <div key={o.id} className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span>{o.label}</span>
                        <span className="tabular-nums text-muted-foreground">
                          {o.votes} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
