import { Pause, Play, Radio, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { getMatchResultText } from "@/data/demo-match-sequence";
import { formatOvers } from "@/lib/cricket-engine";
import { cn } from "@/lib/utils";
import type { DeliveryEvent, EngineMatchState } from "@/types/cricket";

interface VoiceCommentaryBarProps {
  matchState: EngineMatchState;
  innings1State: EngineMatchState | null;
}

/**
 * Automatic Voice Commentary controller for Match Centre.
 * Disabled by default; deduplicates deliveries by authoritative sequence,
 * summarizes backlog if events arrive faster than speech finishes,
 * and never blocks WebSocket updates or UI animations.
 */
export function VoiceCommentaryBar({ matchState, innings1State }: VoiceCommentaryBarProps) {
  const hasSpeechSynthesis = typeof window !== "undefined" && "speechSynthesis" in window;

  const [enabled, setEnabled] = useState(false);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [rate, setRate] = useState(1.05);
  const [volume, setVolume] = useState(0.9);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState("");
  const [lastSpokenLabel, setLastSpokenLabel] = useState<string>("Off · Enable for live audio");

  const lastSeqSpokenRef = useRef<number>(matchState.sequence);
  const lastStatusSpokenRef = useRef<string>(matchState.status);
  const queueRef = useRef<string[]>([]);
  const speakingRef = useRef(false);

  const speechSupported = useMemo(() => hasSpeechSynthesis, [hasSpeechSynthesis]);

  useEffect(() => {
    if (!speechSupported) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      setVoices(list);
      if (!selectedVoiceURI && list.length > 0) {
        const eng = list.find((v) => v.lang.startsWith("en")) ?? list[0]!;
        setSelectedVoiceURI(eng.voiceURI);
      }
    };
    loadVoices();
    window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", loadVoices);
    };
  }, [selectedVoiceURI, speechSupported]);

  const flushQueue = useCallback(() => {
    if (!speechSupported || !enabled || muted || paused) return;
    if (speakingRef.current || queueRef.current.length === 0) return;

    // Summarize backlog if events arrive faster than speech can read
    let nextText = queueRef.current.shift()!;
    if (queueRef.current.length >= 2) {
      const latest = queueRef.current[queueRef.current.length - 1]!;
      queueRef.current = [];
      nextText = `Score update: ${matchState.battingTeam} ${matchState.totalRuns} for ${matchState.wickets} after ${formatOvers(matchState.legalBalls)} overs. ${latest}`;
    }

    speakingRef.current = true;
    const utter = new SpeechSynthesisUtterance(nextText);
    utter.rate = rate;
    utter.volume = volume;
    const voice = voices.find((v) => v.voiceURI === selectedVoiceURI);
    if (voice) utter.voice = voice;

    utter.onend = () => {
      speakingRef.current = false;
      flushQueue();
    };
    utter.onerror = () => {
      speakingRef.current = false;
      flushQueue();
    };
    setLastSpokenLabel(nextText.slice(0, 84) + (nextText.length > 84 ? "..." : ""));
    window.speechSynthesis.speak(utter);
  }, [
    enabled,
    matchState.battingTeam,
    matchState.legalBalls,
    matchState.totalRuns,
    matchState.wickets,
    muted,
    paused,
    rate,
    selectedVoiceURI,
    speechSupported,
    voices,
    volume,
  ]);

  const formatDeliveryAnnouncement = useCallback(
    (ev: DeliveryEvent): string => {
      const parts: string[] = [];
      if (ev.isWicket) {
        parts.push(
          `Wicket! ${ev.batter} is out ${ev.dismissalType ?? "out"} off ${ev.bowler} at ${ev.overLabel}.`,
        );
      } else if (ev.runsOffBat === 6) {
        parts.push(`Six! ${ev.batter} launches ${ev.bowler} over the rope! ${ev.commentary}`);
      } else if (ev.runsOffBat === 4) {
        parts.push(`Four runs! ${ev.batter} finds the fence off ${ev.bowler}.`);
      } else {
        parts.push(`${ev.overLabel}: ${ev.commentary}`);
      }

      // Over completion announcement
      if (ev.isLegal && matchState.legalBalls > 0 && matchState.legalBalls % 6 === 0) {
        const completedOver = Math.floor(matchState.legalBalls / 6);
        parts.push(
          `End of over ${completedOver}. ${matchState.battingTeam} are ${matchState.totalRuns} for ${matchState.wickets}.`,
        );
      }

      // Batter milestone (50 / 100)
      const batterStat = matchState.batters[ev.batter];
      if (batterStat) {
        const prevRuns = batterStat.runs - ev.runsOffBat;
        if (prevRuns < 50 && batterStat.runs >= 50) {
          parts.push(`Milestone alert: ${ev.batter} reaches a half-century!`);
        } else if (prevRuns < 100 && batterStat.runs >= 100) {
          parts.push(`Century! ${ev.batter} brings up a hundred!`);
        }
      }
      return parts.join(" ");
    },
    [
      matchState.batters,
      matchState.battingTeam,
      matchState.legalBalls,
      matchState.totalRuns,
      matchState.wickets,
    ],
  );

  // Watch authoritative sequence and status changes
  useEffect(() => {
    if (!enabled) {
      lastSeqSpokenRef.current = matchState.sequence;
      lastStatusSpokenRef.current = matchState.status;
      return;
    }

    if (matchState.status !== lastStatusSpokenRef.current) {
      lastStatusSpokenRef.current = matchState.status;
      if (matchState.status === "INNINGS_BREAK") {
        queueRef.current.push(
          `Innings break. ${matchState.battingTeam} finished on ${matchState.totalRuns} for ${matchState.wickets}. Target is ${matchState.totalRuns + 1}.`,
        );
      } else if (matchState.status === "COMPLETED") {
        const res = getMatchResultText(innings1State, matchState);
        if (res) queueRef.current.push(`Match complete! ${res}`);
      }
    }

    if (matchState.sequence > lastSeqSpokenRef.current) {
      const unseen = matchState.events
        .filter((e) => e.sequence > lastSeqSpokenRef.current)
        .sort((a, b) => a.sequence - b.sequence);
      lastSeqSpokenRef.current = matchState.sequence;

      for (const ev of unseen) {
        queueRef.current.push(formatDeliveryAnnouncement(ev));
      }
      flushQueue();
    }
  }, [enabled, flushQueue, formatDeliveryAnnouncement, innings1State, matchState]);

  // Cancel speech cleanly when disabled or unmounted
  useEffect(() => {
    return () => {
      if (speechSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [speechSupported]);

  const toggleEnabled = () => {
    if (!speechSupported) return;
    if (enabled) {
      window.speechSynthesis.cancel();
      queueRef.current = [];
      speakingRef.current = false;
      setEnabled(false);
      setPaused(false);
      setLastSpokenLabel("Off · Enable for live audio");
    } else {
      lastSeqSpokenRef.current = matchState.sequence;
      lastStatusSpokenRef.current = matchState.status;
      setEnabled(true);
      setPaused(false);
      setLastSpokenLabel(
        `Live commentary active · ${matchState.battingTeam} ${matchState.totalRuns}/${matchState.wickets}`,
      );
    }
  };

  if (!speechSupported) {
    return (
      <div className="rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] px-4 py-2 text-xs text-[#68756F]">
        Automatic Voice Commentary is unavailable in this browser.
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E1E7E3] bg-white px-4 py-2.5 shadow-2xs">
      <div className="flex min-w-0 items-center gap-2.5">
        <Button
          type="button"
          size="sm"
          onClick={toggleEnabled}
          className={cn(
            "h-8 shrink-0 gap-1.5 text-xs font-bold",
            enabled
              ? "bg-[#087F5B] text-white hover:bg-[#06684A]"
              : "border border-[#D3DCD6] bg-[#F4F7F5] text-[#18231F] hover:bg-[#E8F3EE]",
          )}
        >
          <Radio className={cn("size-3.5", enabled && "animate-pulse")} />
          {enabled ? "Voice Commentary: On" : "Auto Voice Commentary"}
        </Button>

        <p className="truncate text-xs text-[#68756F]">{lastSpokenLabel}</p>
      </div>

      {enabled ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 px-2"
            onClick={() => {
              const nextMuted = !muted;
              setMuted(nextMuted);
              if (nextMuted) window.speechSynthesis.cancel();
            }}
          >
            {muted ? (
              <VolumeX className="size-3.5 text-[#C83C49]" />
            ) : (
              <Volume2 className="size-3.5 text-[#087F5B]" />
            )}
            {muted ? "Muted" : "Audio"}
          </Button>

          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 px-2"
            onClick={() => {
              const next = !paused;
              setPaused(next);
              if (next) window.speechSynthesis.pause();
              else {
                window.speechSynthesis.resume();
                flushQueue();
              }
            }}
          >
            {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
            {paused ? "Resume" : "Pause"}
          </Button>

          <select
            aria-label="Commentary voice rate"
            value={rate}
            onChange={(e) => setRate(Number(e.target.value))}
            className="rounded border border-[#D3DCD6] bg-[#F4F7F5] px-1.5 py-0.5 text-xs"
          >
            <option value={0.9}>0.9x</option>
            <option value={1.05}>1.05x</option>
            <option value={1.2}>1.2x</option>
          </select>

          <input
            aria-label="Commentary volume"
            type="range"
            min={0}
            max={1}
            step={0.1}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="w-16 accent-[#087F5B]"
          />

          {voices.length > 0 ? (
            <select
              aria-label="Commentary voice"
              value={selectedVoiceURI}
              onChange={(e) => setSelectedVoiceURI(e.target.value)}
              className="max-w-32 truncate rounded border border-[#D3DCD6] bg-[#F4F7F5] px-1.5 py-0.5 text-xs"
            >
              {voices.slice(0, 10).map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name}
                </option>
              ))}
            </select>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
