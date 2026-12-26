import type { TeamCode } from "@/lib/demo-data";

export interface SquadPlayer {
  name: string;
  jersey: number;
  role:
    | "Opening Batter"
    | "Middle-Order Batter"
    | "All-rounder"
    | "Wicketkeeper"
    | "Fast Bowler"
    | "Spin Bowler";
  battingStyle: string;
  bowlingStyle?: string;
  isCaptain?: boolean;
  isViceCaptain?: boolean;
  isKeeper?: boolean;
  isPlayingXI: boolean;
}

export interface DemoMatchOverviewMeta {
  matchId: string;
  matchNumber: number;
  tournament: string;
  format: "T20";
  dateLabel: string;
  startTimeIST: string;
  startTimeGMT: string;
  startTimeLocal: string;
  tossWinner: TeamCode;
  tossDecision: "bat" | "bowl";
  venue: string;
  umpires: string[];
  thirdUmpire: string;
  matchReferee: string;
  playingConditions: string;
  potmRule: string;
  venueGuide: {
    stadiumName: string;
    city: string;
    country: string;
    capacity: string;
    bowlingEnds: string[];
    homeTeams: string[];
    pitchInfo: string;
    history: string;
    otherEvents: string;
    isFictionalDemo: true;
  };
}

export const DEMO_MATCH_OVERVIEW: DemoMatchOverviewMeta = {
  matchId: "demo",
  matchNumber: 24,
  tournament: "Demo Premier League",
  format: "T20",
  dateLabel: "Saturday, December 26, 2026",
  startTimeIST: "7:30 PM IST",
  startTimeGMT: "2:00 PM GMT",
  startTimeLocal: "7:30 PM LOCAL",
  tossWinner: "HBH",
  tossDecision: "bat",
  venue: "Skyline Oval",
  umpires: ["R. Krishnan", "M. Davies"],
  thirdUmpire: "T. Osei",
  matchReferee: "S. Banerjee",
  playingConditions:
    "20 overs per side · 6-over Powerplay · 4 overs max per bowler · DLS unavailable in demo mode",
  potmRule:
    "Player of the Match is awarded automatically using a transparent demo points formula: runs scored × 1 + boundary bonus (4s × 0.5 + 6s × 1) + wickets × 25 + economy bonus for bowlers completing 2+ overs.",
  venueGuide: {
    stadiumName: "Skyline Oval (Demo Venue)",
    city: "Harbour City (Fictional)",
    country: "Demo League Territory",
    capacity: "38,500 seats (Simulated)",
    bowlingEnds: ["Harbour Breeze End", "Pavilion Terrace End"],
    homeTeams: ["Harbour Hurricanes (HBH)"],
    pitchInfo:
      "Balanced T20 demo surface offering true bounce early and moderate grip through the middle overs.",
    history:
      "Fictional flagship venue created exclusively for the KRIKBUZZ LIVE Demo Premier League simulation. Not based on Melbourne Cricket Ground or any real stadium.",
    otherEvents: "Unavailable (fictional demo venue)",
    isFictionalDemo: true,
  },
};

