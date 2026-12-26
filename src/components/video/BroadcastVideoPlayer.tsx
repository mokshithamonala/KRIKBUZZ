import { motion } from "framer-motion";
import {
  AlertTriangle,
  ExternalLink,
  Loader2,
  Maximize2,
  Play,
  RefreshCw,
  Video,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  hackathonApi,
  isBackendConfigured,
  type HackathonVideoConfig,
  type HackathonVideoFeed,
} from "@/lib/api";
import { cn } from "@/lib/utils";

/**
 * Single Designated Authorized Historical Replay Video.
 * Strictly mapped ONLY to `ecn-2024-finals` / `replay` — NEVER reused for unrelated matches.
 */
const DESIGNATED_REPLAY_ID = "ecn-2024-finals";
const DESIGNATED_REPLAY_TITLE = "ECN Continental Cup T20I 2024 Finals Day";
const ENV_PROVIDER = ((import.meta.env["VITE_VIDEO_PROVIDER"] as string | undefined) ?? "youtube")
  .trim()
  .toLowerCase();
const ENV_STREAM_URL = (
  (import.meta.env["VITE_AUTHORIZED_STREAM_URL"] as string | undefined) ??
  "https://www.youtube.com/embed/Ov7tofbFSi8"
).trim();

function parseYouTubeId(rawUrl: string): string | null {
  const m = rawUrl.match(/(?:embed\/|watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{6,20})/);
  return m?.[1] ?? null;
}

function unavailableConfig(matchId: string): HackathonVideoConfig {
  return {
    match_id: matchId,
    provider: "none",
    video_provider: "none",
    video_url: null,
    embed_url: null,
    watch_url: null,
    video_title: null,
    stream_type: "none",
    playback_status: "unavailable",
    synchronized: false,
    synchronization_status: "not_linked",
    source_attribution: "No authorized video feed is mapped to this match.",
    feeds: [],
  };
}

function buildMatchFallbackConfig(matchId: string): HackathonVideoConfig {
  // Enforce strict single-video rule: only serve the ECN YouTube stream on its designated replay match.
  if (matchId !== DESIGNATED_REPLAY_ID && matchId !== "replay") {
    return unavailableConfig(matchId);
  }
  if (ENV_PROVIDER === "youtube" && ENV_STREAM_URL) {
    const id = parseYouTubeId(ENV_STREAM_URL);
    if (id) {
      const embed = `https://www.youtube.com/embed/${id}`;
      const watch = `https://www.youtube.com/watch?v=${id}`;
      return {
        match_id: DESIGNATED_REPLAY_ID,
        provider: "youtube",
        video_provider: "youtube",
        video_url: embed,
        video_title: DESIGNATED_REPLAY_TITLE,
        stream_type: "youtube",
        playback_status: "available",
        embed_url: embed,
        watch_url: watch,
        synchronized: false,
        synchronization_status: "independent_historical_footage",
        source_attribution: "Authorized external YouTube broadcast (independent of Demo scoring)",
        feeds: [
          {
            id: "main",
            label: DESIGNATED_REPLAY_TITLE,
            stream_type: "youtube",
            url: embed,
            watch_url: watch,
          },
        ],
      };
    }
  }
  if ((ENV_PROVIDER === "hls" || ENV_PROVIDER === "custom") && ENV_STREAM_URL.startsWith("http")) {
    return {
      match_id: DESIGNATED_REPLAY_ID,
      provider: ENV_PROVIDER,
      video_provider: ENV_PROVIDER,
      video_url: ENV_STREAM_URL,
      video_title: DESIGNATED_REPLAY_TITLE,
      stream_type: "hls",
      playback_status: "available",
      embed_url: ENV_STREAM_URL,
      watch_url: ENV_STREAM_URL,
      synchronized: false,
      synchronization_status: "independent_historical_footage",
      source_attribution: "Authorized HLS stream",
      feeds: [
        {
          id: "main",
          label: "Authorized HLS Feed",
          stream_type: "hls",
          url: ENV_STREAM_URL,
          watch_url: ENV_STREAM_URL,
        },
      ],
    };
  }
  return unavailableConfig(matchId);
}

export interface BroadcastVideoPlayerProps {
  matchId?: string;
  title: string;
  posterUrl?: string;
  matchStatus?: string;
  className?: string;
}

