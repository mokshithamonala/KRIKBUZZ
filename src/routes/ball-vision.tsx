import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

import { BallVisionAnalytics } from "@/components/match/BallVisionAnalytics";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { teams } from "@/lib/demo-data";

export const Route = createFileRoute("/ball-vision")({
  head: () => ({
    meta: [
      { title: "Ball Vision | KRIKBUZZ LIVE" },
      {
        name: "description",
        content:
          "Event-based cricket analytics: Manhattan, Worm, Run Rate, Outcome Mix, and Partnerships.",
      },
    ],
  }),
  component: BallVisionPage,
});

function BallVisionPage() {
  const { matchState } = useKrikbuzz();
  const bat = teams[matchState.battingTeam];
  const bowl = teams[matchState.bowlingTeam];

  return (
    <div className="shell py-8 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-sans text-3xl font-extrabold tracking-tight sm:text-4xl">
            Ball Vision & Analytics
          </h1>
          <p className="mt-1.5 text-base text-muted-foreground">
            {bat.name} vs {bowl.name} · Scoring progression, pressure indices, and delivery
            breakdown
          </p>
        </div>
        <Button asChild variant="glass" size="sm">
          <Link to="/match-centre" search={{ mode: "demo", tab: "ball-vision" }}>
            Open in Match Centre
            <ArrowRight className="size-4" />
          </Link>
        </Button>
      </div>

      <BallVisionAnalytics matchState={matchState} />
    </div>
  );
}
