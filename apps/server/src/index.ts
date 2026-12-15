import "dotenv/config";
import { randomBytes, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { access, readFile, stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { extname, resolve, sep } from "node:path";
import { brotliCompressSync, constants as zlibConstants, gzipSync } from "node:zlib";
import { neon } from "@neondatabase/serverless";
import { BatchInputSchema, EventInputSchema, ReceiptOcrRequestSchema, type EventInput } from "./contracts.js";
import { InMemoryLedgerStore, type StoredEventRow } from "./inMemoryLedger.js";
import {
  computeCanonicalEventSha256,
  validateStockHardConstraints,
  type StockLedgerRow,
} from "./ledgerValidation.js";
import {
  ReceiptOcrUpstreamError,
  analyzeReceiptHybrid,
  checkReceiptOcrRateLimit,
} from "./receiptOcr.js";
import {
  SESSION_TTL_SECONDS,
  createSessionToken,
  isHttpsRequest,
  isOwnerSessionValid,
  ownerKeyMatches,
  sessionCookie,
} from "./security.js";

const STORE_KEY = "toko-sakala-main";
const WEB_ROOT = resolve(process.cwd(), "dist/web");
const MAX_SINGLE_BODY_BYTES = 128_000;
const MAX_BATCH_BODY_BYTES = 512_000;
const MAX_RECEIPT_OCR_BODY_BYTES = 2_800_000;
const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};

// Ephemeral signing secret when TOKO_OWNER_API_KEY is not set in preview/dev mode.
const PREVIEW_AUTH_SECRET = randomBytes(32).toString("hex");
const memoryLedger = new InMemoryLedgerStore();

type SqlClient = ReturnType<typeof neon<false, false>>;
let cachedSql: { url: string; client: SqlClient } | undefined;

function database(): SqlClient | null {
  const url = process.env.NEON_DATABASE_URL?.trim();
  if (!url) return null;
  if (cachedSql?.url === url) return cachedSql.client;
  const client = neon<false, false>(url);
  cachedSql = { url, client };
  return client;
}

function getEffectiveOwnerSecret(): { secret: string; previewMode: boolean } {
  const configured = process.env.TOKO_OWNER_API_KEY?.trim();
  if (configured) return { secret: configured, previewMode: false };
  return { secret: PREVIEW_AUTH_SECRET, previewMode: true };
}

type CompressionEncoding = "br" | "gzip";

const COMPRESSIBLE_EXTENSIONS = new Set([
  ".css",
  ".html",
  ".js",
  ".json",
  ".svg",
  ".webmanifest",
]);
const MIN_COMPRESS_BYTES = 512;
const STATIC_COMPRESSED_CACHE_LIMIT = 64;
const staticCompressedCache = new Map<string, Buffer>();

function pickEncoding(request: IncomingMessage | undefined): CompressionEncoding | null {
  const header = request?.headers?.["accept-encoding"];
  const raw = Array.isArray(header) ? header.join(",") : header;
  if (!raw) return null;
  if (/\bbr\b/i.test(raw)) return "br";
  if (/\bgzip\b/i.test(raw)) return "gzip";
  return null;
}

function compressBuffer(input: Buffer, encoding: CompressionEncoding, staticQuality = false): Buffer {
  if (encoding === "br") {
    return brotliCompressSync(input, {
      params: {
        [zlibConstants.BROTLI_PARAM_MODE]: zlibConstants.BROTLI_MODE_TEXT,
        [zlibConstants.BROTLI_PARAM_QUALITY]: staticQuality ? 6 : 4,
      },
    });
  }
  return gzipSync(input, { level: staticQuality ? 6 : 4 });
}

function json(res: ServerResponse, status: number, payload: unknown, headers: Record<string, string> = {}): void {
  const body = Buffer.from(JSON.stringify(payload), "utf8");
  const reqUrl = res.req?.url || "";
  const allowCompress = body.byteLength >= MIN_COMPRESS_BYTES && !reqUrl.startsWith("/api/auth/");
  const encoding = allowCompress ? pickEncoding(res.req) : null;
  const out = encoding ? compressBuffer(body, encoding) : body;
  const responseHeaders: Record<string, string> = {
    ...SECURITY_HEADERS,
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    ...(allowCompress ? { vary: "Accept-Encoding" } : {}),
    ...(encoding ? { "content-encoding": encoding } : {}),
    ...headers,
  };
  res.writeHead(status, responseHeaders);
  res.end(out);
}

function getRequestUrl(request: IncomingMessage): URL {
  const forwarded = Array.isArray(request.headers.forwarded) ? request.headers.forwarded[0] : request.headers.forwarded;
  const forwardedProto = request.headers["x-forwarded-proto"];
  const protoHeader = (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto)?.split(",")[0]?.trim();
  const forwardedMatchProto = typeof forwarded === "string" ? forwarded.match(/\bproto=([^;,\s]+)/i)?.[1] : undefined;
  const protocol = protoHeader || forwardedMatchProto || (isHttpsRequest(request) ? "https" : "http");
  const forwardedHost = request.headers["x-forwarded-host"];
  const hostHeader = (Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost)?.split(",")[0]?.trim();
  const forwardedMatchHost = typeof forwarded === "string" ? forwarded.match(/\bhost=([^;,\s]+)/i)?.[1]?.replace(/^"|"$/g, "") : undefined;
  const host = hostHeader || forwardedMatchHost || request.headers.host || "localhost";
  return new URL(request.url || "/", `${protocol}://${host}`);
}

function originAllowed(request: IncomingMessage, url: URL): boolean {
  const origin = request.headers.origin;
  if (!origin) return true;
  if (origin === url.origin) return true;
  try {
    const parsedOrigin = new URL(origin);
    if (parsedOrigin.host === url.host && parsedOrigin.protocol === "https:") return true;
    const isLoopbackHost = url.hostname === "127.0.0.1" || url.hostname === "localhost" || url.hostname === "::1";
    const secFetchSite = request.headers["sec-fetch-site"];
    if (isLoopbackHost && secFetchSite === "same-origin") {
      const referer = request.headers.referer;
      if (!referer) return true;
      try {
        return new URL(referer).origin === parsedOrigin.origin;
      } catch {
        return false;
      }
    }
    return false;
  } catch {
    return false;
  }
}

async function readJsonBody(request: IncomingMessage, maxBytes: number): Promise<unknown> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buffer.byteLength;
    if (total > maxBytes) {
      const error = new Error("PAYLOAD_TOO_LARGE");
      error.name = "PayloadTooLargeError";
      throw error;
    }
    chunks.push(buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } catch {
    throw new Error("INVALID_JSON");
  }
}

