import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  MailCheck,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { FanAvatar } from "@/components/site/FanAvatar";
import { Logo } from "@/components/site/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { ApiError, authApi, hackathonApi, type ServicesHealthResponse } from "@/lib/api";
import { cn } from "@/lib/utils";

function sanitizeRedirect(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return undefined;
  return trimmed;
}

export const Route = createFileRoute("/auth")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { mode?: "login" | "signup" | "forgot" | "reset"; redirect?: string } => {
    const m = search["mode"];
    const redirect = sanitizeRedirect(search["redirect"]);
    const validMode =
      m === "login" || m === "signup" || m === "forgot" || m === "reset" ? m : undefined;
    return {
      ...(validMode ? { mode: validMode } : {}),
      ...(redirect ? { redirect } : {}),
    };
  },
  head: () => ({
    meta: [
      { title: "Sign Up / Sign In | KRIKBUZZ LIVE" },
      { name: "description", content: "Sign in or create your KRIKBUZZ LIVE fan account." },
    ],
  }),
  component: AuthPage,
});

type AuthView = "login" | "signup" | "forgot" | "verify" | "reset";

function evaluatePasswordStrength(pw: string): {
  score: number;
  label: "Empty" | "Weak" | "Fair" | "Good" | "Strong";
  color: string;
} {
  if (!pw) return { score: 0, label: "Empty", color: "bg-[#E1E7E3]" };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw)) score += 1;
  if (/[a-z]/.test(pw)) score += 1;
  if (/[0-9]/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;

  if (score <= 2) return { score, label: "Weak", color: "bg-[#C83C49]" };
  if (score === 3) return { score, label: "Fair", color: "bg-[#D4A72C]" };
  if (score === 4) return { score, label: "Good", color: "bg-[#087F5B]/80" };
  return { score, label: "Strong", color: "bg-[#087F5B]" };
}

function isValidEmail(val: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
}

