import { Bot, Send } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { hackathonApi, voiceApi } from "@/lib/api";
import { formatOvers } from "@/lib/cricket-engine";
import type { RealMatchDisplayMeta } from "@/lib/real-match-adapter";
import { demoAIService } from "@/services/platform-services";
import type { AIResponse } from "@/types/cricket";

const SUGGESTED = [
  "Who is the top scorer right now?",
  "What is required to win from here?",
  "Summarize the last over",
  "How is the bowling attack performing?",
];

export function AskMatchAI({ realDisplay }: { realDisplay?: RealMatchDisplayMeta } = {}) {
  const {
    matchState,
    preferences,
    logAIQuery,
    user,
    isDemoAccount,
    rewardBalance,
    leaderboardRank,
    predictions,
    quizScores,
    rewardTransactions,
  } = useKrikbuzz();
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<{ q: string; res: AIResponse }[]>([]);

  async function ask(qText: string) {
    const clean = qText.trim();
    if (!clean || loading) return;
    setLoading(true);
    try {
      let res: AIResponse;
      if (realDisplay) {
        const started = Date.now();
        const apiRes = await hackathonApi.liveCricketAsk(realDisplay.matchId, clean);
        res = {
          id: `real-ai-${Date.now()}`,
          answer: apiRes.answer,
          verifiedFacts: apiRes.verifiedFacts ?? [],
          tacticalInterpretation: apiRes.isAiGenerated
            ? `AI-generated analysis based on verified ${realDisplay.provider === "sportmonks" ? "Sportmonks" : "SportScore"} data.`
            : `Deterministic summary generated directly from verified ${realDisplay.provider === "sportmonks" ? "Sportmonks" : "SportScore"} facts.`,
          followUps: [],
          grounded: true,
          sourceLabel:
            apiRes.source ??
            (realDisplay.provider === "sportmonks" ? "sportmonks-facts" : "sportscore-facts"),
          latencyMs: Date.now() - started,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        };
        setHistory((prev) => [{ q: clean, res }, ...prev]);
        setQuestion("");
        logAIQuery({
          id: res.id,
          question: clean,
          matchId: realDisplay.matchId,
          status: "answered",
          grounded: res.grounded,
          latencyMs: res.latencyMs,
          tokensUsed: 0,
          timestamp: res.timestamp,
          model: res.sourceLabel,
        });
        return;
      }

      const batters = Object.values(matchState.batters).sort((a, b) => b.runs - a.runs);
      const bowlers = Object.values(matchState.bowlers).sort((a, b) => b.wickets - a.wickets);
      const lastEv = matchState.events[0];
      try {
        const apiRes = await voiceApi.ask({
          question: clean,
          match_id: matchState.matchId,
          level: preferences.explanationLevel,
          language: preferences.commentaryLanguage,
          matchSnapshot: {
            matchId: matchState.matchId,
            battingTeam: matchState.battingTeam,
            bowlingTeam: matchState.bowlingTeam,
            totalRuns: matchState.totalRuns,
            wickets: matchState.wickets,
            overs: formatOvers(matchState.legalBalls),
            innings: matchState.innings,
            target: matchState.target,
            status: matchState.status,
            sequence: matchState.sequence,
            striker: matchState.striker,
            nonStriker: matchState.nonStriker,
            currentBowler: matchState.currentBowler,
            topScorer: batters[0]
              ? `${batters[0].name} (${batters[0].runs} off ${batters[0].balls})`
              : matchState.striker,
            topBowler: bowlers[0]
              ? `${bowlers[0].name} (${bowlers[0].wickets}/${bowlers[0].runs})`
              : matchState.currentBowler,
            lastDelivery: lastEv
              ? `${lastEv.overLabel} ${lastEv.outcome} — ${lastEv.commentary}`
              : "",
          },
          personalSnapshot: {
            isDemoAccount,
            displayName: user.displayName,
            xpPoints: rewardBalance,
            leaderboardRank: leaderboardRank || 4,
            predictionCount: predictions.length,
            quizCount: Object.keys(quizScores).length,
            rewardCount: rewardTransactions.length,
          },
        });
        res = {
          id: apiRes.id,
          answer: apiRes.answer,
          verifiedFacts: apiRes.verified_facts,
          tacticalInterpretation: apiRes.tactical_interpretation,
          followUps: apiRes.follow_ups,
          grounded: apiRes.grounded,
          sourceLabel: apiRes.provider,
          latencyMs: apiRes.latency_ms,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        };
      } catch {
        res = await demoAIService.ask(
          {
            question: clean,
            matchId: matchState.matchId,
            level: preferences.explanationLevel,
            language: preferences.commentaryLanguage,
          },
          matchState,
        );
      }

      setHistory((prev) => [{ q: clean, res }, ...prev]);
      setQuestion("");
      logAIQuery({
        id: res.id,
        question: clean,
        matchId: matchState.matchId,
        status: "answered",
        grounded: res.grounded,
        latencyMs: res.latencyMs,
        tokensUsed: 180,
        timestamp: res.timestamp,
        model: res.sourceLabel,
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="ott-panel rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bot className="size-5 text-primary" />
          <h3 className="text-sm font-semibold">Ask the Match AI</h3>
        </div>
        <span className="text-[0.7rem] text-muted-foreground">Grounded in active match events</span>
      </div>

      <div className="flex flex-wrap gap-2">
        {SUGGESTED.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => void ask(s)}
            className="rounded-lg border border-border bg-background/50 px-3 py-1.5 text-xs text-foreground/85 transition-colors hover:border-primary/50 hover:text-foreground"
          >
            {s}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
        className="flex gap-2"
      >
        <Input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about score, batters, required rate, or the last over..."
          className="h-10 text-sm"
          aria-label="Ask a question about the current match"
        />
        <Button type="submit" disabled={loading || !question.trim()}>
          <Send className="size-4" />
          {loading ? "Thinking" : "Ask"}
        </Button>
      </form>

      {history.length > 0 ? (
        <div className="space-y-3 border-t border-border/60 pt-4">
          {history.map((item) => (
            <div key={item.res.id} className="rounded-xl bg-background/55 p-4 text-sm">
              <p className="font-semibold text-foreground">{item.q}</p>
              <p className="mt-1.5 leading-relaxed text-foreground/85">{item.res.answer}</p>
              {item.res.verifiedFacts.length > 0 ? (
                <p className="mt-2 text-[0.7rem] text-muted-foreground">
                  Facts: {item.res.verifiedFacts.join(" · ")}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