function integrityErrorCode(message: string): string | null {
  const codes = [
    "TS_CLOSED_PERIOD_INVALID", "TS_CLOSED_PERIOD_INVALID_RANGE", "TS_CLOSED_PERIOD_IMMUTABLE",
    "TS_CLOSED_PERIOD_OVERLAP", "TS_CLOSED_PERIOD_MUTATION_BLOCKED",
    "TS_CORRECTION_PERIOD_REQUIRED", "TS_CORRECTION_PERIOD_NOT_FOUND",
    "TS_CORRECTION_TARGET_NOT_FOUND", "TS_CORRECTION_TARGET_OUTSIDE_PERIOD",
    "TS_CORRECTION_HISTORY_IMMUTABLE", "TS_CORRECTION_SOURCE_REQUIRED",
    "TS_CORRECTION_SOURCE_LINK_MISMATCH", "TS_CORRECTION_SOURCE_EVENT_NOT_FOUND",
    "TS_CORRECTION_SOURCE_TARGET_MISMATCH", "TS_CORRECTION_SOURCE_SEQUENCE_MISMATCH",
    "TS_CORRECTION_DUPLICATE_SOURCE", "TS_CORRECTION_CLOSED_PERIOD_REFERENCE_REQUIRED",
  ];
  return codes.find(code => message.includes(code)) || null;
}

function databaseError(res: ServerResponse, error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  const integrity = integrityErrorCode(message);
  if (integrity) return json(res, 409, { ok: false, error: integrity });
  if (message.includes("TS_SEQUENCE_CONFLICT")) return json(res, 409, { ok: false, error: "SEQUENCE_CONFLICT" });
  if (message.includes("TS_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD")) {
    return json(res, 409, { ok: false, error: "IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD" });
  }
  if (message.includes("EVENT_ID_ALREADY_EXISTS")) {
    return json(res, 409, { ok: false, error: "EVENT_ID_ALREADY_EXISTS" });
  }
  if (message.includes("TS_STORE_NOT_INITIALIZED")) return json(res, 503, { ok: false, error: "STORE_NOT_INITIALIZED" });
  return json(res, 503, { ok: false, error: "DATABASE_OPERATION_FAILED" });
}

async function handleOwnerSession(request: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  if (!originAllowed(request, url)) return json(res, 403, { ok: false, error: "ORIGIN_NOT_ALLOWED" });
  const method = request.method || "GET";
  const { secret, previewMode } = getEffectiveOwnerSecret();
  const isHttps = isHttpsRequest(request);

  if (method === "POST") {
    let body: unknown;
    try { body = await readJsonBody(request, 8_192); }
    catch (error) {
      const code = error instanceof Error ? error.message : "INVALID_JSON";
      return json(res, code === "PAYLOAD_TOO_LARGE" ? 413 : 400, { ok: false, error: code });
    }
    const supplied = (body as { apiKey?: unknown } | null)?.apiKey;
    if (previewMode) {
      if (typeof supplied !== "string" || supplied.trim().length === 0) {
        return json(res, 401, { ok: false, error: "INVALID_OWNER_CREDENTIALS" });
      }
    } else if (!ownerKeyMatches(supplied, secret)) {
      return json(res, 401, { ok: false, error: "INVALID_OWNER_CREDENTIALS" });
    }
    const token = createSessionToken(secret);
    return json(res, 200, { ok: true, expiresIn: SESSION_TTL_SECONDS, previewMode }, {
      "set-cookie": sessionCookie(token, SESSION_TTL_SECONDS, isHttps),
    });
  }
  if (method === "GET") {
    return json(res, 200, { ok: isOwnerSessionValid(request, secret), previewMode });
  }
  if (method === "DELETE") {
    return json(res, 200, { ok: true }, {
      "set-cookie": sessionCookie("", 0, isHttps),
    });
  }
  return json(res, 405, { ok: false, error: "METHOD_NOT_ALLOWED" }, { allow: "GET, POST, DELETE" });
}