function AuthPage() {
  const search = Route.useSearch();
  const {
    user,
    isAuthenticated,
    isDemoAccount,
    rewardBalance,
    loginWithBackend,
    registerWithBackend,
    completeCallbackSession,
    logoutSession,
  } = useKrikbuzz();
  const navigate = useNavigate();

  const [view, setView] = useState<AuthView>(search.mode ?? "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [verifyMessage, setVerifyMessage] = useState<string>("");
  const [healthLoading, setHealthLoading] = useState(true);
  const [authHealth, setAuthHealth] = useState<
    ServicesHealthResponse["services"]["supabase_auth"] | null
  >(null);
  const [usernameStatus, setUsernameStatus] = useState<{
    checked: boolean;
    available: boolean;
    message?: string;
  } | null>(null);
  const [checkingUsername, setCheckingUsername] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [resending, setResending] = useState(false);
  const [verifyType, setVerifyType] = useState<"signup" | "reset">("signup");

  const [databaseStatus, setDatabaseStatus] = useState<string | null>(null);
  const retryTimerRef = useRef<number | null>(null);

  const checkHealth = useCallback((attempt = 0) => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (attempt === 0) setHealthLoading(true);
    hackathonApi
      .servicesHealth()
      .then((res) => {
        setAuthHealth(res.services.supabase_auth);
        setDatabaseStatus(res.services.database?.status ?? null);
        setHealthLoading(false);
        // Retry once quietly if upstream auth was unreachable during a cold start
        if (!res.services.supabase_auth.configured && attempt < 1) {
          retryTimerRef.current = window.setTimeout(() => {
            checkHealth(attempt + 1);
          }, 2500);
        }
      })
      .catch(() => {
        if (attempt < 2) {
          retryTimerRef.current = window.setTimeout(
            () => {
              checkHealth(attempt + 1);
            },
            2000 * (attempt + 1),
          );
          return;
        }
        setAuthHealth(null);
        setDatabaseStatus(null);
        setHealthLoading(false);
      });
  }, []);

  useEffect(() => {
    checkHealth(0);
    return () => {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
    };
  }, [checkHealth]);

  // Process Supabase email confirmation or password recovery redirect hash (#access_token=...&type=...)
  useEffect(() => {
    if (typeof window === "undefined" || !window.location.hash) return;
    const rawHash = window.location.hash.replace(/^#/, "");
    if (!rawHash) return;
    const params = new URLSearchParams(rawHash);
    const hashError = params.get("error_description") || params.get("error");
    const accessToken = params.get("access_token");
    const refreshToken = params.get("refresh_token");
    const flowType = params.get("type");

    // Strip sensitive tokens from URL history immediately
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);

    if (hashError) {
      setFormError(hashError);
      return;
    }
    if (!accessToken) return;

    setBusy(true);
    void completeCallbackSession(accessToken, refreshToken)
      .then((authed) => {
        if (flowType === "recovery") {
          setView("reset");
          toast.info("Recovery verified. Choose your new password below.");
          return;
        }
        toast.success(`Email confirmed. Welcome to KRIKBUZZ, ${authed.display_name}!`);
        const isAdmin = authed.roles.some(
          (r) => r === "ADMIN" || r === "SUPER_ADMIN" || r === "MODERATOR",
        );
        const dest = search.redirect ?? (isAdmin ? "/admin" : "/");
        void navigate({ to: dest as "/" });
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : "Could not verify email callback link.";
        setFormError(msg);
      })
      .finally(() => {
        setBusy(false);
      });
  }, [completeCallbackSession, navigate, search.redirect]);

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const supabaseReady = authHealth?.configured ?? false;

  useEffect(() => {
    if (view !== "signup" || !supabaseReady) {
      setUsernameStatus(null);
      setCheckingUsername(false);
      return;
    }
    const trimmed = username.trim();
    if (!trimmed || trimmed.length < 2) {
      setUsernameStatus(null);
      setCheckingUsername(false);
      return;
    }
    let cancelled = false;
    setCheckingUsername(true);
    const timer = window.setTimeout(() => {
      void authApi
        .checkUsername(trimmed)
        .then((res) => {
          if (cancelled) return;
          setUsernameStatus(res);
        })
        .catch(() => {
          if (!cancelled) setUsernameStatus(null);
        })
        .finally(() => {
          if (!cancelled) setCheckingUsername(false);
        });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username, view, supabaseReady]);

  const switchView = (next: AuthView) => {
    setFormError(null);
    setNeedsVerification(false);
    setView(next);
  };

  const handleResendVerification = async () => {
    if (!isValidEmail(email)) {
      setFormError("Enter your email address above to resend the verification link.");
      return;
    }
    setResending(true);
    try {
      const res = await authApi.resendVerification(email.trim());
      setFormError(null);
      setNeedsVerification(false);
      setVerifyType("signup");
      setVerifyMessage(res.message);
      toast.success("Verification email requested. Check your inbox and spam folder.");
      setView("verify");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to resend verification email.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setResending(false);
    }
  };

  const submitLogin = async () => {
    setFormError(null);
    if (!isValidEmail(email)) {
      setFormError("Please enter a valid email address.");
      return;
    }
    if (!password) {
      setFormError("Please enter your password.");
      return;
    }
    setBusy(true);
    try {
      const authed = await loginWithBackend(email.trim(), password);
      setPassword("");
      const isAdmin = authed.roles.some(
        (r) => r === "ADMIN" || r === "SUPER_ADMIN" || r === "MODERATOR",
      );
      toast.success(`Welcome back, ${authed.display_name}`);
      const target = search.redirect ?? (isAdmin ? "/admin" : "/");
      void navigate({ to: target as "/" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to sign in.";
      setNeedsVerification(
        (err instanceof ApiError && err.code === "EMAIL_NOT_CONFIRMED") ||
          msg.toLowerCase().includes("confirm your email"),
      );
      setFormError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const submitSignup = async () => {
    setFormError(null);
    if (!displayName.trim() || displayName.trim().length < 2) {
      setFormError("Enter your full name (at least 2 characters).");
      return;
    }
    if (!isValidEmail(email)) {
      setFormError("Enter a valid email address.");
      return;
    }
    if (password.length < 8 || strength.score < 3) {
      setFormError("Use a stronger password (8+ characters with letters and numbers).");
      return;
    }
    if (password !== confirmPassword) {
      setFormError("Passwords do not match.");
      return;
    }
    if (!acceptedTerms) {
      setFormError("Please acknowledge the Terms & Privacy Policy to create an account.");
      return;
    }

    const derivedUsername =
      username.trim() ||
      email
        .trim()
        .split("@")[0]
        ?.replace(/[^a-zA-Z0-9_]/g, "_")
        .slice(0, 24) ||
      "cricket_fan";

    setBusy(true);
    try {
      const res = await registerWithBackend({
        email: email.trim(),
        password,
        username: derivedUsername,
        display_name: displayName.trim(),
      });
      setPassword("");
      setConfirmPassword("");
      if (res.verificationRequired) {
        setVerifyType("signup");
        setVerifyMessage(
          res.message ??
            "We sent a verification link to your email address. Confirm it to activate your KRIKBUZZ account.",
        );
        toast.success("Account created — verify your email to finish.");
        setView("verify");
      } else {
        toast.success("Account created and signed in!");
        void navigate({ to: (search.redirect ?? "/") as "/" });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Account creation failed.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const submitForgot = async () => {
    setFormError(null);
    if (!isValidEmail(email)) {
      setFormError("Enter your registered email address.");
      return;
    }
    setBusy(true);
    try {
      const res = await authApi.passwordReset(email.trim());
      setVerifyType("reset");
      setVerifyMessage(
        res.message ??
          "If an account exists for that email, password reset instructions have been sent.",
      );
      toast.success("Password reset email requested.");
      setView("verify");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to request password reset.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const submitResetPassword = async () => {
    setFormError(null);
    if (password.length < 8 || strength.score < 3) {
      setFormError("Use a stronger password (8+ characters with letters and numbers).");
      return;
    }
    if (password !== confirmPassword) {
      setFormError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await authApi.updatePassword(password);
      setPassword("");
      setConfirmPassword("");
      toast.success("Password updated! You are signed in.");
      void navigate({ to: (search.redirect ?? "/profile") as "/" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to update password.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="shell flex min-h-[calc(100vh-8rem)] items-center justify-center py-10">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-[#E1E7E3] bg-white shadow-[var(--shadow-card)] lg:grid-cols-[1.05fr_1.15fr]">
        {/* Left Cricket Visual Brand Panel (Emerald & White Stadium Theme) */}
        <div className="relative hidden flex-col justify-between overflow-hidden bg-[#173D32] p-10 text-white lg:flex">
          <img
            src="/assets/cricket-crowd.jpg"
            alt="Cricket stadium atmosphere under emerald floodlights"
            className="absolute inset-0 size-full object-cover opacity-30 mix-blend-luminosity"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-[#173D32]/95 via-[#0d5c45]/85 to-[#087F5B]/90" />

          <div className="relative z-10 flex items-center justify-between">
            <div className="rounded-xl bg-white/95 px-3 py-1.5 shadow-sm">
              <Logo />
            </div>
            <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
              KRIKBUZZ LIVE 2.0
            </span>
          </div>

          <div className="relative z-10 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#F5D67B]/40 bg-[#F5D67B]/15 px-3 py-1 text-xs font-semibold text-[#F5D67B]">
              <Sparkles className="size-3.5" />
              Live Cricket Experience &amp; Fan Arena
            </div>
            <h1 className="font-display text-5xl font-extrabold leading-[1.02] tracking-tight text-white">
              Every Ball.
              <br />
              Every Insight.
            </h1>
            <p className="text-sm leading-relaxed text-white/85">
              Create your personal supporter profile to track over predictions, live quiz streaks,
              virtual goodies, XP leaderboard rank, and multi-device preferences.
            </p>

            {/* Cricket SVG Pitch Illustration Accent */}
            <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
              <div className="flex items-center gap-3">
                <FanAvatar isDemoAccount={isDemoAccount} initials={user.avatarInitials} size="md" />
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#F5D67B]">
                    {isAuthenticated ? "Signed In Account" : "Active Session"}
                  </p>
                  <p className="truncate text-sm font-bold text-white">
                    {user.displayName} · {rewardBalance} XP
                  </p>
                  <p className="text-[11px] text-white/75">
                    {isAuthenticated
                      ? "Authenticated session active"
                      : "Isolated Demo Fan session — sign in anytime without losing match state"}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="relative z-10 flex items-center justify-between border-t border-white/15 pt-4 text-xs text-white/80">
            <span>
              Account Security:{" "}
              <strong className="text-white">
                {healthLoading
                  ? "Checking availability..."
                  : supabaseReady
                    ? "Secure Sign In Ready"
                    : "Temporarily Unavailable"}
              </strong>
            </span>
            <span>Protected personal account</span>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="space-y-6 p-6 sm:p-10">
          {isAuthenticated && view !== "reset" ? (
            <div className="space-y-5">
              <div className="flex items-center gap-4 rounded-2xl border border-[#087F5B]/25 bg-[#E8F3EE] p-5">
                <FanAvatar isDemoAccount={false} initials={user.avatarInitials} size="lg" />
                <div className="min-w-0 flex-1">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#087F5B] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    <UserCheck className="size-3" /> Authenticated {user.role}
                  </span>
                  <h2 className="mt-1.5 truncate font-display text-3xl font-bold text-[#18231F]">
                    {user.displayName}
                  </h2>
                  <p className="truncate text-xs text-[#68756F]">
                    @{user.username} · {user.email}
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Button asChild className="bg-[#087F5B] text-white hover:bg-[#06684A]">
                  <Link to="/profile">Open Profile Dashboard</Link>
                </Button>
                <Button asChild variant="outline" className="border-[#D3DCD6]">
                  <Link to="/match-centre">Return to Match Centre</Link>
                </Button>
              </div>

              <Button
                type="button"
                variant="outline"
                className="w-full border-[#C83C49]/40 text-[#C83C49] hover:bg-[#C83C49]/10"
                onClick={() => {
                  void logoutSession().then(() => {
                    toast.success("Signed out safely. Started a fresh isolated Demo Fan session.");
                  });
                }}
              >
                <LogOut className="size-4" />
                Sign Out &amp; Switch to New Demo Fan Session
              </Button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] p-1">
                  {(
                    [
                      ["login", "Sign In"],
                      ["signup", "Sign Up"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => switchView(key)}
                      className={cn(
                        "rounded-lg px-4 py-1.5 text-xs font-bold transition-colors",
                        view === key
                          ? "bg-[#087F5B] text-white shadow-2xs"
                          : "text-[#68756F] hover:text-[#18231F]",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                    healthLoading
                      ? "bg-[#F4F7F5] text-[#68756F]"
                      : supabaseReady
                        ? "bg-[#E8F3EE] text-[#087F5B]"
                        : "bg-[#D4A72C]/15 text-[#7A5B0B]",
                  )}
                >
                  {healthLoading
                    ? "Checking..."
                    : supabaseReady
                      ? "Secure Sign In"
                      : "Temporarily Unavailable"}
                </span>
              </div>

              {!healthLoading && !supabaseReady ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-[#D4A72C]/40 bg-[#D4A72C]/10 px-4 py-3 text-xs text-[#7A5B0B]">
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <div className="flex-1">
                    <p className="font-bold">Demo Fan Mode Active</p>
                    <p className="mt-0.5">
                      Account registration and sign-in are temporarily unavailable. Please try again
                      shortly or continue exploring with your Demo Fan session.
                    </p>
                    <button
                      type="button"
                      onClick={() => checkHealth(0)}
                      className="mt-1.5 font-bold text-[#087F5B] underline underline-offset-2 hover:text-[#06684A]"
                    >
                      Retry connection
                    </button>
                  </div>
                </div>
              ) : !healthLoading && databaseStatus === "unreachable" ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-[#D4A72C]/40 bg-[#D4A72C]/10 px-4 py-3 text-xs text-[#7A5B0B]">
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <div className="flex-1">
                    <p className="font-bold">Database connection degraded</p>
                    <p className="mt-0.5">
                      Authentication service is reachable, but the database is temporarily
                      unreachable. Profile sync and saved stats may be delayed.
                    </p>
                    <button
                      type="button"
                      onClick={() => checkHealth(0)}
                      className="mt-1.5 font-bold text-[#087F5B] underline underline-offset-2 hover:text-[#06684A]"
                    >
                      Check again
                    </button>
                  </div>
                </div>
              ) : null}

              {formError ? (
                <div
                  role="alert"
                  className="space-y-2 rounded-xl border border-[#C83C49]/35 bg-[#C83C49]/10 px-3.5 py-2.5 text-xs font-medium text-[#C83C49]"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 size-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                  {needsVerification ? (
                    <div className="pl-6">
                      <button
                        type="button"
                        disabled={resending}
                        onClick={() => void handleResendVerification()}
                        className="font-bold text-[#087F5B] underline underline-offset-2 hover:text-[#06684A] disabled:opacity-60"
                      >
                        {resending ? "Sending verification email..." : "Resend verification email"}
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {view === "login" ? (
                <form
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitLogin();
                  }}
                >
                  <div>
                    <h2 className="font-display text-3xl font-bold text-[#18231F]">
                      Sign in to KRIKBUZZ
                    </h2>
                    <p className="mt-0.5 text-xs text-[#68756F]">
                      Access your real predictions, quiz history, rewards wallet, and saved
                      preferences.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="login-email">Email Address</Label>
                    <Input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="fan@example.com"
                      className="border-[#D3DCD6]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="login-pass">Password</Label>
                      <button
                        type="button"
                        onClick={() => switchView("forgot")}
                        className="text-xs font-semibold text-[#087F5B] hover:underline"
                      >
                        Forgot Password?
                      </button>
                    </div>
                    <div className="relative">
                      <Input
                        id="login-pass"
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="border-[#D3DCD6] pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#68756F] hover:text-[#18231F]"
                      >
                        {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className="h-10 w-full bg-[#087F5B] font-bold text-white hover:bg-[#06684A]"
                    disabled={busy}
                  >
                    <ShieldCheck className="size-4" />
                    {busy ? "Signing in..." : "Sign In"}
                  </Button>

                  <p className="text-center text-xs text-[#68756F]">
                    New to KRIKBUZZ?{" "}
                    <button
                      type="button"
                      onClick={() => switchView("signup")}
                      className="font-bold text-[#087F5B] hover:underline"
                    >
                      Create an account
                    </button>
                  </p>
                </form>
              ) : view === "signup" ? (
                <form
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitSignup();
                  }}
                >
                  <div>
                    <h2 className="font-display text-3xl font-bold text-[#18231F]">
                      Create your Fan Account
                    </h2>
                    <p className="mt-0.5 text-xs text-[#68756F]">
                      Track your predictions, quiz XP, rewards, and rankings in one personal space.
                    </p>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="su-name">Full Name</Label>
                      <Input
                        id="su-name"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Aarav Sharma"
                        className="border-[#D3DCD6]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="su-user">Username (optional)</Label>
                      <Input
                        id="su-user"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="aarav_cricket"
                        className="border-[#D3DCD6]"
                      />
                      {checkingUsername ? (
                        <p className="text-[11px] text-[#68756F]">Checking availability...</p>
                      ) : usernameStatus?.checked ? (
                        <p
                          className={cn(
                            "text-[11px] font-medium",
                            usernameStatus.available ? "text-[#087F5B]" : "text-[#C83C49]",
                          )}
                        >
                          {usernameStatus.available
                            ? "Username is available."
                            : (usernameStatus.message ?? "That username is already taken.")}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="su-email">Email Address</Label>
                    <Input
                      id="su-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="border-[#D3DCD6]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="su-pass">Password</Label>
                    <div className="relative">
                      <Input
                        id="su-pass"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 8 characters"
                        className="border-[#D3DCD6] pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#68756F] hover:text-[#18231F]"
                      >
                        {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                    {password ? (
                      <div className="space-y-1 pt-1">
                        <div className="grid grid-cols-5 gap-1">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <span
                              key={n}
                              className={cn(
                                "h-1.5 rounded-full transition-colors",
                                strength.score >= n ? strength.color : "bg-[#E1E7E3]",
                              )}
                            />
                          ))}
                        </div>
                        <p className="text-[11px] font-medium text-[#68756F]">
                          Password strength:{" "}
                          <strong className="text-[#18231F]">{strength.label}</strong>
                        </p>
                      </div>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="su-confirm">Confirm Password</Label>
                    <div className="relative">
                      <Input
                        id="su-confirm"
                        type={showConfirmPassword ? "text" : "password"}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your password"
                        className="border-[#D3DCD6] pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((v) => !v)}
                        aria-label={
                          showConfirmPassword ? "Hide confirm password" : "Show confirm password"
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#68756F] hover:text-[#18231F]"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="size-4" />
                        ) : (
                          <Eye className="size-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] p-3 text-xs text-[#68756F]">
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => setAcceptedTerms(e.target.checked)}
                      className="mt-0.5 size-4 accent-[#087F5B]"
                    />
                    <span>
                      I acknowledge the KRIKBUZZ Terms of Use and Privacy Notice. Demo Fan rewards
                      do not automatically merge into real accounts.
                    </span>
                  </label>

                  <Button
                    type="submit"
                    className="h-10 w-full bg-[#087F5B] font-bold text-white hover:bg-[#06684A]"
                    disabled={busy}
                  >
                    {busy ? "Creating Account..." : "Create Account"}
                  </Button>

                  <p className="text-center text-xs text-[#68756F]">
                    Already have an account?{" "}
                    <button
                      type="button"
                      onClick={() => switchView("login")}
                      className="font-bold text-[#087F5B] hover:underline"
                    >
                      Sign In
                    </button>
                  </p>
                </form>
              ) : view === "forgot" ? (
                <form
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitForgot();
                  }}
                >
                  <div className="flex items-center gap-2 text-[#173D32]">
                    <KeyRound className="size-5 text-[#087F5B]" />
                    <h2 className="font-display text-3xl font-bold">Reset Password</h2>
                  </div>
                  <p className="text-xs text-[#68756F]">
                    Enter your registered email address and Supabase will send a secure password
                    recovery link.
                  </p>
                  <div className="space-y-1.5">
                    <Label htmlFor="fp-email">Registered Email</Label>
                    <Input
                      id="fp-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="fan@example.com"
                      className="border-[#D3DCD6]"
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="flex-1 border-[#D3DCD6]"
                      onClick={() => switchView("login")}
                    >
                      Back to Sign In
                    </Button>
                    <Button
                      type="submit"
                      className="flex-1 bg-[#087F5B] text-white hover:bg-[#06684A]"
                      disabled={busy}
                    >
                      {busy ? "Sending..." : "Send Reset Link"}
                    </Button>
                  </div>
                </form>
              ) : view === "reset" ? (
                <form
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitResetPassword();
                  }}
                >
                  <div className="flex items-center gap-2 text-[#173D32]">
                    <KeyRound className="size-5 text-[#087F5B]" />
                    <h2 className="font-display text-3xl font-bold">Set New Password</h2>
                  </div>
                  <p className="text-xs text-[#68756F]">
                    Choose a strong new password for your KRIKBUZZ account.
                  </p>
                  <div className="space-y-1.5">
                    <Label htmlFor="rp-pass">New Password</Label>
                    <Input
                      id="rp-pass"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      className="border-[#D3DCD6]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="rp-confirm">Confirm New Password</Label>
                    <Input
                      id="rp-confirm"
                      type={showConfirmPassword ? "text" : "password"}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your new password"
                      className="border-[#D3DCD6]"
                    />
                  </div>
                  <Button
                    type="submit"
                    className="h-10 w-full bg-[#087F5B] font-bold text-white hover:bg-[#06684A]"
                    disabled={busy}
                  >
                    {busy ? "Updating..." : "Update Password & Continue"}
                  </Button>
                </form>
              ) : (
                <div className="space-y-4 py-6 text-center">
                  <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-[#E8F3EE] text-[#087F5B]">
                    <MailCheck className="size-7" />
                  </div>
                  <h2 className="font-display text-3xl font-bold text-[#18231F]">
                    Check Your Email
                  </h2>
                  <p className="mx-auto max-w-sm text-xs leading-relaxed text-[#68756F]">
                    {verifyMessage || (
                      <>
                        Confirmation instructions were sent to{" "}
                        <strong className="text-[#18231F]">{email}</strong>.
                      </>
                    )}
                  </p>
                  <div className="flex items-center justify-center gap-2 pt-2">
                    <CheckCircle2 className="size-4 text-[#087F5B]" />
                    <span className="text-xs font-semibold text-[#087F5B]">
                      Verification keeps your account secure
                    </span>
                  </div>
                  <div className="space-y-2">
                    {verifyType === "signup" && isValidEmail(email) ? (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={resending}
                        className="w-full border-[#087F5B]/35 text-[#087F5B] hover:bg-[#E8F3EE]"
                        onClick={() => void handleResendVerification()}
                      >
                        {resending ? "Sending..." : "Resend Verification Email"}
                      </Button>
                    ) : null}
                    <Button
                      className="w-full bg-[#087F5B] text-white hover:bg-[#06684A]"
                      onClick={() => switchView("login")}
                    >
                      Back to Sign In
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}

          <p className="border-t border-[#E1E7E3] pt-4 text-center text-xs text-[#68756F]">
            <Link to="/" className="font-semibold text-[#087F5B] hover:underline">
              Continue exploring KRIKBUZZ LIVE as {isAuthenticated ? user.displayName : "Demo Fan"}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
