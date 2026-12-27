import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  Award,
  CheckCircle2,
  Gift,
  Heart,
  HelpCircle,
  Save,
  Star,
  Target,
  Trophy,
  User as UserIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { FanAvatar } from "@/components/site/FanAvatar";
import { AnimatedNumber, DemoBadge, Reveal, SectionHeading } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { achievementBadges, FAN_LEVELS, playersCatalog } from "@/data/platform-data";
import { ApiError, usersApi } from "@/lib/api";
import { teams, type TeamCode } from "@/lib/demo-data";
import { cn } from "@/lib/utils";

type ProfileTab =
  "overview" | "predictions" | "quizzes" | "achievements" | "rewards" | "activity" | "settings";

const PROFILE_TABS: { id: ProfileTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "predictions", label: "Predictions" },
  { id: "quizzes", label: "Quiz History" },
  { id: "achievements", label: "Achievements" },
  { id: "rewards", label: "Rewards & Goodies" },
  { id: "activity", label: "Activity" },
  { id: "settings", label: "Identity & Teams" },
];

export const Route = createFileRoute("/profile")({
  validateSearch: (search: Record<string, unknown>): { tab?: ProfileTab } => {
    const raw = search["tab"];
    if (typeof raw === "string" && PROFILE_TABS.some((t) => t.id === raw)) {
      return { tab: raw as ProfileTab };
    }
    return {};
  },
  head: () => ({
    meta: [
      { title: "Profile Dashboard | KRIKBUZZ LIVE" },
      {
        name: "description",
        content:
          "Personal KRIKBUZZ LIVE fan dashboard with predictions, quiz history, goodies, XP, and settings.",
      },
    ],
  }),
  component: ProfilePage,
});

const TEAM_CODES = Object.keys(teams) as TeamCode[];