type StorageBackend = "neon" | "memory";
let activeBackend: StorageBackend | null = null;

async function resolveBackend(): Promise<StorageBackend> {
  if (activeBackend) return activeBackend;
  const sql = database();
  if (!sql) {
    if (process.env.TOKO_STRICT_DB === "1") return "neon";
    activeBackend = "memory";
    return activeBackend;
  }
  // When NEON_DATABASE_URL is configured, never silently fall back to in_memory_mock.
  return "neon";
}

type StockLedgerRow = Pick<
  StoredEventRow,
  "id" | "seq" | "kind" | "occurred_at" | "payload" | "supersedes_event_id" | "idempotency_key"
>;

function validateStockHardConstraints(
  existingRows: StockLedgerRow[],
  incomingEvents: EventInput[],
): { ok: true } | { ok: false; error: "TS_INSUFFICIENT_STOCK" | "TS_INVALID_STOCK_QUANTITY"; message: string } {
  const existingKeys = new Set(existingRows.map((row) => row.idempotency_key));
  const nonDuplicateIncoming = incomingEvents.filter((ev) => !existingKeys.has(ev.idempotencyKey));
  if (nonDuplicateIncoming.length === 0) return { ok: true };

  // Project active events in sequence order (honoring record_removed & undo restores).
  const activeById = new Map<string, StockLedgerRow>();
  const removedTargetIds = new Set<string>();
  const allRows: StockLedgerRow[] = [
    ...existingRows,
    ...nonDuplicateIncoming.map((ev, idx) => ({
      id: ev.id,
      seq: (existingRows.length > 0 ? existingRows[existingRows.length - 1].seq : 0) + idx + 1,
      kind: ev.kind,
      occurred_at: ev.occurredAt,
      payload: ev.payload,
      supersedes_event_id: ev.supersedesEventId ?? null,
      idempotency_key: ev.idempotencyKey,
    })),
  ];

  // Step 1: evaluate existing rows up to the point before incoming events, then validate each incoming event incrementally.
  const applyRowToProjection = (row: StockLedgerRow) => {
    if (row.kind === "record_removed" && row.supersedes_event_id) {
      removedTargetIds.add(row.supersedes_event_id);
      activeById.delete(row.supersedes_event_id);
      return;
    }
    if (row.supersedes_event_id) {
      const target = activeById.get(row.supersedes_event_id);
      if (!target && removedTargetIds.has(row.supersedes_event_id)) {
        removedTargetIds.delete(row.supersedes_event_id);
      }
    }
    activeById.set(row.id, row);
  };

  for (const row of existingRows) {
    applyRowToProjection(row);
  }

  const computeProductStockState = (productId: string, upToMs: number) => {
    const active = Array.from(activeById.values());
    const purchases = active
      .filter((r) => r.kind === "purchase" && String(r.payload.productId || "") === productId)
      .map((r) => {
        const ms = r.occurred_at ? Date.parse(r.occurred_at) : 0;
        const packs = Number(r.payload.packs || 0);
        const unitsPerPack = Number(r.payload.unitsPerPack || 1);
        return { ms, qty: Math.max(0, Math.trunc(packs * unitsPerPack)), seq: r.seq };
      })
      .filter((p) => Number.isFinite(p.ms) && p.ms <= upToMs);

    const purchasePool = new Map<string, number>();
    for (const p of purchases) {
      const k = `${p.ms}|${p.qty}`;
      purchasePool.set(k, (purchasePool.get(k) || 0) + 1);
    }

    type Mov = { ms: number; seq: number; kind: string; qty: number };
    const timeline: Mov[] = purchases.map((p) => ({ ms: p.ms, seq: p.seq, kind: "purchase", qty: p.qty }));

    for (const r of active) {
      if (r.kind !== "stock_movement" || String(r.payload.productId || "") !== productId) continue;
      const ms = r.occurred_at ? Date.parse(r.occurred_at) : NaN;
      if (!Number.isFinite(ms) || ms > upToMs) continue;
      const mType = String(r.payload.type || "");
      const qty = Math.max(0, Math.trunc(Number(r.payload.quantity || 0)));
      if (mType === "IN_PURCHASE") {
        const k = `${ms}|${qty}`;
        const matches = purchasePool.get(k) || 0;
        if (matches > 0) {
          purchasePool.set(k, matches - 1);
          continue;
        }
      }
      timeline.push({ ms, seq: r.seq, kind: mType, qty });
    }

    timeline.sort((a, b) => a.ms - b.ms || a.seq - b.seq);

    let available = 0;
    let baselineSeen = false;
    let totalSoldFromStock = 0;

    for (const ev of timeline) {
      if (ev.kind === "purchase" || ev.kind === "IN_PURCHASE") {
        available += ev.qty;
        baselineSeen = true;
      } else if (ev.kind === "LOSS_DAMAGE" || ev.kind === "LOSS_UNKNOWN") {
        available = Math.max(0, available - ev.qty);
      } else if (ev.kind === "CHECK_ADJUSTMENT") {
        if (!baselineSeen && purchases.every((p) => p.ms > ev.ms)) {
          available = ev.qty;
          baselineSeen = true;
        } else {
          baselineSeen = true;
          const sold = Math.max(0, available - ev.qty);
          totalSoldFromStock += sold;
          available = ev.qty;
        }
      }
    }

    const totalClaimedSales = active
      .filter((r) => r.kind === "sale" && String(r.payload.productId || "") === productId)
      .reduce((sum, r) => {
        const ms = r.occurred_at ? Date.parse(r.occurred_at) : NaN;
        if (!Number.isFinite(ms) || ms > upToMs) return sum;
        return sum + Math.max(0, Math.trunc(Number(r.payload.soldUnits || 0)));
      }, 0);

    return { available, totalSoldFromStock, totalClaimedSales };
  };

  for (let i = existingRows.length; i < allRows.length; i++) {
    const row = allRows[i];
    if (row.kind === "stock_movement") {
      const mType = String(row.payload.type || "");
      const qty = Number(row.payload.quantity);
      const productId = String(row.payload.productId || "");
      if (!Number.isSafeInteger(qty) || qty < 0 || ((mType === "LOSS_DAMAGE" || mType === "LOSS_UNKNOWN" || mType === "IN_PURCHASE") && qty <= 0)) {
        return {
          ok: false,
          error: "TS_INVALID_STOCK_QUANTITY",
          message: "Jumlah stok keluar/masuk harus berupa bilangan bulat yang valid.",
        };
      }
      if ((mType === "LOSS_DAMAGE" || mType === "LOSS_UNKNOWN") && productId) {
        const upToMs = row.occurred_at ? Date.parse(row.occurred_at) : Number.MAX_SAFE_INTEGER;
        const { available } = computeProductStockState(productId, upToMs);
        if (qty > available) {
          return {
            ok: false,
            error: "TS_INSUFFICIENT_STOCK",
            message: `Transaksi stok keluar (${qty} pcs) ditolak karena melebihi stok tersedia (${available} pcs).`,
          };
        }
      }
    } else if (row.kind === "sale") {
      const soldUnits = Number(row.payload.soldUnits);
      const productId = String(row.payload.productId || "");
      const superseded = row.supersedes_event_id ? activeById.get(row.supersedes_event_id) : undefined;
      const isRestore = Boolean(row.supersedes_event_id && !superseded && removedTargetIds.has(row.supersedes_event_id));
      if (!Number.isSafeInteger(soldUnits) || soldUnits < 0) {
        return {
          ok: false,
          error: "TS_INVALID_STOCK_QUANTITY",
          message: "Jumlah unit penjualan harus bilangan bulat non-negatif.",
        };
      }
      if (!isRestore && soldUnits > 0 && productId) {
        const upToMs = row.occurred_at ? Date.parse(row.occurred_at) : Number.MAX_SAFE_INTEGER;
        const { totalSoldFromStock, totalClaimedSales } = computeProductStockState(productId, upToMs);
        if (totalClaimedSales + soldUnits > totalSoldFromStock) {
          return {
            ok: false,
            error: "TS_INSUFFICIENT_STOCK",
            message: `Penjualan tercatat (${soldUnits} pcs) ditolak karena melebihi mutasi stok terjual riil (${Math.max(0, totalSoldFromStock - totalClaimedSales)} pcs tersisa).`,
          };
        }
      }
    }
    applyRowToProjection(row);
  }

  return { ok: true };
}

