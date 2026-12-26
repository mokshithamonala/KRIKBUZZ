import { PlayerPortrait } from "@/components/match/PlayerPortrait";
import { TeamCrest } from "@/components/site/TeamCrest";
import { DEMO_SQUADS, type SquadPlayer } from "@/data/demo-squads";
import type { EngineMatchState } from "@/types/cricket";

export function PlayingXITab({
  matchState,
  innings1State,
}: {
  matchState: EngineMatchState;
  innings1State: EngineMatchState | null;
}) {
  const getPlayerLiveLine = (team: "HBH" | "CPC", name: string): string | null => {
    const batSource =
      team === "HBH"
        ? matchState.battingTeam === "HBH"
          ? matchState
          : innings1State
        : matchState.battingTeam === "CPC"
          ? matchState
          : null;
    const bowlSource =
      team === "HBH"
        ? matchState.bowlingTeam === "HBH"
          ? matchState
          : null
        : matchState.bowlingTeam === "CPC"
          ? matchState
          : innings1State;

    const bat = batSource?.batters[name];
    const bowl = bowlSource?.bowlers[name];
    const parts: string[] = [];
    if (bat && (bat.balls > 0 || bat.runs > 0 || bat.isOut)) {
      parts.push(`${bat.runs}${bat.isOut ? "" : "*"} (${bat.balls})`);
    }
    if (bowl && (bowl.legalBalls > 0 || bowl.wickets > 0)) {
      parts.push(`${bowl.wickets}/${bowl.runs} (${bowl.overs})`);
    }
    return parts.length > 0 ? parts.join(" · ") : null;
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {(["HBH", "CPC"] as const).map((code) => {
        const xi = DEMO_SQUADS[code].filter((p) => p.isPlayingXI);
        const reserves = DEMO_SQUADS[code].filter((p) => !p.isPlayingXI);
        const accentClass = code === "HBH" ? "text-[#087F5B]" : "text-[#C83C49]";
        const label = code === "HBH" ? "Harbour Hurricanes" : "Capital Chargers";

        return (
          <div
            key={code}
            className="rounded-xl border border-[#E1E7E3] bg-white shadow-[var(--shadow-card)] overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-[#E1E7E3] bg-[#F4F7F5] px-5 py-3">
              <div className="flex items-center gap-2.5">
                <TeamCrest code={code} size={32} />
                <div>
                  <div className={`text-sm font-bold ${accentClass}`}>{label}</div>
                  <div className="text-[11px] text-[#68756F]">Playing XI · {xi.length} players</div>
                </div>
              </div>
              <span className="rounded-full border border-[#E1E7E3] bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#68756F]">
                Demo Squad
              </span>
            </div>

            <div className="divide-y divide-[#E1E7E3]">
              {xi.map((player) => (
                <SquadRow
                  key={player.name}
                  team={code}
                  player={player}
                  liveLine={getPlayerLiveLine(code, player.name)}
                />
              ))}
            </div>

            <div className="border-t border-[#E1E7E3] bg-[#F4F7F5] px-5 py-2 text-[11px] font-bold uppercase tracking-wider text-[#68756F]">
              Reserves ({reserves.length})
            </div>
            <div className="divide-y divide-[#E1E7E3]">
              {reserves.map((player) => (
                <SquadRow key={player.name} team={code} player={player} liveLine={null} reserve />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function SquadRow({
  team,
  player,
  liveLine,
  reserve = false,
}: {
  team: "HBH" | "CPC";
  player: SquadPlayer;
  liveLine: string | null;
  reserve?: boolean;
}) {
  return (
    <div className={`flex items-center gap-3 px-4 py-2.5 ${reserve ? "opacity-75" : ""}`}>
      <PlayerPortrait name={player.name} team={team} size={42} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="truncate text-sm font-semibold text-[#18231F]">{player.name}</span>
          {player.isCaptain && (
            <span className="rounded bg-[#087F5B] px-1.5 py-0.5 text-[10px] font-bold text-white">
              C
            </span>
          )}
          {player.isViceCaptain && (
            <span className="rounded bg-[#173D32] px-1.5 py-0.5 text-[10px] font-bold text-white">
              VC
            </span>
          )}
          {player.isKeeper && (
            <span className="rounded bg-[#D4A72C]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#7A5B0B]">
              WK
            </span>
          )}
        </div>
        <div className="text-xs text-[#68756F]">
          #{player.jersey} · {player.role} · {player.battingStyle}
          {player.bowlingStyle ? ` · ${player.bowlingStyle}` : ""}
        </div>
      </div>
      {liveLine && (
        <div className="shrink-0 rounded-md border border-[#E1E7E3] bg-[#F4F7F5] px-2 py-1 text-right text-xs font-bold tabular-nums text-[#173D32]">
          {liveLine}
        </div>
      )}
    </div>
  );
}
