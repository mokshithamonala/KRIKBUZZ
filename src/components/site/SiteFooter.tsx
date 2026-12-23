import { Link } from "@tanstack/react-router";

import { Logo } from "./Logo";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t bg-surface/60">
      <div className="shell flex flex-col gap-8 py-10 md:flex-row md:items-center md:justify-between">
        <div className="max-w-md">
          <Logo />
          <p className="mt-4 text-sm text-muted-foreground">
            This is a design preview. Every team, player, score and fixture shown is invented sample
            data, not a real or live match.
          </p>
        </div>
        <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground" aria-label="Footer">
          <Link to="/" className="transition-colors hover:text-foreground">
            Home
          </Link>
          <Link to="/match-centre" className="transition-colors hover:text-foreground">
            Match Centre
          </Link>
          <Link to="/experiences" className="transition-colors hover:text-foreground">
            Experiences
          </Link>
        </nav>
      </div>
    </footer>
  );
}
