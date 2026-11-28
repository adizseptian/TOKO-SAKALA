import { neon } from "@neondatabase/serverless";
import { z } from "zod";

interface AssetBinding { fetch(request: Request): Promise<Response>; }
export interface Env {
  NEON_DATABASE_URL?: string;
  TOKO_OWNER_API_KEY?: string;
  ASSETS: AssetBinding;
}

const STORE_KEY = "toko-sakala-main";
const EventInputSchema = z.object({
  id: z.string().min(1).max(128).optional(),
  kind: z.enum([
    "opening_stock", "purchase", "stock_check", "loss", "expense",
    "other_income", "deposit", "cash_adjustment", "price_change",
    "no_sales_statement", "discount", "non_cash_sale", "correction"
  ]),
  occurredAt: z.string().datetime({ offset: true }),
  occurredPrecision: z.enum(["INSTANT", "DATE_ONLY", "KNOWN_INTERVAL"]).default("INSTANT"),
  idempotencyKey: z.string().min(8).max(128),
  payload: z.record(z.string(), z.unknown()),
  supersedesEventId: z.string().max(128).nullable().optional()
});

function json(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "x-frame-options": "DENY"
  }});
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

function isOwner(request: Request, env: Env): boolean {
  const supplied = request.headers.get("authorization") || "";
  if (!env.TOKO_OWNER_API_KEY || !supplied.startsWith("Bearer ")) return false;
  const expected = "Bearer " + env.TOKO_OWNER_API_KEY;
  if (supplied.length !== expected.length) return false;
  let mismatch = 0;
  for (let i = 0; i < supplied.length; i++) mismatch |= supplied.charCodeAt(i) ^ expected.charCodeAt(i);
  return mismatch === 0;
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
        const rows = await sql`
          SELECT
            to_regclass('toko_sakala.events') IS NOT NULL AS schema_ready,
            EXISTS (SELECT 1 FROM toko_sakala.stores WHERE store_key = ${STORE_KEY}) AS store_ready
        `;
        const ready = Boolean(rows[0]?.schema_ready && rows[0]?.store_ready);
        return json({ ok: ready, service: "toko-sakala-api", dependencies: { neon: "connected", schema: ready ? "ready" : "missing" } }, ready ? 200 : 503);
      } catch {
        return json({ ok: false, error: "DATABASE_UNAVAILABLE" }, 503);
      }
    }

    if (url.pathname === "/api/v1/events") {
      if (request.method !== "GET" && request.method !== "POST") return json({ ok: false, error: "METHOD_NOT_ALLOWED" }, 405);
      if (!isOwner(request, env)) return json({ ok: false, error: "OWNER_ACCESS_REQUIRED" }, 401);
      if (request.headers.get("origin") && request.headers.get("origin") !== url.origin) return json({ ok: false, error: "ORIGIN_NOT_ALLOWED" }, 403);
      if (!env.NEON_DATABASE_URL) return json({ ok: false, error: "DATABASE_NOT_CONFIGURED" }, 503);

      try {
        const sql = neon(env.NEON_DATABASE_URL);
        if (request.method === "GET") {
          const afterSeq = Math.max(0, Number(url.searchParams.get("afterSeq") || 0));
          const limit = Math.min(500, Math.max(1, Number(url.searchParams.get("limit") || 100)));
          if (!Number.isSafeInteger(afterSeq) || !Number.isSafeInteger(limit)) return json({ ok: false, error: "INVALID_PAGINATION" }, 400);
          const rows = await sql`
            SELECT e.id, e.seq, e.kind, e.occurred_at, e.occurred_precision,
                   e.recorded_at, e.payload, e.supersedes_event_id
            FROM toko_sakala.events e
            JOIN toko_sakala.stores s ON s.id = e.store_id
            WHERE s.store_key = ${STORE_KEY} AND e.seq > ${afterSeq}
            ORDER BY e.seq ASC LIMIT ${limit}
          `;
          return json({ ok: true, events: rows, nextAfterSeq: rows.length ? Number(rows[rows.length - 1].seq) : afterSeq });
        }

        const raw = await request.text();
        if (raw.length > 128_000) return json({ ok: false, error: "PAYLOAD_TOO_LARGE" }, 413);
        let parsed: unknown;
        try { parsed = JSON.parse(raw); } catch { return json({ ok: false, error: "INVALID_JSON" }, 400); }
        const checked = EventInputSchema.safeParse(parsed);
        if (!checked.success) return json({ ok: false, error: "VALIDATION_FAILED", details: checked.error.flatten() }, 422);
        const input = checked.data;
        const payloadJson = JSON.stringify(input.payload);
        const payloadHash = await sha256(JSON.stringify({
          kind: input.kind,
          occurredAt: input.occurredAt,
          occurredPrecision: input.occurredPrecision,
          payload: input.payload,
          supersedesEventId: input.supersedesEventId ?? null
        }));

        const duplicate = await sql`
          SELECT e.id, e.seq, e.kind, e.occurred_at, e.occurred_precision,
                 e.recorded_at, e.payload, e.supersedes_event_id
          FROM toko_sakala.command_receipts r
          JOIN toko_sakala.stores s ON s.id = r.store_id
          JOIN toko_sakala.events e ON e.store_id = r.store_id AND e.idempotency_key = r.idempotency_key
          WHERE s.store_key = ${STORE_KEY} AND r.idempotency_key = ${input.idempotencyKey}
          LIMIT 1
        `;
        if (duplicate.length) return json({ ok: true, duplicate: true, event: duplicate[0] });

        const eventId = input.id || crypto.randomUUID();
        const rows = await sql`
          WITH receipt AS (
            INSERT INTO toko_sakala.command_receipts (store_id, idempotency_key, command_type, payload_sha256, status)
            SELECT id, ${input.idempotencyKey}, ${input.kind}, ${payloadHash}, 'RECEIVED'
            FROM toko_sakala.stores WHERE store_key = ${STORE_KEY}
            ON CONFLICT (store_id, idempotency_key) DO NOTHING
            RETURNING store_id, idempotency_key
          ),
          next_seq AS (
            UPDATE toko_sakala.stores
            SET last_seq = last_seq + 1
            WHERE id = (SELECT store_id FROM receipt)
            RETURNING id, last_seq
          ),
          inserted AS (
            INSERT INTO toko_sakala.events
              (id, store_id, seq, kind, occurred_at, occurred_precision, idempotency_key, payload, supersedes_event_id)
            SELECT ${eventId}, n.id, n.last_seq, ${input.kind}, ${input.occurredAt}::timestamptz,
                   ${input.occurredPrecision}, ${input.idempotencyKey}, ${payloadJson}::jsonb, ${input.supersedesEventId ?? null}
            FROM next_seq n
            RETURNING id, store_id, seq, kind, occurred_at, occurred_precision, recorded_at, payload, supersedes_event_id, idempotency_key
          ),
          completed AS (
            UPDATE toko_sakala.command_receipts r
            SET status = 'COMMITTED',
                result = jsonb_build_object('eventId', i.id, 'seq', i.seq),
                completed_at = now()
            FROM inserted i
            WHERE r.store_id = i.store_id AND r.idempotency_key = i.idempotency_key
            RETURNING r.result
          ),
          audited AS (
            INSERT INTO toko_sakala.audit_log (store_id, action, entity_type, entity_id, details)
            SELECT store_id, 'EVENT_CREATED', 'event', id, jsonb_build_object('seq', seq, 'kind', kind)
            FROM inserted
            RETURNING id
          )
          SELECT i.id, i.seq, i.kind, i.occurred_at, i.occurred_precision,
                 i.recorded_at, i.payload, i.supersedes_event_id, c.result
          FROM inserted i CROSS JOIN completed c
        `;
        if (!rows.length) return json({ ok: false, error: "IDEMPOTENCY_CONFLICT_OR_STORE_MISSING" }, 409);
        return json({ ok: true, event: rows[0] }, 201);
      } catch {
        return json({ ok: false, error: "DATABASE_OPERATION_FAILED" }, 503);
      }
    }

    if (url.pathname.startsWith("/api/")) return json({ ok: false, error: "NOT_FOUND" }, 404);
    return env.ASSETS.fetch(request);
  }
};