function ProfilePage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const {
    user,
    updateProfile,
    rewardBalance,
    predictions,
    quizzes,
    quizScores,
    quizAttempts,
    userAchievements,
    dashboardStats,
    schemaNotice,
    rewardTransactions,
    notifications,
    recentActivity,
    isAuthenticated,
    isDemoAccount,
    demoSessionId,
    leaderboardRank,
    accountCreatedAt,
    refreshUserDashboard,
  } = useKrikbuzz();

  const activeTab: ProfileTab = search.tab ?? "overview";

  const [displayName, setDisplayName] = useState(user.displayName);
  const [username, setUsername] = useState(user.username);
  const [bio, setBio] = useState(user.bio);

  useEffect(() => {
    setDisplayName(user.displayName);
    setUsername(user.username);
    setBio(user.bio);
  }, [user.bio, user.displayName, user.username]);

  const setTab = (tab: ProfileTab) => {
    void navigate({ to: ".", search: { tab }, replace: true, resetScroll: false });
  };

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

  const displayedAchievements = isDemoAccount
    ? achievementBadges
    : userAchievements.length > 0
      ? userAchievements.map((a) => ({
          id: a.id,
          name: a.name,
          description: a.description,
          progress: a.progress,
          target: a.target,
          unlocked: a.unlocked,
        }))
      : achievementBadges.map((b) => ({ ...b, progress: 0, unlocked: false }));

  const unlockedBadges = displayedAchievements.filter((b) => b.unlocked);
  const totalPredictionsCount = isDemoAccount
    ? predictions.length
    : (dashboardStats?.predictions_count ?? predictions.length);
  const correctPredictionsCount = isDemoAccount
    ? predictions.filter((p) => p.status === "CORRECT").length
    : (dashboardStats?.correct_predictions ??
      predictions.filter((p) => p.status === "CORRECT").length);
  const settledPredictionsCount = isDemoAccount
    ? predictions.filter((p) => p.actualRuns !== undefined).length
    : (dashboardStats?.settled_predictions_count ??
      predictions.filter((p) => p.actualRuns !== undefined).length);
  const predictionAccuracyLabel =
    settledPredictionsCount > 0
      ? `${
          isDemoAccount
            ? Math.round((correctPredictionsCount / settledPredictionsCount) * 100)
            : (dashboardStats?.prediction_accuracy ??
              Math.round((correctPredictionsCount / settledPredictionsCount) * 100))
        }%`
      : "Not available";
  const predictionPointsCount = isDemoAccount
    ? predictions.reduce((s, p) => s + (p.pointsAwarded ?? 0), 0)
    : (dashboardStats?.prediction_points ??
      predictions.reduce((s, p) => s + (p.pointsAwarded ?? 0), 0));
  const quizzesCompletedCount = isDemoAccount
    ? Object.keys(quizScores).length + user.quizzesCompleted
    : (dashboardStats?.quiz_attempts_count ?? quizAttempts.length);
  const quizXpTotal = isDemoAccount
    ? Object.values(quizScores).reduce((s, n) => s + n, 0)
    : (dashboardStats?.quiz_xp ?? 0);
  const goodiesCount = isDemoAccount
    ? rewardTransactions.filter((t) => t.type === "redeem" && t.verificationStatus !== "rejected")
        .length
    : (dashboardStats?.goodies_collected ?? 0);
  const rewardsUnlockedCount = isDemoAccount
    ? rewardTransactions.filter((t) => t.type === "redeem" && t.verificationStatus !== "rejected")
        .length
    : (dashboardStats?.rewards_unlocked ?? 0);
  const accountTypeLabel = isDemoAccount
    ? "Demo Account"
    : user.role === "ADMIN"
      ? "Administrator"
      : "Registered Fan";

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
    if (isAuthenticated) {
      try {
        await usersApi.updateMe({
          display_name: patch.displayName,
          username: patch.username,
          bio: patch.bio,
          favourite_teams: user.favouriteTeams,
          favourite_players: user.favouritePlayers,
        });
        updateProfile(patch);
        await refreshUserDashboard();
        toast.success("Profile saved to Supabase database.");
        return;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          toast.error("Sign in again to save profile changes.");
          return;
        }
        toast.error(err instanceof Error ? err.message : "Unable to save profile.");
        return;
      }
    }
    updateProfile(patch);
    toast.success("Profile updated in your isolated demo session.");
  };

  return (
    <div className="shell space-y-8 py-8 sm:py-10">
      <SectionHeading
        eyebrow={isDemoAccount ? "Isolated Demo Account" : "Authenticated Fan Profile"}
        title="Profile Dashboard"
        text="View your personal predictions, quiz attempts, virtual goodies, XP rank, recent activity, and supporter settings."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <DemoBadge
              label={
                isDemoAccount
                  ? `Demo Account${demoSessionId ? ` · ${demoSessionId.slice(0, 12)}` : ""}`
                  : `Verified ${user.role}`
              }
            />
            {isDemoAccount ? (
              <Button asChild size="sm" className="bg-[#087F5B] text-white hover:bg-[#06684A]">
                <Link to="/auth" search={{ mode: "signup" }}>
                  Create Real Account
                </Link>
              </Button>
            ) : null}
          </div>
        }
      />

      {/* Profile Header Summary + Incremental KPIs */}
      <Reveal className="ott-panel rounded-2xl p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <FanAvatar isDemoAccount={isDemoAccount} initials={user.avatarInitials} size="lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate font-display text-3xl font-extrabold uppercase leading-none text-[#18231F]">
                  {user.displayName}
                </h2>
                {isDemoAccount ? (
                  <span className="rounded-full bg-[#087F5B]/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#087F5B]">
                    Demo Account
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F3EE] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#173D32]">
                    <CheckCircle2 className="size-3" /> {accountTypeLabel}
                  </span>
                )}
              </div>
              <p className="mt-1 truncate text-sm text-[#68756F]">
                @{user.username} · {user.email}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[#68756F]">
                <span className="inline-flex items-center gap-1 font-semibold text-[#B58918]">
                  <Award className="size-3.5" /> {currentLevel.name}
                </span>
                {accountCreatedAt ? (
                  <span>Joined {new Date(accountCreatedAt).toLocaleDateString()}</span>
                ) : null}
                <span>{notifications.filter((n) => !n.read).length} unread notifications</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] px-4 py-3">
              <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#68756F]">
                <Gift className="size-3 text-[#B58918]" /> Total XP
              </p>
              <AnimatedNumber
                value={rewardBalance}
                className="mt-1 block font-display text-3xl font-bold text-[#B58918]"
              />
            </div>
            <div className="rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] px-4 py-3">
              <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#68756F]">
                <Trophy className="size-3 text-[#087F5B]" /> Rank
              </p>
              <p className="mt-1 font-display text-3xl font-bold tabular-nums text-[#087F5B]">
                {leaderboardRank > 0 ? `#${leaderboardRank}` : "Unranked"}
              </p>
            </div>
            <div className="rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] px-4 py-3">
              <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#68756F]">
                <Target className="size-3 text-[#087F5B]" /> Predictions
              </p>
              <AnimatedNumber
                value={totalPredictionsCount}
                className="mt-1 block font-display text-3xl font-bold text-[#18231F]"
              />
            </div>
            <div className="rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] px-4 py-3">
              <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#68756F]">
                <Star className="size-3 text-[#173D32]" /> Quiz Attempts
              </p>
              <AnimatedNumber
                value={quizzesCompletedCount}
                className="mt-1 block font-display text-3xl font-bold text-[#18231F]"
              />
            </div>
          </div>
        </div>

        {/* Detailed Personal Progress Breakdown */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-[#E1E7E3] bg-white px-3.5 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#68756F]">
              Correct Predictions
            </p>
            <p className="mt-0.5 font-display text-2xl font-bold text-[#18231F]">
              {correctPredictionsCount}
            </p>
          </div>
          <div className="rounded-xl border border-[#E1E7E3] bg-white px-3.5 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#68756F]">
              Prediction Accuracy
            </p>
            <p className="mt-0.5 font-display text-lg font-bold text-[#18231F]">
              {predictionAccuracyLabel}
            </p>
          </div>
          <div className="rounded-xl border border-[#E1E7E3] bg-white px-3.5 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#68756F]">
              Prediction Points
            </p>
            <p className="mt-0.5 font-display text-2xl font-bold text-[#087F5B]">
              {predictionPointsCount}
            </p>
          </div>
          <div className="rounded-xl border border-[#E1E7E3] bg-white px-3.5 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#68756F]">Quiz XP</p>
            <p className="mt-0.5 font-display text-2xl font-bold text-[#087F5B]">{quizXpTotal}</p>
          </div>
          <div className="rounded-xl border border-[#E1E7E3] bg-white px-3.5 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#68756F]">
              Goodies / Rewards
            </p>
            <p className="mt-0.5 font-display text-2xl font-bold text-[#B58918]">
              {goodiesCount} / {rewardsUnlockedCount}
            </p>
          </div>
          <div className="rounded-xl border border-[#E1E7E3] bg-white px-3.5 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#68756F]">
              Achievements
            </p>
            <p className="mt-0.5 font-display text-2xl font-bold text-[#173D32]">
              {unlockedBadges.length}
            </p>
          </div>
        </div>

        {isAuthenticated && schemaNotice ? (
          <div className="mt-4 rounded-xl border border-[#D4A72C]/40 bg-[#D4A72C]/10 px-4 py-2.5 text-xs text-[#7A5B0B]">
            <strong>Database sync note:</strong> {schemaNotice}
          </div>
        ) : null}

        <div className="mt-5 rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] p-3.5">
          <div className="mb-1.5 flex justify-between text-xs font-semibold">
            <span className="text-[#18231F]">{currentLevel.name} Level Progress</span>
            <span className="tabular-nums text-[#B58918]">
              {rewardBalance} / {currentLevel.nextPoints} pts
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-white">
            <div
              className="h-full rounded-full bg-[#087F5B] transition-all"
              style={{ width: `${levelPct}%` }}
            />
          </div>
        </div>
      </Reveal>

      {/* Dashboard Tab Switcher */}
      <div
        role="tablist"
        aria-label="Profile sections"
        className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl border border-[#E1E7E3] bg-white p-1.5 shadow-2xs"
      >
        {PROFILE_TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={cn(
                "shrink-0 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors",
                active
                  ? "bg-[#087F5B] text-white"
                  : "text-[#68756F] hover:bg-[#F4F7F5] hover:text-[#18231F]",
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === "overview" ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="ott-panel space-y-4 rounded-2xl p-6 lg:col-span-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold uppercase text-[#18231F]">
                Unlocked Achievements ({unlockedBadges.length})
              </h3>
              <button
                type="button"
                onClick={() => setTab("achievements")}
                className="text-xs font-bold text-[#087F5B] hover:underline"
              >
                View all
              </button>
            </div>
            {unlockedBadges.length === 0 ? (
              <p className="text-xs text-[#68756F]">
                No achievements unlocked yet. Lock a prediction or complete a live quiz to unlock
                your first badge!
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {unlockedBadges.map((b) => (
                  <span
                    key={b.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#087F5B]/25 bg-[#E8F3EE] px-3 py-1.5 text-xs font-semibold text-[#173D32]"
                  >
                    <Award className="size-3.5 text-[#087F5B]" />
                    {b.name}
                  </span>
                ))}
              </div>
            )}
            <div className="flex flex-wrap gap-2 pt-2">
              <Button asChild size="sm" className="bg-[#087F5B] text-white hover:bg-[#06684A]">
                <Link to="/rewards">Open Rewards Wallet</Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="border-[#D3DCD6]">
                <Link to="/predictions">Make a Prediction</Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="border-[#D3DCD6]">
                <Link to="/settings">Preferences</Link>
              </Button>
            </div>
          </div>

          <div className="ott-panel space-y-3 rounded-2xl p-6 lg:col-span-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold uppercase text-[#18231F]">
                Recent Activity
              </h3>
              <button
                type="button"
                onClick={() => setTab("activity")}
                className="text-xs font-bold text-[#087F5B] hover:underline"
              >
                Timeline
              </button>
            </div>
            {recentActivity.length === 0 ? (
              <p className="text-xs text-[#68756F]">No activity yet.</p>
            ) : (
              <div className="divide-y divide-[#E1E7E3]">
                {recentActivity.slice(0, 5).map((act) => (
                  <div key={act.id} className="py-2.5 text-xs">
                    <p className="font-bold text-[#18231F]">{act.title}</p>
                    <p className="text-[#68756F]">{act.detail}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : activeTab === "predictions" ? (
        <div className="ott-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-2xl font-bold uppercase text-[#18231F]">
              Prediction History ({predictions.length})
            </h3>
            <Button asChild size="sm" className="bg-[#087F5B] text-white hover:bg-[#06684A]">
              <Link to="/predictions">Predict Next Over</Link>
            </Button>
          </div>
          {predictions.length === 0 ? (
            <p className="text-sm text-[#68756F]">No predictions locked yet.</p>
          ) : (
            <div className="divide-y divide-[#E1E7E3]">
              {predictions.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                >
                  <div>
                    <p className="font-bold text-[#18231F]">
                      {p.matchLabel} · Over {p.over} ({p.bucket} runs)
                    </p>
                    <p className="text-xs text-[#68756F]">
                      Status: <strong>{p.status}</strong>
                      {p.actualRuns !== undefined ? ` · Actual: ${p.actualRuns} runs` : ""}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#087F5B]">
                    {p.pointsAwarded !== undefined ? `+${p.pointsAwarded} pts` : "Pending"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : activeTab === "quizzes" ? (
        <div className="ott-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-2xl font-bold uppercase text-[#18231F]">
              Quiz History
            </h3>
            <Button asChild size="sm" className="bg-[#087F5B] text-white hover:bg-[#06684A]">
              <Link to="/quiz-arena">Enter Quiz Arena</Link>
            </Button>
          </div>
          {!isDemoAccount && quizAttempts.length > 0 ? (
            <div className="divide-y divide-[#E1E7E3]">
              {quizAttempts.map((attempt) => (
                <div
                  key={String(attempt["id"])}
                  className="flex items-center justify-between py-3 text-sm"
                >
                  <div>
                    <p className="font-bold text-[#18231F]">
                      {String(attempt["title"] ?? attempt["quiz_id"])}
                    </p>
                    <p className="text-xs text-[#68756F]">
                      {String(attempt["correct_count"] ?? 0)} /{" "}
                      {String(attempt["total_questions"] ?? 0)} correct ·{" "}
                      {String(attempt["completed_at"] ?? "").slice(0, 10)}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#087F5B]">
                    <HelpCircle className="size-3.5" /> +{String(attempt["score"] ?? 0)} XP
                  </span>
                </div>
              ))}
            </div>
          ) : Object.keys(quizScores).length === 0 ? (
            <p className="text-sm text-[#68756F]">
              Complete a quiz in the Quiz Arena to see your individual question scores here.
            </p>
          ) : (
            <div className="divide-y divide-[#E1E7E3]">
              {Object.entries(quizScores).map(([qId, pts]) => {
                const quiz = quizzes.find((q) => q.id === qId);
                return (
                  <div key={qId} className="flex items-center justify-between py-3 text-sm">
                    <div>
                      <p className="font-bold text-[#18231F]">{quiz?.title ?? qId}</p>
                      <p className="text-xs text-[#68756F]">Category: {quiz?.category ?? "quiz"}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#087F5B]">
                      <HelpCircle className="size-3.5" /> +{pts} pts
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : activeTab === "achievements" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {displayedAchievements.map((b) => (
            <div
              key={b.id}
              className={cn(
                "ott-panel rounded-2xl p-5",
                b.unlocked ? "border-[#087F5B]/35 bg-[#E8F3EE]/35" : "",
              )}
            >
              <div className="flex items-center justify-between">
                <Award className={cn("size-5", b.unlocked ? "text-[#087F5B]" : "text-[#68756F]")} />
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#68756F]">
                  {b.unlocked ? "Unlocked" : `${b.progress}/${b.target}`}
                </span>
              </div>
              <h4 className="mt-2 font-bold text-[#18231F]">{b.name}</h4>
              <p className="mt-1 text-xs text-[#68756F]">{b.description}</p>
            </div>
          ))}
        </div>
      ) : activeTab === "rewards" ? (
        <div className="ott-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-2xl font-bold uppercase text-[#18231F]">
              Rewards &amp; Virtual Goodies ({rewardTransactions.length})
            </h3>
            <Button asChild size="sm" className="bg-[#087F5B] text-white hover:bg-[#06684A]">
              <Link to="/rewards">Browse Catalog</Link>
            </Button>
          </div>
          {rewardTransactions.length === 0 ? (
            <p className="text-sm text-[#68756F]">No reward transactions yet.</p>
          ) : (
            <div className="divide-y divide-[#E1E7E3]">
              {rewardTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                >
                  <div>
                    <p className="font-bold text-[#18231F]">{tx.rewardName}</p>
                    <p className="text-xs text-[#68756F]">
                      {tx.date} · {tx.verificationStatus}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "font-mono text-xs font-bold",
                      tx.type === "earn" ? "text-[#087F5B]" : "text-[#B58918]",
                    )}
                  >
                    {tx.type === "earn" ? "+" : "-"}
                    {tx.points} pts
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : activeTab === "activity" ? (
        <div className="ott-panel rounded-2xl p-6 space-y-4">
          <h3 className="flex items-center gap-2 font-display text-2xl font-bold uppercase text-[#18231F]">
            <Activity className="size-5 text-[#087F5B]" />
            Recent Activity Log
          </h3>
          {recentActivity.length === 0 ? (
            <p className="text-sm text-[#68756F]">No activity yet.</p>
          ) : (
            <div className="divide-y divide-[#E1E7E3]">
              {recentActivity.map((act) => (
                <div
                  key={act.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                >
                  <div>
                    <p className="font-bold text-[#18231F]">{act.title}</p>
                    <p className="text-xs text-[#68756F]">{act.detail}</p>
                  </div>
                  <span className="text-xs text-[#68756F]">
                    {new Date(act.timestamp).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <Reveal className="ott-panel space-y-6 rounded-2xl p-6">
          <div className="flex items-center gap-2">
            <UserIcon className="size-5 text-[#087F5B]" />
            <h3 className="font-display text-2xl font-bold uppercase text-[#18231F]">
              Edit Identity &amp; Favourite Teams
            </h3>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="prof-display">Display Name</Label>
              <Input
                id="prof-display"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="border-[#D3DCD6]"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prof-user">Username</Label>
              <Input
                id="prof-user"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="border-[#D3DCD6]"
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
              className="border-[#D3DCD6]"
            />
          </div>

          <div className="space-y-2.5">
            <Label className="flex items-center gap-1.5">
              <Heart className="size-3.5 text-[#C83C49]" /> Favourite Teams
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
                        ? "border-[#087F5B] bg-[#E8F3EE] text-[#087F5B]"
                        : "border-[#E1E7E3] bg-[#F4F7F5] text-[#68756F] hover:text-[#18231F]",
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
                        ? "border-[#087F5B] bg-[#E8F3EE] text-[#087F5B]"
                        : "border-[#E1E7E3] bg-[#F4F7F5] text-[#68756F] hover:text-[#18231F]",
                    )}
                  >
                    {player.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[#E1E7E3] pt-4">
            <p className="text-xs text-[#68756F]">
              {isDemoAccount
                ? "Isolated to your current Demo Fan session."
                : "Synced to your authenticated KRIKBUZZ profile."}
            </p>
            <Button onClick={handleSave} className="bg-[#087F5B] text-white hover:bg-[#06684A]">
              <Save className="size-4" />
              Save Profile
            </Button>
          </div>
        </Reveal>
      )}
    </div>
  );
}
