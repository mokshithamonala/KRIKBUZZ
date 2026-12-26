import { createFileRoute } from "@tanstack/react-router";
import { Archive, Calendar, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { teams, type TeamCode } from "@/lib/demo-data";
import type { DetailedMatchStatus, MatchFormat, MatchInfo } from "@/types/cricket";

export const Route = createFileRoute("/admin/matches")({
  component: AdminMatchesPage,
});

const TEAM_CODES = Object.keys(teams) as TeamCode[];
const STATUSES: DetailedMatchStatus[] = [
  "UPCOMING",
  "LIVE",
  "INNINGS_BREAK",
  "RAIN_DELAY",
  "SUSPENDED",
  "COMPLETED",
  "ABANDONED",
];

function AdminMatchesPage() {
  const { matches, addMatch, updateMatchStatus } = useKrikbuzz();

  const [series, setSeries] = useState("Demo Premier League · Match 27");
  const [venue, setVenue] = useState("Skyline Oval");
  const [city, setCity] = useState("Harbour City");
  const [format, setFormat] = useState<MatchFormat>("T20");
  const [home, setHome] = useState<TeamCode>("HBH");
  const [away, setAway] = useState<TeamCode>("CPC");
  const [maxOvers, setMaxOvers] = useState(20);
  const [toss, setToss] = useState("Toss pending");

  const createMatch = () => {
    if (!series.trim() || !venue.trim()) {
      toast.error("Series title and venue are required.");
      return;
    }
    const created: MatchInfo = {
      id: `m-${Date.now()}`,
      series: series.trim(),
      format,
      venue: venue.trim(),
      city: city.trim() || "TBD",
      dateLabel: "Scheduled (Demo)",
      toss: toss.trim() || "Toss pending",
      status: "UPCOMING",
      statusNote: "Created via Admin Match Management",
      home,
      away,
      maxOvers,
      umpires: ["TBA"],
      pitchReport: "Demo fixture pitch notes pending inspection.",
      weather: "Clear",
      isDemoData: true,
    };
    addMatch(created);
    toast.success(`Added fixture: ${created.series}`);
  };

  return (
    <div className="space-y-6">
      <div className="glass rounded-3xl p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold uppercase">
            <Plus className="size-5 text-pitch" /> Create Demo Match
          </h2>
          <DemoBadge label="Local session fixtures" />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="m-series">Series / Match Title</Label>
            <Input id="m-series" value={series} onChange={(e) => setSeries(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-venue">Venue</Label>
            <Input id="m-venue" value={venue} onChange={(e) => setVenue(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-city">City</Label>
            <Input id="m-city" value={city} onChange={(e) => setCity(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-home">Home Team</Label>
            <select
              id="m-home"
              value={home}
              onChange={(e) => setHome(e.target.value as TeamCode)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {TEAM_CODES.map((c) => (
                <option key={c} value={c}>
                  {c} — {teams[c].name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-away">Away Team</Label>
            <select
              id="m-away"
              value={away}
              onChange={(e) => setAway(e.target.value as TeamCode)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {TEAM_CODES.map((c) => (
                <option key={c} value={c}>
                  {c} — {teams[c].name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-format">Format</Label>
            <select
              id="m-format"
              value={format}
              onChange={(e) => {
                const f = e.target.value as MatchFormat;
                setFormat(f);
                setMaxOvers(f === "T20" ? 20 : f === "ODI" ? 50 : 90);
              }}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="T20">T20</option>
              <option value="ODI">ODI</option>
              <option value="TEST">TEST</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-overs">Overs</Label>
            <Input
              id="m-overs"
              type="number"
              min={1}
              max={90}
              value={maxOvers}
              onChange={(e) => setMaxOvers(Number(e.target.value) || 20)}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-3">
            <Label htmlFor="m-toss">Toss Note</Label>
            <Input id="m-toss" value={toss} onChange={(e) => setToss(e.target.value)} />
          </div>
          <div className="flex items-end">
            <Button className="w-full" onClick={createMatch}>
              <Calendar className="size-4" />
              Add Fixture
            </Button>
          </div>
        </div>
      </div>

      <div className="glass overflow-hidden rounded-3xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border/70 bg-background/50 text-[0.65rem] uppercase tracking-widest text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Match</th>
                <th className="px-4 py-3">Format</th>
                <th className="px-4 py-3">Venue</th>
                <th className="px-4 py-3">Score</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {matches.map((m) => (
                <tr key={m.id} className="hover:bg-secondary/30">
                  <td className="px-4 py-3">
                    <p className="font-semibold">
                      {m.home} vs {m.away}
                    </p>
                    <p className="text-xs text-muted-foreground">{m.series}</p>
                  </td>
                  <td className="px-4 py-3">
                    {m.format} ({m.maxOvers})
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{m.venue}</td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {m.homeScore ?? "—"} / {m.awayScore ?? "—"}
                  </td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Status for ${m.home} vs ${m.away}`}
                      value={m.status}
                      onChange={(e) => {
                        updateMatchStatus(
                          m.id,
                          e.target.value as DetailedMatchStatus,
                          "Updated by Admin",
                        );
                        toast.success(`Status updated to ${e.target.value}`);
                      }}
                      className="rounded-lg border border-border bg-background px-2 py-1 text-xs font-semibold"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        updateMatchStatus(m.id, "ABANDONED", "Archived from Match Management");
                        toast.success(`${m.series} marked abandoned`);
                      }}
                    >
                      <Archive className="size-3.5" />
                      Archive
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