export function BroadcastVideoPlayer({
  matchId = "demo",
  title,
  posterUrl = "/assets/stadium-night.jpg",
  matchStatus = "HISTORICAL REPLAY",
  className,
}: BroadcastVideoPlayerProps) {
  const [config, setConfig] = useState<HackathonVideoConfig>(() => buildMatchFallbackConfig(matchId));
  const [activeFeedId, setActiveFeedId] = useState<string>("main");
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [embedError, setEmbedError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [configSource, setConfigSource] = useState<"backend" | "env">("env");
  const [isPlaying, setIsPlaying] = useState(true);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    setConfig(buildMatchFallbackConfig(matchId));
    setEmbedError(null);
    setIframeLoaded(false);
    setConfigSource("env");

    let cancelled = false;
    if (!isBackendConfigured()) {
      return;
    }
    hackathonApi
      .videoConfig(matchId)
      .then((res) => {
        if (cancelled) return;
        setConfig(res);
        setActiveFeedId(res.feeds[0]?.id ?? "main");
        setConfigSource("backend");
        setEmbedError(null);
      })
      .catch(() => {
        // Keep match-scoped fallback strictly for designated replay match when backend is unreachable
      });
    return () => {
      cancelled = true;
    };
  }, [matchId]);

  const activeFeed: HackathonVideoFeed | undefined = useMemo(() => {
    return config.feeds.find((f) => f.id === activeFeedId) ?? config.feeds[0];
  }, [activeFeedId, config.feeds]);

  const ytEmbedSrc = useMemo(() => {
    if (!activeFeed || activeFeed.stream_type !== "youtube" || !activeFeed.url) return null;
    const id = parseYouTubeId(activeFeed.url);
    if (!id) return null;
    const origin =
      typeof window !== "undefined" && window.location.origin.startsWith("http")
        ? `&origin=${encodeURIComponent(window.location.origin)}`
        : "";
    return `https://www.youtube.com/embed/${id}?rel=0&modestbranding=1&playsinline=1&enablejsapi=1${origin}`;
  }, [activeFeed]);

  const watchFallbackUrl =
    activeFeed?.watch_url ?? config.watch_url ?? (activeFeed?.url || undefined);

  useEffect(() => {
    if (activeFeed?.stream_type !== "youtube" || typeof window === "undefined") return;
    function onMessage(ev: MessageEvent) {
      if (typeof ev.origin !== "string" || !ev.origin.includes("youtube.com")) return;
      try {
        const data = typeof ev.data === "string" ? JSON.parse(ev.data) : ev.data;
        if (data?.event === "onError") {
          const code = Number(data.info);
          if (code === 101 || code === 150) {
            setEmbedError("The broadcaster restricted embedded playback for this video.");
          } else if (code === 100) {
            setEmbedError("This video is unavailable or has been removed.");
          } else {
            setEmbedError("Video player reported a playback configuration error.");
          }
        }
        if (data?.event === "onReady") {
          setIframeLoaded(true);
        }
      } catch {
        // Ignore unrelated postMessage frames
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [activeFeed?.stream_type]);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || activeFeed?.stream_type !== "hls" || !activeFeed.url) return;
    const streamUrl = activeFeed.url;
    let destroyHls: (() => void) | undefined;
    let cancelled = false;

    setEmbedError(null);
    setIframeLoaded(false);

    if (videoEl.canPlayType("application/vnd.apple.mpegurl")) {
      videoEl.src = streamUrl;
      setIframeLoaded(true);
      return;
    }

    import("hls.js")
      .then(({ default: Hls }) => {
        if (cancelled || !videoEl) return;
        if (!Hls.isSupported()) {
          setEmbedError("HLS playback is not supported in this browser.");
          return;
        }
        const hls = new Hls({ enableWorker: true, lowLatencyMode: true });
        hls.loadSource(streamUrl);
        hls.attachMedia(videoEl);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          setIframeLoaded(true);
        });
        hls.on(Hls.Events.ERROR, (_ev, data) => {
          if (data.fatal) {
            setEmbedError("Unable to load the authorized HLS stream.");
          }
        });
        destroyHls = () => hls.destroy();
      })
      .catch(() => {
        if (!cancelled) setEmbedError("HLS player library failed to initialize.");
      });

    return () => {
      cancelled = true;
      destroyHls?.();
    };
  }, [activeFeed?.stream_type, activeFeed?.url, reloadNonce]);

  function handleFullscreen() {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      void el.requestFullscreen().catch(() => {});
    }
  }

  function handleRetry() {
    setEmbedError(null);
    setIframeLoaded(false);
    setReloadNonce((n) => n + 1);
  }

  function toggleHlsMute() {
    const el = videoRef.current;
    if (el) {
      el.muted = !el.muted;
      setMuted(el.muted);
    }
  }

  return (
    <div className={cn("space-y-3", className)}>
      <div
        ref={containerRef}
        className="relative aspect-video w-full overflow-hidden rounded-2xl border border-border/80 bg-black shadow-2xl"
      >
        {!iframeLoaded && !embedError && activeFeed && activeFeed.stream_type !== "none" ? (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/75">
            <img
              src={posterUrl}
              alt=""
              className="absolute inset-0 size-full object-cover opacity-30"
            />
            <div className="relative z-10 flex flex-col items-center gap-2 text-center">
              <Loader2 className="size-7 animate-spin text-primary" />
              <p className="text-xs font-medium text-foreground/85">Loading broadcast player...</p>
            </div>
          </div>
        ) : null}

        {embedError || !activeFeed || activeFeed.stream_type === "none" ? (
          <div className="relative flex size-full flex-col items-center justify-center p-6 text-center">
            <img
              src={posterUrl}
              alt={title}
              className="absolute inset-0 size-full object-cover opacity-20"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-background via-background/80 to-background/65" />
            <div className="relative z-10 flex max-w-md flex-col items-center gap-3">
              <span className="inline-flex size-12 items-center justify-center rounded-full border border-border/70 bg-secondary/80 text-gold">
                {embedError ? <AlertTriangle className="size-5" /> : <Video className="size-5" />}
              </span>
              <h3 className="font-sans text-xl font-bold tracking-tight sm:text-2xl">
                {embedError ? "Embedded Playback Restricted" : "Video Unavailable for This Match"}
              </h3>
              <p className="text-sm text-muted-foreground">
                {embedError ??
                  config.source_attribution ??
                  "No authorized broadcast stream is mapped to this match."}
              </p>
              <div className="mt-1 flex flex-wrap justify-center gap-2.5">
                {watchFallbackUrl ? (
                  <Button asChild size="sm">
                    <a href={watchFallbackUrl} target="_blank" rel="noreferrer noopener">
                      <ExternalLink className="size-4" />
                      Watch on YouTube
                    </a>
                  </Button>
                ) : null}
                {activeFeed && activeFeed.stream_type !== "none" ? (
                  <Button variant="glass" size="sm" onClick={handleRetry}>
                    <RefreshCw className="size-3.5" />
                    Retry
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        ) : activeFeed.stream_type === "youtube" && ytEmbedSrc ? (
          <iframe
            key={`${activeFeed.id}-${reloadNonce}`}
            ref={iframeRef}
            src={ytEmbedSrc}
            title={title}
            className="size-full border-0"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
            allowFullScreen
            onLoad={() => setIframeLoaded(true)}
            onError={() => setEmbedError("Unable to load the embedded YouTube player.")}
          />
        ) : activeFeed.stream_type === "hls" ? (
          <>
            <video
              key={`${activeFeed.id}-${reloadNonce}`}
              ref={videoRef}
              className="size-full bg-black object-contain"
              controls
              playsInline
              poster={posterUrl}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
            />
            <div className="pointer-events-none absolute right-3 top-3 flex items-center gap-2">
              <button
                type="button"
                onClick={toggleHlsMute}
                aria-label={muted ? "Unmute video" : "Mute video"}
                className="pointer-events-auto inline-flex size-8 items-center justify-center rounded-lg bg-black/70 text-white hover:bg-black/90"
              >
                {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
              </button>
              <button
                type="button"
                onClick={handleFullscreen}
                aria-label="Toggle fullscreen"
                className="pointer-events-auto inline-flex size-8 items-center justify-center rounded-lg bg-black/70 text-white hover:bg-black/90"
              >
                <Maximize2 className="size-4" />
              </button>
            </div>
          </>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 px-0.5 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground/90">
            <Play className={cn("size-3", isPlaying ? "text-primary" : "text-muted-foreground")} />
            {activeFeed?.label ?? "Video Stream"}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {config.stream_type === "youtube"
              ? "External YouTube stream"
              : config.stream_type === "hls"
                ? "Authorized HLS stream"
                : "No feed mapped"}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {config.synchronized
              ? "Synced to ball timeline"
              : "Independent historical footage"}
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-muted-foreground/80">
            {configSource === "backend" ? "Backend config" : "App config"} ({matchStatus})
          </span>
        </div>

        <div className="flex items-center gap-3">
          {watchFallbackUrl && config.stream_type === "youtube" ? (
            <a
              href={watchFallbackUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              Watch on YouTube
              <ExternalLink className="size-3" />
            </a>
          ) : null}
          <button
            type="button"
            onClick={handleFullscreen}
            className="inline-flex items-center gap-1 font-medium text-foreground/80 hover:text-foreground"
          >
            <Maximize2 className="size-3" />
            Fullscreen
          </button>
        </div>
      </div>

      {config.feeds.length > 1 ? (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {config.feeds.map((feed) => {
            const active = feed.id === activeFeed?.id;
            return (
              <motion.button
                key={feed.id}
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => {
                  setActiveFeedId(feed.id);
                  setEmbedError(null);
                  setIframeLoaded(false);
                }}
                className={cn(
                  "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "border-primary bg-primary/15 text-foreground"
                    : "border-border bg-surface/80 text-muted-foreground hover:text-foreground",
                )}
              >
                {feed.label}
              </motion.button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
