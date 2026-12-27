import { createFileRoute, Link } from "@tanstack/react-router";
import { MessageSquare, Vote } from "lucide-react";

import { MatchPulseWidget } from "@/components/match/MatchPulseWidget";
import { Reveal, SectionHeading } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { formatOvers } from "@/lib/cricket-engine";
import { teams } from "@/lib/demo-data";

export const Route = createFileRoute("/fan-pulse")({
  component: FanPulsePage,
});

function FanPulsePage() {
  const { matchState, chatMessages, polls } = useKrikbuzz();

  return (
    <div className="shell space-y-8 py-10">
      <SectionHeading
        eyebrow="Live crowd energy"
        title="Fan Pulse"
        text="Track delivery-based cricket momentum alongside real recorded fan reactions. No fabricated production reaction counts."
      />

      <Reveal>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E1E7E3] bg-white px-5 py-4 shadow-[var(--shadow-card)]">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#087F5B]">
              Simulated Live · Demo Premier League Match 24
            </p>
            <h3 className="font-display text-2xl font-extrabold text-[#18231F]">
              {teams[matchState.battingTeam].code} {matchState.totalRuns}/{matchState.wickets} (
              {formatOvers(matchState.legalBalls)} ov)
            </h3>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm" className="border-[#E1E7E3]">
              <Link to="/community">
                <MessageSquare className="size-4" />
                Join Fan Chat ({chatMessages.length})
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="border-[#E1E7E3]">
              <Link to="/polls">
                <Vote className="size-4" />
                Live Polls ({polls.filter((p) => p.status === "open").length})
              </Link>
            </Button>
          </div>
        </div>

        <MatchPulseWidget matchId="demo" matchState={matchState} isDemo />
      </Reveal>
    </div>
  );
}