async function handleBatchEvents(request: IncomingMessage, res: ServerResponse): Promise<void> {
  if (request.method !== "POST") {
    return json(res, 405, { ok: false, error: "METHOD_NOT_ALLOWED" }, { allow: "POST" });
  }
  const { secret } = getEffectiveOwnerSecret();
  if (!isOwnerSessionValid(request, secret)) {
    return json(res, 401, { ok: false, error: "OWNER_SESSION_REQUIRED" });
  }

  let parsed: unknown;
  try { parsed = await readJsonBody(request, MAX_BATCH_BODY_BYTES); }
  catch (error) {
    const code = error instanceof Error ? error.message : "INVALID_JSON";
    return json(res, code === "PAYLOAD_TOO_LARGE" ? 413 : 400, { ok: false, error: code });
  }

  const checked = BatchInputSchema.safeParse(parsed);
  if (!checked.success) return json(res, 422, { ok: false, error: "VALIDATION_FAILED", details: checked.error.flatten() });
  const input = checked.data;
  const keys = input.events.map(event => event.idempotencyKey);
  const ids = input.events.map(event => event.id);
  if (new Set(keys).size !== keys.length) return json(res, 422, { ok: false, error: "DUPLICATE_IDEMPOTENCY_KEY_IN_BATCH" });
  if (new Set(ids).size !== ids.length) return json(res, 422, { ok: false, error: "DUPLICATE_EVENT_ID_IN_BATCH" });

  try {
    const events = await Promise.all(input.events.map(async event => ({
      id: event.id || randomUUID(),
      kind: event.kind,
      occurredAt: event.occurredAt,
      occurredPrecision: event.occurredPrecision,
      idempotencyKey: event.idempotencyKey,
      payload: event.payload,
      payloadSha256: await computeCanonicalEventSha256({
        kind: event.kind,
        occurredAt: event.occurredAt,
        occurredPrecision: event.occurredPrecision,
        payload: event.payload,
        supersedesEventId: event.supersedesEventId ?? null,
      }),
      supersedesEventId: event.supersedesEventId ?? null,
    })));

    const backend = await resolveBackend();
    if (backend === "memory") {
      const stockCheck = validateStockHardConstraints(memoryLedger.readEvents(0, 100_000), input.events);
      if (!stockCheck.ok) {
        return json(res, 422, { ok: false, error: stockCheck.error, message: stockCheck.message });
      }
      const result = memoryLedger.appendEventsBatch(input.expectedLastSeq, events);
      return json(res, result.duplicate ? 200 : 201, result);
    }

    const sql = database();
    if (!sql) return json(res, 503, { ok: false, error: "DATABASE_NOT_CONFIGURED" });

    try {
      const existingRows = await sql`
        SELECT e.id, e.seq, e.kind, e.occurred_at::text AS occurred_at, e.payload, e.supersedes_event_id, e.idempotency_key
        FROM toko_sakala.events e
        JOIN toko_sakala.stores s ON s.id = e.store_id
        WHERE s.store_key = ${STORE_KEY}
        ORDER BY e.seq ASC
      ` as unknown as StockLedgerRow[];
      const stockCheck = validateStockHardConstraints(existingRows, input.events);
      if (!stockCheck.ok) {
        return json(res, 422, { ok: false, error: stockCheck.error, message: stockCheck.message });
      }
    } catch {
      // Allow store initialization / missing row check to proceed to DB constraint RPC
    }

    const rows = await sql`
      SELECT toko_sakala.append_events_batch(${STORE_KEY}, ${input.expectedLastSeq}, ${JSON.stringify(events)}::jsonb) AS result
    ` as unknown as Array<Record<string, unknown>>;
    const result = rows[0]?.result as { ok?: boolean; events?: unknown[]; duplicate?: boolean; lastSeq?: number } | undefined;
    if (!result?.ok || !Array.isArray(result.events)) return json(res, 503, { ok: false, error: "INVALID_DATABASE_BATCH_RESULT" });
    return json(res, result.duplicate ? 200 : 201, { ok: true, ...result });
  } catch (error) {
    databaseError(res, error);
  }
}

