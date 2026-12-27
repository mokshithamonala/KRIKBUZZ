import { useNavigate } from "@tanstack/react-router";
import {
  Compass,
  Mic,
  MicOff,
  Pause,
  Play,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { voiceApi } from "@/lib/api";
import { formatOvers } from "@/lib/cricket-engine";
import { matchVoiceNavigationCommand } from "@/lib/voice-navigation";
import { cn } from "@/lib/utils";

interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}

interface BrowserSpeechRecognitionEvent {
  results: ArrayLike<BrowserSpeechRecognitionResult>;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const SAMPLE_PROMPTS = [
  "What is the current match score?",
  "Who is batting right now?",
  "Summarize the last ball",
  "How many XP points do I have?",
  "Show Scorecard",
  "Open Leaderboard",
];

interface VoiceInteractionItem {
  id: string;
  question: string;
  answer: string;
  facts: string[];
  provider: string;
  seq: number;
  timestamp: string;
  navigatedTo?: string;
}

export function VoiceAssistantModal() {
  const navigate = useNavigate();
  const {
    voiceModalOpen,
    setVoiceModalOpen,
    voiceState,
    setVoiceState,
    matchState,
    user,
    isDemoAccount,
    rewardBalance,
    leaderboardRank,
    predictions,
    quizScores,
    rewardTransactions,
    preferences,
    logAIQuery,
    recordDemoActivity,
  } = useKrikbuzz();

  const [inputText, setInputText] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [micError, setMicError] = useState<string | null>(null);
  const [history, setHistory] = useState<VoiceInteractionItem[]>([]);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState("");
  const [speechRate, setSpeechRate] = useState(1);
  const [speechVolume, setSpeechVolume] = useState(0.9);
  const [speechMuted, setSpeechMuted] = useState(false);
  const [ttsPaused, setTtsPaused] = useState(false);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const hasSpeechRecognition = useMemo(() => getSpeechRecognitionCtor() !== null, []);
  const hasSpeechSynthesis = typeof window !== "undefined" && "speechSynthesis" in window;

  useEffect(() => {
    if (!hasSpeechSynthesis) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      setVoices(list);
      if (!selectedVoiceURI && list.length > 0) {
        const preferred = list.find((v) => v.lang.startsWith("en")) ?? list[0]!;
        setSelectedVoiceURI(preferred.voiceURI);
      }
    };
    loadVoices();
    window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", loadVoices);
    };
  }, [hasSpeechSynthesis, selectedVoiceURI]);

  const stopSpeaking = useCallback(() => {
    if (hasSpeechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setTtsPaused(false);
    setVoiceState("idle");
  }, [hasSpeechSynthesis, setVoiceState]);

  const speakText = useCallback(
    (text: string) => {
      if (!hasSpeechSynthesis || speechMuted || !text.trim()) {
        setVoiceState("idle");
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = speechRate;
      utterance.volume = speechVolume;
      const chosen = voices.find((v) => v.voiceURI === selectedVoiceURI);
      if (chosen) utterance.voice = chosen;
      utterance.onstart = () => {
        setTtsPaused(false);
        setVoiceState("speaking");
      };
      utterance.onend = () => {
        setTtsPaused(false);
        setVoiceState("idle");
      };
      utterance.onerror = () => {
        setTtsPaused(false);
        setVoiceState("idle");
      };
      window.speechSynthesis.speak(utterance);
    },
    [
      hasSpeechSynthesis,
      selectedVoiceURI,
      setVoiceState,
      speechMuted,
      speechRate,
      speechVolume,
      voices,
    ],
  );

  const buildLiveSnapshot = useCallback(() => {
    const batters = Object.values(matchState.batters).sort((a, b) => b.runs - a.runs);
    const bowlers = Object.values(matchState.bowlers).sort((a, b) => b.wickets - a.wickets);
    const lastEv = matchState.events[0];
    return {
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
      lastDelivery: lastEv ? `${lastEv.overLabel} ${lastEv.outcome} — ${lastEv.commentary}` : "",
    };
  }, [matchState]);

  const handleQuery = useCallback(
    async (rawQuery: string) => {
      const q = rawQuery.trim();
      if (!q) return;
      setMicError(null);
      setInputText("");
      setInterimTranscript("");

      // 1. Check strict allowlisted navigation first
      const navTarget = matchVoiceNavigationCommand(q);
      if (navTarget) {
        const entry: VoiceInteractionItem = {
          id: `v-${Date.now()}`,
          question: q,
          answer: navTarget.spokenAck,
          facts: [`Navigated to ${navTarget.label}`],
          provider: "voice-router",
          seq: matchState.sequence,
          timestamp: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          }),
          navigatedTo: navTarget.label,
        };
        setHistory((prev) => [entry, ...prev.slice(0, 14)]);
        recordDemoActivity({
          type: "navigation",
          title: `Voice Navigation: ${navTarget.label}`,
          detail: q,
        });
        speakText(navTarget.spokenAck);
        void navigate({
          to: navTarget.to,
          ...(navTarget.search ? { search: navTarget.search } : {}),
        });
        return;
      }

      // 2. Otherwise query server-side grounded Voice AI endpoint
      setVoiceState("processing");
      try {
        const personalSnapshot = {
          isDemoAccount,
          displayName: user.displayName,
          xpPoints: rewardBalance,
          leaderboardRank: leaderboardRank || 4,
          predictionCount: predictions.length,
          quizCount: Object.keys(quizScores).length,
          rewardCount: rewardTransactions.length,
        };

        const res = await voiceApi.ask({
          question: q,
          match_id: matchState.matchId,
          level: preferences.explanationLevel,
          language: preferences.commentaryLanguage,
          matchSnapshot: buildLiveSnapshot(),
          personalSnapshot,
        });

        const entry: VoiceInteractionItem = {
          id: res.id,
          question: q,
          answer: res.answer,
          facts: res.verified_facts ?? [],
          provider: res.provider,
          seq: matchState.sequence,
          timestamp: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          }),
        };
        setHistory((prev) => [entry, ...prev.slice(0, 14)]);
        logAIQuery({
          id: res.id,
          question: q,
          matchId: matchState.matchId,
          status: "answered",
          grounded: res.grounded,
          latencyMs: res.latency_ms,
          tokensUsed: res.tokens_used,
          timestamp: entry.timestamp,
          model: res.model,
        });
        recordDemoActivity({
          type: "voice",
          title: "Voice Query",
          detail: q,
        });
        speakText(res.answer);
      } catch (err) {
        setVoiceState("idle");
        setMicError(err instanceof Error ? err.message : "Unable to answer voice query right now.");
      }
    },
    [
      buildLiveSnapshot,
      isDemoAccount,
      leaderboardRank,
      logAIQuery,
      matchState.matchId,
      matchState.sequence,
      navigate,
      predictions.length,
      preferences.commentaryLanguage,
      preferences.explanationLevel,
      quizScores,
      recordDemoActivity,
      rewardBalance,
      rewardTransactions.length,
      setVoiceState,
      speakText,
      user.displayName,
    ],
  );

  const startListening = () => {
    setMicError(null);
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setMicError(
        "Voice recognition is not supported in this browser. Type your cricket question or command below.",
      );
      return;
    }
    stopSpeaking();
    try {
      const rec = new Ctor();
      rec.lang = "en-US";
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.continuous = false;
      recognitionRef.current = rec;
      setVoiceState("listening");
      setInterimTranscript("");

      let finalText = "";
      rec.onresult = (event) => {
        let interim = "";
        for (let i = 0; i < event.results.length; i += 1) {
          const r = event.results[i];
          if (!r) continue;
          const chunk = r[0]?.transcript ?? "";
          if (r.isFinal) finalText += `${chunk} `;
          else interim += chunk;
        }
        setInterimTranscript((finalText || interim).trim());
      };

      rec.onerror = (evt) => {
        setVoiceState("idle");
        if (evt.error === "not-allowed" || evt.error === "service-not-allowed") {
          setMicError(
            "Microphone permission was denied. Enable mic access in your browser settings or type below.",
          );
        } else if (evt.error !== "aborted") {
          setMicError(`Microphone error (${evt.error}). Try speaking again or typing below.`);
        }
      };

      rec.onend = () => {
        recognitionRef.current = null;
        const spoken = finalText.trim();
        if (spoken) {
          void handleQuery(spoken);
        } else {
          setVoiceState((prev) => (prev === "listening" ? "idle" : prev));
        }
      };

      rec.start();
    } catch {
      setVoiceState("idle");
      setMicError("Unable to start microphone input. Use the text box below instead.");
    }
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    setVoiceState("idle");
  };

  const togglePauseSpeech = () => {
    if (!hasSpeechSynthesis) return;
    if (ttsPaused) {
      window.speechSynthesis.resume();
      setTtsPaused(false);
    } else {
      window.speechSynthesis.pause();
      setTtsPaused(true);
    }
  };

  return (
    <Dialog
      open={voiceModalOpen}
      onOpenChange={(open) => {
        if (!open) {
          stopListening();
          stopSpeaking();
        }
        setVoiceModalOpen(open);
      }}
    >
      <DialogContent className="max-w-2xl border-[#E1E7E3] bg-white p-0 overflow-hidden">
        <DialogHeader className="border-b border-[#E1E7E3] bg-[#F4F7F5] px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <div>
              <DialogTitle className="flex items-center gap-2 font-display text-2xl font-extrabold tracking-tight text-[#173D32]">
                <Sparkles className="size-5 text-[#087F5B]" />
                KRIKBUZZ Voice — AI Cricket Assistant
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-xs text-[#68756F]">
                Live grounded match insights, personal account stats &amp; hands-free navigation
              </DialogDescription>
            </div>
            <span
              className={cn(
                "rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider",
                voiceState === "listening"
                  ? "bg-[#C83C49]/15 text-[#C83C49]"
                  : voiceState === "processing"
                    ? "bg-[#D4A72C]/20 text-[#7A5B0B]"
                    : voiceState === "speaking"
                      ? "bg-[#087F5B]/15 text-[#087F5B]"
                      : "bg-white text-[#68756F] border border-[#E1E7E3]",
              )}
            >
              {voiceState}
            </span>
          </div>
        </DialogHeader>

        <div className="space-y-4 p-6">
          {/* Mic Trigger + Live Waveform */}
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#E1E7E3] bg-[#F4F7F5] p-5 text-center">
            <div className="flex items-center gap-3">
              <Button
                type="button"
                size="lg"
                onClick={voiceState === "listening" ? stopListening : startListening}
                className={cn(
                  "h-14 w-14 rounded-full p-0 shadow-glow transition-all",
                  voiceState === "listening"
                    ? "bg-[#C83C49] hover:bg-[#b1323e]"
                    : "bg-[#087F5B] hover:bg-[#06684A]",
                )}
                aria-label={voiceState === "listening" ? "Stop listening" : "Start voice command"}
              >
                {voiceState === "listening" ? (
                  <MicOff className="size-6 text-white" />
                ) : (
                  <Mic className="size-6 text-white" />
                )}
              </Button>
            </div>

            {voiceState === "listening" || voiceState === "speaking" ? (
              <div className="flex h-6 items-end gap-1" aria-hidden="true">
                {[0.4, 0.9, 0.6, 1, 0.7, 0.85, 0.5].map((h, i) => (
                  <span
                    key={i}
                    className="eq-bar w-1 rounded-full bg-[#087F5B]"
                    style={{
                      height: `${Math.round(h * 24)}px`,
                      animationDelay: `${i * 0.08}s`,
                    }}
                  />
                ))}
              </div>
            ) : null}

            <p className="text-sm font-medium text-[#18231F]">
              {voiceState === "listening"
                ? interimTranscript || "Listening... ask about the match or say 'Show Scorecard'"
                : voiceState === "processing"
                  ? "Checking live authoritative match data..."
                  : voiceState === "speaking"
                    ? "Speaking answer..."
                    : hasSpeechRecognition
                      ? "Tap the microphone to speak, or type a question below."
                      : "Browser speech recognition unavailable — type your question below."}
            </p>

            {micError ? (
              <p className="rounded-lg border border-[#C83C49]/30 bg-[#C83C49]/10 px-3 py-1.5 text-xs font-medium text-[#C83C49]">
                {micError}
              </p>
            ) : null}
          </div>

          {/* Text Input Fallback */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleQuery(inputText);
            }}
            className="flex gap-2"
          >
            <Input
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Ask e.g. 'Who is batting?', 'How many XP points do I have?', 'Show Scorecard'"
              className="h-10 border-[#D3DCD6] bg-white text-sm"
              aria-label="Ask KRIKBUZZ Voice assistant"
            />
            <Button
              type="submit"
              disabled={!inputText.trim() || voiceState === "processing"}
              className="bg-[#087F5B] text-white hover:bg-[#06684A]"
            >
              <Send className="size-4" />
              Ask
            </Button>
          </form>

          {/* Suggested Voice Commands */}
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => void handleQuery(prompt)}
                className="rounded-lg border border-[#E1E7E3] bg-white px-2.5 py-1 text-xs font-medium text-[#18231F] transition-colors hover:border-[#087F5B] hover:bg-[#E8F3EE] hover:text-[#173D32]"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Speech Output Controls */}
          {hasSpeechSynthesis ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] px-3.5 py-2 text-xs">
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2"
                  onClick={() => setSpeechMuted((m) => !m)}
                  aria-label={speechMuted ? "Unmute voice output" : "Mute voice output"}
                >
                  {speechMuted ? (
                    <VolumeX className="size-3.5 text-[#C83C49]" />
                  ) : (
                    <Volume2 className="size-3.5 text-[#087F5B]" />
                  )}
                  {speechMuted ? "Muted" : "Voice On"}
                </Button>

                {voiceState === "speaking" ? (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2"
                      onClick={togglePauseSpeech}
                    >
                      {ttsPaused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
                      {ttsPaused ? "Resume" : "Pause"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-[#C83C49]"
                      onClick={stopSpeaking}
                    >
                      <Square className="size-3.5" />
                      Stop
                    </Button>
                  </>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5 text-[#68756F]">
                  Speed
                  <select
                    aria-label="Voice speech rate"
                    value={speechRate}
                    onChange={(e) => setSpeechRate(Number(e.target.value))}
                    className="rounded border border-[#D3DCD6] bg-white px-1.5 py-0.5 text-xs text-[#18231F]"
                  >
                    <option value={0.9}>0.9x</option>
                    <option value={1}>1.0x</option>
                    <option value={1.15}>1.15x</option>
                    <option value={1.3}>1.3x</option>
                  </select>
                </label>
                <label className="flex items-center gap-1.5 text-[#68756F]">
                  Vol
                  <input
                    aria-label="Voice volume"
                    type="range"
                    min={0}
                    max={1}
                    step={0.1}
                    value={speechVolume}
                    onChange={(e) => setSpeechVolume(Number(e.target.value))}
                    className="w-16 accent-[#087F5B]"
                  />
                </label>
                {voices.length > 0 ? (
                  <select
                    aria-label="Select speech voice"
                    value={selectedVoiceURI}
                    onChange={(e) => setSelectedVoiceURI(e.target.value)}
                    className="max-w-36 truncate rounded border border-[#D3DCD6] bg-white px-1.5 py-0.5 text-xs text-[#18231F]"
                  >
                    {voices.slice(0, 12).map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Conversation History */}
          {history.length > 0 ? (
            <div className="max-h-56 space-y-2.5 overflow-y-auto border-t border-[#E1E7E3] pt-3">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#E1E7E3] bg-white p-3.5 text-sm shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-[#173D32]">{item.question}</p>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-medium text-[#68756F]">
                        Seq #{item.seq} · {item.timestamp}
                      </span>
                      {hasSpeechSynthesis ? (
                        <button
                          type="button"
                          onClick={() => speakText(item.answer)}
                          className="rounded p-1 text-[#087F5B] hover:bg-[#E8F3EE]"
                          aria-label="Replay spoken answer"
                        >
                          <Volume2 className="size-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-[#18231F]">{item.answer}</p>
                  {item.navigatedTo ? (
                    <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B]">
                      <Compass className="size-3.5" /> Routed to {item.navigatedTo}
                    </p>
                  ) : null}
                  {item.facts.length > 0 && !item.navigatedTo ? (
                    <p className="mt-1.5 text-[11px] text-[#68756F]">
                      Verified: {item.facts.join(" · ")}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
