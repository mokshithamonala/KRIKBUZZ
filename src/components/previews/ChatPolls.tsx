import { motion } from "framer-motion";
import { Send } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const seed = [
  { who: "Sana", text: "Mehra is seeing it like a football tonight" },
  { who: "Dan", text: "Sandhu has one slower ball left in him, watch" },
  { who: "Priya", text: "16 off 10 is nothing with Carter there" },
];

const poll = [
  { label: "Arjun Mehra", votes: 61 },
  { label: "Dev Sandhu", votes: 22 },
  { label: "Liam Carter", votes: 17 },
];

export function ChatPolls() {
  const [messages, setMessages] = useState(seed);
  const [draft, setDraft] = useState("");
  const [vote, setVote] = useState<number | null>(null);

  function send(e: FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setMessages((m) => [...m.slice(-3), { who: "You", text }]);
    setDraft("");
  }

  return (
    <div className="grid h-full gap-5 sm:grid-cols-2">
      <div className="flex flex-col gap-3">
        <ul className="flex-1 space-y-2">
          {messages.map((m, i) => (
            <motion.li
              key={`${m.who}-${i}-${m.text}`}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              className={cn(
                "rounded-xl px-3 py-2 text-sm",
                m.who === "You" ? "bg-primary/20" : "bg-secondary/70",
              )}
            >
              <span className="mr-2 font-semibold text-primary-glow">{m.who}</span>
              {m.text}
            </motion.li>
          ))}
        </ul>
        <form onSubmit={send} className="flex gap-2">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Say something (stays on this screen)"
            aria-label="Chat message"
            maxLength={120}
          />
          <Button type="submit" size="icon" aria-label="Send message">
            <Send />
          </Button>
        </form>
      </div>

      <div className="rounded-xl bg-background/50 p-4">
        <p className="mb-3 text-sm font-semibold">Poll: player of the match so far?</p>
        <div className="space-y-2">
          {poll.map((p, i) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setVote(i)}
              aria-pressed={vote === i}
              className={cn(
                "relative w-full overflow-hidden rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                vote === i ? "border-pitch" : "hover:border-primary/60",
              )}
            >
              {vote !== null ? (
                <motion.span
                  className="absolute inset-y-0 left-0 bg-pitch/20"
                  initial={{ width: 0 }}
                  animate={{ width: `${p.votes}%` }}
                  transition={{ duration: 0.7 }}
                />
              ) : null}
              <span className="relative flex justify-between gap-3">
                <span>{p.label}</span>
                {vote !== null ? (
                  <span className="font-semibold tabular-nums">{p.votes}%</span>
                ) : null}
              </span>
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          {vote === null
            ? "Vote to see sample results."
            : "Thanks. Results shown are sample numbers."}
        </p>
      </div>
    </div>
  );
}
