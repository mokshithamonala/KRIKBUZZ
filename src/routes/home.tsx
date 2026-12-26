import { createFileRoute } from "@tanstack/react-router";

import { HomeDashboardContent } from "./index";

export const Route = createFileRoute("/home")({
  head: () => ({
    meta: [
      { title: "Home Dashboard | KRIKBUZZ LIVE" },
      {
        name: "description",
        content:
          "Personalized cricket dashboard with live matches, Spoiler Shield, and AI quick access.",
      },
    ],
  }),
  component: HomeDashboardContent,
});
