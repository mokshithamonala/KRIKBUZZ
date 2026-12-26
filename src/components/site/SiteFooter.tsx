import { Link } from "@tanstack/react-router";

import { Logo } from "./Logo";

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-border/70 bg-surface/65 pb-20 md:pb-0">
      <div className="shell grid gap-10 py-12 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-3 text-[0.9375rem] leading-relaxed text-muted-foreground">
            Never Miss a Ball. Understand Every Moment. Stream authorized cricket, inspect live scorecards, and play along with predictions and quizzes.
          </p>
        </div>
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Watch
          </p>
          <div className="flex flex-col gap-2 text-sm text-foreground/85">
            <Link to="/live-matches" className="transition-colors hover:text-primary">Live Matches</Link>
            <Link to="/match-centre" className="transition-colors hover:text-primary">Match Centre</Link>
            <Link to="/multicam" className="transition-colors hover:text-primary">MultiCam</Link>
            <Link to="/ball-vision" className="transition-colors hover:text-primary">Ball Vision</Link>
            <Link to="/match-journey" className="transition-colors hover:text-primary">Match Journey</Link>
          </div>
        </div>
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Compete
          </p>
          <div className="flex flex-col gap-2 text-sm text-foreground/85">
            <Link to="/predictions" className="transition-colors hover:text-primary">Predictions</Link>
            <Link to="/leaderboard" className="transition-colors hover:text-primary">Leaderboard</Link>
            <Link to="/quiz-arena" className="transition-colors hover:text-primary">Quiz Arena</Link>
            <Link to="/rewards" className="transition-colors hover:text-primary">Virtual Goodies</Link>
            <Link to="/community" className="transition-colors hover:text-primary">Community</Link>
          </div>
        </div>
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Platform
          </p>
          <div className="flex flex-col gap-2 text-sm text-foreground/85">
            <Link to="/ask-ai" className="transition-colors hover:text-primary">Ask AI</Link>
            <Link to="/analytics" className="transition-colors hover:text-primary">Analytics</Link>
            <Link to="/settings" className="transition-colors hover:text-primary">Settings</Link>
            <Link to="/auth" className="transition-colors hover:text-primary">Account</Link>
            <Link to="/admin" className="font-medium text-gold hover:underline">Admin Console</Link>
          </div>
        </div>
      </div>
      <div className="border-t border-border/50">
        <div className="shell flex flex-wrap items-center justify-between gap-2 py-4 text-xs text-muted-foreground">
          <span>KRIKBUZZ LIVE · Virtual rewards carry no monetary value.</span>
          <span>Authorized streams & demo fixtures are clearly labeled.</span>
        </div>
      </div>
    </footer>
  );
}
