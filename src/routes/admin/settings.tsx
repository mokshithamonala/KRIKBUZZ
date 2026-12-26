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

import { DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { API_BASE_URL, isBackendConfigured, useBackendHealthQuery } from "@/lib/api";
import { API_CONTRACTS } from "@/services/platform-services";

export const Route = createFileRoute("/admin/settings")({
  component: AdminSettingsPage,
});

const READINESS = [
  {
    name: "FastAPI / REST Backend",
    status: "BACKEND IMPLEMENTED",
    detail: "Located in /backend with 18 v1 routers, SQLAlchemy 2.x, and Pydantic v2.",
  },
  {
    name: "Supabase PostgreSQL",
    status: "CONFIG REQUIRED",
    detail: "Run backend/app/database/migrations/001_initial_schema.sql & 002_rls_policies.sql.",
  },
  {
    name: "Redis Cache & Pub/Sub",
    status: "OPTIONAL",
    detail: "Set REDIS_URL for multi-worker WebSocket fan-out and distributed caching.",
  },
  {
    name: "WebSocket Live Feed",
    status: "BACKEND IMPLEMENTED",
    detail: "WS /api/v1/ws/matches/{match_id} with ?since_seq catch-up and heartbeat.",
  },
  {
    name: "Server-side LLM Provider",
    status: "OPTIONAL",
    detail: "Set LLM_PROVIDER and LLM_API_KEY on the backend (falls back to grounded DB summary).",
  },
  {
    name: "Official Cricket Data Feed",
    status: "EXTERNAL API OPTIONAL",
    detail: "Set CRICKET_API_URL and CRICKET_API_KEY to enable upstream score sync.",
  },
  {
    name: "HLS / WebRTC Video Provider",
    status: "EXTERNAL API OPTIONAL",
    detail: "Configure approved stream URLs via POST /api/v1/multicam/feeds.",
  },
  {
    name: "Supabase Auth & RBAC",
    status: "BACKEND IMPLEMENTED",
    detail: "HS256 JWT verification with roles resolved strictly from PostgreSQL user_roles.",
  },
];

function AdminSettingsPage() {
  const configured = isBackendConfigured();
  const healthQuery = useBackendHealthQuery(configured);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-3xl font-bold uppercase">
            <Settings className="size-6 text-primary-glow" /> Admin Settings & Readiness
          </h2>
          <p className="text-sm text-muted-foreground">
            Live backend health probe and integration status for every FastAPI and external service
            dependency.
          </p>
        </div>
        <DemoBadge label={configured ? `API: ${API_BASE_URL}` : "Demo Mode (VITE_API_URL unset)"} />
      </div>

      <div className="glass rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-semibold">
              <Activity className="size-4 text-primary-glow" /> Live Backend Health Probe
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {configured
                ? `Probing GET ${API_BASE_URL}/health`
                : "Set VITE_API_URL in your root .env to connect this frontend to the FastAPI backend."}
            </p>
          </div>
          {configured ? (
            <Button
              size="sm"
              variant="glass"
              onClick={() => void healthQuery.refetch()}
              disabled={healthQuery.isFetching}
            >
              <RefreshCw className={`size-3.5 ${healthQuery.isFetching ? "animate-spin" : ""}`} />
              Re-check
            </Button>
          ) : null}
        </div>
        {configured && healthQuery.data ? (
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {(
              [
                ["Database", healthQuery.data.database.status],
                ["Supabase Auth", healthQuery.data.supabase_auth.status],
                ["Redis", healthQuery.data.redis.status],
                ["LLM", healthQuery.data.llm_provider.status],
                ["Cricket Feed", healthQuery.data.cricket_provider.status],
              ] as const
            ).map(([label, state]) => (
              <div
                key={label}
                className="rounded-xl border border-border/60 bg-background/40 px-3 py-2 text-xs"
              >
                <p className="text-muted-foreground">{label}</p>
                <p className="mt-0.5 font-mono font-semibold text-foreground">{state}</p>
              </div>
            ))}
          </div>
        ) : configured && healthQuery.isError ? (
          <p className="mt-3 text-xs text-live">
            Unable to reach backend:{" "}
            {healthQuery.error instanceof Error ? healthQuery.error.message : "Network error"}
          </p>
        ) : null}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {READINESS.map((item) => (
          <div key={item.name} className="glass rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-semibold">
                {item.status === "BACKEND IMPLEMENTED" ? (
                  <CheckCircle2 className="size-4 text-pitch" />
                ) : (
                  <CloudOff className="size-4 text-gold" />
                )}
                {item.name}
              </h3>
              <span
                className={
                  item.status === "BACKEND IMPLEMENTED"
                    ? "rounded-full border border-pitch/40 bg-pitch/10 px-2.5 py-0.5 text-[0.6rem] font-semibold uppercase tracking-widest text-pitch"
                    : "rounded-full border border-gold/40 bg-gold/10 px-2.5 py-0.5 text-[0.6rem] font-semibold uppercase tracking-widest text-gold"
                }
              >
                {item.status}
              </span>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{item.detail}</p>
          </div>
        ))}
      </div>

      <div className="glass rounded-3xl p-6">
        <h3 className="mb-3 flex items-center gap-2 font-display text-2xl font-bold uppercase">
          <Database className="size-5 text-pitch" /> Backend-Ready API Contract Registry
        </h3>
        <div className="grid gap-4 md:grid-cols-2">
          {Object.entries(API_CONTRACTS).map(([domain, endpoints]) => (
            <div key={domain} className="rounded-2xl border border-border/60 bg-background/40 p-4">
              <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-primary-glow">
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
                      <span className="capitalize text-muted-foreground">{name}</span>
                      <span className="inline-flex items-center gap-2 font-mono">
                        <span className="rounded bg-primary/20 px-1.5 py-0.5 font-bold text-primary-glow">
                          {method}
                        </span>
                        <span className="text-foreground">{path}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="glass flex items-center gap-3 rounded-2xl p-4 text-xs text-muted-foreground">
        <CheckCircle2 className="size-4 shrink-0 text-pitch" />
        <span>
          Zero API keys, database credentials, or fake production tokens are bundled in this
          frontend repository.
        </span>
      </div>
    </div>
  );
}
