import { createFileRoute } from "@tanstack/react-router";
import {
  Activity,
  CheckCircle2,
  CloudOff,
  Database,
  Lock,
  RefreshCw,
  Settings,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import {
  API_BASE_URL,
  hackathonApi,
  isBackendConfigured,
  type ServicesHealthResponse,
} from "@/lib/api";
import { API_CONTRACTS } from "@/services/platform-services";

export const Route = createFileRoute("/admin/settings")({
  component: AdminSettingsPage,
});

function AdminSettingsPage() {
  const configured = isBackendConfigured();
  const [health, setHealth] = useState<ServicesHealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await hackathonApi.servicesHealth();
      setHealth(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to probe service readiness.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchHealth();
  }, [fetchHealth]);

  const serviceRows = health
    ? [
        {
          name: "Supabase PostgreSQL",
          configured: health.services.database.configured,
          status: health.services.database.status,
          detail:
            "Run backend/app/database/migrations/001_initial_schema.sql & 002_rls_policies.sql.",
        },
        {
          name: "Supabase Auth & RBAC",
          configured: health.services.supabase_auth.configured,
          status: health.services.supabase_auth.status,
          detail: "Set SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_JWT_SECRET on the server.",
        },
        {
          name: "Redis Cache & Pub/Sub",
          configured: health.services.redis.configured,
          status: health.services.redis.status,
          detail: "Set REDIS_URL for multi-worker WebSocket fan-out and distributed caching.",
        },
        {
          name: "Gemini AI / Voice Provider",
          configured: health.services.llm_provider.configured,
          status: `${health.services.llm_provider.status} (${health.services.llm_provider.model ?? "match-state-engine"})`,
          detail:
            "Uses server-side GEMINI_API_KEY / LLM_API_KEY with grounded deterministic fallback.",
        },
        {
          name: "External Cricket Data Feed",
          configured: health.services.cricket_provider.configured,
          status: health.services.cricket_provider.status,
          detail:
            "Set CRICKET_API_URL and CRICKET_API_KEY on the server for live external matches.",
        },
        {
          name: "Authorized Video Feed",
          configured:
            health.services.video_provider.configured ||
            health.services.video_provider.status === "ecn_youtube_replay",
          status: health.services.video_provider.status,
          detail:
            "Authorized ECN YouTube historical replay active; set DEMO_VIDEO_URL for custom HLS.",
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-3xl font-bold uppercase text-[#18231F]">
            <Settings className="size-6 text-[#087F5B]" /> Integration Management &amp; Readiness
          </h2>
          <p className="text-sm text-[#68756F]">
            Live server-side dependency probe across Supabase, Redis, Cricket Data, Gemini Voice AI,
            and Video streams.
          </p>
        </div>
        <DemoBadge
          label={configured ? `External API: ${API_BASE_URL}` : "Same-Origin Node SSR Gateway"}
        />
      </div>

      <div className="ott-panel rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-bold text-[#18231F]">
              <Activity className="size-4 text-[#087F5B]" /> Live Service Readiness Probe
            </h3>
            <p className="mt-1 text-xs text-[#68756F]">
              Probing <code className="font-mono">GET /api/health/services</code> (server checks{" "}
              <code className="font-mono">process.env</code> without exposing secrets).
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="border-[#D3DCD6]"
            onClick={() => void fetchHealth()}
            disabled={loading}
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Re-check
          </Button>
        </div>

        {error ? <p className="mt-3 text-xs font-medium text-[#C83C49]">{error}</p> : null}

        {serviceRows.length > 0 ? (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {serviceRows.map((item) => (
              <div key={item.name} className="rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] p-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="flex items-center gap-2 text-sm font-bold text-[#18231F]">
                    {item.configured ? (
                      <CheckCircle2 className="size-4 text-[#087F5B]" />
                    ) : (
                      <CloudOff className="size-4 text-[#B58918]" />
                    )}
                    {item.name}
                  </h4>
                  <span
                    className={
                      item.configured
                        ? "rounded-full border border-[#087F5B]/30 bg-[#E8F3EE] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#087F5B]"
                        : "rounded-full border border-[#D4A72C]/40 bg-[#D4A72C]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#7A5B0B]"
                    }
                  >
                    {item.status}
                  </span>
                </div>
                <p className="mt-2 text-xs text-[#68756F]">{item.detail}</p>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <div className="ott-panel rounded-2xl p-6">
        <h3 className="mb-3 flex items-center gap-2 font-display text-2xl font-bold uppercase text-[#18231F]">
          <Database className="size-5 text-[#087F5B]" /> Backend API Contract Registry
        </h3>
        <div className="grid gap-4 md:grid-cols-2">
          {Object.entries(API_CONTRACTS).map(([domain, endpoints]) => (
            <div key={domain} className="rounded-xl border border-[#E1E7E3] bg-[#F4F7F5] p-4">
              <p className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#087F5B]">
                <Lock className="size-3" /> {domain}
              </p>
              <div className="space-y-1.5">
                {Object.entries(endpoints).map(([name, route]) => {
                  const [method = "GET", path = route] = route.split(" ");
                  return (
                    <div
                      key={`${domain}-${name}`}
                      className="flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <span className="capitalize text-[#68756F]">{name}</span>
                      <span className="inline-flex items-center gap-2 font-mono">
                        <span className="rounded bg-[#087F5B]/15 px-1.5 py-0.5 font-bold text-[#087F5B]">
                          {method}
                        </span>
                        <span className="text-[#18231F]">{path}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="ott-panel flex items-center gap-3 rounded-2xl p-4 text-xs text-[#68756F]">
        <CheckCircle2 className="size-4 shrink-0 text-[#087F5B]" />
        <span>
          Zero API keys, database credentials, or administrator tokens are ever exposed to the
          browser.
        </span>
      </div>
    </div>
  );
}
