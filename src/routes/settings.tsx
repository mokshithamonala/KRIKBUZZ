import { createFileRoute } from "@tanstack/react-router";
import { Bell, Clock, Globe, RotateCcw, Shield, Sparkles, Wifi } from "lucide-react";
import { toast } from "sonner";

import { PWAInstallButton } from "@/components/site/PWAWidgets";
import { DemoBadge, Reveal, SectionHeading } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { commentaryLanguageLabels, commentaryStyleLabels } from "@/data/platform-data";
import { cn } from "@/lib/utils";
import type {
  CommentaryLanguage,
  CommentaryStyle,
  ConnectivityMode,
  ExplanationLevel,
  NotificationCategory,
} from "@/types/cricket";

export const Route = createFileRoute("/settings")({
  component: SettingsPage,
});

const STYLES = Object.keys(commentaryStyleLabels) as CommentaryStyle[];
const LANGS = Object.keys(commentaryLanguageLabels) as CommentaryLanguage[];
const LEVELS: { value: ExplanationLevel; label: string; desc: string }[] = [
  { value: "beginner", label: "Beginner", desc: "Plain-language explanations with zero jargon" },
  { value: "intermediate", label: "Intermediate", desc: "Balanced tactical & statistical context" },
  { value: "expert", label: "Expert", desc: "Matchups, lengths, win-probability levers" },
];
const CONNECTIVITY: { value: ConnectivityMode; label: string; desc: string }[] = [
  { value: "NORMAL", label: "Normal", desc: "Full charts, animations, and rich previews" },
  { value: "DATA_SAVER", label: "Data Saver", desc: "Reduced imagery and lighter updates" },
  {
    value: "EMERGENCY",
    label: "Emergency",
    desc: "Essential live score, overs, and required rate only",
  },
];
const NOTIF_LABELS: { key: NotificationCategory; label: string }[] = [
  { key: "wicket", label: "Wickets" },
  { key: "boundary", label: "Fours & Sixes" },
  { key: "milestone", label: "Player Milestones" },
  { key: "match-start", label: "Match Start" },
  { key: "match-result", label: "Match Results" },
  { key: "prediction", label: "Prediction Settlements" },
  { key: "quiz", label: "Quiz Alerts" },
  { key: "reward", label: "Reward Wallet" },
  { key: "community", label: "Community Replies" },
  { key: "team", label: "Favourite Team News" },
];

