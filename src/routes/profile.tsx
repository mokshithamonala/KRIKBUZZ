import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Award,
  CheckCircle2,
  Gift,
  Heart,
  Save,
  Star,
  Target,
  Trophy,
  User as UserIcon,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { DemoBadge, Reveal, SectionHeading } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { achievementBadges, FAN_LEVELS, playersCatalog } from "@/data/platform-data";
import { ApiError, isBackendConfigured, usersApi } from "@/lib/api";
import { teams, type TeamCode } from "@/lib/demo-data";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/profile")({
  component: ProfilePage,
});

const TEAM_CODES = Object.keys(teams) as TeamCode[];

function ProfilePage() {
  const { user, updateProfile, rewardBalance, predictions, quizScores, isAuthenticated } =
    useKrikbuzz();

  const [displayName, setDisplayName] = useState(user.displayName);
  const [username, setUsername] = useState(user.username);
  const [bio, setBio] = useState(user.bio);

  const toggleTeam = (code: TeamCode) => {
    const exists = user.favouriteTeams.includes(code);
    updateProfile({
      favouriteTeams: exists
        ? user.favouriteTeams.filter((t) => t !== code)
        : [...user.favouriteTeams, code],
    });
  };

  const togglePlayer = (name: string) => {
    const exists = user.favouritePlayers.includes(name);
    updateProfile({
      favouritePlayers: exists
        ? user.favouritePlayers.filter((p) => p !== name)
        : [...user.favouritePlayers, name],
    });
  };

  const currentLevelIdx = FAN_LEVELS.reduce(
    (idx, lvl, i) => (rewardBalance >= lvl.minPoints ? i : idx),
    0,
  );
  const currentLevel = FAN_LEVELS[currentLevelIdx] ?? FAN_LEVELS[0]!;
  const levelPct = Math.min(
    100,
    Math.round(
      ((rewardBalance - currentLevel.minPoints) /
        Math.max(1, currentLevel.nextPoints - currentLevel.minPoints)) *
        100,
    ),
  );

  const unlockedBadges = achievementBadges.filter((b) => b.unlocked);

  const backendReady = isBackendConfigured();

  const handleSave = async () => {
    if (!displayName.trim() || !username.trim()) {
      toast.error("Display name and username are required.");
      return;
    }
    const patch = {
      displayName: displayName.trim(),
      username: username.trim(),
      bio: bio.trim(),
    };
    updateProfile(patch);
    if (backendReady) {
      try {
        await usersApi.updateMe({
          display_name: patch.displayName,
          username: patch.username,
          bio: patch.bio,
        });
        toast.success("Profile saved to backend database.");
        return;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          toast.error("Updated locally — sign in to save changes to your account.");
          return;
        }
      }
    }
    toast.success("Profile updated locally (demo session).");
  };

  return (
    <div className="shell space-y-10 py-8 sm:py-10">
      <SectionHeading
        eyebrow="Fan identity"
        title="Profile"
        text="Manage your supporter identity, favourite franchises and players, earned badges, and wallet summary."
        action={
          <DemoBadge
            label={
              backendReady && isAuthenticated
                ? `Connected ${user.role}`
                : isAuthenticated
                  ? `Demo ${user.role}`
                  : "Signed out"
            }
          />
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <Reveal className="glass space-y-6 rounded-3xl p-6 lg:col-span-5">
          <div className="flex items-center gap-4">
            <div className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-brand font-display text-3xl font-bold text-primary-foreground shadow-glow">
              {user.avatarInitials}
            </div>
            <div className="min-w-0">
              <h3 className="truncate font-display text-3xl font-bold uppercase leading-none">
                {user.displayName}
              </h3>
              <p className="mt-1 truncate text-sm text-muted-foreground">@{user.username}</p>
              <div className="mt-1.5 flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-gold/15 px-2.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wider text-gold">
                  <Award className="size-3" />
                  {currentLevel.name}
                </span>
                {user.verifiedEmail ? (
                  <span className="inline-flex items-center gap-1 text-[0.65rem] text-pitch">
                    <CheckCircle2 className="size-3" /> Verified (demo)
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-border/60 bg-background/40 p-4">
            <div className="mb-1.5 flex justify-between text-xs font-semibold">
              <span>{currentLevel.name} Progress</span>
              <span className="tabular-nums text-gold">
                {rewardBalance} / {currentLevel.nextPoints} pts
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full rounded-full bg-brand transition-all"
                style={{ width: `${levelPct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-background/40 p-3.5">
              <p className="flex items-center gap-1 text-[0.65rem] uppercase tracking-widest text-muted-foreground">
                <Gift className="size-3 text-gold" /> Wallet
              </p>
              <p className="mt-1 font-display text-3xl font-bold tabular-nums text-gold">
                {rewardBalance}
              </p>
            </div>
            <div className="rounded-2xl bg-background/40 p-3.5">
              <p className="flex items-center gap-1 text-[0.65rem] uppercase tracking-widest text-muted-foreground">
                <Target className="size-3 text-primary-glow" /> Predictions
              </p>
              <p className="mt-1 font-display text-3xl font-bold tabular-nums">
                {predictions.length}
              </p>
            </div>
            <div className="rounded-2xl bg-background/40 p-3.5">
              <p className="flex items-center gap-1 text-[0.65rem] uppercase tracking-widest text-muted-foreground">
                <Trophy className="size-3 text-pitch" /> Quizzes
              </p>
              <p className="mt-1 font-display text-3xl font-bold tabular-nums">
                {user.quizzesCompleted + Object.keys(quizScores).length}
              </p>
            </div>
            <div className="rounded-2xl bg-background/40 p-3.5">
              <p className="flex items-center gap-1 text-[0.65rem] uppercase tracking-widest text-muted-foreground">
                <Star className="size-3 text-purple" /> Accuracy
              </p>
              <p className="mt-1 font-display text-3xl font-bold tabular-nums">
                {user.predictionAccuracy}%
              </p>
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Unlocked Badges ({unlockedBadges.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {unlockedBadges.map((b) => (
                <span
                  key={b.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-pitch/35 bg-pitch/10 px-3 py-1 text-xs font-medium text-pitch"
                >
                  <Award className="size-3" />
                  {b.name}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <Button asChild variant="glass" size="sm">
              <Link to="/rewards">Open Rewards Wallet</Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link to="/settings">Preferences</Link>
            </Button>
          </div>
        </Reveal>

        <Reveal delay={0.08} className="glass space-y-6 rounded-3xl p-6 lg:col-span-7">
          <div className="flex items-center gap-2">
            <UserIcon className="size-5 text-primary-glow" />
            <h3 className="font-display text-2xl font-bold uppercase">Edit Identity</h3>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="prof-display">Display Name</Label>
              <Input
                id="prof-display"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prof-user">Username</Label>
              <Input
                id="prof-user"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prof-bio">Supporter Bio</Label>
            <Textarea
              id="prof-bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={3}
              maxLength={200}
            />
          </div>

          <div className="space-y-2.5">
            <Label className="flex items-center gap-1.5">
              <Heart className="size-3.5 text-live" /> Favourite Teams
            </Label>
            <div className="flex flex-wrap gap-2">
              {TEAM_CODES.map((code) => {
                const selected = user.favouriteTeams.includes(code);
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => toggleTeam(code)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                      selected
                        ? "border-primary bg-primary/20 text-primary-glow"
                        : "border-border bg-background/40 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {teams[code].name} ({code})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            <Label>Favourite Players</Label>
            <div className="flex flex-wrap gap-2">
              {playersCatalog.map((player) => {
                const selected = user.favouritePlayers.includes(player.name);
                return (
                  <button
                    key={player.id}
                    type="button"
                    onClick={() => togglePlayer(player.name)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                      selected
                        ? "border-pitch bg-pitch/15 text-pitch"
                        : "border-border bg-background/40 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {player.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-border/60 pt-4">
            <p className="text-xs text-muted-foreground">
              Stored in client session state (demo mode).
            </p>
            <Button onClick={handleSave}>
              <Save className="size-4" />
              Save Profile
            </Button>
          </div>
        </Reveal>
      </div>
    </div>
  );
}
