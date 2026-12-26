import { Link } from "@tanstack/react-router";

import { Logo } from "./Logo";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-[#E1E7E3] bg-[#F4F7F5] pb-20 md:pb-0">
      <div className="shell grid gap-10 py-12 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-3 text-sm leading-relaxed text-[#68756F]">
            Never Miss a Ball. Understand Every Moment. Stream authorized cricket, inspect live
            scorecards, explore the match schedule, and play along with predictions and quizzes.
          </p>
        </div>
        <div className="space-y-3">
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#173D32]">Watch</p>
          <div className="flex flex-col gap-2 text-sm text-[#68756F]">
            <Link to="/live-matches" className="transition-colors hover:text-[#087F5B]">
              Live & Schedule
            </Link>
            <Link to="/match-centre" className="transition-colors hover:text-[#087F5B]">
              Match Centre
            </Link>
            <Link to="/multicam" className="transition-colors hover:text-[#087F5B]">
              MultiCam
            </Link>
            <Link to="/ball-vision" className="transition-colors hover:text-[#087F5B]">
              Ball Vision
            </Link>
            <Link to="/match-journey" className="transition-colors hover:text-[#087F5B]">
              Match Journey
            </Link>
          </div>
        </div>
        <div className="space-y-3">
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#173D32]">Compete</p>
          <div className="flex flex-col gap-2 text-sm text-[#68756F]">
            <Link to="/predictions" className="transition-colors hover:text-[#087F5B]">
              Predictions
            </Link>
            <Link to="/leaderboard" className="transition-colors hover:text-[#087F5B]">
              Leaderboard
            </Link>
            <Link to="/quiz-arena" className="transition-colors hover:text-[#087F5B]">
              Quiz Arena
            </Link>
            <Link to="/rewards" className="transition-colors hover:text-[#087F5B]">
              Virtual Goodies
            </Link>
            <Link to="/community" className="transition-colors hover:text-[#087F5B]">
              Community
            </Link>
          </div>
        </div>
        <div className="space-y-3">
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#173D32]">Platform</p>
          <div className="flex flex-col gap-2 text-sm text-[#68756F]">
            <Link to="/ask-ai" className="transition-colors hover:text-[#087F5B]">
              Ask AI
            </Link>
            <Link to="/analytics" className="transition-colors hover:text-[#087F5B]">
              Analytics
            </Link>
            <Link to="/settings" className="transition-colors hover:text-[#087F5B]">
              Settings
            </Link>
            <Link to="/auth" className="transition-colors hover:text-[#087F5B]">
              Account
            </Link>
            <Link to="/admin" className="font-semibold text-[#7A5B0B] hover:underline">
              Admin Console
            </Link>
          </div>
        </div>
      </div>
      <div className="border-t border-[#E1E7E3] bg-white">
        <div className="shell flex flex-wrap items-center justify-between gap-2 py-4 text-xs text-[#68756F]">
          <span>KRIKBUZZ LIVE · Virtual rewards carry no monetary value.</span>
          <span>Authorized streams & demo fixtures are clearly labeled.</span>
        </div>
      </div>
    </footer>
  );
}
