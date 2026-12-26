import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { CheckCircle2, Clock, Lock, Vote } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { DemoBadge, Reveal, SectionHeading } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { ApiError, isBackendConfigured, pollsApi } from "@/lib/api";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/polls")({
  component: PollsPage,
});

function PollsPage() {
  const { polls, pollVotes, votePoll } = useKrikbuzz();
  const [countdown, setCountdown] = useState(28);
  const [sourceMode, setSourceMode] = useState<"backend" | "demo">("demo");
  const backendReady = isBackendConfigured();

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown((s) => (s > 0 ? s - 1 : 28));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!backendReady) return;
    let cancelled = false;
    pollsApi
      .list()
      .then((rows) => {
        if (!cancelled && Array.isArray(rows) && rows.length > 0) {
          setSourceMode("backend");
        }
      })
      .catch(() => {
        if (!cancelled) setSourceMode("demo");
      });
    return () => {
      cancelled = true;
    };
  }, [backendReady]);

  async function handleVote(pollId: string, optionId: string, optionLabel: string) {
    if (sourceMode === "backend") {
      try {
        await pollsApi.vote(pollId, optionId);
        votePoll(pollId, optionId);
        toast.success(`Vote saved to server: ${optionLabel}`);
        return;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          toast.error("Please sign in to submit a verified server vote.");
          return;
        }
        if (err instanceof ApiError && err.status === 409) {
          toast.error("You have already voted in this poll.");
          return;
        }
      }
    }
    const ok = votePoll(pollId, optionId);
    if (ok) toast.success(`Vote locked: ${optionLabel}`);
  }

  const openCount = polls.filter((p) => p.status === "open").length;
  const votedCount = Object.keys(pollVotes).length;

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6 lg:px-8">
      <SectionHeading
        eyebrow="Live opinion polls"
        title="Match Polls"
        text="Cast one locked vote per poll and watch crowd splits update immediately. Admins can publish or close polls from the Command Centre."
        action={
          <DemoBadge
            label={
              sourceMode === "backend" ? "Backend-connected polls" : "One vote per poll (demo)"
            }
          />
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="glass rounded-2xl p-5">
          <p className="text-[0.65rem] uppercase tracking-widest text-muted-foreground">
            Open Polls
          </p>
          <p className="mt-1 font-display text-4xl font-bold tabular-nums text-pitch">
            {openCount}
          </p>
        </div>
        <div className="glass rounded-2xl p-5">
          <p className="text-[0.65rem] uppercase tracking-widest text-muted-foreground">
            Your Votes Cast
          </p>
          <p className="mt-1 font-display text-4xl font-bold tabular-nums text-primary-glow">
            {votedCount}
          </p>
        </div>
        <div className="glass rounded-2xl p-5">
          <p className="text-[0.65rem] uppercase tracking-widest text-muted-foreground">
            Next Rapid Close
          </p>
          <p className="mt-1 font-display text-4xl font-bold tabular-nums text-gold">
            00:{String(countdown).padStart(2, "0")}
          </p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {polls.map((poll, idx) => {
          const pickedOptionId = pollVotes[poll.id];
          const totalVotes = poll.options.reduce((sum, o) => sum + o.votes, 0);
          const isClosed = poll.status === "closed";

          return (
            <Reveal
              key={poll.id}
              delay={idx * 0.05}
              className="glass flex flex-col justify-between rounded-3xl p-6"
            >
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-widest",
                      isClosed
                        ? "border-border bg-secondary text-muted-foreground"
                        : "border-pitch/40 bg-pitch/15 text-pitch",
                    )}
                  >
                    {isClosed ? <Lock className="size-3" /> : <Clock className="size-3" />}
                    {isClosed
                      ? "Closed"
                      : poll.id === "poll-3"
                        ? `Closes in ${countdown}s`
                        : poll.closesInLabel}
                  </span>
                  <span className="text-xs font-medium tabular-nums text-muted-foreground">
                    {totalVotes.toLocaleString("en-US")} votes
                  </span>
                </div>

                <h3 className="font-display text-2xl font-bold uppercase leading-tight">
                  {poll.question}
                </h3>

                <div className="mt-5 space-y-3">
                  {poll.options.map((option) => {
                    const pct = totalVotes > 0 ? Math.round((option.votes / totalVotes) * 100) : 0;
                    const chosen = pickedOptionId === option.id;
                    const showResults = Boolean(pickedOptionId) || isClosed;

                    return (
                      <button
                        key={option.id}
                        type="button"
                        disabled={Boolean(pickedOptionId) || isClosed}
                        onClick={() => void handleVote(poll.id, option.id, option.label)}
                        className={cn(
                          "relative w-full overflow-hidden rounded-2xl border p-3.5 text-left transition-all",
                          chosen
                            ? "border-primary/60 bg-primary/15"
                            : showResults
                              ? "border-border/60 bg-background/40"
                              : "border-border bg-background/40 hover:border-primary/40 hover:bg-secondary/60",
                        )}
                      >
                        {showResults ? (
                          <motion.div
                            className={cn(
                              "absolute inset-y-0 left-0 -z-0",
                              chosen ? "bg-primary/25" : "bg-secondary/70",
                            )}
                            initial={{ width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={{ duration: 0.5, ease: "easeOut" }}
                          />
                        ) : null}
                        <div className="relative z-10 flex items-center justify-between gap-3">
                          <span className="flex items-center gap-2 text-sm font-semibold">
                            {chosen ? <CheckCircle2 className="size-4 text-primary-glow" /> : null}
                            {option.label}
                          </span>
                          {showResults ? (
                            <span className="text-sm font-bold tabular-nums">{pct}%</span>
                          ) : (
                            <span className="text-xs text-muted-foreground">Tap to vote</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-border/50 pt-3 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Vote className="size-3.5" />
                  {pickedOptionId
                    ? "Vote locked (single-vote rule)"
                    : isClosed
                      ? "Voting closed"
                      : "Single choice"}
                </span>
                <span>Match 24</span>
              </div>
            </Reveal>
          );
        })}
      </div>

      <div className="glass flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <p className="text-sm text-muted-foreground">
          Want to test publishing a new poll or closing an active poll live?
        </p>
        <Button asChild variant="glass" size="sm">
          <Link to="/admin/polls">Open Admin Poll Management</Link>
        </Button>
      </div>
    </div>
  );
}
