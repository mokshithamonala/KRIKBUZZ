import { createFileRoute } from "@tanstack/react-router";
import { CalendarClock, MapPin, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { teams, type TeamCode } from "@/lib/demo-data";
import { cn } from "@/lib/utils";
import type { DetailedMatchStatus, MatchFormat, MatchInfo } from "@/types/cricket";

export const Route = createFileRoute("/admin/schedule")({
  component: AdminSchedulePage,
});

const TEAM_CODES = Object.keys(teams) as TeamCode[];

function AdminSchedulePage() {
  const { matches, addMatch, updateMatchStatus } = useKrikbuzz();
  const [filter, setFilter] = useState<"ALL" | "LIVE" | "UPCOMING" | "COMPLETED">("ALL");
  const [series, setSeries] = useState("Demo Premier League · Match 29");
  const [dateLabel, setDateLabel] = useState("Next Tue · 7:30 PM");
  const [venue, setVenue] = useState("Skyline Oval");
  const [home, setHome] = useState<TeamCode>("HBH");
  const [away, setAway] = useState<TeamCode>("RYT");
  const [format, setFormat] = useState<MatchFormat>("T20");

  const filtered = useMemo(() => {
    if (filter === "ALL") return matches;
    if (filter === "UPCOMING") return matches.filter((m) => m.status === "UPCOMING");
    if (filter === "COMPLETED") {
      return matches.filter((m) => m.status === "COMPLETED" || m.status === "ABANDONED");
    }
    return matches.filter((m) => m.status === "LIVE" || m.status === "INNINGS_BREAK");
  }, [filter, matches]);

  const scheduleFixture = () => {
    if (!series.trim() || !venue.trim() || home === away) {
      toast.error("Enter series, venue, and select two distinct teams.");
      return;
    }
    const created: MatchInfo = {
      id: `sch-${Date.now()}`,
      series: series.trim(),
      format,
      venue: venue.trim(),
      city: "Tournament Host",
      dateLabel: dateLabel.trim() || "Scheduled",
      toss: "Toss 30 min prior to start",
      status: "UPCOMING",
      statusNote: "Scheduled in Admin Schedule Management",
      home,
      away,
      maxOvers: format === "T20" ? 20 : format === "ODI" ? 50 : 90,
      umpires: ["Panel Umpire A", "Panel Umpire B"],
      pitchReport: "Schedule fixture — inspection pending.",
      weather: "Clear",
      isDemoData: true,
    };
    addMatch(created);
    toast.success(`Scheduled ${home} vs ${away}`);
  };

  return (
    <div className="space-y-6">
      <div className="ott-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold uppercase text-[#18231F]">
            <Plus className="size-5 text-[#087F5B]" /> Schedule Fixture
          </h2>
          <DemoBadge label="Tournament Calendar" />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="space-y-1.5 lg:col-span-2">
            <Label htmlFor="sch-series">Tournament / Match</Label>
            <Input
              id="sch-series"
              value={series}
              onChange={(e) => setSeries(e.target.value)}
              className="border-[#D3DCD6]"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sch-date">Date &amp; Time</Label>
            <Input
              id="sch-date"
              value={dateLabel}
              onChange={(e) => setDateLabel(e.target.value)}
              className="border-[#D3DCD6]"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sch-venue">Venue</Label>
            <Input
              id="sch-venue"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              className="border-[#D3DCD6]"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sch-home">Home</Label>
            <select
              id="sch-home"
              value={home}
              onChange={(e) => setHome(e.target.value as TeamCode)}
              className="flex h-10 w-full rounded-md border border-[#D3DCD6] bg-white px-3 text-sm"
            >
              {TEAM_CODES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sch-away">Away</Label>
            <select
              id="sch-away"
              value={away}
              onChange={(e) => setAway(e.target.value as TeamCode)}
              className="flex h-10 w-full rounded-md border border-[#D3DCD6] bg-white px-3 text-sm"
            >
              {TEAM_CODES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {(["T20", "ODI", "TEST"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFormat(f)}
                className={cn(
                  "rounded-lg border px-3 py-1 text-xs font-bold",
                  format === f
                    ? "border-[#087F5B] bg-[#E8F3EE] text-[#087F5B]"
                    : "border-[#E1E7E3] bg-[#F4F7F5] text-[#68756F]",
                )}
              >
                {f}
              </button>
            ))}
          </div>
          <Button onClick={scheduleFixture} className="bg-[#087F5B] text-white hover:bg-[#06684A]">
            <CalendarClock className="size-4" />
            Add to Schedule
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(["ALL", "LIVE", "UPCOMING", "COMPLETED"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={cn(
              "rounded-lg border px-3.5 py-1.5 text-xs font-bold transition-colors",
              filter === f
                ? "border-[#087F5B] bg-[#087F5B] text-white"
                : "border-[#E1E7E3] bg-white text-[#68756F] hover:text-[#18231F]",
            )}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {filtered.map((m) => (
          <div key={m.id} className="ott-panel rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#087F5B]">
                {m.format} · {m.dateLabel}
              </span>
              <select
                aria-label={`Schedule status for ${m.home} vs ${m.away}`}
                value={m.status}
                onChange={(e) => {
                  updateMatchStatus(
                    m.id,
                    e.target.value as DetailedMatchStatus,
                    "Updated via Schedule Mgmt",
                  );
                  toast.success(`Fixture moved to ${e.target.value}`);
                }}
                className="rounded-lg border border-[#D3DCD6] bg-[#F4F7F5] px-2.5 py-1 text-xs font-bold"
              >
                <option value="UPCOMING">UPCOMING</option>
                <option value="LIVE">LIVE</option>
                <option value="INNINGS_BREAK">INNINGS_BREAK</option>
                <option value="COMPLETED">COMPLETED</option>
                <option value="ABANDONED">ABANDONED</option>
              </select>
            </div>
            <div>
              <h3 className="font-display text-2xl font-bold text-[#18231F]">
                {m.home} vs {m.away}
              </h3>
              <p className="text-xs text-[#68756F]">{m.series}</p>
            </div>
            <p className="flex items-center gap-1.5 text-xs text-[#68756F]">
              <MapPin className="size-3.5 text-[#087F5B]" />
              {m.venue}, {m.city}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
