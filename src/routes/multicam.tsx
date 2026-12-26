import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Info, Radio } from "lucide-react";

import { BroadcastVideoPlayer } from "@/components/video/BroadcastVideoPlayer";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/multicam")({
  head: () => ({
    meta: [
      { title: "MultiCam | KRIKBUZZ LIVE" },
      {
        name: "description",
        content:
          "Watch authorized broadcast streams and switch camera angles when multiple feeds are configured.",
      },
    ],
  }),
  component: MultiCamPage,
});

function MultiCamPage() {
  return (
    <div className="shell py-8 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-sans text-3xl font-extrabold tracking-tight sm:text-4xl">
            MultiCam & Authorized Streams
          </h1>
          <p className="mt-1.5 text-base text-muted-foreground">
            ECN Continental Cup T20I 2024 Finals Day · Authorized external YouTube broadcast
            (independent of Demo scoring)
          </p>
        </div>
        <div className="flex gap-2.5">
          <Button asChild variant="glass" size="sm">
            <Link to="/match-centre" search={{ mode: "replay", tab: "scorecard" }}>
              Replay Mode <ArrowRight className="size-4" />
            </Link>
          </Button>
          <Button asChild variant="glass" size="sm">
            <Link to="/admin/multicam">
              <Radio className="size-4" />
              Feed Settings
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2.3fr)_minmax(20rem,1fr)]">
        <BroadcastVideoPlayer
          matchId="ecn-2024-finals"
          title="ECN Continental Cup T20I 2024 Finals Day — Authorized YouTube Stream"
          matchStatus="HISTORICAL REPLAY"
        />

        <aside className="ott-panel flex flex-col justify-between space-y-5 rounded-2xl p-6">
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Info className="size-4 text-primary" />
              <h2 className="text-lg font-bold tracking-tight">Configured Feeds</h2>
            </div>
            <div className="rounded-xl border border-primary/40 bg-primary/10 p-4 text-sm">
              <p className="font-semibold text-foreground">Authorized Broadcast (Active)</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Loaded from backend <code className="font-mono">VIDEO_PROVIDER</code> /{" "}
                <code className="font-mono">AUTHORIZED_STREAM_URL</code>.
              </p>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Only one authorized stream is currently configured. Additional camera-angle buttons
              appear automatically once more authorized HLS/YouTube feeds are added on the backend —
              no simulated or duplicate feeds are shown.
            </p>
          </div>

          <Button asChild className="w-full" size="lg">
            <Link to="/match-centre" search={{ mode: "demo", tab: "scorecard" }}>
              Open Demo Match Centre
            </Link>
          </Button>
        </aside>
      </div>
    </div>
  );
}
