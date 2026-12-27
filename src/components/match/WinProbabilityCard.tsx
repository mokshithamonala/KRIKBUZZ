import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Info, Trophy } from "lucide-react";

import type { WinProbPoint } from "@/context/KrikbuzzContext";
import { formatOvers } from "@/lib/cricket-engine";
import type { RealMatchDisplayMeta } from "@/lib/real-match-adapter";
import {
  estimateRealMatchWinProbability,
  estimateWinProbability,
  type RealMatchProbabilityInput,
} from "@/lib/win-probability";
import type { EngineMatchState } from "@/types/cricket";

function recent12(state: EngineMatchState): { runs: number; wickets: number } {
  let legalSeen = 0;
  let runs = 0;
  let wickets = 0;
  for (const e of state.events) {
    if (legalSeen >= 12) break;
    runs += e.runsOffBat + e.extras;
    if (e.isWicket) wickets += 1;
    if (e.isLegal) legalSeen += 1;
  }
  return { runs, wickets };
}

function RealMatchProbPanel({
  input,
  subtitle,
  oddsWinProb,
  providerLabel,
}: {
  input: RealMatchProbabilityInput;
  subtitle: string;
  oddsWinProb?: { homePct: number; awayPct: number; basis: string } | null;
  providerLabel?: string;
}) {
  if (input.resultText || input.status.toLowerCase() === "completed") {
    return (
      <div className="flex flex-col justify-between rounded-2xl border border-[#D4A72C]/40 bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-sm font-bold text-[#18231F]">Match Result</div>
            <p className="mt-0.5 text-xs text-[#68756F]">Final verified outcome</p>
          </div>
          <span className="rounded-full border border-[#D4A72C]/40 bg-[#D4A72C]/15 px-2.5 py-1 text-[11px] font-bold text-[#7A5B0B]">
            Completed
          </span>
        </div>
        <div className="my-5 rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] p-4">
          <div className="flex items-start gap-2.5">
            <Trophy className="mt-0.5 size-5 shrink-0 text-[#A57E12]" />
            <div>
              <div className="text-sm font-extrabold text-[#173D32]">
                {input.resultText ?? "Match Completed"}
              </div>
              <p className="mt-1 text-xs text-[#68756F]">{subtitle}</p>
            </div>
          </div>
        </div>
        <div className="flex items-start gap-1.5 text-[11px] text-[#68756F]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087F5B]" />
          <span>Official verified result{providerLabel ? ` via ${providerLabel}` : ""}.</span>
        </div>
      </div>
    );
  }

  // Prefer verified provider odds ONLY if present; otherwise run deterministic analytical model
  if (oddsWinProb) {
    return (
      <div className="flex flex-col justify-between rounded-2xl border border-[#E1E7E3] bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="text-sm font-bold text-[#18231F]">Win probability</div>
              <p className="mt-0.5 text-xs text-[#68756F]">{subtitle}</p>
            </div>
            <span className="rounded-full border border-[#E1E7E3] bg-[#F4F7F5] px-2.5 py-1 text-[11px] font-semibold text-[#173D32]">
              Provider-Implied
            </span>
          </div>

          <div className="mt-5 flex items-end justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-[#68756F]">{input.homeName}</div>
              <div className="mt-0.5 font-display text-3xl font-extrabold tabular-nums text-[#087F5B]">
                {oddsWinProb.homePct}%
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs font-medium text-[#68756F]">{input.awayName}</div>
              <div className="mt-0.5 font-display text-3xl font-extrabold tabular-nums text-[#173D32]">
                {oddsWinProb.awayPct}%
              </div>
            </div>
          </div>

          <div
            className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-[#F4F7F5]"
            role="img"
            aria-label={`${input.homeName} ${oddsWinProb.homePct} percent, ${input.awayName} ${oddsWinProb.awayPct} percent`}
          >
            <div
              className="h-full bg-[#087F5B] transition-all duration-500 ease-out"
              style={{ width: `${oddsWinProb.homePct}%` }}
            />
            <div
              className="h-full bg-[#173D32] transition-all duration-500 ease-out"
              style={{ width: `${oddsWinProb.awayPct}%` }}
            />
          </div>
        </div>

        <div className="mt-4 flex items-start gap-1.5 text-[11px] text-[#68756F]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087F5B]" />
          <span>{oddsWinProb.basis} Educational indicator only — no wagering.</span>
        </div>
      </div>
    );
  }

  const est = estimateRealMatchWinProbability(input);

  return (
    <div className="flex flex-col justify-between rounded-2xl border border-[#E1E7E3] bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="text-sm font-bold text-[#18231F]">Win probability</div>
            <p className="mt-0.5 text-xs text-[#68756F]">{subtitle}</p>
          </div>
          <span className="rounded-full border border-[#E1E7E3] bg-[#F4F7F5] px-2.5 py-1 text-[11px] font-semibold text-[#173D32]">
            {est.basis}
          </span>
        </div>

        {!est.available ? (
          <div className="my-5 rounded-xl border border-dashed border-[#E1E7E3] bg-[#F4F7F5] p-4 text-center">
            <div className="text-sm font-bold text-[#18231F]">{est.label}</div>
            <p className="mt-1 text-xs text-[#68756F]">{est.explanation}</p>
          </div>
        ) : (
          <>
            <div className="mt-5 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate text-xs font-medium text-[#68756F]">{input.homeName}</div>
                <div className="mt-0.5 font-display text-3xl font-extrabold tabular-nums text-[#087F5B]">
                  {est.homeWinPct}%
                </div>
              </div>
              {est.isTest && est.drawPct !== null ? (
                <div className="text-center">
                  <div className="text-xs font-medium text-[#68756F]">Draw</div>
                  <div className="mt-0.5 font-display text-2xl font-extrabold tabular-nums text-[#7A5B0B]">
                    {est.drawPct}%
                  </div>
                </div>
              ) : (
                <div className="pb-1 text-center text-[11px] font-semibold text-[#68756F]">
                  {est.label}
                </div>
              )}
              <div className="min-w-0 text-right">
                <div className="truncate text-xs font-medium text-[#68756F]">{input.awayName}</div>
                <div className="mt-0.5 font-display text-3xl font-extrabold tabular-nums text-[#C83C49]">
                  {est.awayWinPct}%
                </div>
              </div>
            </div>

            <div
              className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-[#F4F7F5]"
              role="img"
              aria-label={
                est.isTest && est.drawPct !== null
                  ? `${input.homeName} ${est.homeWinPct} percent, Draw ${est.drawPct} percent, ${input.awayName} ${est.awayWinPct} percent`
                  : `${input.homeName} ${est.homeWinPct} percent, ${input.awayName} ${est.awayWinPct} percent`
              }
            >
              <div
                className="h-full bg-[#087F5B] transition-all duration-500 ease-out"
                style={{ width: `${est.homeWinPct}%` }}
              />
              {est.isTest && est.drawPct !== null ? (
                <div
                  className="h-full bg-[#D4A72C] transition-all duration-500 ease-out"
                  style={{ width: `${est.drawPct}%` }}
                />
              ) : null}
              <div
                className="h-full bg-[#C83C49] transition-all duration-500 ease-out"
                style={{ width: `${est.awayWinPct}%` }}
              />
            </div>

            <p className="mt-3 text-xs leading-relaxed text-[#18231F]/80">{est.explanation}</p>
          </>
        )}
      </div>

      <div className="mt-4 flex items-start gap-1.5 text-[11px] text-[#68756F]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087F5B]" />
        <span>
          Deterministic analytical estimate from verified match state (not a calibrated probability
          or betting odds). Educational only.
        </span>
      </div>
    </div>
  );
}

export function RealMatchWinProbabilityCard({
  input,
  subtitle,
  providerLabel,
}: {
  input: RealMatchProbabilityInput;
  subtitle: string;
  providerLabel?: string;
}) {
  return (
    <RealMatchProbPanel
      input={input}
      subtitle={subtitle}
      {...(providerLabel ? { providerLabel } : {})}
    />
  );
}

export function WinProbabilityCard({
  state,
  history,
  compact = false,
  finalResult = null,
  realDisplay,
}: {
  state: EngineMatchState;
  history: WinProbPoint[];
  compact?: boolean;
  finalResult?: string | null;
  realDisplay?: RealMatchDisplayMeta;
}) {
  if (realDisplay) {
    const inningsScores = realDisplay.inningsTabs.map((t) => ({
      teamSide: t.teamSide,
      teamName: t.teamName,
      runs: t.runs,
      wickets: t.wickets,
      legalBalls: t.legalBalls,
      superOver: t.superOver,
    }));

    return (
      <RealMatchProbPanel
        input={{
          formatLabel: state.format,
          status:
            realDisplay.resultText || state.status === "COMPLETED"
              ? "Completed"
              : state.status === "ABANDONED"
                ? "Abandoned"
                : state.status === "UPCOMING"
                  ? "Upcoming"
                  : realDisplay.statusText,
          resultText: realDisplay.resultText,
          homeName: realDisplay.homeName,
          awayName: realDisplay.awayName,
          inningsScores,
          target: realDisplay.target,
          maxOvers: state.maxOvers,
          statusText: realDisplay.statusText,
        }}
        subtitle={`${realDisplay.homeShort} ${realDisplay.homeScoreText} · ${realDisplay.awayShort} ${realDisplay.awayScoreText}`}
        oddsWinProb={realDisplay.oddsWinProb}
        providerLabel={realDisplay.provider === "sportmonks" ? "Sportmonks" : "SportScore"}
      />
    );
  }

  const recent = recent12(state);
  const est = estimateWinProbability({
    innings: state.innings,
    runs: state.totalRuns,
    wickets: state.wickets,
    legalBalls: state.legalBalls,
    maxOvers: state.maxOvers,
    target: state.target,
    recentRunsLast12: recent.runs,
    recentWicketsLast12: recent.wickets,
    status: state.status,
    format: state.format,
  });

  const isCompleted =
    state.status === "COMPLETED" ||
    est.phase === "Completed" ||
    est.phase === "Tied" ||
    Boolean(finalResult);

  const hbhPct = state.battingTeam === "HBH" ? est.battingWinPct : est.bowlingWinPct;
  const cpcPct = 100 - hbhPct;

  const chartData = history.map((p, idx) => ({
    idx,
    label: `I${p.innings} ${p.over}`,
    HBH: p.hbhPct,
    CPC: p.cpcPct,
  }));

  if (isCompleted) {
    return (
      <div className="flex flex-col justify-between rounded-2xl border border-[#D4A72C]/40 bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-sm font-bold text-[#18231F]">Match Result</div>
            <p className="mt-0.5 text-xs text-[#68756F]">
              Final state · Live win probability closed
            </p>
          </div>
          <span className="rounded-full border border-[#D4A72C]/40 bg-[#D4A72C]/15 px-2.5 py-1 text-[11px] font-bold text-[#7A5B0B]">
            {est.phase === "Tied" ? "Tied" : "Completed"}
          </span>
        </div>

        <div className="my-5 rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] p-4">
          <div className="flex items-start gap-2.5">
            <Trophy className="mt-0.5 size-5 shrink-0 text-[#A57E12]" />
            <div>
              <div className="text-sm font-extrabold text-[#173D32]">
                {finalResult ?? est.label}
              </div>
              <p className="mt-1 text-xs text-[#68756F]">
                {state.battingTeam} {state.totalRuns}/{state.wickets} (
                {formatOvers(state.legalBalls)} ov)
                {state.target !== null ? ` · Target ${state.target}` : ""}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-start gap-1.5 text-[11px] text-[#68756F]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087F5B]" />
          <span>
            Simulated live cycle completed. Next match cycle starts automatically at 0/0 shortly.
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col justify-between rounded-2xl border border-[#E1E7E3] bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="text-sm font-bold text-[#18231F]">Win probability</div>
            <p className="mt-0.5 text-xs text-[#68756F]">
              {state.battingTeam} {state.totalRuns}/{state.wickets} ·{" "}
              {formatOvers(state.legalBalls)} overs
              {state.target !== null ? ` · Target ${state.target}` : " · 1st Innings"}
            </p>
          </div>
          <span className="rounded-full border border-[#E1E7E3] bg-[#F4F7F5] px-2.5 py-1 text-[11px] font-semibold text-[#173D32]">
            {est.phase}
          </span>
        </div>

        {!est.available ? (
          <div className="my-6 rounded-xl border border-dashed border-[#E1E7E3] bg-[#F4F7F5] p-4 text-center">
            <div className="text-sm font-bold text-[#18231F]">Probability unavailable</div>
            <p className="mt-1 text-xs text-[#68756F]">{est.explanation}</p>
          </div>
        ) : (
          <>
            <div className="mt-4 flex items-end justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-[#68756F]">Harbour Hurricanes</div>
                <div className="mt-0.5 font-display text-2xl font-extrabold tabular-nums text-[#087F5B]">
                  {hbhPct}%
                </div>
              </div>
              <div className="pb-1 text-center text-[11px] font-semibold text-[#68756F]">
                {est.label}
              </div>
              <div className="text-right">
                <div className="text-xs font-medium text-[#68756F]">Capital Chargers</div>
                <div className="mt-0.5 font-display text-2xl font-extrabold tabular-nums text-[#C83C49]">
                  {cpcPct}%
                </div>
              </div>
            </div>

            <div
              className="mt-2.5 flex h-3 w-full overflow-hidden rounded-full bg-[#F4F7F5]"
              role="img"
              aria-label={`Win probability Harbour Hurricanes ${hbhPct} percent, Capital Chargers ${cpcPct} percent`}
            >
              <div
                className="h-full bg-[#087F5B] transition-all duration-500 ease-out"
                style={{ width: `${hbhPct}%` }}
              />
              <div
                className="h-full bg-[#C83C49] transition-all duration-500 ease-out"
                style={{ width: `${cpcPct}%` }}
              />
            </div>

            <p className="mt-2.5 text-xs text-[#18231F]/80">{est.explanation}</p>
          </>
        )}

        {!compact && chartData.length > 1 && (
          <div className="mt-4 h-44 w-full border-t border-[#E1E7E3] pt-3">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-[#68756F]">
              <span>Probability progression (released deliveries only)</span>
              <span className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1 text-[#087F5B]">
                  <span className="h-2 w-2 rounded-full bg-[#087F5B]" /> HBH
                </span>
                <span className="inline-flex items-center gap-1 text-[#C83C49]">
                  <span className="h-2 w-2 rounded-full bg-[#C83C49]" /> CPC
                </span>
              </span>
            </div>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 4, right: 8, bottom: 0, left: -18 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E1E7E3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: "#68756F" }}
                  interval="preserveStartEnd"
                  minTickGap={28}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 50, 100]}
                  tick={{ fontSize: 10, fill: "#68756F" }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#E1E7E3",
                    borderRadius: "8px",
                    fontSize: "12px",
                    color: "#18231F",
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="HBH"
                  stroke="#087F5B"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="CPC"
                  stroke="#C83C49"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="mt-3 flex items-start gap-1.5 text-[11px] text-[#68756F]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087F5B]" />
        <span>
          Analytical estimate calculated deterministically from live match state (par rate, required
          rate, wickets in hand, and recent momentum). Not a trained ML model or guarantee.
        </span>
      </div>
    </div>
  );
}
