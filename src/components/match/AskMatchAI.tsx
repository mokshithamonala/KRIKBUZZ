import { Bot, Send } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { demoAIService } from "@/services/platform-services";
import type { AIResponse } from "@/types/cricket";

const SUGGESTED = [
  "Who is the top scorer right now?",
  "What is required to win from here?",
  "Summarize the last over",
  "How is the bowling attack performing?",
];

export function AskMatchAI() {
  const { matchState, preferences, logAIQuery } = useKrikbuzz();
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<{ q: string; res: AIResponse }[]>([]);

  async function ask(qText: string) {
    const clean = qText.trim();
    if (!clean || loading) return;
    setLoading(true);
    try {
      const res = await demoAIService.ask(
        {
          question: clean,
          matchId: matchState.matchId,
          level: preferences.explanationLevel,
          language: preferences.commentaryLanguage,
        },
        matchState,
      );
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
        model: "demo-grounded-engine",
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
        <span className="text-[0.7rem] text-muted-foreground">
          Grounded in active match events
        </span>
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
