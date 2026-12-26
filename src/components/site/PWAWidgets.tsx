import { Download, WifiOff, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useOnlineStatus, usePWAInstall } from "@/hooks/usePWAInstall";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { formatOvers } from "@/lib/cricket-engine";
import { teams } from "@/lib/demo-data";

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOS, setShowIOS] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <Button variant="glass" size="sm" onClick={() => void install()} className="rounded-full">
        <Download className="size-3.5" />
        {compact ? "Install" : "Install App"}
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        <Button variant="glass" size="sm" onClick={() => setShowIOS(true)} className="rounded-full">
          <Download className="size-3.5" />
          Install iOS
        </Button>
        {showIOS ? (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Install Krikbuzz Live on iOS"
          >
            <div className="glass-strong w-full max-w-sm rounded-2xl p-6">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-2xl font-bold uppercase">
                  Install on iPhone / iPad
                </h3>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowIOS(false)}
                  aria-label="Close"
                >
                  <X className="size-4" />
                </Button>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">
                1. Tap the <strong className="text-foreground">Share</strong> icon in Safari.
                <br />
                2. Select <strong className="text-foreground">Add to Home Screen</strong>.
              </p>
              <Button className="mt-5 w-full" onClick={() => setShowIOS(false)}>
                Got it
              </Button>
            </div>
          </div>
        ) : null}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  const { matchState, lastUpdatedAt } = useKrikbuzz();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 left-4 right-4 z-[60] flex items-center justify-between gap-3 rounded-xl border border-gold/50 bg-background/95 px-4 py-2.5 text-xs shadow-glow md:bottom-4 md:left-auto md:max-w-md"
    >
      <div className="flex items-center gap-2">
        <WifiOff className="size-4 shrink-0 text-gold" />
        <div>
          <p className="font-semibold text-gold">Offline — Cached scoreboard</p>
          <p className="text-muted-foreground">
            {teams[matchState.battingTeam].code} {matchState.totalRuns}/{matchState.wickets} (
            {formatOvers(matchState.legalBalls)}) · Last updated {lastUpdatedAt}
          </p>
        </div>
      </div>
    </div>
  );
}
