import { createFileRoute } from "@tanstack/react-router";
import { Search, ShieldCheck, UserX } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { adminApi, isBackendConfigured } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { User } from "@/types/cricket";

export const Route = createFileRoute("/admin/users")({
  component: AdminUsersPage,
});

function AdminUsersPage() {
  const { isAuthenticated, user, usersList, updateUserStatus } = useKrikbuzz();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | User["status"]>("all");
  const [backendUsers, setBackendUsers] = useState<User[] | null>(null);

  const isProductionAdmin = isBackendConfigured() && isAuthenticated && user.role === "ADMIN";

  useEffect(() => {
    if (!isProductionAdmin) {
      setBackendUsers(null);
      return;
    }
    let cancelled = false;
    adminApi
      .users()
      .then((rows) => {
        if (cancelled || !Array.isArray(rows)) return;
        const mapped: User[] = rows.map((r) => {
          const roles = Array.isArray(r["roles"]) ? r["roles"].map(String) : [];
          const isAdmin = roles.some(
            (role) => role === "ADMIN" || role === "SUPER_ADMIN" || role === "MODERATOR",
          );
          const rawStatus = String(r["status"] ?? "active");
          const status: User["status"] =
            rawStatus === "suspended" ? "suspended" : rawStatus === "warned" ? "warned" : "active";
          return {
            id: String(r["id"] ?? ""),
            email: String(r["email"] ?? ""),
            username: String(r["username"] ?? "user"),
            displayName: String(r["display_name"] ?? r["username"] ?? "User"),
            bio: "",
            avatarInitials: String(r["avatar_initials"] ?? "KB"),
            role: isAdmin ? "ADMIN" : "FAN",
            status,
            level: String(r["level"] ?? "Rookie"),
            predictionPoints: Number(r["points_balance"] ?? 0),
            predictionAccuracy: 0,
            quizzesCompleted: 0,
            favouriteTeams: [],
            favouritePlayers: [],
            verifiedEmail: Boolean(r["verified_email"]),
            joinedAt: String(r["created_at"] ?? "").slice(0, 10) || "—",
          };
        });
        setBackendUsers(mapped);
      })
      .catch(() => {
        if (!cancelled) setBackendUsers(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isProductionAdmin]);

  const effectiveUsers = backendUsers ?? usersList;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return effectiveUsers.filter((u) => {
      const matchQ =
        !q ||
        u.username.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q);
      const matchStatus = statusFilter === "all" || u.status === statusFilter;
      return matchQ && matchStatus;
    });
  }, [effectiveUsers, query, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-72 max-w-full">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search users..."
              className="pl-9"
            />
          </div>
          <select
            aria-label="Filter user status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | User["status"])}
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="warned">Warned</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>
        <DemoBadge
          label={
            backendUsers
              ? `${filtered.length} database accounts`
              : `${filtered.length} demo accounts`
          }
        />
      </div>

      <div className="glass overflow-hidden rounded-3xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border/70 bg-background/50 text-[0.65rem] uppercase tracking-widest text-muted-foreground">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Level / Pts</th>
                <th className="px-4 py-3">Accuracy</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filtered.map((u) => (
                <tr key={u.id} className="hover:bg-secondary/30">
                  <td className="px-4 py-3">
                    <p className="font-semibold">{u.username}</p>
                    <p className="text-xs text-muted-foreground">{u.email}</p>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold uppercase">{u.role}</td>
                  <td className="px-4 py-3 text-xs">
                    {u.level} · <span className="font-mono text-gold">{u.predictionPoints}</span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{u.predictionAccuracy}%</td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-widest",
                        u.status === "active"
                          ? "bg-pitch/15 text-pitch"
                          : u.status === "warned"
                            ? "bg-gold/15 text-gold"
                            : "bg-live/15 text-live",
                      )}
                    >
                      {u.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {u.status === "suspended" ? (
                      <Button
                        variant="glass"
                        size="sm"
                        onClick={() => {
                          updateUserStatus(u.id, "active");
                          toast.success(`Restored ${u.username}`);
                        }}
                      >
                        <ShieldCheck className="size-3.5" /> Restore
                      </Button>
                    ) : (
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                          updateUserStatus(u.id, "suspended");
                          toast.success(`Suspended ${u.username} (demo)`);
                        }}
                      >
                        <UserX className="size-3.5" /> Suspend
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
