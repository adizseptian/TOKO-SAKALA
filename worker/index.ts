import { neon } from "@neondatabase/serverless";
interface AssetBinding { fetch(request: Request): Promise<Response>; }
export interface Env { NEON_DATABASE_URL?: string; ASSETS: AssetBinding; }
function json(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: {
    "content-type": "application/json; charset=utf-8", "cache-control": "no-store",
    "x-content-type-options": "nosniff", "referrer-policy": "no-referrer"
  }});
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/health") {
      if (request.method !== "GET") return json({ ok: false, error: "METHOD_NOT_ALLOWED" }, 405);
      return json({ ok: true, service: "toko-sakala-api", runtime: "cloudflare-workers" });
    }
    if (url.pathname === "/api/ready") {
      if (request.method !== "GET") return json({ ok: false, error: "METHOD_NOT_ALLOWED" }, 405);
      if (!env.NEON_DATABASE_URL) return json({ ok: false, error: "DATABASE_NOT_CONFIGURED" }, 503);
      try {
        const sql = neon(env.NEON_DATABASE_URL);
        await sql`select 1 as ready`;
        return json({ ok: true, service: "toko-sakala-api", dependencies: { neon: "connected" } });
      } catch {
        return json({ ok: false, error: "DATABASE_UNAVAILABLE" }, 503);
      }
    }
    if (url.pathname.startsWith("/api/")) return json({ ok: false, error: "NOT_FOUND" }, 404);
    return env.ASSETS.fetch(request);
  }
};
