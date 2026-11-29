import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { z } from "zod";
import {
  AppSettingsSchema,
  ClosedPeriodSchema,
  CorrectionRecordSchema,
  DepositRecordSchema,
  ExpenseRecordSchema,
  OtherIncomeRecordSchema,
  OwnerWithdrawalRecordSchema,
  PurchaseRecordSchema,
  SalesRecordSchema,
  StockMovementSchema,
  StorageProductSchema,
} from "../src/storage/types";

interface AssetBinding { fetch(request: Request): Promise<Response>; }
export interface Env {
  NEON_DATABASE_URL?: string;
  TOKO_OWNER_API_KEY?: string;
  APP_ENV?: string;
  PREVIEW_NEON_BRANCH_ID?: string;
  ASSETS: AssetBinding;
}

const STORE_KEY = "toko-sakala-main";

const EventPayloadSchemas = {
  product_upsert: StorageProductSchema.strict(),
  product_removed: z.object({ id: z.string().min(1).max(128) }).strict(),
  record_removed: z.object({
    targetType: z.enum(["product", "stockMovement", "purchase", "sale", "expense", "deposit", "ownerWithdrawal", "otherIncome"]),
    id: z.string().min(1).max(128),
  }).strict(),
  stock_movement: StockMovementSchema.strict(),
  purchase: PurchaseRecordSchema.strict(),
  sale: SalesRecordSchema.strict(),
  expense: ExpenseRecordSchema.strict(),
  deposit: DepositRecordSchema.strict(),
  owner_withdrawal: OwnerWithdrawalRecordSchema.strict(),
  other_income: OtherIncomeRecordSchema.strict(),
  period_closed: ClosedPeriodSchema.strict(),
  // New corrections must always target a server-verified closed period.
  // The general read schema remains backward-compatible with older snapshots.
  correction: CorrectionRecordSchema.extend({ closedPeriodId: z.string().min(1) }).strict(),
  settings_updated: AppSettingsSchema.strict(),
  duplicate_marked: z.object({
    duplicateEventId: z.string().min(1).max(128),
    canonicalEventId: z.string().min(1).max(128).optional(),
  }).strict(),
} as const;

type EventKind = keyof typeof EventPayloadSchemas;
const EventKindSchema = z.enum(Object.keys(EventPayloadSchemas) as [EventKind, ...EventKind[]]);

const EventInputSchema = z.object({
  id: z.string().min(1).max(128),
  kind: EventKindSchema,
  occurredAt: z.string().datetime({ offset: true }).nullable(),
  occurredPrecision: z.enum(["INSTANT", "DATE_ONLY", "KNOWN_INTERVAL", "NOT_APPLICABLE"]),
  idempotencyKey: z.string().min(8).max(128),
  payload: z.record(z.string(), z.unknown()),
  supersedesEventId: z.string().min(1).max(128).nullable().optional()
}).strict().superRefine((event, ctx) => {
  if (event.occurredAt === null && event.occurredPrecision !== "NOT_APPLICABLE") {
    ctx.addIssue({ code: "custom", path: ["occurredPrecision"], message: "Null occurredAt requires NOT_APPLICABLE" });
  }
  if (event.occurredAt !== null && event.occurredPrecision === "NOT_APPLICABLE") {
    ctx.addIssue({ code: "custom", path: ["occurredPrecision"], message: "NOT_APPLICABLE requires null occurredAt" });
  }

  const payloadResult = EventPayloadSchemas[event.kind].safeParse(event.payload);
  if (!payloadResult.success) {
    for (const issue of payloadResult.error.issues) {
      ctx.addIssue({
        code: "custom",
        path: ["payload", ...issue.path],
        message: issue.message,
      });
    }
  }

  const payload = event.payload as Record<string, unknown>;
  const payloadOccurredAt = event.kind === "period_closed"
    ? payload.closedAt
    : "occurredAt" in payload ? payload.occurredAt : undefined;
  if (payloadOccurredAt !== undefined && payloadOccurredAt !== event.occurredAt) {
    ctx.addIssue({
      code: "custom",
      path: ["occurredAt"],
      message: "Event timestamp must match the timestamp in its payload",
    });
  }
  if ((event.kind === "product_upsert" || event.kind === "settings_updated")
      && (event.occurredAt !== null || event.occurredPrecision !== "NOT_APPLICABLE")) {
    ctx.addIssue({
      code: "custom",
      path: ["occurredAt"],
      message: "Product and settings events must use NOT_APPLICABLE time precision",
    });
  }
});
const BatchInputSchema = z.object({
  expectedLastSeq: z.number().int().nonnegative().safe(),
  events: z.array(EventInputSchema).min(1).max(200),
}).strict();
const OwnerSessionInputSchema = z.object({
  apiKey: z.string().min(1).max(512),
}).strict();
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

