import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  CheckCircle2,
  Clock,
  KeyRound,
  LogOut,
  Mail,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { DemoBadge, Reveal, SectionHeading } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { authApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Role } from "@/types/cricket";

export const Route = createFileRoute("/auth")({
  component: AuthPage,
});

type AuthView =
  | "login"
  | "signup"
  | "forgot"
  | "reset"
  | "verify"
  | "unauthorized"
  | "expired";

const VIEW_TABS: { key: AuthView; label: string }[] = [
  { key: "login", label: "Login" },
  { key: "signup", label: "Sign Up" },
  { key: "forgot", label: "Forgot" },
  { key: "reset", label: "Reset" },
  { key: "verify", label: "Verify Email" },
  { key: "unauthorized", label: "Unauthorized" },
  { key: "expired", label: "Session Expired" },
];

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
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<Role>("FAN");
  const [busy, setBusy] = useState(false);

  const submitLogin = async () => {
    if (!email.trim()) {
      toast.error("Enter an email address.");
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
      const isAdmin = authed.roles.some((r) => r === "ADMIN" || r === "SUPER_ADMIN" || r === "MODERATOR");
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
      setView("verify");
      toast.success("Previewing verification step (no email sent).");
      return;
    }
    if (!email.trim() || password.length < 8 || !username.trim() || !displayName.trim()) {
      toast.error("Fill in name, username, email, and a password of at least 8 characters.");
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
        toast.success("Account created and signed in.");
        void navigate({ to: "/" });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setBusy(false);
    }
  };

  const submitForgot = async () => {
    if (!isLiveApi) {
      setView("reset");
      return;
    }
    if (!email.trim()) {
      toast.error("Enter your email address.");
      return;
    }
    setBusy(true);
    try {
      await authApi.passwordReset(email.trim());
      toast.success("If the email is registered, a password reset link has been sent.");
      setView("verify");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to request password reset.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <SectionHeading
        eyebrow={isLiveApi ? "Supabase Auth · FastAPI" : "Account & access states"}
        title="Auth Flows"
        text={
          isLiveApi
            ? "Connected to the FastAPI + Supabase Auth backend. Access tokens stay strictly in memory and roles are resolved server-side."
            : "Complete frontend UX showcase for authentication states. Configure VITE_API_URL to switch to live Supabase Auth."
        }
        action={<DemoBadge label={isLiveApi ? "Live Backend Connected" : "Demo UX · Set VITE_API_URL for live auth"} />}
      />

      {!isLiveApi ? (
        <div className="rounded-2xl border border-gold/40 bg-gold/10 px-4 py-3 text-xs text-gold">
          <span className="inline-flex items-center gap-2 font-medium">
            <ShieldAlert className="size-4 shrink-0" />
            Security notice: Client-side role selection is for Demo Mode only. In production, roles come strictly from PostgreSQL `user_roles` via the FastAPI backend.
          </span>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {VIEW_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setView(t.key)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
              view === t.key
                ? "border-primary bg-primary/20 text-primary-glow"
                : "border-border bg-background/40 text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <Reveal className="glass mx-auto max-w-lg rounded-3xl p-7">
        {view === "login" ? (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void submitLogin();
            }}
          >
            <h3 className="font-display text-3xl font-bold uppercase">
              {isLiveApi ? "Sign In" : "Demo Sign In"}
            </h3>
            <div className="space-y-1.5">
              <Label htmlFor="login-email">Email</Label>
              <Input id="login-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="login-pass">{isLiveApi ? "Password" : "Password (ignored in demo)"}</Label>
              <Input
                id="login-pass"
                type="password"
                placeholder={isLiveApi ? "Enter your password" : "Not stored or validated"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {!isLiveApi ? (
              <div className="space-y-1.5">
                <Label>Preview Role</Label>
                <div className="grid grid-cols-2 gap-2">
                  {(["FAN", "ADMIN"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRole(r)}
                      className={cn(
                        "rounded-xl border py-2 text-sm font-semibold transition-colors",
                        role === r
                          ? "border-primary bg-primary/20 text-primary-glow"
                          : "border-border bg-background/40 text-muted-foreground",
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
              {busy ? "Signing in..." : isLiveApi ? "Sign In" : "Enter Demo Session"}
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
                {isLiveApi ? "Sign Out" : "Sign Out Current Demo Session"}
              </Button>
            ) : null}
          </form>
        ) : null}

        {view === "signup" ? (
          <div className="space-y-4">
            <h3 className="flex items-center gap-2 font-display text-3xl font-bold uppercase">
              <UserPlus className="size-6 text-pitch" /> {isLiveApi ? "Create Account" : "Create Demo Account"}
            </h3>
            <p className="text-sm text-muted-foreground">
              {isLiveApi
                ? "Creates a real Supabase Auth user with default USER role assigned server-side."
                : "Production sign-up requires backend user creation, hashed passwords (or OAuth), and email verification tokens."}
            </p>
            {isLiveApi ? (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="su-name">Display Name</Label>
                  <Input id="su-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="su-user">Username</Label>
                  <Input id="su-user" value={username} onChange={(e) => setUsername(e.target.value)} />
                </div>
              </>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="su-email">Email</Label>
              <Input id="su-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            {isLiveApi ? (
              <div className="space-y-1.5">
                <Label htmlFor="su-pass">Password (8+ characters)</Label>
                <Input id="su-pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
            ) : null}
            <Button className="w-full" disabled={busy} onClick={() => void submitSignup()}>
              {busy ? "Creating account..." : isLiveApi ? "Create Account" : "Continue to Verification Preview"}
            </Button>
          </div>
        ) : null}

        {view === "forgot" ? (
          <div className="space-y-4">
            <h3 className="flex items-center gap-2 font-display text-3xl font-bold uppercase">
              <Mail className="size-6 text-primary-glow" /> Forgot Password
            </h3>
            <p className="text-sm text-muted-foreground">
              {isLiveApi
                ? "Enter your email to receive a secure password reset link via Supabase Auth."
                : "Enter your email to preview the reset confirmation state (no email provider connected)."}
            </p>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Button className="w-full" disabled={busy} onClick={() => void submitForgot()}>
              {busy ? "Sending..." : isLiveApi ? "Send Reset Link" : "Preview Reset Link Screen"}
            </Button>
          </div>
        ) : null}

        {view === "reset" ? (
          <div className="space-y-4">
            <h3 className="flex items-center gap-2 font-display text-3xl font-bold uppercase">
              <KeyRound className="size-6 text-gold" /> Reset Password
            </h3>
            <p className="text-sm text-muted-foreground">
              Set a new password once a valid single-use server token is verified.
            </p>
            <Input type="password" placeholder="New password (demo only)" />
            <Input type="password" placeholder="Confirm password (demo only)" />
            <Button className="w-full" onClick={() => setView("login")}>
              Return to Login
            </Button>
          </div>
        ) : null}

        {view === "verify" ? (
          <div className="space-y-4 text-center">
            <CheckCircle2 className="mx-auto size-12 text-pitch" />
            <h3 className="font-display text-3xl font-bold uppercase">Verify Your Email</h3>
            <p className="text-sm text-muted-foreground">
              In production, a verification email would be sent to <strong className="text-foreground">{email}</strong>.
            </p>
            <Button onClick={() => setView("login")} className="w-full">
              Back to Sign In
            </Button>
          </div>
        ) : null}

        {view === "unauthorized" ? (
          <div className="space-y-4 text-center">
            <ShieldAlert className="mx-auto size-12 text-live" />
            <h3 className="font-display text-3xl font-bold uppercase">Access Denied (403)</h3>
            <p className="text-sm text-muted-foreground">
              Your current session does not hold server-verified permissions for this protected resource.
            </p>
            <Button asChild variant="glass" className="w-full">
              <Link to="/">Return to Fan Home</Link>
            </Button>
          </div>
        ) : null}

        {view === "expired" ? (
          <div className="space-y-4 text-center">
            <Clock className="mx-auto size-12 text-gold" />
            <h3 className="font-display text-3xl font-bold uppercase">Session Expired</h3>
            <p className="text-sm text-muted-foreground">
              Your demo access token timed out. Sign back in to resume live match predictions and saved preferences.
            </p>
            <Button onClick={() => setView("login")} className="w-full">
              Sign In Again
            </Button>
          </div>
        ) : null}
      </Reveal>
    </div>
  );
}
