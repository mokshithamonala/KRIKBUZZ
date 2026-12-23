import { AnimatePresence, motion } from "framer-motion";
import { Bot, Sparkles } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/utils";

const prompts = [
  {
    q: "Why did the run rate jump after over 13?",
    a: "Mehra targeted the shorter leg-side boundary. Overs 14 to 16 went for 37 runs, with 5 boundaries off the two spinners.",
  },
  {
    q: "Who is the best matchup against Sandhu?",
    a: "Carter. In this sample set he scores at 190 against pace-off deliveries, which is Sandhu's main weapon at the death.",
  },
  {
    q: "What do the Hurricanes need to win?",
    a: "16 runs from 10 balls. One boundary this over keeps the chase under a run a ball for the final six.",
  },
];

export function AskAi() {
  const [active, setActive] = useState(0);
  const [thinking, setThinking] = useState(false);
  const current = prompts[active] ?? prompts[0];

  function ask(i: number) {
    if (i === active || thinking) return;
    setActive(i);
    setThinking(true);
    window.setTimeout(() => setThinking(false), 800);
  }

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {prompts.map((p, i) => (
          <button
            key={p.q}
            type="button"
            onClick={() => ask(i)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-left text-xs transition-colors",
              i === active
                ? "border-primary bg-primary/15 text-foreground"
                : "text-muted-foreground hover:border-primary/50 hover:text-foreground",
            )}
          >
            {p.q}
          </button>
        ))}
      </div>

      <div className="flex-1 space-y-3 rounded-xl bg-background/50 p-4">
        <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
          {current?.q}
        </div>
        <div className="flex items-start gap-3">
          <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-primary-foreground">
            <Bot className="size-4" />
          </span>
          <div className="min-h-16 max-w-[85%] rounded-2xl rounded-tl-sm bg-secondary px-4 py-3 text-sm">
            <AnimatePresence mode="wait">
              {thinking ? (
                <motion.span
                  key="dots"
                  className="flex gap-1 py-1.5"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  aria-label="Thinking"
                >
                  {[0, 1, 2].map((d) => (
                    <motion.span
                      key={d}
                      className="size-2 rounded-full bg-muted-foreground"
                      animate={{ y: [0, -5, 0] }}
                      transition={{ repeat: Infinity, duration: 0.7, delay: d * 0.12 }}
                    />
                  ))}
                </motion.span>
              ) : (
                <motion.p
                  key={active}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                >
                  {current?.a}
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Sparkles className="size-3.5 text-gold" />
        Scripted sample answers. The assistant is not connected yet.
      </p>
    </div>
  );
}