/** Canonical JSON prevents key-order-only differences from breaking retries. */
function canonicalJson(value: unknown): string {
  // Match JSON transport semantics for optional object fields and array slots.
  if (Array.isArray(value)) return `[${value.map(item => item === undefined ? "null" : canonicalJson(item)).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).filter(key => record[key] !== undefined).sort();
    return `{${keys.map(key => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

const SESSION_COOKIE = "__Host-toko_sakala_session";
const SESSION_TTL_SECONDS = 12 * 60 * 60;
function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function fromBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64 + "=".repeat((4 - base64.length % 4) % 4)), c => c.charCodeAt(0));
}
async function sessionSignature(value: string, secret: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value)));
}
function cookieValue(request: Request, name: string): string | null {
  for (const part of (request.headers.get("cookie") || "").split(";")) {
    const index = part.indexOf("=");
    if (index >= 0 && part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return null;
}
async function createSession(secret: string): Promise<string> {
  const payload = toBase64Url(new TextEncoder().encode(JSON.stringify({ sub: "owner", exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS })));
  return payload + "." + toBase64Url(await sessionSignature(payload, secret));
}
async function isOwner(request: Request, env: Env): Promise<boolean> {
  const secret = env.TOKO_OWNER_API_KEY;
  const token = cookieValue(request, SESSION_COOKIE);
  if (!secret || !token) return false;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return false;
  try {
    const expected = await sessionSignature(payload, secret);
    const supplied = fromBase64Url(signature);
    if (expected.length !== supplied.length) return false;
    let mismatch = 0;
    for (let i = 0; i < expected.length; i++) mismatch |= expected[i] ^ supplied[i];
    if (mismatch) return false;
    const decoded = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)));
    return decoded?.sub === "owner" && Number.isSafeInteger(decoded.exp) && decoded.exp > Math.floor(Date.now() / 1000);
  } catch { return false; }
}
function ownerKeyMatches(supplied: unknown, expected: string): boolean {
  if (typeof supplied !== "string" || supplied.length !== expected.length) return false;
  let mismatch = 0;
  for (let i = 0; i < supplied.length; i++) mismatch |= supplied.charCodeAt(i) ^ expected.charCodeAt(i);
  return mismatch === 0;
}

/**
 * Preview is fail-closed: it must carry an explicit Neon branch ID and the
 * connected database must contain a matching PREVIEW guard row. Production
 * requests do not use this branch-only guard.
 */
