import { createFileRoute, Link } from "@tanstack/react-router";
import { Camera, MonitorPlay, Save } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useKrikbuzz } from "@/context/KrikbuzzContext";

export const Route = createFileRoute("/admin/multicam")({
  component: AdminMultiCamPage,
});

function AdminMultiCamPage() {
  const { cameras, toggleCameraActive, updateCameraName } = useKrikbuzz();
  const [draftNames, setDraftNames] = useState<Record<string, string>>(() =>
    Object.fromEntries(cameras.map((c) => [c.id, c.name])),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl font-bold uppercase">Camera Sources</h2>
          <p className="text-sm text-muted-foreground">
            Toggle active angles or rename labels. Live ingest URLs require an HLS/WebRTC video provider.
          </p>
        </div>
        <Button asChild variant="glass" size="sm">
          <Link to="/multicam">
            <MonitorPlay className="size-4" />
            Open Fan MultiCam
          </Link>
        </Button>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {cameras.map((cam) => (
          <div key={cam.id} className="glass overflow-hidden rounded-3xl">
            <div className="relative aspect-video bg-background">
              <img src={cam.previewImage} alt={cam.name} className="size-full object-cover" />
              <div className="absolute left-3 top-3">
                <DemoBadge label={cam.active ? "Active (Still preview)" : "Disabled"} />
              </div>
            </div>
            <div className="space-y-4 p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs uppercase tracking-widest text-muted-foreground">
                  <Camera className="size-3.5" /> {cam.provider}
                </span>
                <div className="flex items-center gap-2 text-xs">
                  <span>{cam.active ? "Enabled" : "Hidden"}</span>
                  <Switch
                    checked={cam.active}
                    onCheckedChange={() => {
                      toggleCameraActive(cam.id);
                      toast.success(`${cam.shortLabel} ${cam.active ? "disabled" : "enabled"}`);
                    }}
                  />
                </div>
              </div>

              <div className="flex gap-2">
                <Input
                  value={draftNames[cam.id] ?? cam.name}
                  onChange={(e) =>
                    setDraftNames((prev) => ({ ...prev, [cam.id]: e.target.value }))
                  }
                />
                <Button
                  variant="glass"
                  onClick={() => {
                    const next = (draftNames[cam.id] ?? cam.name).trim();
                    if (!next) return;
                    updateCameraName(cam.id, next);
                    toast.success("Camera label updated");
                  }}
                >
                  <Save className="size-4" />
                  Save
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Endpoint configured: <strong>No (Provider required)</strong> · {cam.resolutionLabel}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