async function handleEvents(request: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  const method = request.method || "GET";
  if (method !== "GET" && method !== "POST") {
    return json(res, 405, { ok: false, error: "METHOD_NOT_ALLOWED" }, { allow: "GET, POST" });
  }
  const { secret } = getEffectiveOwnerSecret();
  if (!isOwnerSessionValid(request, secret)) {
    return json(res, 401, { ok: false, error: "OWNER_SESSION_REQUIRED" });
  }
  const backend = await resolveBackend();
  const sql = backend === "neon" ? database() : null;

  try {
    if (method === "GET") {
      const afterSeq = Number(url.searchParams.get("afterSeq") || 0);
      const limit = Number(url.searchParams.get("limit") || 100);
      if (!Number.isSafeInteger(afterSeq) || afterSeq < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 500) {
        return json(res, 400, { ok: false, error: "INVALID_PAGINATION" });
      }

      if (!sql) {
        const rows = memoryLedger.readEvents(afterSeq, limit);
        return json(res, 200, {
          ok: true,
          events: rows,
          nextAfterSeq: rows.length ? Number(rows[rows.length - 1].seq) : afterSeq,
        });
      }

      const rows = await sql`
        SELECT e.id, e.seq, e.kind, e.occurred_at,
               CASE WHEN e.occurred_at IS NULL THEN 'NOT_APPLICABLE' ELSE e.occurred_precision END AS occurred_precision,
               e.recorded_at, e.payload, e.supersedes_event_id, e.idempotency_key
        FROM toko_sakala.events e
        JOIN toko_sakala.stores s ON s.id = e.store_id
        WHERE s.store_key = ${STORE_KEY} AND e.seq > ${afterSeq}
        ORDER BY e.seq ASC LIMIT ${limit}
      ` as unknown as Array<Record<string, unknown>>;
      const rowsWithChecksum = await Promise.all(
        rows.map(async (row) => {
          const occurredIso =
            row.occurred_at instanceof Date
              ? row.occurred_at.toISOString()
              : typeof row.occurred_at === "string"
                ? row.occurred_at
                : null;
          const payloadSha256 = await computeCanonicalEventSha256({
            kind: String(row.kind || ""),
            occurredAt: occurredIso,
            occurredPrecision: String(row.occurred_precision || "NOT_APPLICABLE"),
            payload: row.payload,
            supersedesEventId: row.supersedes_event_id ? String(row.supersedes_event_id) : null,
          });
          return {
            ...row,
            occurred_at: occurredIso,
            payload_sha256: payloadSha256,
          };
        }),
      );
      return json(res, 200, {
        ok: true,
        events: rowsWithChecksum,
        nextAfterSeq: rows.length ? Number(rows[rows.length - 1].seq) : afterSeq,
      });
    }

    let parsed: unknown;
    try { parsed = await readJsonBody(request, MAX_SINGLE_BODY_BYTES); }
    catch (error) {
      const code = error instanceof Error ? error.message : "INVALID_JSON";
      return json(res, code === "PAYLOAD_TOO_LARGE" ? 413 : 400, { ok: false, error: code });
    }
    const checked = EventInputSchema.safeParse(parsed);
    if (!checked.success) return json(res, 422, { ok: false, error: "VALIDATION_FAILED", details: checked.error.flatten() });
    const input = checked.data;
    const payloadHash = await computeCanonicalEventSha256({
      kind: input.kind,
      occurredAt: input.occurredAt,
      occurredPrecision: input.occurredPrecision,
      payload: input.payload,
      supersedesEventId: input.supersedesEventId ?? null,
    });

    if (!sql) {
      const stockCheck = validateStockHardConstraints(memoryLedger.readEvents(0, 100_000), [input]);
      if (!stockCheck.ok) {
        return json(res, 422, { ok: false, error: stockCheck.error, message: stockCheck.message });
      }
      const result = memoryLedger.appendEvent({
        id: input.id,
        kind: input.kind,
        occurredAt: input.occurredAt,
        occurredPrecision: input.occurredPrecision,
        idempotencyKey: input.idempotencyKey,
        payload: input.payload,
        payloadSha256: payloadHash,
        supersedesEventId: input.supersedesEventId ?? null,
      });
      return json(res, result.duplicate ? 200 : 201, result);
    }

    try {
      const existingRows = await sql`
        SELECT e.id, e.seq, e.kind, e.occurred_at::text AS occurred_at, e.payload, e.supersedes_event_id, e.idempotency_key
        FROM toko_sakala.events e
        JOIN toko_sakala.stores s ON s.id = e.store_id
        WHERE s.store_key = ${STORE_KEY}
        ORDER BY e.seq ASC
      ` as unknown as StockLedgerRow[];
      const stockCheck = validateStockHardConstraints(existingRows, [input]);
      if (!stockCheck.ok) {
        return json(res, 422, { ok: false, error: stockCheck.error, message: stockCheck.message });
      }
    } catch {
      // Allow DB RPC to enforce store state
    }

    const appended = await sql`
      SELECT toko_sakala.append_event(
        ${STORE_KEY},
        ${input.id},
        ${input.kind},
        ${input.occurredAt}::timestamptz,
        ${input.occurredPrecision},
        ${input.idempotencyKey},
        ${JSON.stringify(input.payload)}::jsonb,
        ${payloadHash},
        ${input.supersedesEventId ?? null}
      ) AS result
    ` as unknown as Array<Record<string, unknown>>;
    const result = appended[0]?.result as { ok?: boolean; duplicate?: boolean; event?: Record<string, unknown> } | undefined;
    if (!result?.ok || !result.event) return json(res, 503, { ok: false, error: "INVALID_DATABASE_APPEND_RESULT" });
    return json(res, result.duplicate ? 200 : 201, {
      ok: true,
      duplicate: Boolean(result.duplicate),
      event: result.event,
    });
  } catch (error) {
    databaseError(res, error);
  }
}

