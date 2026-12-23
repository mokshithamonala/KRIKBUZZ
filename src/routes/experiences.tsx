import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";

import crowd from "@/assets/cricket-crowd.jpg.asset.json";
import { AskAi } from "@/components/previews/AskAi";
import { BallVision } from "@/components/previews/BallVision";
import { ChatPolls } from "@/components/previews/ChatPolls";
import { FanPulse } from "@/components/previews/FanPulse";
import { features } from "@/components/previews/features";
import { Journey3D } from "@/components/previews/Journey3D";
import { MultiCam } from "@/components/previews/MultiCam";
import { Predictions } from "@/components/previews/Predictions";
import { StatsPreview } from "@/components/previews/StatsPreview";
import { DemoBadge, Reveal } from "@/components/site/primitives";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/experiences")({
  head: () => ({
    meta: [
      { title: "Experiences | KRIKBUZZ LIVE" },
      {
        name: "description",
        content:
          "Preview eight KRIKBUZZ LIVE experiences: Ask the Match AI, MultiCam, Ball Vision, 3D Match Journey, Predictions, Fan Pulse Arena, Chat and Polls, and Stats.",
      },
      { property: "og:title", content: "Experiences | KRIKBUZZ LIVE" },
      {
        property: "og:description",
        content: "Eight interactive previews of how cricket will feel on KRIKBUZZ LIVE.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Experiences,
});

const previews: Record<string, { node: ReactNode; wide?: boolean }> = {
  "ask-ai": { node: <AskAi /> },
  multicam: { node: <MultiCam /> },
  "ball-vision": { node: <BallVision /> },
  "match-journey": { node: <Journey3D /> },
  predictions: { node: <Predictions />, wide: true },
  "fan-pulse": { node: <FanPulse /> },
  "chat-polls": { node: <ChatPolls />, wide: true },
  stats: { node: <StatsPreview />, wide: true },
};

function Experiences() {
  return (
    <>
      <section className="relative isolate overflow-hidden">
        <img
          src={crowd.url}
          alt="Fans celebrating in a floodlit cricket stadium"
          fetchPriority="high"
          className="absolute inset-0 -z-20 size-full object-cover"
        />
        <div className="absolute inset-0 -z-10 bg-linear-to-b from-background/70 via-background/75 to-background" />
        <div className="floodlight -z-10 left-1/3 top-0 size-72 bg-primary/30" />
        <div className="shell py-16 sm:py-24">
          <DemoBadge label="Interactive previews" />
          <h1 className="mt-4 max-w-3xl font-display text-6xl font-bold uppercase leading-[0.92] tracking-wide sm:text-7xl">
            Eight seats. <span className="text-brand">One match.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted-foreground">
            Early looks at what is coming to KRIKBUZZ LIVE. Tap around: everything responds, and
            everything runs on sample data for now.
          </p>
          <nav className="mt-8 flex flex-wrap gap-2" aria-label="Experiences">
            {features.map((f) => (
              <a
                key={f.id}
                href={`#${f.id}`}
                className="glass inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm transition-colors hover:border-primary/60"
              >
                <f.icon className="size-4 text-primary-glow" />
                {f.title}
              </a>
            ))}
          </nav>
        </div>
      </section>

      <section className="shell grid gap-5 pb-8 lg:grid-cols-2">
        {features.map((f, i) => {
          const preview = previews[f.id];
          return (
            <Reveal
              key={f.id}
              delay={(i % 2) * 0.08}
              className={cn(preview?.wide && "lg:col-span-2")}
            >
              <article id={f.id} className="glass flex h-full scroll-mt-24 flex-col rounded-3xl p-5 sm:p-6">
                <header className="mb-5 grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
                  <span className="inline-flex size-11 items-center justify-center rounded-xl bg-brand text-primary-foreground">
                    <f.icon className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-3xl font-bold uppercase leading-none">{f.title}</h2>
                    <p className="mt-1.5 text-sm text-muted-foreground">{f.text}</p>
                  </div>
                  <DemoBadge label="Preview" className="hidden sm:inline-flex" />
                </header>
                <div className="flex-1">{preview?.node}</div>
              </article>
            </Reveal>
          );
        })}
      </section>
    </>
  );
}
