import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { BookOpen, Bot, Copy, Mic, Plus, Send, Sparkles, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { DemoBadge, SectionHeading } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { commentaryLanguageLabels, cricketGlossary } from "@/data/platform-data";
import { hackathonApi, isBackendConfigured } from "@/lib/api";
import { cn } from "@/lib/utils";
import { demoAIService } from "@/services/platform-services";
import type { AIResponse, CommentaryLanguage, ExplanationLevel } from "@/types/cricket";

export const Route = createFileRoute("/ask-ai")({
  head: () => ({
    meta: [
      { title: "Ask the Match AI | KRIKBUZZ LIVE" },
      {
        name: "description",
        content: "Krikbuzz AI — grounded cricket intelligence assistant and explainer.",
      },
    ],
  }),
  component: AskAiPage,
});

const SUGGESTED = [
  "Who is the highest scorer?",
  "How many runs are required to win?",
  "What happened in the last over?",
  "Who is the most economical bowler?",
  "Which batter has the highest strike rate?",
  "What is the current partnership?",
  "Why did the last wicket fall?",
  "Compare both teams.",
  "Why has the captain placed three fielders on the leg side?",
];

const EXPLAIN_ACTIONS = [
  { label: "Explain This Ball", q: "Explain this ball", type: "explain-ball" as const },
  { label: "Explain This Over", q: "Explain this over", type: "explain-over" as const },
  {
    label: "Explain This Field",
    q: "Why has the captain placed three fielders on the leg side?",
    type: "explain-field" as const,
  },
  {
    label: "Explain Partnership",
    q: "Explain the current partnership",
    type: "explain-partnership" as const,
  },
  {
    label: "Explain Situation",
    q: "Explain the current match situation",
    type: "explain-situation" as const,
  },
];

type Turn = { id: string; role: "user" | "ai"; text: string; resp?: AIResponse };

function AskAiPage() {
  const { matchState, matches, preferences, updatePreferences, logAIQuery } = useKrikbuzz();
  const [selectedMatchId, setSelectedMatchId] = useState("m1");
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<
    { id: string; title: string; turns: Turn[] }[]
  >([{ id: "conv-1", title: "Match 24 Live Chat", turns: [] }]);
  const [activeConvId, setActiveConvId] = useState("conv-1");

  const activeConv = conversations.find((c) => c.id === activeConvId) ?? conversations[0]!;

  async function sendQuestion(
    question: string,
    actionType: NonNullable<Parameters<typeof demoAIService.ask>[0]["actionType"]> = "ask",
  ) {
    const q = question.trim();
    if (!q || thinking) return;
    setInput("");
    const userTurn: Turn = { id: `u-${Date.now()}`, role: "user", text: q };
    setConversations((list) =>
      list.map((c) =>
        c.id === activeConv.id
          ? {
              ...c,
              title: c.turns.length === 0 ? q.slice(0, 28) : c.title,
              turns: [...c.turns, userTurn],
            }
          : c,
      ),
    );
    setThinking(true);
    let resp: AIResponse | null = null;
    if (isBackendConfigured()) {
      const start = performance.now();
      try {
        const remote = await hackathonApi.ask("demo", q);
        resp = {
          id: `ai-${Date.now()}`,
          answer: remote.answer,
          verifiedFacts: [`Source: ${remote.source ?? "backend-grounded"}`],
          tacticalInterpretation: "Answered from verified backend match state.",
          followUps: [],
          grounded: Boolean(remote.grounded),
          sourceLabel: `Backend grounded engine (${remote.source ?? "api"})`,
          latencyMs: Math.round(performance.now() - start),
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        };
      } catch {
        resp = null;
      }
    }
    if (!resp) {
      await new Promise((r) => setTimeout(r, 220));
      resp = await demoAIService.ask(
        {
          question: q,
          matchId: selectedMatchId,
          level: preferences.explanationLevel,
          language: preferences.commentaryLanguage,
          actionType,
        },
        matchState,
      );
    }
    setConversations((list) =>
      list.map((c) =>
        c.id === activeConv.id
          ? { ...c, turns: [...c.turns, { id: resp.id, role: "ai", text: resp.answer, resp }] }
          : c,
      ),
    );
    logAIQuery({
      id: resp.id,
      question: q,
      matchId: selectedMatchId,
      status: resp.answer.includes("don't have verified data") ? "unanswered" : "answered",
      grounded: resp.grounded,
      latencyMs: resp.latencyMs,
      tokensUsed: 240,
      timestamp: resp.timestamp,
      model: isBackendConfigured() ? "backend-grounded-engine" : "demo-grounded-engine",
    });
    setThinking(false);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void sendQuestion(input);
  }

  function handleVoiceInput() {
    if (typeof window === "undefined") return;
    const SpeechRec =
      (
        window as unknown as {
          SpeechRecognition?: new () => {
            lang: string;
            onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
            start: () => void;
          };
          webkitSpeechRecognition?: new () => {
            lang: string;
            onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
            start: () => void;
          };
        }
      ).SpeechRecognition ??
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => {
            lang: string;
            onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
            start: () => void;
          };
        }
      ).webkitSpeechRecognition;
    if (!SpeechRec) {
      setInput("Who is the highest scorer?");
      return;
    }
    const rec = new SpeechRec();
    rec.lang = "en-US";
    rec.onresult = (ev) => {
      const t = ev.results[0]?.[0]?.transcript ?? "";
      if (t) void sendQuestion(t);
    };
    rec.start();
  }

  function newConversation() {
    const id = `conv-${Date.now()}`;
    setConversations((list) => [{ id, title: "New Match Chat", turns: [] }, ...list]);
    setActiveConvId(id);
  }

  function clearConversation() {
    setConversations((list) => list.map((c) => (c.id === activeConv.id ? { ...c, turns: [] } : c)));
  }

  return (
    <div className="shell py-10 sm:py-14">
      <SectionHeading
        eyebrow="Krikbuzz AI"
        title="Your Personal Cricket Intelligence Assistant"
        text="Retrieves verified match context before answering. Clearly distinguishes facts from tactical interpretation."
        action={<DemoBadge label="Demo grounded engine · No LLM key" />}
      />

      <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <aside className="space-y-4">
          <div className="glass rounded-2xl p-4 space-y-3">
            <Button variant="hero" size="sm" className="w-full" onClick={newConversation}>
              <Plus className="size-4" />
              New conversation
            </Button>
            <div className="space-y-1">
              {conversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveConvId(c.id)}
                  className={cn(
                    "w-full truncate rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors",
                    c.id === activeConv.id
                      ? "bg-primary/20 text-primary-glow"
                      : "text-muted-foreground hover:bg-secondary",
                  )}
                >
                  {c.title}
                </button>
              ))}
            </div>
          </div>

          <div className="glass rounded-2xl p-4 space-y-3">
            <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Match context
              <select
                value={selectedMatchId}
                onChange={(e) => setSelectedMatchId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border bg-background/70 px-2.5 py-2 text-xs font-normal text-foreground"
              >
                {matches.slice(0, 5).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.series}
                  </option>
                ))}
              </select>
            </label>

            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Level
              </p>
              <div className="grid grid-cols-3 gap-1">
                {(["beginner", "intermediate", "expert"] as ExplanationLevel[]).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => updatePreferences({ explanationLevel: l })}
                    className={cn(
                      "rounded-md py-1 text-[0.65rem] font-semibold capitalize",
                      preferences.explanationLevel === l
                        ? "bg-brand text-primary-foreground"
                        : "bg-secondary text-muted-foreground",
                    )}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Language
              <select
                value={preferences.commentaryLanguage}
                onChange={(e) =>
                  updatePreferences({ commentaryLanguage: e.target.value as CommentaryLanguage })
                }
                className="mt-1.5 w-full rounded-lg border bg-background/70 px-2.5 py-2 text-xs font-normal text-foreground"
              >
                {(Object.keys(commentaryLanguageLabels) as CommentaryLanguage[]).map((k) => (
                  <option key={k} value={k}>
                    {commentaryLanguageLabels[k]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </aside>

        <div className="space-y-6">
          <div className="glass flex min-h-[28rem] flex-col rounded-3xl p-4 sm:p-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b pb-3">
              <div className="flex flex-wrap gap-1.5">
                {EXPLAIN_ACTIONS.map((a) => (
                  <button
                    key={a.label}
                    type="button"
                    onClick={() => void sendQuestion(a.q, a.type)}
                    className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-[0.65rem] font-semibold text-primary-glow hover:bg-primary/20"
                  >
                    {a.label}
                  </button>
                ))}
              </div>
              <Button variant="ghost" size="sm" onClick={clearConversation}>
                <Trash2 className="size-3.5" />
                Clear
              </Button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto py-3">
              {activeConv.turns.length === 0 ? (
                <div className="space-y-4 py-6">
                  <p className="text-center text-sm text-muted-foreground">
                    Ask anything about Match 24 — responses pull directly from the live demo match
                    state.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {SUGGESTED.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => void sendQuestion(s)}
                        className="rounded-full border bg-background/50 px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary/60 hover:text-foreground"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                activeConv.turns.map((turn) => (
                  <motion.div
                    key={turn.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={cn(
                      "flex gap-3",
                      turn.role === "user" ? "justify-end" : "justify-start",
                    )}
                  >
                    {turn.role === "ai" ? (
                      <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-primary-foreground">
                        <Bot className="size-4" />
                      </span>
                    ) : null}
                    <div
                      className={cn(
                        "max-w-[85%] space-y-2 rounded-2xl px-4 py-3 text-sm",
                        turn.role === "user"
                          ? "rounded-br-sm bg-primary text-primary-foreground"
                          : "rounded-tl-sm bg-secondary/80",
                      )}
                    >
                      <p className="leading-relaxed">{turn.text}</p>
                      {turn.resp ? (
                        <div className="space-y-2 border-t border-white/10 pt-2 text-xs">
                          <div className="flex flex-wrap gap-1.5">
                            {turn.resp.verifiedFacts.map((f) => (
                              <span
                                key={f}
                                className="rounded bg-pitch/15 px-2 py-0.5 text-[0.65rem] text-pitch"
                              >
                                {f}
                              </span>
                            ))}
                          </div>
                          <p className="text-[0.65rem] text-muted-foreground">
                            <Sparkles className="mr-1 inline size-3 text-gold" />
                            {turn.resp.tacticalInterpretation}
                          </p>
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[0.6rem] text-muted-foreground">
                              {turn.resp.latencyMs}ms · {turn.resp.timestamp}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard?.writeText(turn.text);
                                setCopiedId(turn.id);
                                window.setTimeout(() => setCopiedId(null), 1500);
                              }}
                              className="inline-flex items-center gap-1 text-[0.65rem] text-primary-glow hover:underline"
                            >
                              <Copy className="size-3" />
                              {copiedId === turn.id ? "Copied" : "Copy"}
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </motion.div>
                ))
              )}
              {thinking ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Bot className="size-4 text-primary-glow" />
                  Querying verified match context...
                </div>
              ) : null}
            </div>

            <form onSubmit={onSubmit} className="mt-3 flex gap-2 border-t pt-3">
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask Krikbuzz AI about scores, tactics, or cricket rules..."
                aria-label="Ask Krikbuzz AI"
              />
              <Button
                type="button"
                variant="glass"
                size="icon"
                onClick={handleVoiceInput}
                aria-label="Voice Ask the Match"
              >
                <Mic className="size-4" />
              </Button>
              <Button type="submit" variant="hero" disabled={thinking || !input.trim()}>
                <Send className="size-4" />
              </Button>
            </form>
          </div>

          {/* Interactive Cricket Glossary */}
          <div className="glass rounded-3xl p-5 sm:p-6">
            <h2 className="mb-4 flex items-center gap-2 font-display text-2xl font-bold uppercase">
              <BookOpen className="size-5 text-pitch" />
              Interactive Cricket Glossary ({preferences.explanationLevel})
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {cricketGlossary.map((g) => (
                <div key={g.term} className="rounded-xl border bg-background/40 p-3.5 text-sm">
                  <p className="font-semibold text-primary-glow">{g.term}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {preferences.explanationLevel === "expert" ? g.expert : g.beginner}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
