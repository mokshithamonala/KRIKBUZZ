import { createFileRoute } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";

import { Journey3D } from "@/components/previews/Journey3D";
import { DemoBadge, SectionHeading } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { journey } from "@/lib/demo-data";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/match-journey")({
  head: () => ({
    meta: [
      { title: "Match Journey | KRIKBUZZ LIVE" },
      { name: "description", content: "Chronological 3D match journey and Cricket Context Memory turning points." },
    ],
  }),
  component: MatchJourneyPage,
});

function MatchJourneyPage() {
  const { matchState } = useKrikbuzz();
  const [step, setStep] = useState(journey.length - 1);
  const [mode, setMode] = useState<"3d" | "2d">("3d");
  const current = journey[step] ?? journey[0]!;

  return (
    <div className="shell py-10 sm:py-14 space-y-6">
      <SectionHeading
        eyebrow="Story & Context Memory"
        title="Match Journey — 3D & Timeline"
        text="Scrub backward and forward through turning points, wickets, milestones, and partnerships."
        action={
          <div className="flex gap-1 rounded-full bg-secondary p-1">
            <button
              type="button"
              onClick={() => setMode("3d")}
              className={cn("rounded-full px-3 py-1 text-xs font-semibold", mode === "3d" ? "bg-brand text-primary-foreground" : "text-muted-foreground")}
            >
              3D Tilt
            </button>
            <button
              type="button"
              onClick={() => setMode("2d")}
              className={cn("rounded-full px-3 py-1 text-xs font-semibold", mode === "2d" ? "bg-brand text-primary-foreground" : "text-muted-foreground")}
            >
              2D Fallback
            </button>
          </div>
        }
      />

      <div className="glass rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-bold uppercase">Progression Visualization</h2>
          <DemoBadge label="Sample match journey" />
        </div>
        {mode === "3d" ? (
          <Journey3D />
        ) : (
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
            {matchState.overTotals.map((r, i) => (
              <div key={i} className="rounded-lg bg-background/60 p-2 text-center">
                <p className="text-[0.65rem] text-muted-foreground">Ov {i + 1}</p>
                <p className={cn("font-display text-2xl font-bold", r >= 12 ? "text-pitch" : "text-primary-glow")}>{r}</p>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/10 p-4">
          <Button variant="glass" size="icon" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0} aria-label="Previous moment">
            <ChevronLeft className="size-4" />
          </Button>
          <div className="min-w-0 flex-1 text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-pitch">{current.over}</p>
            <h3 className="font-display text-2xl font-bold uppercase">{current.title}</h3>
            <p className="text-xs text-muted-foreground">{current.text}</p>
          </div>
          <Button variant="glass" size="icon" onClick={() => setStep((s) => Math.min(journey.length - 1, s + 1))} disabled={step === journey.length - 1} aria-label="Next moment">
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      <section>
        <h2 className="mb-4 font-display text-3xl font-bold uppercase">Cricket Context Memory</h2>
        <ol className="relative ml-3 space-y-4 border-l border-primary/40 pl-6">
          {journey.map((j, i) => (
            <li
              key={j.title}
              onClick={() => setStep(i)}
              className={cn(
                "glass cursor-pointer rounded-2xl p-4 transition-colors",
                i === step && "border-primary bg-primary/10",
              )}
            >
              <span className="absolute -left-[0.42rem] mt-1.5 size-3 rounded-full bg-brand" />
              <p className="text-xs font-semibold uppercase tracking-widest text-pitch">{j.over}</p>
              <p className="font-display text-2xl font-bold uppercase">{j.title}</p>
              <p className="text-sm text-muted-foreground">{j.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
