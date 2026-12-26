import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CheckCircle2, Eye, EyeOff, LogOut, ShieldAlert, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Logo } from "@/components/site/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { authApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Role } from "@/types/cricket";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Account | KRIKBUZZ LIVE" },
      { name: "description", content: "Sign in or create your KRIKBUZZ LIVE fan account." },
    ],
  }),
  component: AuthPage,
});

type AuthView = "login" | "signup" | "forgot" | "verify";

function AuthPage() {
  const {
    apiMode,
    user,
    isAuthenticated,
    loginDemo,
    logoutDemo,
    loginWithBackend,
    registerWithBackend,
    logoutSession,
  } = useKrikbuzz();
  const navigate = useNavigate();
  const isLiveApi = apiMode === "backend";

  const [view, setView] = useState<AuthView>("login");
  const [email, setEmail] = useState(isLiveApi ? "" : user.email);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<Role>("FAN");
  const [busy, setBusy] = useState(false);

  const submitLogin = async () => {
    if (!email.trim()) {
      toast.error("Enter your email address.");
      return;
    }
    if (!isLiveApi) {
      loginDemo(email.trim(), role);
      setPassword("");
      toast.success(`Entered demo session as ${role}`);
      void navigate({ to: role === "ADMIN" ? "/admin" : "/" });
      return;
    }
    if (!password) {
      toast.error("Enter your password.");
      return;
    }
    setBusy(true);
    try {
      const authed = await loginWithBackend(email.trim(), password);
      setPassword("");
      const isAdmin = authed.roles.some(
        (r) => r === "ADMIN" || r === "SUPER_ADMIN" || r === "MODERATOR",
      );
      toast.success(`Signed in as ${authed.display_name}`);
      void navigate({ to: isAdmin ? "/admin" : "/" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  };

  const submitSignup = async () => {
    if (!isLiveApi) {
      if (!email.trim() || !displayName.trim()) {
        toast.error("Enter your name and email.");
        return;
      }
      setView("verify");
      toast.success("Verification step previewed (demo mode).");
      return;
    }
    if (!email.trim() || password.length < 8 || !username.trim() || !displayName.trim()) {
      toast.error("Enter name, username, email, and a password of at least 8 characters.");
      return;
    }
    setBusy(true);
    try {
      const res = await registerWithBackend({
        email: email.trim(),
        password,
        username: username.trim(),
        display_name: displayName.trim(),
      });
      setPassword("");
      if (res.verificationRequired) {
        toast.success(res.message ?? "Check your email to verify your account.");
        setView("verify");
      } else {
        toast.success("Account created.");
        void navigate({ to: "/" });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setBusy(false);
    }
  };

  const submitForgot = async () => {
    if (!email.trim()) {
      toast.error("Enter your email address.");
      return;
    }
    if (!isLiveApi) {
      setView("verify");
      return;
    }
    setBusy(true);
    try {
      await authApi.passwordReset(email.trim());
      toast.success("Password reset instructions sent if the email is registered.");
      setView("verify");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to request reset.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="shell flex min-h-[calc(100vh-8rem)] items-center justify-center py-10">
      <div className="ott-panel grid w-full max-w-5xl overflow-hidden rounded-2xl border border-border lg:grid-cols-[1.05fr_1.15fr]">
        {/* Left Visual Brand Panel */}
        <div className="relative hidden flex-col justify-between overflow-hidden bg-surface-elevated p-10 lg:flex">
          <img
            src="/assets/cricket-crowd.jpg"
            alt="Night cricket stadium crowd"
            className="absolute inset-0 size-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-background via-background/75 to-background/55" />
          <div className="relative z-10">
            <Logo />
          </div>
          <div className="relative z-10 space-y-3">
            <h1 className="font-sans text-4xl font-extrabold leading-tight tracking-tight text-foreground">
              Every Ball. Every Insight.
            </h1>
            <p className="text-base leading-relaxed text-foreground/85">
              Sign in to lock predictions, join live quizzes, track your XP, collect virtual
              goodies, and customize Spoiler Shield.
            </p>
            <p className="pt-2 text-xs text-muted-foreground">
              {isLiveApi
                ? "Connected to FastAPI + Supabase Auth"
                : "Demo session active — configure VITE_API_BASE_URL for backend auth"}
            </p>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="space-y-6 p-7 sm:p-10">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-border bg-background/55 p-1">
              {(
                [
                  ["login", "Sign In"],
                  ["signup", "Sign Up"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setView(key)}
                  className={cn(
                    "rounded-md px-4 py-1.5 text-xs font-semibold transition-colors",
                    view === key
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="text-[0.7rem] text-muted-foreground">
              {isLiveApi ? "Live Auth" : "Demo Mode"}
            </span>
          </div>

          {!isLiveApi ? (
            <p className="flex items-center gap-2 rounded-lg border border-gold/30 bg-gold/10 px-3 py-2 text-[0.72rem] text-gold">
              <ShieldAlert className="size-3.5 shrink-0" />
              Role selector is for Demo Mode only. Backend always enforces roles server-side.
            </p>
          ) : null}

          {view === "login" ? (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void submitLogin();
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="login-email">Email</Label>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="fan@krikbuzz.live"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="login-pass">Password</Label>
                  <button
                    type="button"
                    onClick={() => setView("forgot")}
                    className="text-xs text-primary hover:underline"
                  >
                    Forgot?
                  </button>
                </div>
                <div className="relative">
                  <Input
                    id="login-pass"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isLiveApi ? "Enter password" : "Optional in demo"}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              {!isLiveApi ? (
                <div className="space-y-1.5">
                  <Label>Demo Role</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {(["FAN", "ADMIN"] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRole(r)}
                        className={cn(
                          "rounded-lg border py-2 text-xs font-semibold transition-colors",
                          role === r
                            ? "border-primary bg-primary/15 text-foreground"
                            : "border-border bg-background/45 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              <Button type="submit" className="w-full" disabled={busy}>
                <ShieldCheck className="size-4" />
                {busy ? "Signing in..." : isLiveApi ? "Sign In" : "Continue"}
              </Button>

              {isAuthenticated ? (
                <Button
                  type="button"
                  variant="glass"
                  className="w-full"
                  onClick={() => {
                    if (isLiveApi) {
                      void logoutSession().then(() => toast.success("Signed out"));
                    } else {
                      logoutDemo();
                      toast.success("Signed out of demo session");
                    }
                  }}
                >
                  <LogOut className="size-4" />
                  Sign Out
                </Button>
              ) : null}
            </form>
          ) : view === "signup" ? (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void submitSignup();
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="su-name">Full Name</Label>
                <Input
                  id="su-name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Aarav Sharma"
                />
              </div>
              {isLiveApi ? (
                <div className="space-y-1.5">
                  <Label htmlFor="su-user">Username</Label>
                  <Input
                    id="su-user"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="aarav_cricket"
                  />
                </div>
              ) : null}
              <div className="space-y-1.5">
                <Label htmlFor="su-email">Email</Label>
                <Input
                  id="su-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="su-pass">Password</Label>
                <div className="relative">
                  <Input
                    id="su-pass"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Creating account..." : "Create Fan Account"}
              </Button>
            </form>
          ) : view === "forgot" ? (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void submitForgot();
              }}
            >
              <h2 className="font-display text-2xl font-bold">Reset Password</h2>
              <p className="text-xs text-muted-foreground">
                Enter your registered email to receive reset instructions.
              </p>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="fan@krikbuzz.live"
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="glass"
                  className="flex-1"
                  onClick={() => setView("login")}
                >
                  Back
                </Button>
                <Button type="submit" className="flex-1" disabled={busy}>
                  Send Link
                </Button>
              </div>
            </form>
          ) : (
            <div className="space-y-4 py-4 text-center">
              <CheckCircle2 className="mx-auto size-10 text-pitch" />
              <h2 className="font-display text-2xl font-bold">Check Your Email</h2>
              <p className="text-xs text-muted-foreground">
                Next step instructions were prepared for{" "}
                <strong className="text-foreground">{email}</strong>.
              </p>
              <Button className="w-full" onClick={() => setView("login")}>
                Back to Sign In
              </Button>
            </div>
          )}

          <p className="text-center text-xs text-muted-foreground">
            <Link to="/" className="hover:text-foreground hover:underline">
              Return to KRIKBUZZ LIVE
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