async function handleReceiptOcr(request: IncomingMessage, res: ServerResponse): Promise<void> {
  if (request.method !== "POST") {
    return json(res, 405, { ok: false, error: "METHOD_NOT_ALLOWED" }, { allow: "POST" });
  }
  const { secret } = getEffectiveOwnerSecret();
  if (!isOwnerSessionValid(request, secret)) {
    return json(res, 401, { ok: false, error: "OWNER_SESSION_REQUIRED" });
  }

  const forwardedFor = request.headers["x-forwarded-for"];
  const clientIp = (Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor)?.split(",")[0]?.trim()
    || request.socket?.remoteAddress
    || "owner";
  const rate = checkReceiptOcrRateLimit(clientIp);
  if (!rate.allowed) {
    return json(
      res,
      429,
      {
        ok: false,
        error: "RATE_LIMIT_EXCEEDED",
        message: "Terlalu sering scan dalam waktu singkat. Memakai pembaca lokal perangkat.",
        fallbackAvailable: true,
      },
      rate.retryAfterSec ? { "retry-after": String(rate.retryAfterSec) } : {},
    );
  }

  let parsed: unknown;
  try {
    parsed = await readJsonBody(request, MAX_RECEIPT_OCR_BODY_BYTES);
  } catch (error) {
    const code = error instanceof Error ? error.message : "INVALID_JSON";
    return json(res, code === "PAYLOAD_TOO_LARGE" ? 413 : 400, { ok: false, error: code });
  }

  const checked = ReceiptOcrRequestSchema.safeParse(parsed);
  if (!checked.success) {
    return json(res, 422, { ok: false, error: "VALIDATION_FAILED", details: checked.error.flatten() });
  }

  try {
    const result = await analyzeReceiptHybrid(checked.data);
    return json(res, 200, { ok: true, ...result });
  } catch (error) {
    if (error instanceof ReceiptOcrUpstreamError) {
      return json(res, error.status, {
        ok: false,
        error: error.code,
        message: error.message,
        fallbackAvailable: true,
      });
    }
    return json(res, 502, {
      ok: false,
      error: "OCR_UNAVAILABLE",
      message: "Layanan AI nota sedang tidak dapat dihubungi.",
      fallbackAvailable: true,
    });
  }
}

