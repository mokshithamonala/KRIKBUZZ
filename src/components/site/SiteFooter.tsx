import { Link } from "@tanstack/react-router";

import { Logo } from "./Logo";

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t bg-surface/60 pb-20 md:pb-0">
      <div className="shell grid gap-8 py-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-3 max-w-sm text-sm text-muted-foreground">
            Never Miss a Ball. Understand Every Moment. All matches, players, stats, rewards, and
            live controls shown in this frontend build use clearly labelled demonstration data.
          </p>
        </div>
        <div className="space-y-2 text-sm">
          <p className="text-xs font-semibold uppercase tracking-widest text-pitch">Watch</p>
          <div className="flex flex-col gap-1.5 text-muted-foreground">
            <Link to="/live-matches" className="hover:text-foreground">Live Matches</Link>
            <Link to="/match-centre" className="hover:text-foreground">Match Centre</Link>
            <Link to="/multicam" className="hover:text-foreground">MultiCam</Link>
            <Link to="/ball-vision" className="hover:text-foreground">Ball Vision</Link>
            <Link to="/match-journey" className="hover:text-foreground">Match Journey</Link>
          </div>
        </div>
        <div className="space-y-2 text-sm">
          <p className="text-xs font-semibold uppercase tracking-widest text-pitch">Compete</p>
          <div className="flex flex-col gap-1.5 text-muted-foreground">
            <Link to="/predictions" className="hover:text-foreground">Predictions</Link>
            <Link to="/leaderboard" className="hover:text-foreground">Leaderboard</Link>
            <Link to="/quiz-arena" className="hover:text-foreground">Live Quiz Arena</Link>
            <Link to="/rewards" className="hover:text-foreground">Rewards Arena</Link>
            <Link to="/community" className="hover:text-foreground">Fan Chat & Polls</Link>
          </div>
        </div>
        <div className="space-y-2 text-sm">
          <p className="text-xs font-semibold uppercase tracking-widest text-pitch">Platform</p>
          <div className="flex flex-col gap-1.5 text-muted-foreground">
            <Link to="/ask-ai" className="hover:text-foreground">Ask the Match AI</Link>
            <Link to="/analytics" className="hover:text-foreground">Analytics & Pressure</Link>
            <Link to="/settings" className="hover:text-foreground">Spoiler Shield & Mode</Link>
            <Link to="/auth" className="hover:text-foreground">Account</Link>
            <Link to="/admin" className="text-gold hover:underline">Admin Console</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
