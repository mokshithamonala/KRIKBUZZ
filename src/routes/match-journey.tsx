import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

import { MatchJourneyTimeline } from "@/components/match/MatchJourneyTimeline";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { teams } from "@/lib/demo-data";

export const Route = createFileRoute("/match-journey")({
  head: () => ({
    meta: [
      { title: "Match Journey | KRIKBUZZ LIVE" },
      {
        name: "description",
        content: "Dynamic delivery-by-delivery match journey derived from actual match events.",
      },
    ],
  }),
  component: MatchJourneyPage,
});

function MatchJourneyPage() {
  const { matchState } = useKrikbuzz();
  const bat = teams[matchState.battingTeam];
  const bowl = teams[matchState.bowlingTeam];

  return (
    <div className="shell py-8 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-sans text-3xl font-extrabold tracking-tight sm:text-4xl">
            Match Journey
          </h1>
          <p className="mt-1.5 text-base text-muted-foreground">
            {bat.name} vs {bowl.name} · Player-centric event timeline built from recorded deliveries
          </p>
        </div>
        <Button asChild variant="glass" size="sm">
          <Link to="/match-centre" search={{ mode: "demo", tab: "journey" }}>
            Open in Match Centre
            <ArrowRight className="size-4" />
          </Link>
        </Button>
      </div>

      <MatchJourneyTimeline matchState={matchState} />
    </div>
  );
}