export const DEMO_SQUADS: Record<"HBH" | "CPC", SquadPlayer[]> = {
  HBH: [
    {
      name: "Ravi Fernando",
      jersey: 7,
      role: "Opening Batter",
      battingStyle: "Right-hand bat",
      isPlayingXI: true,
    },
    {
      name: "Theo Blake",
      jersey: 14,
      role: "Opening Batter",
      battingStyle: "Left-hand bat",
      isPlayingXI: true,
    },
    {
      name: "Arjun Mehra",
      jersey: 18,
      role: "Middle-Order Batter",
      battingStyle: "Right-hand bat",
      bowlingStyle: "Right-arm off break",
      isCaptain: true,
      isPlayingXI: true,
    },
    {
      name: "Sami Qureshi",
      jersey: 23,
      role: "Wicketkeeper",
      battingStyle: "Right-hand bat",
      isKeeper: true,
      isPlayingXI: true,
    },
    {
      name: "Nico Okafor",
      jersey: 11,
      role: "Middle-Order Batter",
      battingStyle: "Right-hand bat",
      isPlayingXI: true,
    },
    {
      name: "Liam Carter",
      jersey: 45,
      role: "All-rounder",
      battingStyle: "Left-hand bat",
      bowlingStyle: "Left-arm medium",
      isViceCaptain: true,
      isPlayingXI: true,
    },
    {
      name: "Karan Joshi",
      jersey: 32,
      role: "All-rounder",
      battingStyle: "Right-hand bat",
      bowlingStyle: "Right-arm medium",
      isPlayingXI: true,
    },
    {
      name: "Mateo Silva",
      jersey: 9,
      role: "Spin Bowler",
      battingStyle: "Right-hand bat",
      bowlingStyle: "Left-arm orthodox",
      isPlayingXI: true,
    },
    {
      name: "Benji Cole",
      jersey: 52,
      role: "Fast Bowler",
      battingStyle: "Right-hand bat",
      bowlingStyle: "Right-arm fast",
      isPlayingXI: true,
    },
    {
      name: "Farhan Ali",
      jersey: 64,
      role: "Fast Bowler",
      battingStyle: "Left-hand bat",
      bowlingStyle: "Left-arm fast-medium",
      isPlayingXI: true,
    },
    {
      name: "Rohan Desai",
      jersey: 88,
      role: "Spin Bowler",
      battingStyle: "Right-hand bat",
      bowlingStyle: "Right-arm leg break",
      isPlayingXI: true,
    },
    // Reserves
    {
      name: "Vikram Sethi",
      jersey: 27,
      role: "Middle-Order Batter",
      battingStyle: "Right-hand bat",
      isPlayingXI: false,
    },
    {
      name: "Samir Rao",
      jersey: 71,
      role: "Fast Bowler",
      battingStyle: "Right-hand bat",
      bowlingStyle: "Right-arm fast-medium",
      isPlayingXI: false,
    },
  ],
  CPC: [
    {
      name: "Daniel Brooks",
      jersey: 10,
      role: "Opening Batter",
      battingStyle: "Right-hand bat",
      isPlayingXI: true,
    },
    {
      name: "Kabir Verma",
      jersey: 4,
      role: "Opening Batter",
      battingStyle: "Left-hand bat",
      isPlayingXI: true,
    },
    {
      name: "Zane Malik",
      jersey: 22,
      role: "Wicketkeeper",
      battingStyle: "Right-hand bat",
      isKeeper: true,
      isViceCaptain: true,
      isPlayingXI: true,
    },
    {
      name: "Harsh Nair",
      jersey: 16,
      role: "Middle-Order Batter",
      battingStyle: "Right-hand bat",
      isPlayingXI: true,
    },
    {
      name: "Ethan Shaw",
      jersey: 29,
      role: "Middle-Order Batter",
      battingStyle: "Left-hand bat",
      isPlayingXI: true,
    },
    {
      name: "Kofi Adeyemi",
      jersey: 37,
      role: "All-rounder",
      battingStyle: "Right-hand bat",
      bowlingStyle: "Right-arm medium",
      isPlayingXI: true,
    },
    {
      name: "Pravin Naidoo",
      jersey: 12,
      role: "Spin Bowler",
      battingStyle: "Right-hand bat",
      bowlingStyle: "Right-arm off break",
      isPlayingXI: true,
    },
    {
      name: "Dev Sandhu",
      jersey: 99,
      role: "Fast Bowler",
      battingStyle: "Right-hand bat",
      bowlingStyle: "Right-arm fast",
      isCaptain: true,
      isPlayingXI: true,
    },
    {
      name: "Imran Rahim",
      jersey: 19,
      role: "Spin Bowler",
      battingStyle: "Right-hand bat",
      bowlingStyle: "Right-arm leg break",
      isPlayingXI: true,
    },
    {
      name: "Jack Whitlock",
      jersey: 55,
      role: "Fast Bowler",
      battingStyle: "Left-hand bat",
      bowlingStyle: "Left-arm fast",
      isPlayingXI: true,
    },
    {
      name: "Aarav Bose",
      jersey: 41,
      role: "Fast Bowler",
      battingStyle: "Right-hand bat",
      bowlingStyle: "Right-arm medium-fast",
      isPlayingXI: true,
    },
    // Reserves
    {
      name: "Lucas Grant",
      jersey: 31,
      role: "All-rounder",
      battingStyle: "Left-hand bat",
      bowlingStyle: "Right-arm off break",
      isPlayingXI: false,
    },
    {
      name: "Nikhil Roy",
      jersey: 77,
      role: "Spin Bowler",
      battingStyle: "Right-hand bat",
      bowlingStyle: "Left-arm chinaman",
      isPlayingXI: false,
    },
  ],
};
