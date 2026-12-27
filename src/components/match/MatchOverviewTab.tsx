import { Award, Calendar, Clock, ExternalLink, MapPin, Shield, Users } from "lucide-react";

import { computePlayerOfTheMatch, getMatchResultText } from "@/data/demo-match-sequence";
import { DEMO_MATCH_OVERVIEW } from "@/data/demo-squads";
import type { RealMatchDisplayMeta } from "@/lib/real-match-adapter";
import type { EngineMatchState, MatchInfo } from "@/types/cricket";

export function MatchOverviewTab({
  matchState,
  innings1State,
  matchMeta,
  realDisplay,
}: {
  matchState: EngineMatchState;
  innings1State: EngineMatchState | null;
  matchMeta?: MatchInfo;
  realDisplay?: RealMatchDisplayMeta;
}) {
  if (realDisplay) {
    const providerLabel = realDisplay.provider === "sportmonks" ? "Sportmonks" : "SportScore";
    const statusLabel = realDisplay.resultText
      ? "Completed"
      : realDisplay.statusText || matchState.status;

    return (
      <div className="space-y-5">
        {realDisplay.resultText && (
          <div className="rounded-xl border border-[#087F5B]/30 bg-[#087F5B]/5 p-5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#087F5B]">
              Official Result
            </div>
            <div className="mt-1 font-display text-xl font-extrabold text-[#173D32]">
              {realDisplay.resultText}
            </div>
            {realDisplay.winner && (
              <p className="mt-1 text-xs font-semibold text-[#68756F]">
                Winner: {realDisplay.winner}
              </p>
            )}
          </div>
        )}

        <div className="rounded-xl border border-[#E1E7E3] bg-white shadow-[var(--shadow-card)] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E1E7E3] bg-[#F4F7F5] px-5 py-3">
            <h3 className="text-sm font-bold text-[#18231F]">Match Information</h3>
            <a
              href={realDisplay.attributionUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#087F5B] hover:underline"
            >
              {realDisplay.attribution} <ExternalLink className="size-3" />
            </a>
          </div>
          <div className="divide-y divide-[#E1E7E3] text-sm">
            <InfoRow label="Match" value={`${realDisplay.homeName} vs ${realDisplay.awayName}`} />
            <InfoRow label="Tournament / Series" value={realDisplay.competition} />
            <InfoRow
              label="Format & Status"
              value={`${matchMeta?.format ?? matchState.format} · ${statusLabel}${realDisplay.hasSuperOver ? " · Super Over" : ""}`}
            />
            <InfoRow
              label="Schedule / Time"
              value={
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-[#087F5B]" />{" "}
                  {realDisplay.scheduledTime ?? `Not supplied by ${providerLabel}`}
                </span>
              }
            />
            <InfoRow
              label="Toss"
              value={realDisplay.tossText ?? `Not provided by ${providerLabel}`}
            />
            {realDisplay.playerOfMatch ? (
              <InfoRow
                label="Player of the Match"
                value={
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#173D32]">
                    <Award className="h-3.5 w-3.5 text-[#A57E12]" />
                    {realDisplay.playerOfMatch}
                  </span>
                }
              />
            ) : null}
            <InfoRow
              label="Venue"
              value={
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-[#087F5B]" />{" "}
                  {realDisplay.venue
                    ? `${realDisplay.venue}${realDisplay.venueCity ? `, ${realDisplay.venueCity}` : ""}`
                    : `Not supplied by ${providerLabel}`}
                </span>
              }
            />
            <InfoRow
              label="Innings Scores"
              value={
                realDisplay.inningsTabs.length > 0 && realDisplay.hasScores ? (
                  <div className="space-y-1 tabular-nums">
                    {realDisplay.inningsTabs.map((inn) => (
                      <div key={inn.inningNumber}>
                        <strong className="text-[#173D32]">{inn.label}:</strong> {inn.scoreText} (
                        {inn.oversText} ov)
                      </div>
                    ))}
                  </div>
                ) : (
                  "No innings scores published yet"
                )
              }
            />
            <InfoRow
              label="Data Coverage"
              value={
                <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                  <span className={realDisplay.hasScores ? "text-[#087F5B]" : "text-[#68756F]"}>
                    Scores: {realDisplay.hasScores ? "Available" : "Unavailable"}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={realDisplay.hasScorecard ? "text-[#087F5B]" : "text-[#68756F]"}>
                    Scorecard: {realDisplay.hasScorecard ? "Available" : "Unavailable"}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={realDisplay.hasBallByBall ? "text-[#087F5B]" : "text-[#68756F]"}>
                    Ball-by-ball: {realDisplay.hasBallByBall ? "Available" : "Unavailable"}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={realDisplay.hasLineups ? "text-[#087F5B]" : "text-[#68756F]"}>
                    Playing XI: {realDisplay.hasLineups ? "Available" : "Unavailable"}
                  </span>
                </div>
              }
            />
          </div>
        </div>

        {realDisplay.unavailableNotes.length > 0 && (
          <div className="rounded-xl border border-[#E1E7E3] bg-white p-5 shadow-[var(--shadow-card)]">
            <h4 className="text-sm font-bold text-[#18231F]">Provider Data Notes</h4>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-[#68756F]">
              {realDisplay.unavailableNotes.map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  const meta = DEMO_MATCH_OVERVIEW;
  const resultText = getMatchResultText(
    innings1State,
    matchState.innings === 2 ? matchState : null,
  );
  const potm =
    matchState.status === "COMPLETED"
      ? computePlayerOfTheMatch(innings1State, matchState.innings === 2 ? matchState : null)
      : null;

  const statusLabel =
    matchState.status === "COMPLETED"
      ? "Completed"
      : matchState.status === "INNINGS_BREAK"
        ? "Innings Break"
        : "Demo Live";

  return (
    <div className="space-y-5">
      {/* Result & POTM Banner when match finishes */}
      {resultText && (
        <div className="rounded-xl border border-[#087F5B]/30 bg-[#087F5B]/5 p-5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#087F5B]">
            Official Demo Result
          </div>
          <div className="mt-1 font-display text-xl font-extrabold text-[#173D32]">
            {resultText}
          </div>
          {potm && (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-[#D4A72C]/40 bg-[#D4A72C]/10 px-4 py-3">
              <Award className="h-5 w-5 text-[#A57E12]" />
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#7A5B0B]">
                  Player of the Match (Formula-Based)
                </div>
                <div className="text-sm font-bold text-[#18231F]">
                  {potm.name} ({potm.team}) · {potm.summary} · {potm.points} pts
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Match Information Grid */}
      <div className="rounded-xl border border-[#E1E7E3] bg-white shadow-[var(--shadow-card)] overflow-hidden">
        <div className="border-b border-[#E1E7E3] bg-[#F4F7F5] px-5 py-3">
          <h3 className="text-sm font-bold text-[#18231F]">Match Information</h3>
        </div>
        <div className="divide-y divide-[#E1E7E3] text-sm">
          <InfoRow
            label="Match"
            value={`Match ${meta.matchNumber} · Harbour Hurricanes vs Capital Chargers`}
          />
          <InfoRow label="Tournament / Series" value={meta.tournament} />
          <InfoRow label="Format & Status" value={`${meta.format} · ${statusLabel}`} />
          <InfoRow
            label="Date"
            value={
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#087F5B]" /> {meta.dateLabel}
              </span>
            }
          />
          <InfoRow
            label="Start Times"
            value={
              <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-[#087F5B]" /> {meta.startTimeIST}
                </span>
                <span className="text-[#68756F]">{meta.startTimeGMT}</span>
                <span className="text-[#68756F]">{meta.startTimeLocal}</span>
              </span>
            }
          />
          <InfoRow label="Toss" value="Harbour Hurricanes won the toss and elected to bat first" />
          <InfoRow
            label="Venue"
            value={
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#087F5B]" /> {meta.venue}
              </span>
            }
          />
          <InfoRow label="On-Field Umpires" value={meta.umpires.join(" · ")} />
          <InfoRow label="Third Umpire" value={meta.thirdUmpire} />
          <InfoRow label="Match Referee" value={meta.matchReferee} />
          <InfoRow label="Playing Conditions" value={meta.playingConditions} />
          <InfoRow label="POTM Formula" value={meta.potmRule} />
        </div>
      </div>

      {/* Skyline Oval Venue Guide (explicitly fictional) */}
      <div className="rounded-xl border border-[#E1E7E3] bg-white shadow-[var(--shadow-card)] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E1E7E3] bg-[#F4F7F5] px-5 py-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#18231F]">
            <Shield className="h-4 w-4 text-[#087F5B]" /> Venue Guide ·{" "}
            {meta.venueGuide.stadiumName}
          </h3>
          <span className="rounded-full border border-[#D4A72C]/40 bg-[#D4A72C]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#7A5B0B]">
            Fictional Demo Venue
          </span>
        </div>
        <div className="grid gap-4 p-5 sm:grid-cols-2 text-sm">
          <div>
            <div className="text-xs font-semibold text-[#68756F]">City & Territory</div>
            <div className="mt-0.5 font-medium text-[#18231F]">
              {meta.venueGuide.city} · {meta.venueGuide.country}
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold text-[#68756F]">Capacity</div>
            <div className="mt-0.5 font-medium text-[#18231F]">{meta.venueGuide.capacity}</div>
          </div>
          <div>
            <div className="text-xs font-semibold text-[#68756F]">Bowling Ends</div>
            <div className="mt-0.5 font-medium text-[#18231F]">
              {meta.venueGuide.bowlingEnds.join(" & ")}
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold text-[#68756F]">Home Team</div>
            <div className="mt-0.5 font-medium text-[#18231F]">
              {meta.venueGuide.homeTeams.join(", ")}
            </div>
          </div>
          <div className="sm:col-span-2">
            <div className="text-xs font-semibold text-[#68756F]">Pitch Conditions</div>
            <p className="mt-0.5 text-[#18231F]/85">{meta.venueGuide.pitchInfo}</p>
          </div>
          <div className="sm:col-span-2">
            <div className="text-xs font-semibold text-[#68756F]">Venue History & Notes</div>
            <p className="mt-0.5 text-[#68756F]">{meta.venueGuide.history}</p>
          </div>
          <div className="sm:col-span-2 flex items-center gap-1.5 text-xs text-[#68756F]">
            <Users className="h-3.5 w-3.5 text-[#087F5B]" />
            <span>Other events: {meta.venueGuide.otherEvents}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid gap-1 px-5 py-3 sm:grid-cols-[180px_1fr] sm:items-start">
      <div className="text-xs font-semibold text-[#68756F]">{label}</div>
      <div className="text-sm text-[#18231F]">{value}</div>
    </div>
  );
}