async function previewDatabaseTargetIsAllowed(
  sql: NeonQueryFunction<false, false>,
  env: Env,
): Promise<boolean> {
  if (env.APP_ENV !== "preview") return true;
  const expectedBranchId = env.PREVIEW_NEON_BRANCH_ID?.trim();
  if (!expectedBranchId) return false;

  try {
    const rows = await sql`
      SELECT g.branch_id, g.environment
      FROM toko_sakala.preview_environment_guard g
      JOIN toko_sakala.stores s ON s.id = g.store_id
      WHERE s.store_key = ${STORE_KEY}
      LIMIT 1
    `;
    return rows.length === 1
      && rows[0].environment === "PREVIEW"
      && rows[0].branch_id === expectedBranchId;
  } catch {
    // Missing guard table / row / permission is a safety failure, not a fallback.
    return false;
  }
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
        if (!(await previewDatabaseTargetIsAllowed(sql, env))) {
          return json({ ok: false, error: "PREVIEW_DATABASE_ISOLATION_REQUIRED" }, 503);
        }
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

    if (url.pathname === "/api/auth/session") {
      if (request.headers.get("origin") && request.headers.get("origin") !== url.origin) return json({ ok: false, error: "ORIGIN_NOT_ALLOWED" }, 403);
      if (request.method === "POST") {
        if (!env.TOKO_OWNER_API_KEY) return json({ ok: false, error: "OWNER_AUTH_NOT_CONFIGURED" }, 503);
        const raw = await request.text();
        if (new TextEncoder().encode(raw).byteLength > 8_192) return json({ ok: false, error: "PAYLOAD_TOO_LARGE" }, 413);
        let body: unknown;
        try { body = JSON.parse(raw); } catch { return json({ ok: false, error: "INVALID_JSON" }, 400); }
        const checked = OwnerSessionInputSchema.safeParse(body);
        if (!checked.success) return json({ ok: false, error: "VALIDATION_FAILED" }, 422);
        if (!ownerKeyMatches(checked.data.apiKey, env.TOKO_OWNER_API_KEY)) return json({ ok: false, error: "INVALID_OWNER_CREDENTIALS" }, 401);
        const token = await createSession(env.TOKO_OWNER_API_KEY);
        return new Response(JSON.stringify({ ok: true, expiresIn: SESSION_TTL_SECONDS }), { status: 200, headers: {
          "content-type": "application/json; charset=utf-8", "cache-control": "no-store",
          "set-cookie": `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_TTL_SECONDS}`
        }});
      }
      if (request.method === "GET") return json({ ok: await isOwner(request, env) });
      if (request.method === "DELETE") return new Response(JSON.stringify({ ok: true }), { status: 200, headers: {
        "content-type": "application/json; charset=utf-8", "cache-control": "no-store",
        "set-cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`
      }});
      return json({ ok: false, error: "METHOD_NOT_ALLOWED" }, 405);
    }

    if (url.pathname === "/api/v1/events/batch") {
      if (request.method !== "POST") return json({ ok: false, error: "METHOD_NOT_ALLOWED" }, 405);
      if (request.headers.get("origin") && request.headers.get("origin") !== url.origin) return json({ ok: false, error: "ORIGIN_NOT_ALLOWED" }, 403);
      if (!(await isOwner(request, env))) return json({ ok: false, error: "OWNER_SESSION_REQUIRED" }, 401);
      if (!env.NEON_DATABASE_URL) return json({ ok: false, error: "DATABASE_NOT_CONFIGURED" }, 503);
      try {
        const raw = await request.text();
        if (new TextEncoder().encode(raw).byteLength > 512_000) return json({ ok: false, error: "PAYLOAD_TOO_LARGE" }, 413);
        let parsed: unknown;
        try { parsed = JSON.parse(raw); } catch { return json({ ok: false, error: "INVALID_JSON" }, 400); }
        const checked = BatchInputSchema.safeParse(parsed);
        if (!checked.success) return json({ ok: false, error: "VALIDATION_FAILED", details: checked.error.flatten() }, 422);
        const input = checked.data;
        const keys = input.events.map(event => event.idempotencyKey);
        const ids = input.events.map(event => event.id);
        if (new Set(keys).size !== keys.length) return json({ ok: false, error: "DUPLICATE_IDEMPOTENCY_KEY_IN_BATCH" }, 422);
        if (new Set(ids).size !== ids.length) return json({ ok: false, error: "DUPLICATE_EVENT_ID_IN_BATCH" }, 422);
        const events = await Promise.all(input.events.map(async event => ({
          id: event.id || crypto.randomUUID(), kind: event.kind, occurredAt: event.occurredAt,
          occurredPrecision: event.occurredPrecision, idempotencyKey: event.idempotencyKey,
          payload: EventPayloadSchemas[event.kind].parse(event.payload),
          payloadSha256: await sha256(canonicalJson({ kind: event.kind, occurredAt: event.occurredAt,
            occurredPrecision: event.occurredPrecision, payload: EventPayloadSchemas[event.kind].parse(event.payload),
            supersedesEventId: event.supersedesEventId ?? null })),
          supersedesEventId: event.supersedesEventId ?? null
        })));
        const sql = neon(env.NEON_DATABASE_URL);
        if (!(await previewDatabaseTargetIsAllowed(sql, env))) {
          return json({ ok: false, error: "PREVIEW_DATABASE_ISOLATION_REQUIRED" }, 503);
        }
        const rows = await sql`
          SELECT toko_sakala.append_events_batch(${STORE_KEY}, ${input.expectedLastSeq}, ${JSON.stringify(events)}::jsonb) AS result
        `;
        const result = rows[0]?.result as { ok?: boolean; events?: unknown[]; duplicate?: boolean; lastSeq?: number } | undefined;
        if (!result?.ok || !Array.isArray(result.events)) return json({ ok: false, error: "INVALID_DATABASE_BATCH_RESULT" }, 503);
        return json({ ok: true, ...result }, result.duplicate ? 200 : 201);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const integrityConflict = [
          "TS_CLOSED_PERIOD_INVALID", "TS_CLOSED_PERIOD_INVALID_RANGE", "TS_CLOSED_PERIOD_IMMUTABLE",
          "TS_CLOSED_PERIOD_OVERLAP", "TS_CORRECTION_PERIOD_REQUIRED", "TS_CORRECTION_PERIOD_NOT_FOUND",
          "TS_CORRECTION_TARGET_NOT_FOUND", "TS_CORRECTION_TARGET_OUTSIDE_PERIOD",
          "TS_CORRECTION_HISTORY_IMMUTABLE",
        ].find(code => message.includes(code));
        if (integrityConflict) return json({ ok: false, error: integrityConflict }, 409);
        if (message.includes("TS_SEQUENCE_CONFLICT")) return json({ ok: false, error: "SEQUENCE_CONFLICT" }, 409);
        if (message.includes('duplicate key value violates unique constraint "events_pkey"')) {
          return json({ ok: false, error: "EVENT_ID_ALREADY_EXISTS" }, 409);
        }
        if (message.includes("TS_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD")) return json({ ok: false, error: "IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD" }, 409);
        if (message.includes("TS_STORE_NOT_INITIALIZED")) return json({ ok: false, error: "STORE_NOT_INITIALIZED" }, 503);
        return json({ ok: false, error: "DATABASE_OPERATION_FAILED" }, 503);
      }
    }

    if (url.pathname === "/api/v1/events") {
      if (request.method !== "GET" && request.method !== "POST") return json({ ok: false, error: "METHOD_NOT_ALLOWED" }, 405);
      if (request.headers.get("origin") && request.headers.get("origin") !== url.origin) return json({ ok: false, error: "ORIGIN_NOT_ALLOWED" }, 403);
      if (!(await isOwner(request, env))) return json({ ok: false, error: "OWNER_SESSION_REQUIRED" }, 401);
      if (!env.NEON_DATABASE_URL) return json({ ok: false, error: "DATABASE_NOT_CONFIGURED" }, 503);

      try {
        const sql = neon(env.NEON_DATABASE_URL);
        if (!(await previewDatabaseTargetIsAllowed(sql, env))) {
          return json({ ok: false, error: "PREVIEW_DATABASE_ISOLATION_REQUIRED" }, 503);
        }
        if (request.method === "GET") {
          const afterSeq = Math.max(0, Number(url.searchParams.get("afterSeq") || 0));
          const limit = Math.min(500, Math.max(1, Number(url.searchParams.get("limit") || 100)));
          if (!Number.isSafeInteger(afterSeq) || !Number.isSafeInteger(limit)) return json({ ok: false, error: "INVALID_PAGINATION" }, 400);
          const rows = await sql`
            SELECT e.id, e.seq, e.kind, e.occurred_at,
                   CASE WHEN e.occurred_at IS NULL THEN 'NOT_APPLICABLE' ELSE e.occurred_precision END AS occurred_precision,
                   e.recorded_at, e.payload, e.supersedes_event_id, e.idempotency_key
            FROM toko_sakala.events e
            JOIN toko_sakala.stores s ON s.id = e.store_id
            WHERE s.store_key = ${STORE_KEY} AND e.seq > ${afterSeq}
            ORDER BY e.seq ASC LIMIT ${limit}
          `;
          return json({ ok: true, events: rows, nextAfterSeq: rows.length ? Number(rows[rows.length - 1].seq) : afterSeq });
        }

        const raw = await request.text();
        if (new TextEncoder().encode(raw).byteLength > 128_000) return json({ ok: false, error: "PAYLOAD_TOO_LARGE" }, 413);
        let parsed: unknown;
        try { parsed = JSON.parse(raw); } catch { return json({ ok: false, error: "INVALID_JSON" }, 400); }
        const checked = EventInputSchema.safeParse(parsed);
        if (!checked.success) return json({ ok: false, error: "VALIDATION_FAILED", details: checked.error.flatten() }, 422);
        const input = checked.data;
        const normalizedPayload = EventPayloadSchemas[input.kind].parse(input.payload);
        const payloadJson = JSON.stringify(normalizedPayload);
        const payloadHash = await sha256(canonicalJson({
          kind: input.kind,
          occurredAt: input.occurredAt,
          occurredPrecision: input.occurredPrecision,
          payload: normalizedPayload,
          supersedesEventId: input.supersedesEventId ?? null
        }));

        const eventId = input.id || crypto.randomUUID();
        const appended = await sql`
          SELECT toko_sakala.append_event(
            ${STORE_KEY},
            ${eventId},
            ${input.kind},
            ${input.occurredAt}::timestamptz,
            ${input.occurredPrecision},
            ${input.idempotencyKey},
            ${payloadJson}::jsonb,
            ${payloadHash},
            ${input.supersedesEventId ?? null}
          ) AS result
        `;
        const result = appended[0]?.result as {
          ok?: boolean;
          duplicate?: boolean;
          event?: Record<string, unknown>;
        } | undefined;
        if (!result?.ok || !result.event) {
          return json({ ok: false, error: "INVALID_DATABASE_APPEND_RESULT" }, 503);
        }
        return json({
          ok: true,
          duplicate: Boolean(result.duplicate),
          event: result.event
        }, result.duplicate ? 200 : 201);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const integrityConflict = [
          "TS_CLOSED_PERIOD_INVALID", "TS_CLOSED_PERIOD_INVALID_RANGE", "TS_CLOSED_PERIOD_IMMUTABLE",
          "TS_CLOSED_PERIOD_OVERLAP", "TS_CORRECTION_PERIOD_REQUIRED", "TS_CORRECTION_PERIOD_NOT_FOUND",
          "TS_CORRECTION_TARGET_NOT_FOUND", "TS_CORRECTION_TARGET_OUTSIDE_PERIOD",
          "TS_CORRECTION_HISTORY_IMMUTABLE",
        ].find(code => message.includes(code));
        if (integrityConflict) return json({ ok: false, error: integrityConflict }, 409);
        if (message.includes('duplicate key value violates unique constraint "events_pkey"')) {
          return json({ ok: false, error: "EVENT_ID_ALREADY_EXISTS" }, 409);
        }
        if (message.includes("TS_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD")) {
          return json({ ok: false, error: "IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD" }, 409);
        }
        if (message.includes("TS_STORE_NOT_INITIALIZED")) {
          return json({ ok: false, error: "STORE_NOT_INITIALIZED" }, 503);
        }
        return json({ ok: false, error: "DATABASE_OPERATION_FAILED" }, 503);
      }
    }

    if (url.pathname.startsWith("/api/")) return json({ ok: false, error: "NOT_FOUND" }, 404);
    return env.ASSETS.fetch(request);
  }
};
