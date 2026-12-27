import { describe, expect, it } from "vitest";
import { handleApiRequest } from "@/server/api-handler";

describe("KRIKBUZZ Auth & Demo API Integration", () => {
  it("normalizes duplicate /api/api prefixes defensively", async () => {
    const res = await handleApiRequest(
      new Request("http://localhost:3000/api/api/health/services"),
    );
    expect(res.status).toBe(200);
  });

  it("reports Supabase auth as configured from server environment", async () => {
    const res = await handleApiRequest(new Request("http://localhost:3000/api/health/services"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      services: { supabase_auth: { configured: boolean; status: string } };
    };
    expect(body.services.supabase_auth.configured).toBe(true);
    expect(body.services.supabase_auth.status).toBe("configured");
  });

  it("fails closed on unauthenticated /api/v1/auth/session, /me, /users/me, and /admin/*", async () => {
    const sessionRes = await handleApiRequest(
      new Request("http://localhost:3000/api/v1/auth/session"),
    );
    expect(sessionRes.status).toBe(401);

    const meRes = await handleApiRequest(new Request("http://localhost:3000/api/v1/auth/me"));
    expect(meRes.status).toBe(401);

    const dashRes = await handleApiRequest(
      new Request("http://localhost:3000/api/v1/users/me/dashboard"),
    );
    expect(dashRes.status).toBe(401);

    const adminRes = await handleApiRequest(
      new Request("http://localhost:3000/api/v1/admin/users"),
    );
    expect(adminRes.status).toBe(401);
  });

  it("blocks non-admin JWT from /api/v1/admin/* with 403", async () => {
    const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
    const payload = Buffer.from(
      JSON.stringify({ sub: "user-1", role: "authenticated", app_metadata: { roles: ["USER"] } }),
    ).toString("base64url");
    const fakeUserJwt = `${header}.${payload}.sig`;

    const res = await handleApiRequest(
      new Request("http://localhost:3000/api/v1/admin/users", {
        headers: { Authorization: `Bearer ${fakeUserJwt}` },
      }),
    );
    expect(res.status).toBe(403);
  });

  it("enforces CSRF Origin/X-Requested-With check on cookie logout", async () => {
    const blocked = await handleApiRequest(
      new Request("http://localhost:3000/api/v1/auth/logout", {
        method: "POST",
        headers: { Cookie: "krikbuzz_sb_session=abc" },
      }),
    );
    expect(blocked.status).toBe(403);

    const allowed = await handleApiRequest(
      new Request("http://localhost:3000/api/v1/auth/logout", {
        method: "POST",
        headers: {
          Cookie: "krikbuzz_sb_session=abc",
          "X-Requested-With": "XMLHttpRequest",
        },
      }),
    );
    expect(allowed.status).toBe(200);
  });

  it("creates isolated Demo Fan sessions that never mix state", async () => {
    const res1 = await handleApiRequest(
      new Request("http://localhost:3000/api/demo/session", { method: "POST", body: "{}" }),
    );
    const res2 = await handleApiRequest(
      new Request("http://localhost:3000/api/demo/session", { method: "POST", body: "{}" }),
    );
    const d1 = (await res1.json()) as { sessionId: string; xpPoints: number };
    const d2 = (await res2.json()) as { sessionId: string; xpPoints: number };
    expect(d1.sessionId).not.toBe(d2.sessionId);

    const act1 = await handleApiRequest(
      new Request(`http://localhost:3000/api/demo/session/${d1.sessionId}/action`, {
        method: "POST",
        body: JSON.stringify({
          action_type: "prediction",
          title: "Locked Over 10",
          detail: "Bucket 6-10",
          xp_delta: 25,
        }),
      }),
    );
    const updated1 = (await act1.json()) as { xpPoints: number };
    const check2 = await handleApiRequest(
      new Request(`http://localhost:3000/api/demo/session/${d2.sessionId}`),
    );
    const current2 = (await check2.json()) as { xpPoints: number };

    expect(updated1.xpPoints).toBe(d1.xpPoints + 25);
    expect(current2.xpPoints).toBe(d2.xpPoints);
  });
});