function SettingsPage() {
  const { preferences, updatePreferences, updateSpoiler, manualRevealedIds, resetReveals } =
    useKrikbuzz();

  return (
    <div className="shell-reading space-y-8 py-8 sm:py-10">
      <SectionHeading
        eyebrow="Personalize your experience"
        title="Settings"
        text="All controls persist locally in your browser. Changes apply instantly across Home, Match Centre, Ask AI, and Notifications."
        action={<DemoBadge label="Saved to localStorage" />}
      />

      {/* Spoiler Shield */}
      <Reveal className="glass space-y-5 rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex size-10 items-center justify-center rounded-xl bg-purple/15 text-purple">
              <Shield className="size-5" />
            </span>
            <div>
              <h3 className="font-display text-2xl font-bold uppercase">Spoiler Shield</h3>
              <p className="text-xs text-muted-foreground">
                Mask scores, wickets, boundaries, and results until you manually reveal them.
              </p>
            </div>
          </div>
          <Switch
            checked={preferences.spoiler.enabled}
            onCheckedChange={(v) => {
              updateSpoiler({ enabled: v });
              toast.success(v ? "Spoiler Shield enabled" : "Spoiler Shield disabled");
            }}
            aria-label="Enable Spoiler Shield"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(
            [
              ["hideLiveScores", "Hide live scores"],
              ["hideWickets", "Hide wickets"],
              ["hideBoundaries", "Hide boundaries"],
              ["hideResults", "Hide final results"],
              ["hideSummaries", "Hide match summaries"],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex cursor-pointer items-center justify-between rounded-xl border border-border/60 bg-background/40 px-3.5 py-2.5 text-sm"
            >
              <span>{label}</span>
              <Switch
                checked={preferences.spoiler[key]}
                onCheckedChange={(v) => updateSpoiler({ [key]: v })}
              />
            </label>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-4">
          <div className="w-full max-w-xs space-y-2">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">
              Spoiler delay: {preferences.spoiler.delayMinutes} min
            </Label>
            <Slider
              value={[preferences.spoiler.delayMinutes]}
              min={0}
              max={60}
              step={5}
              onValueChange={([v]) => updateSpoiler({ delayMinutes: v ?? 0 })}
            />
          </div>
          <Button
            variant="glass"
            size="sm"
            onClick={() => {
              resetReveals();
              toast.success("All revealed matches masked again");
            }}
          >
            <RotateCcw className="size-3.5" />
            Reset Reveals ({manualRevealedIds.size})
          </Button>
        </div>
      </Reveal>

      {/* Personalized Commentary & AI */}
      <Reveal delay={0.05} className="glass space-y-6 rounded-3xl p-6">
        <div className="flex items-center gap-3">
          <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primary/15 text-primary-glow">
            <Sparkles className="size-5" />
          </span>
          <div>
            <h3 className="font-display text-2xl font-bold uppercase">Commentary & AI Explainer</h3>
            <p className="text-xs text-muted-foreground">
              Choose commentary tone, preferred language, and AI explanation depth.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <Label>Commentary Style</Label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {STYLES.map((style) => (
              <button
                key={style}
                type="button"
                onClick={() => updatePreferences({ commentaryStyle: style })}
                className={cn(
                  "rounded-xl border px-3 py-2 text-sm font-medium transition-colors",
                  preferences.commentaryStyle === style
                    ? "border-primary bg-primary/20 text-primary-glow"
                    : "border-border bg-background/40 text-muted-foreground hover:text-foreground",
                )}
              >
                {commentaryStyleLabels[style]}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <Label className="flex items-center gap-1.5">
            <Globe className="size-3.5" /> Commentary Language (Demo tags)
          </Label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {LANGS.map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => updatePreferences({ commentaryLanguage: lang })}
                className={cn(
                  "rounded-xl border px-3 py-2 text-sm font-medium transition-colors",
                  preferences.commentaryLanguage === lang
                    ? "border-pitch bg-pitch/15 text-pitch"
                    : "border-border bg-background/40 text-muted-foreground hover:text-foreground",
                )}
              >
                {commentaryLanguageLabels[lang]}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <Label>AI Explanation Depth</Label>
          <div className="grid gap-3 sm:grid-cols-3">
            {LEVELS.map((lvl) => (
              <button
                key={lvl.value}
                type="button"
                onClick={() => updatePreferences({ explanationLevel: lvl.value })}
                className={cn(
                  "rounded-2xl border p-3.5 text-left transition-colors",
                  preferences.explanationLevel === lvl.value
                    ? "border-primary bg-primary/15"
                    : "border-border bg-background/40 hover:bg-secondary/50",
                )}
              >
                <p className="font-semibold">{lvl.label}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{lvl.desc}</p>
              </button>
            ))}
          </div>
        </div>
      </Reveal>

      {/* Connectivity & Delay Assistant */}
      <Reveal delay={0.1} className="glass space-y-6 rounded-3xl p-6">
        <div className="flex items-center gap-3">
          <span className="inline-flex size-10 items-center justify-center rounded-xl bg-gold/15 text-gold">
            <Wifi className="size-5" />
          </span>
          <div>
            <h3 className="font-display text-2xl font-bold uppercase">
              Low Internet Mode & Delay Sync
            </h3>
            <p className="text-xs text-muted-foreground">
              Optimize for weak stadium networks or align updates with your TV stream.
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {CONNECTIVITY.map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => updatePreferences({ connectivityMode: m.value })}
              className={cn(
                "rounded-2xl border p-3.5 text-left transition-colors",
                preferences.connectivityMode === m.value
                  ? "border-gold bg-gold/15"
                  : "border-border bg-background/40 hover:bg-secondary/50",
              )}
            >
              <p className="font-semibold">{m.label}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{m.desc}</p>
            </button>
          ))}
        </div>

        <div className="space-y-2 border-t border-border/60 pt-4">
          <Label className="flex items-center gap-1.5">
            <Clock className="size-3.5" /> Match Delay Assistant: {preferences.timelineDelaySeconds}
            s behind live
          </Label>
          <Slider
            value={[preferences.timelineDelaySeconds]}
            min={0}
            max={120}
            step={5}
            onValueChange={([v]) => updatePreferences({ timelineDelaySeconds: v ?? 0 })}
          />
          <p className="text-xs text-muted-foreground">
            Delays alert reveal cues in Match Centre to match OTT/satellite broadcast lag.
          </p>
        </div>
      </Reveal>

      {/* Notification Categories & PWA */}
      <Reveal delay={0.14} className="glass space-y-5 rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex size-10 items-center justify-center rounded-xl bg-pitch/15 text-pitch">
              <Bell className="size-5" />
            </span>
            <div>
              <h3 className="font-display text-2xl font-bold uppercase">
                Notification Preferences
              </h3>
              <p className="text-xs text-muted-foreground">
                Toggle individual alert categories and Quiet Mode.
              </p>
            </div>
          </div>
          <PWAInstallButton />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {NOTIF_LABELS.map((item) => (
            <label
              key={item.key}
              className="flex cursor-pointer items-center justify-between rounded-xl border border-border/60 bg-background/40 px-3.5 py-2.5 text-sm"
            >
              <span>{item.label}</span>
              <Switch
                checked={preferences.notificationCategories[item.key]}
                onCheckedChange={(v) =>
                  updatePreferences({
                    notificationCategories: {
                      ...preferences.notificationCategories,
                      [item.key]: v,
                    },
                  })
                }
              />
            </label>
          ))}
        </div>
      </Reveal>
    </div>
  );
}
