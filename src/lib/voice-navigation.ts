/**
 * Explicit allowlist of safe internal navigation commands for KRIKBUZZ Voice.
 * Never executes arbitrary AI-returned URLs or bypasses server-side Admin RBAC.
 */

export interface VoiceNavigationTarget {
  to: string;
  search?: Record<string, string>;
  label: string;
  spokenAck: string;
}

interface NavRule {
  phrases: string[];
  target: VoiceNavigationTarget;
}

const VOICE_NAV_RULES: NavRule[] = [
  {
    phrases: ["open home", "go home", "home page", "go to home"],
    target: { to: "/", label: "Home", spokenAck: "Opening KRIKBUZZ Home." },
  },
  {
    phrases: ["open live scores", "live scores", "live matches", "open live matches"],
    target: {
      to: "/live-matches",
      label: "Live & Schedule",
      spokenAck: "Opening Live Scores and Schedule.",
    },
  },
  {
    phrases: ["open match schedule", "open schedule", "match schedule", "show schedule"],
    target: {
      to: "/live-matches",
      label: "Match Schedule",
      spokenAck: "Opening the Match Schedule.",
    },
  },
  {
    phrases: ["open match centre", "open match center", "match centre", "match center"],
    target: { to: "/match-centre", label: "Match Centre", spokenAck: "Opening the Match Centre." },
  },
  {
    phrases: ["show scorecard", "open scorecard", "batting scorecard", "full scorecard"],
    target: {
      to: "/match-centre",
      search: { tab: "scorecard" },
      label: "Match Centre · Scorecard",
      spokenAck: "Showing the full match scorecard.",
    },
  },
  {
    phrases: ["show playing xi", "playing xi", "playing 11", "show squads", "open squads"],
    target: {
      to: "/match-centre",
      search: { tab: "squads" },
      label: "Match Centre · Playing XI",
      spokenAck: "Showing the Playing XI and squads.",
    },
  },
  {
    phrases: ["show over tracker", "over tracker", "over by over"],
    target: {
      to: "/match-centre",
      search: { tab: "overs" },
      label: "Match Centre · Over Tracker",
      spokenAck: "Opening the Over Tracker.",
    },
  },
  {
    phrases: ["open match analytics", "show analytics", "match analytics"],
    target: {
      to: "/analytics",
      label: "Match Analytics",
      spokenAck: "Opening Match Analytics.",
    },
  },
  {
    phrases: ["open match journey", "show match journey", "match journey"],
    target: {
      to: "/match-journey",
      label: "Match Journey",
      spokenAck: "Opening Match Journey.",
    },
  },
  {
    phrases: ["open ball vision", "show ball vision", "ball vision"],
    target: {
      to: "/ball-vision",
      label: "Ball Vision",
      spokenAck: "Opening Ball Vision pitch map.",
    },
  },
  {
    phrases: ["open commentary", "show commentary", "ball by ball commentary"],
    target: {
      to: "/match-centre",
      search: { tab: "commentary" },
      label: "Match Centre · Commentary",
      spokenAck: "Opening ball-by-ball commentary.",
    },
  },
  {
    phrases: ["open experiences", "experiences"],
    target: {
      to: "/experiences",
      label: "Experiences",
      spokenAck: "Opening Fan Experiences.",
    },
  },
  {
    phrases: ["open quiz arena", "quiz arena", "open quizzes", "play quiz"],
    target: {
      to: "/quiz-arena",
      label: "Quiz Arena",
      spokenAck: "Opening the Quiz Arena.",
    },
  },
  {
    phrases: ["open predictions", "show predictions", "my predictions"],
    target: {
      to: "/predictions",
      label: "Predictions",
      spokenAck: "Opening Over Predictions.",
    },
  },
  {
    phrases: ["open my profile", "my profile", "open profile", "show profile"],
    target: {
      to: "/profile",
      label: "My Profile",
      spokenAck: "Opening your Profile Dashboard.",
    },
  },
  {
    phrases: ["show my rewards", "open rewards", "my rewards", "rewards wallet"],
    target: {
      to: "/rewards",
      label: "Rewards Wallet",
      spokenAck: "Opening your Rewards Wallet.",
    },
  },
  {
    phrases: ["open leaderboard", "show leaderboard", "leaderboard", "my rank"],
    target: {
      to: "/leaderboard",
      label: "Leaderboard",
      spokenAck: "Opening the Fan Leaderboard.",
    },
  },
  {
    phrases: ["open admin console", "admin console", "admin demo console"],
    target: {
      to: "/admin",
      label: "Admin Console",
      spokenAck: "Opening the Admin Console.",
    },
  },
  {
    phrases: ["open sign in", "sign in", "sign up", "open login", "login"],
    target: {
      to: "/auth",
      label: "Sign Up / Sign In",
      spokenAck: "Opening Sign Up and Sign In.",
    },
  },
];

export function matchVoiceNavigationCommand(transcript: string): VoiceNavigationTarget | null {
  const normalized = transcript
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) return null;

  for (const rule of VOICE_NAV_RULES) {
    for (const phrase of rule.phrases) {
      if (normalized === phrase || normalized.includes(phrase)) {
        return rule.target;
      }
    }
  }
  return null;
}