const MIME_TYPES: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

async function serveStatic(request: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  let requestedPath: string;
  try {
    requestedPath = decodeURIComponent(url.pathname);
  } catch {
    return json(res, 400, { ok: false, error: "INVALID_URL" });
  }
  const relativePath = requestedPath === "/" ? "index.html" : requestedPath.replace(/^\/+/, "");
  let filePath = resolve(WEB_ROOT, relativePath);
  if (!filePath.startsWith(WEB_ROOT + sep) && filePath !== WEB_ROOT) {
    return json(res, 400, { ok: false, error: "INVALID_PATH" });
  }
  try {
    const fileStat = await stat(filePath);
    if (fileStat.isDirectory()) filePath = resolve(filePath, "index.html");
    await access(filePath);
  } catch {
    filePath = resolve(WEB_ROOT, "index.html");
  }
  try {
    const resolvedStat = await stat(filePath);
    const extension = extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[extension] || "application/octet-stream";
    const isHtml = extension === ".html";
    const isMutablePwaMeta =
      relativePath === "service-worker.js" ||
      extension === ".webmanifest" ||
      relativePath === "manifest.json";
    const isCompressible = COMPRESSIBLE_EXTENSIONS.has(extension) && resolvedStat.size >= MIN_COMPRESS_BYTES;
    const encoding = isCompressible ? pickEncoding(request) : null;
    const etag = `"${resolvedStat.size.toString(16)}-${Math.trunc(resolvedStat.mtimeMs).toString(16)}${encoding ? `-${encoding}` : ""}"`;
    const cacheControl = isHtml ? "no-store" : isMutablePwaMeta ? "no-cache" : "public, max-age=31536000, immutable";
    const baseHeaders: Record<string, string> = {
      ...SECURITY_HEADERS,
      "content-type": contentType,
      "cache-control": cacheControl,
      etag,
      ...(isCompressible ? { vary: "Accept-Encoding" } : {}),
      ...(encoding ? { "content-encoding": encoding } : {}),
    };

    const ifNoneMatch = request.headers["if-none-match"];
    if (typeof ifNoneMatch === "string") {
      const candidates = ifNoneMatch.split(",").map((tag) => tag.trim().replace(/^W\//, ""));
      if (candidates.includes(etag) || candidates.includes("*")) {
        res.writeHead(304, baseHeaders);
        res.end();
        return;
      }
    }

    if (encoding) {
      const cacheKey = `${filePath}:${resolvedStat.mtimeMs}:${encoding}`;
      let compressed = staticCompressedCache.get(cacheKey);
      if (!compressed) {
        const raw = await readFile(filePath);
        compressed = compressBuffer(raw, encoding, true);
        if (staticCompressedCache.size >= STATIC_COMPRESSED_CACHE_LIMIT) {
          const oldestKey = staticCompressedCache.keys().next().value;
          if (oldestKey) staticCompressedCache.delete(oldestKey);
        }
        staticCompressedCache.set(cacheKey, compressed);
      }
      baseHeaders["content-length"] = String(compressed.byteLength);
      res.writeHead(200, baseHeaders);
      res.end(compressed);
      return;
    }

    baseHeaders["content-length"] = String(resolvedStat.size);
    res.writeHead(200, baseHeaders);
    createReadStream(filePath).pipe(res);
  } catch {
    json(res, 404, { ok: false, error: "ASSET_NOT_FOUND" });
  }
}

type MiddlewareHandler = (req: IncomingMessage, res: ServerResponse, next: () => void) => void;
interface ViteController {
  middlewares: MiddlewareHandler;
  close: () => Promise<void>;
}

let shuttingDown = false;
let viteController: ViteController | null = null;
let viteInitError: Error | null = null;

async function createViteController(): Promise<ViteController | null> {
  if (process.env.NODE_ENV === "production") return null;
  const { createServer: createViteServer } = await import("vite");
  const vite = await createViteServer({
    configFile: resolve(process.cwd(), "vite.config.ts"),
    server: {
      middlewareMode: true,
      hmr: false,
      ws: false,
    },
    appType: "spa",
  });
  if (shuttingDown) {
    await vite.close().catch(() => undefined);
    return null;
  }
  return {
    middlewares: vite.middlewares,
    close: () => vite.close(),
  };
}

let vitePromise: Promise<ViteController | null> | null = null;

function getVitePromise(): Promise<ViteController | null> {
  if (vitePromise) return vitePromise;
  vitePromise = createViteController()
    .then((controller) => {
      viteController = controller;
      return controller;
    })
    .catch((error: unknown) => {
      viteInitError = error instanceof Error ? error : new Error(String(error));
      console.error("Failed to initialize Vite dev middleware:", viteInitError);
      return null;
    });
  return vitePromise;
}

async function route(request: IncomingMessage, res: ServerResponse): Promise<void> {
  let url: URL;
  try { url = getRequestUrl(request); }
  catch { return json(res, 400, { ok: false, error: "INVALID_URL" }); }

  if (url.pathname === "/api/health") {
    if (request.method !== "GET") return json(res, 405, { ok: false, error: "METHOD_NOT_ALLOWED" }, { allow: "GET" });
    return json(res, 200, { ok: true, service: "toko-sakala-api", runtime: "nodejs-cloud-run" });
  }
  if (url.pathname === "/api/ready") {
    if (request.method !== "GET") return json(res, 405, { ok: false, error: "METHOD_NOT_ALLOWED" }, { allow: "GET" });
    const backend = await resolveBackend();
    if (backend === "memory") {
      return json(res, 200, {
        ok: true,
        service: "toko-sakala-api",
        mode: "preview_in_memory",
        dependencies: { neon: "not_configured_in_memory_preview", schema: "ready" },
      });
    }
    const sql = database();
    if (!sql) {
      return json(res, 503, {
        ok: false,
        error: "DATABASE_NOT_CONFIGURED",
        dependencies: { neon: "not_configured", schema: "unknown" },
      });
    }
    try {
      const rows = await sql`
        SELECT
          to_regclass('toko_sakala.events') IS NOT NULL AS schema_ready,
          EXISTS (SELECT 1 FROM toko_sakala.stores WHERE store_key = ${STORE_KEY}) AS store_ready
      ` as unknown as Array<Record<string, unknown>>;
      const ready = Boolean(rows[0]?.schema_ready && rows[0]?.store_ready);
      return json(res, ready ? 200 : 503, {
        ok: ready,
        service: "toko-sakala-api",
        dependencies: { neon: "connected", schema: ready ? "ready" : "missing" },
      });
    } catch {
      return json(res, 503, {
        ok: false,
        error: "DATABASE_UNAVAILABLE",
        dependencies: { neon: "unreachable", schema: "unknown" },
      });
    }
  }
  if (url.pathname === "/api/auth/session") return handleOwnerSession(request, res, url);
  if (url.pathname === "/api/v1/events/batch") {
    if (!originAllowed(request, url)) return json(res, 403, { ok: false, error: "ORIGIN_NOT_ALLOWED" });
    return handleBatchEvents(request, res);
  }
  if (url.pathname === "/api/v1/events") {
    if (!originAllowed(request, url)) return json(res, 403, { ok: false, error: "ORIGIN_NOT_ALLOWED" });
    return handleEvents(request, res, url);
  }
  if (url.pathname === "/api/receipt-ocr") {
    if (!originAllowed(request, url)) return json(res, 403, { ok: false, error: "ORIGIN_NOT_ALLOWED" });
    return handleReceiptOcr(request, res);
  }
  if (url.pathname.startsWith("/api/")) return json(res, 404, { ok: false, error: "NOT_FOUND" });

  if (process.env.NODE_ENV !== "production") {
    const vite = viteController ?? (await getVitePromise());
    if (vite) {
      vite.middlewares(request, res, () => {
        void serveStatic(request, res, url);
      });
      return;
    }
    if (viteInitError) {
      return json(res, 503, { ok: false, error: "DEV_SERVER_INIT_FAILED" });
    }
  }
  return serveStatic(request, res, url);
}

function readCliArg(flag: string): string | undefined {
  const args = process.argv.slice(2);
  for (let index = 0; index < args.length; index += 1) {
    const entry = args[index];
    if (entry === flag) return args[index + 1];
    if (entry.startsWith(`${flag}=`)) return entry.slice(flag.length + 1);
  }
  return undefined;
}

const port = Number(process.env.PORT?.trim() || readCliArg("--port")?.trim() || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}
const host = process.env.HOST?.trim() || readCliArg("--host")?.trim() || "0.0.0.0";

const server = createServer((request, response) => {
  void route(request, response).catch(() => {
    if (!response.headersSent) json(response, 500, { ok: false, error: "INTERNAL_SERVER_ERROR" });
    else response.destroy();
  });
});

server.on("error", (error) => {
  console.error("TOKO SAKALA server error:", error);
  process.exit(1);
});

server.listen(port, host, () => {
  console.log(`TOKO SAKALA server listening on http://${host}:${port}`);
  if (process.env.NODE_ENV !== "production") {
    setImmediate(() => {
      if (!shuttingDown) void getVitePromise();
    });
  }
});

async function shutdown(): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  const forceExit = setTimeout(() => process.exit(0), 1_500);
  forceExit.unref();
  try {
    server.closeIdleConnections?.();
    await new Promise<void>((resolveClose) => {
      server.close(() => resolveClose());
      server.closeAllConnections?.();
    });
    if (viteController) {
      await viteController.close().catch(() => undefined);
    }
  } finally {
    clearTimeout(forceExit);
    process.exit(0);
  }
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    void shutdown();
  });
}
