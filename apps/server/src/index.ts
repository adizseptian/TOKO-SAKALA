import "dotenv/config";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { access, stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { extname, resolve, sep } from "node:path";
import { neon } from "@neondatabase/serverless";
import { BatchInputSchema, EventInputSchema } from "./contracts.js";
import { InMemoryLedgerStore } from "./inMemoryLedger.js";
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

function json(res: ServerResponse, status: number, payload: unknown, headers: Record<string, string> = {}): void {
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    ...headers,
  });
  res.end(JSON.stringify(payload));
}

function getRequestUrl(request: IncomingMessage): URL {
  const forwardedProto = request.headers["x-forwarded-proto"];
  const protocol = (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto)?.split(",")[0]?.trim()
    || "http";
  const forwardedHost = request.headers["x-forwarded-host"];
  const host = (Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost)?.split(",")[0]?.trim()
    || request.headers.host
    || "localhost";
  return new URL(request.url || "/", `${protocol}://${host}`);
}

function originAllowed(request: IncomingMessage, url: URL): boolean {
  const origin = request.headers.origin;
  return !origin || origin === url.origin;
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

async function sha256(value: string): Promise<string> {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function integrityErrorCode(message: string): string | null {
  const codes = [
    "TS_CLOSED_PERIOD_INVALID", "TS_CLOSED_PERIOD_INVALID_RANGE", "TS_CLOSED_PERIOD_IMMUTABLE",
    "TS_CLOSED_PERIOD_OVERLAP", "TS_CORRECTION_PERIOD_REQUIRED", "TS_CORRECTION_PERIOD_NOT_FOUND",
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
      payloadSha256: await sha256(JSON.stringify({
        kind: event.kind,
        occurredAt: event.occurredAt,
        occurredPrecision: event.occurredPrecision,
        payload: event.payload,
        supersedesEventId: event.supersedesEventId ?? null,
      })),
      supersedesEventId: event.supersedesEventId ?? null,
    })));

    const backend = await resolveBackend();
    if (backend === "memory") {
      const result = memoryLedger.appendEventsBatch(input.expectedLastSeq, events);
      return json(res, result.duplicate ? 200 : 201, result);
    }

    const sql = database();
    if (!sql) return json(res, 503, { ok: false, error: "DATABASE_NOT_CONFIGURED" });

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
      return json(res, 200, {
        ok: true,
        events: rows,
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
    const payloadHash = await sha256(JSON.stringify({
      kind: input.kind,
      occurredAt: input.occurredAt,
      occurredPrecision: input.occurredPrecision,
      payload: input.payload,
      supersedesEventId: input.supersedesEventId ?? null,
    }));

    if (!sql) {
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
  const requestedPath = decodeURIComponent(url.pathname);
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
    const extension = extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[extension] || "application/octet-stream";
    const isHtml = extension === ".html";
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      "content-type": contentType,
      "cache-control": isHtml ? "no-store" : "public, max-age=31536000, immutable",
    });
    createReadStream(filePath).pipe(res);
  } catch {
    json(res, 404, { ok: false, error: "ASSET_NOT_FOUND" });
  }
}

type MiddlewareHandler = (req: IncomingMessage, res: ServerResponse, next: () => void) => void;

async function createViteMiddleware(): Promise<MiddlewareHandler | null> {
  if (process.env.NODE_ENV === "production") return null;
  const { createServer: createViteServer } = await import("vite");
  const vite = await createViteServer({
    configFile: resolve(process.cwd(), "vite.config.ts"),
    server: {
      middlewareMode: true,
      hmr: false,
    },
    appType: "spa",
  });
  return vite.middlewares;
}

async function route(
  request: IncomingMessage,
  res: ServerResponse,
  viteMiddlewares: MiddlewareHandler | null,
): Promise<void> {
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
  if (url.pathname.startsWith("/api/")) return json(res, 404, { ok: false, error: "NOT_FOUND" });

  if (viteMiddlewares) {
    viteMiddlewares(request, res, () => {
      void serveStatic(request, res, url);
    });
    return;
  }
  return serveStatic(request, res, url);
}

const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}

const viteMiddlewares = await createViteMiddleware();

const server = createServer((request, response) => {
  void route(request, response, viteMiddlewares).catch(() => {
    if (!response.headersSent) json(response, 500, { ok: false, error: "INTERNAL_SERVER_ERROR" });
    else response.destroy();
  });
});

server.listen(port, "0.0.0.0", () => {
  console.log(`TOKO SAKALA server listening on port ${port}`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
