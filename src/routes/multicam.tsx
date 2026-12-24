import { createFileRoute, Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import {
  Camera,
  Code2,
  Info,
  Maximize2,
  Radio,
  ShieldAlert,
  VideoOff,
} from "lucide-react";
import { useState } from "react";

import { MultiCam } from "@/components/previews/MultiCam";
import { DemoBadge, Reveal, SectionHeading } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/multicam")({
  component: MultiCamPage,
});

function MultiCamPage() {
  const { cameras, preferences } = useKrikbuzz();
  const visibleCams = cameras.filter((c) => c.active);
  const [selectedId, setSelectedId] = useState(visibleCams[0]?.id ?? cameras[0]?.id ?? "cam-spider");

  const activeCam = visibleCams.find((c) => c.id === selectedId) ?? visibleCams[0] ?? cameras[0];

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-10 sm:px-6 lg:px-8">
      <SectionHeading
        eyebrow="Multi-angle viewer"
        title="MultiCam"
        text="Inspect 4 curated stadium angles with instant switching. Honest status: real HLS/WebRTC video feeds require a licensed streaming provider."
        action={<DemoBadge label="Still preview · Video provider required" />}
      />

      {preferences.connectivityMode !== "NORMAL" ? (
        <div className="rounded-2xl border border-gold/40 bg-gold/10 px-4 py-3 text-sm text-gold">
          <span className="inline-flex items-center gap-2 font-semibold">
            <ShieldAlert className="size-4 shrink-0" />
            {preferences.connectivityMode} Mode active — high-bandwidth streaming previews stay paused as still frames.
          </span>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        <Reveal className="glass rounded-3xl p-5 lg:col-span-8">
          {activeCam && activeCam.active ? (
            <div className="space-y-4">
              <div className="relative aspect-video overflow-hidden rounded-2xl bg-background">
                <AnimatePresence mode="wait">
                  <motion.img
                    key={activeCam.id}
                    src={activeCam.previewImage}
                    alt={`${activeCam.name} static preview frame`}
                    className="absolute inset-0 size-full object-cover"
                    initial={{ opacity: 0, scale: 1.03 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.35 }}
                  />
                </AnimatePresence>
                <div className="absolute inset-0 bg-linear-to-t from-background/90 via-transparent to-background/35" />
                <div className="absolute left-4 top-4 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-background/80 px-3 py-1 text-xs font-semibold uppercase tracking-wider">
                    <Camera className="size-3.5 text-primary-glow" />
                    {activeCam.shortLabel}
                  </span>
                  <span className="rounded-full border border-gold/40 bg-gold/20 px-2.5 py-1 text-[0.65rem] font-semibold uppercase tracking-widest text-gold">
                    Still preview — not live video
                  </span>
                </div>

                <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h3 className="font-display text-3xl font-bold uppercase leading-none">{activeCam.name}</h3>
                    <p className="mt-1 text-sm text-foreground/85">{activeCam.description}</p>
                  </div>
                  <div className="rounded-xl bg-background/80 px-3 py-2 text-right text-xs">
                    <p className="text-muted-foreground">Stream status</p>
                    <p className="font-semibold text-gold">{activeCam.resolutionLabel}</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {visibleCams.map((cam) => {
                  const isActive = cam.id === activeCam.id;
                  return (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => setSelectedId(cam.id)}
                      className={cn(
                        "group relative overflow-hidden rounded-xl border-2 text-left transition-all",
                        isActive ? "border-primary shadow-glow" : "border-border/60 opacity-75 hover:opacity-100",
                      )}
                    >
                      <div className="relative aspect-video">
                        <img src={cam.previewImage} alt="" className="size-full object-cover" />
                        <div className="absolute inset-0 bg-gradient-to-t from-background/90 via-transparent" />
                        <span className="absolute bottom-1.5 left-2 right-2 truncate text-[0.68rem] font-semibold">
                          {cam.shortLabel}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex aspect-video flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-background/40 p-6 text-center">
              <VideoOff className="mb-3 size-10 text-muted-foreground" />
              <p className="font-display text-2xl font-bold uppercase">All Cameras Disabled</p>
              <p className="mt-1 text-sm text-muted-foreground">Re-enable camera feeds from Admin MultiCam Management.</p>
            </div>
          )}
        </Reveal>

        <div className="space-y-5 lg:col-span-4">
          <div className="glass rounded-3xl p-5">
            <p className="mb-3 flex items-center gap-1.5 text-[0.65rem] font-semibold uppercase tracking-widest text-pitch">
              <Maximize2 className="size-3.5" />
              Interactive Widget Preview
            </p>
            <MultiCam />
          </div>

          <div className="glass rounded-3xl p-5">
            <h3 className="flex items-center gap-2 font-display text-xl font-bold uppercase">
              <Code2 className="size-4 text-primary-glow" />
              Video Provider Contract
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Backend-ready streaming interface awaiting licensed HLS or WebRTC ingest credentials. No fake video playback is simulated.
            </p>
            <pre className="mt-3 overflow-x-auto rounded-xl bg-background/70 p-3 text-[0.68rem] text-primary-glow">
{`interface StreamSource {
  id: string;
  protocol: "HLS" | "WebRTC";
  manifestUrl: string;
  drmToken?: string;
  latencyTargetMs: number;
}`}
            </pre>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild variant="glass" size="sm">
                <Link to="/admin/multicam">
                  <Radio className="size-3.5" />
                  Manage Angles
                </Link>
              </Button>
              <Button asChild variant="ghost" size="sm">
                <Link to="/match-centre">
                  <Info className="size-3.5" />
                  Match Centre
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
