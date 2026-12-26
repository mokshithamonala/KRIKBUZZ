import {
  BarChart3,
  Bot,
  Box,
  Crosshair,
  HeartPulse,
  MessagesSquare,
  MonitorPlay,
  Trophy,
  type LucideIcon,
} from "lucide-react";

export type Feature = { id: string; title: string; text: string; icon: LucideIcon };

export const features: Feature[] = [
  {
    id: "ask-ai",
    title: "Ask the Match",
    text: "Ask anything about the game and get a plain answer in seconds.",
    icon: Bot,
  },
  {
    id: "multicam",
    title: "MultiCam",
    text: "Switch between broadcast, sky, stump and player angles.",
    icon: MonitorPlay,
  },
  {
    id: "ball-vision",
    title: "Ball Vision",
    text: "See speed, swing and bounce for every delivery.",
    icon: Crosshair,
  },
  {
    id: "match-journey",
    title: "3D Match Journey",
    text: "Replay how the match unfolded, over by over, in depth.",
    icon: Box,
  },
  {
    id: "predictions",
    title: "Predictions & Leaderboards",
    text: "Call the result, earn points and climb the table.",
    icon: Trophy,
  },
  {
    id: "fan-pulse",
    title: "Fan Pulse Arena",
    text: "Feel the crowd swing with every boundary and wicket.",
    icon: HeartPulse,
  },
  {
    id: "chat-polls",
    title: "Match Chat & Polls",
    text: "Talk through the big moments and vote with other fans.",
    icon: MessagesSquare,
  },
  {
    id: "stats",
    title: "Player & Team Stats",
    text: "Form, matchups and standings at a glance.",
    icon: BarChart3,
  },
];
