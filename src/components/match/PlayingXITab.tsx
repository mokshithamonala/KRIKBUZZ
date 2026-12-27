import { PlayerPortrait } from "@/components/match/PlayerPortrait";
import { TeamCrest } from "@/components/site/TeamCrest";
import { DEMO_SQUADS, type SquadPlayer } from "@/data/demo-squads";
import type { RealMatchDisplayMeta } from "@/lib/real-match-adapter";
import type { EngineMatchState } from "@/types/cricket";

export function PlayingXITab({
  matchState,
  innings1State,
  realDisplay,
  realInningsStates,
}: {
  matchState: EngineMatchState;
  innings1State: EngineMatchState | null;
  realDisplay?: RealMatchDisplayMeta;
  realInningsStates?: EngineMatchState[];
}) {
  if (realDisplay) {
    const sides: Array<{
      side: "home" | "away";
      name: string;
      short: string;
      logo: string | null;
      code: "HBH" | "CPC";
      accentClass: string;
    }> = [
      {
        side: "home",
        name: realDisplay.homeName,
        short: realDisplay.homeShort,
        logo: realDisplay.homeLogo,
        code: "HBH",
        accentClass: "text-[#087F5B]",
      },
      {
        side: "away",
        name: realDisplay.awayName,
        short: realDisplay.awayShort,
        logo: realDisplay.awayLogo,
        code: "CPC",
        accentClass: "text-[#C83C49]",
      },
    ];

    const collectPlayersForSide = (side: "home" | "away") => {
      const seen = new Map<string, string>();
      const states = realInningsStates ?? [matchState];
      realDisplay.inningsTabs.forEach((tab, idx) => {
        const st = states[idx];
        if (!st) return;
        if (tab.teamSide === side) {
          Object.values(st.batters).forEach((b) => {
            if (!b.name.includes("name omitted")) {
              const prev = seen.get(b.name);
              const line = `${b.runs}${b.isOut ? "" : "*"} (${b.balls})`;
              seen.set(b.name, prev ? `${prev} · ${line}` : line);
            }
          });
        } else {
          Object.values(st.bowlers).forEach((bw) => {
            if (!bw.name.includes("name omitted")) {
              const prev = seen.get(bw.name);
              const line = `${bw.wickets}/${bw.runs} (${bw.overs})`;
              seen.set(bw.name, prev ? `${prev} · ${line}` : line);
            }
          });
        }
      });
      return Array.from(seen.entries()).map(([name, liveLine]) => ({ name, liveLine }));
    };

    // Prefer confirmed provider Playing XI (e.g., Sportmonks lineup relationship)
    if (realDisplay.hasLineups && realDisplay.lineups.length > 0) {
      return (
        <div className="grid gap-5 lg:grid-cols-2">
          {sides.map((s) => {
            const players = realDisplay.lineups.filter(
              (p) => p.teamSide === s.side && !p.substitute,
            );
            return (
              <div
                key={s.side}
                className="rounded-xl border border-[#E1E7E3] bg-white shadow-[var(--shadow-card)] overflow-hidden"
              >
                <div className="flex items-center justify-between border-b border-[#E1E7E3] bg-[#F4F7F5] px-5 py-3">
                  <div className="flex items-center gap-2.5">
                    <TeamCrest
                      code={s.code}
                      label={s.short}
                      logoUrl={s.logo}
                      teamName={s.name}
                      size={32}
                    />
                    <div>
                      <div className={`text-sm font-bold ${s.accentClass}`}>{s.name}</div>
                      <div className="text-[11px] text-[#68756F]">
                        Confirmed Playing XI · {players.length} players
                      </div>
                    </div>
                  </div>
                  <span className="rounded-full border border-[#087F5B]/30 bg-[#087F5B]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#087F5B]">
                    Confirmed XI
                  </span>
                </div>
                <div className="divide-y divide-[#E1E7E3]">
                  {players.map((p) => {
                    const roleParts = [p.role];
                    if (p.battingStyle) roleParts.push(p.battingStyle.replace(/-/g, " "));
                    return (
                      <div
                        key={`${s.side}-${p.id}-${p.name}`}
                        className="flex items-center gap-3 px-4 py-2.5"
                      >
                        <PlayerPortrait
                          name={p.name}
                          team={s.code}
                          size={42}
                          photoUrl={p.imageUrl ?? realDisplay.playerImages[p.name]}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-[#18231F]">
                            <span className="truncate">{p.name}</span>
                            {p.captain ? (
                              <span className="rounded bg-[#087F5B]/12 px-1.5 py-0.5 text-[10px] font-bold text-[#087F5B]">
                                C
                              </span>
                            ) : null}
                            {p.wicketkeeper ? (
                              <span className="rounded bg-[#D4A72C]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#7A5B0B]">
                                WK
                              </span>
                            ) : null}
                          </div>
                          <div className="truncate text-xs text-[#68756F]">
                            {roleParts.join(" · ")}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    const anyRealPlayers = sides.some((s) => collectPlayersForSide(s.side).length > 0);
    if (!anyRealPlayers) {
      return (
        <div className="rounded-xl border border-dashed border-[#E1E7E3] bg-white p-10 text-center">
          <h3 className="text-sm font-bold text-[#18231F]">
            Playing XI not supplied by{" "}
            {realDisplay.provider === "sportmonks" ? "Sportmonks" : "SportScore"}
          </h3>
          <p className="mt-1 text-xs text-[#68756F]">
            Lineups and squad rosters are currently unavailable for {realDisplay.homeName} vs{" "}
            {realDisplay.awayName}. Player names appear automatically once published.
          </p>
        </div>
      );
    }

    return (
      <div className="grid gap-5 lg:grid-cols-2">
        {sides.map((s) => {
          const players = collectPlayersForSide(s.side);
          return (
            <div
              key={s.side}
              className="rounded-xl border border-[#E1E7E3] bg-white shadow-[var(--shadow-card)] overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-[#E1E7E3] bg-[#F4F7F5] px-5 py-3">
                <div className="flex items-center gap-2.5">
                  <TeamCrest
                    code={s.code}
                    label={s.short}
                    logoUrl={s.logo}
                    teamName={s.name}
                    size={32}
                  />
                  <div>
                    <div className={`text-sm font-bold ${s.accentClass}`}>{s.name}</div>
                    <div className="text-[11px] text-[#68756F]">
                      {players.length} scorecard player{players.length === 1 ? "" : "s"}
                    </div>
                  </div>
                </div>
                <span className="rounded-full border border-[#E1E7E3] bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#68756F]">
                  From Scorecard
                </span>
              </div>
              {players.length === 0 ? (
                <div className="px-5 py-6 text-xs text-[#68756F]">
                  No named players published yet for {s.name}.
                </div>
              ) : (
                <div className="divide-y divide-[#E1E7E3]">
                  {players.map((p) => (
                    <div key={p.name} className="flex items-center gap-3 px-4 py-2.5">
                      <PlayerPortrait
                        name={p.name}
                        team={s.code}
                        size={42}
                        photoUrl={realDisplay.playerImages[p.name]}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-[#18231F]">
                          {p.name}
                        </div>
                        <div className="text-xs text-[#68756F]">Verified match appearance</div>
                      </div>
                      <div className="shrink-0 rounded-md border border-[#E1E7E3] bg-[#F4F7F5] px-2 py-1 text-right text-xs font-bold tabular-nums text-[#173D32]">
                        {p.liveLine}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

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
