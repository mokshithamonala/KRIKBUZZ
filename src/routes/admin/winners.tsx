import { createFileRoute } from "@tanstack/react-router";
import { Award, CheckCircle2, XCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/winners")({
  component: AdminWinnersPage,
});

function AdminWinnersPage() {
  const { rewardTransactions, verifyTransaction } = useKrikbuzz();
  const [notes, setNotes] = useState<Record<string, string>>({});

  const redemptions = rewardTransactions.filter((t) => t.type === "redeem");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-3xl font-bold uppercase">
            <Award className="size-6 text-gold" /> Winner Verification Queue
          </h2>
          <p className="text-sm text-muted-foreground">
            Review reward redemptions and verify prediction history before approving fulfillment.
            All actions write to Audit Logs.
          </p>
        </div>
        <DemoBadge label="Demo verification ledger" />
      </div>

      <div className="space-y-3">
        {redemptions.length === 0 ? (
          <div className="glass rounded-3xl p-10 text-center text-sm text-muted-foreground">
            No redemptions queued yet. Claim a reward on the Fan Rewards page to see it here.
          </div>
        ) : (
          redemptions.map((tx) => (
            <div
              key={tx.id}
              className="glass flex flex-col gap-4 rounded-2xl p-5 lg:flex-row lg:items-center lg:justify-between"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-widest",
                      tx.verificationStatus === "pending"
                        ? "bg-gold/15 text-gold"
                        : tx.verificationStatus === "approved"
                          ? "bg-pitch/15 text-pitch"
                          : "bg-live/15 text-live",
                    )}
                  >
                    {tx.verificationStatus}
                  </span>
                  <span className="text-xs text-muted-foreground">{tx.date}</span>
                  <span className="font-mono text-xs text-muted-foreground">{tx.id}</span>
                </div>
                <p className="text-base font-semibold">
                  {tx.username} — <span className="text-primary-glow">{tx.rewardName}</span> (
                  {tx.points} pts)
                </p>
                {tx.notes ? (
                  <p className="text-xs text-muted-foreground">Note: {tx.notes}</p>
                ) : null}
              </div>

              {tx.verificationStatus === "pending" ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    value={notes[tx.id] ?? ""}
                    onChange={(e) => setNotes((n) => ({ ...n, [tx.id]: e.target.value }))}
                    placeholder="Admin review note..."
                    className="w-52"
                  />
                  <Button
                    size="sm"
                    onClick={() => {
                      verifyTransaction(tx.id, "approved", notes[tx.id] || "Verified by Admin");
                      toast.success(`Approved ${tx.rewardName}`);
                    }}
                  >
                    <CheckCircle2 className="size-4" /> Approve
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => {
                      verifyTransaction(
                        tx.id,
                        "rejected",
                        notes[tx.id] || "Rejected during integrity check",
                      );
                      toast.success(`Rejected ${tx.rewardName}`);
                    }}
                  >
                    <XCircle className="size-4" /> Reject
                  </Button>
                </div>
              ) : null}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
