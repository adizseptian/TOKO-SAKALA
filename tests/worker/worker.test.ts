import { beforeEach, describe, expect, it, vi } from "vitest";

const neonMock = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@neondatabase/serverless", () => ({
  neon: vi.fn(() => neonMock.query),
}));

import worker from "../../worker/index";

const ORIGIN = "https://preview.toko-sakala.test";
const OWNER_KEY = "preview-only-owner-key-with-sufficient-entropy";

type WorkerEnv = Parameters<typeof worker.fetch>[1];

function makeEnv(overrides: Record<string, unknown> = {}): WorkerEnv {
  return {
    NEON_DATABASE_URL: "postgresql://preview.invalid/test",
    TOKO_OWNER_API_KEY: OWNER_KEY,
    APP_ENV: "test",
    ASSETS: { fetch: vi.fn(async () => new Response("asset")) },
    ...overrides,
  } as WorkerEnv;
}

async function call(
  env: WorkerEnv,
  path: string,
  init: RequestInit = {},
  cookie?: string,
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has("origin")) headers.set("origin", ORIGIN);
  if (!headers.has("content-type") && init.body !== undefined) headers.set("content-type", "application/json");
  if (cookie) headers.set("cookie", cookie);
  return worker.fetch(new Request(`${ORIGIN}${path}`, { ...init, headers }), env);
}

async function login(env: WorkerEnv, key = OWNER_KEY): Promise<{ response: Response; cookie: string }> {
  const response = await call(env, "/api/auth/session", {
    method: "POST",
    body: JSON.stringify({ apiKey: key }),
  });
  const setCookie = response.headers.get("set-cookie") || "";
  return { response, cookie: setCookie.split(";")[0] };
}

function eventInput(overrides: Record<string, unknown> = {}) {
  const occurredAt = "2026-11-29T10:00:00.000Z";
  return {
    id: "event-expense-1",
    kind: "expense",
    occurredAt,
    occurredPrecision: "INSTANT",
    idempotencyKey: "idem-expense-0001",
    payload: {
      id: "expense-1",
      occurredAt,
      description: "Gas",
      amount: 5_000,
      sourceMoney: "LACI",
    },
    ...overrides,
  };
}

function batchInput(events = [eventInput()], expectedLastSeq = 0) {
  return { expectedLastSeq, events };
}

function savedEvent(input = eventInput()) {
  return {
    id: input.id,
    seq: 1,
    kind: input.kind,
    occurred_at: input.occurredAt,
    occurred_precision: input.occurredPrecision,
    recorded_at: "2026-11-29T10:00:01.000Z",
    payload: input.payload,
    supersedes_event_id: null,
    idempotency_key: input.idempotencyKey,
  };
}

describe("Worker transaction security and API contract", () => {
  beforeEach(() => {
    neonMock.query.mockReset();
    neonMock.query.mockResolvedValue([]);
  });

  it("creates an HttpOnly, Secure, SameSite=Strict owner session", async () => {
    const env = makeEnv();
    const { response, cookie } = await login(env);
    expect(response.status).toBe(200);
    expect(cookie).toContain("__Host-toko_sakala_session=");
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
    expect(response.headers.get("set-cookie")).toContain("Secure");
    expect(response.headers.get("set-cookie")).toContain("SameSite=Strict");
  });

  it("rejects malformed, extra-field, and invalid owner login payloads", async () => {
    const env = makeEnv();
    const malformed = await call(env, "/api/auth/session", {
      method: "POST",
      body: "{",
    });
    expect(malformed.status).toBe(400);

    const extraField = await call(env, "/api/auth/session", {
      method: "POST",
      body: JSON.stringify({ apiKey: OWNER_KEY, role: "admin" }),
    });
    expect(extraField.status).toBe(422);
    expect(extraField.headers.get("set-cookie")).toBeNull();

    const invalidType = await call(env, "/api/auth/session", {
      method: "POST",
      body: JSON.stringify({ apiKey: 12345 }),
    });
    expect(invalidType.status).toBe(422);
    expect(invalidType.headers.get("set-cookie")).toBeNull();

    const oversizedKey = await call(env, "/api/auth/session", {
      method: "POST",
      body: JSON.stringify({ apiKey: "x".repeat(513) }),
    });
    expect(oversizedKey.status).toBe(422);
  });

  it("rejects incorrect owner credentials and cross-origin login", async () => {
    const env = makeEnv();
    const wrong = await login(env, "wrong-owner-key");
    expect(wrong.response.status).toBe(401);
    const crossOrigin = await call(env, "/api/auth/session", {
      method: "POST",
      headers: { origin: "https://attacker.invalid" },
      body: JSON.stringify({ apiKey: OWNER_KEY }),
    });
    expect(crossOrigin.status).toBe(403);
  });

  it("rejects oversized authentication payloads before parsing", async () => {
    const env = makeEnv();
    const response = await call(env, "/api/auth/session", {
      method: "POST",
      body: JSON.stringify({ apiKey: "x".repeat(9_000) }),
    });
    expect(response.status).toBe(413);
  });

  it("does not expose events without a valid owner session", async () => {
    const env = makeEnv();
    const response = await call(env, "/api/v1/events?afterSeq=0");
    expect(response.status).toBe(401);
  });

  it("rejects malformed JSON and oversized transaction batches", async () => {
    const env = makeEnv();
    const { cookie } = await login(env);
    const malformed = await call(env, "/api/v1/events/batch", { method: "POST", body: "{" }, cookie);
    expect(malformed.status).toBe(400);
    const oversized = await call(env, "/api/v1/events/batch", {
      method: "POST",
      body: JSON.stringify({ padding: "x".repeat(512_100) }),
    }, cookie);
    expect(oversized.status).toBe(413);
  });

  it("rejects unknown payload fields instead of persisting unvalidated data", async () => {
    const env = makeEnv();
    const { cookie } = await login(env);
    const input = eventInput({ payload: { ...eventInput().payload, injected: "unexpected" } });
    const response = await call(env, "/api/v1/events/batch", {
      method: "POST",
      body: JSON.stringify(batchInput([input])),
    }, cookie);
    expect(response.status).toBe(422);
    expect(neonMock.query).not.toHaveBeenCalled();
  });

  it("rejects unknown top-level batch fields and duplicate IDs or idempotency keys", async () => {
    const env = makeEnv();
    const { cookie } = await login(env);
    const base = eventInput();
    const extra = await call(env, "/api/v1/events/batch", {
      method: "POST",
      body: JSON.stringify({ ...batchInput([base]), bypassValidation: true }),
    }, cookie);
    expect(extra.status).toBe(422);

    const duplicateKey = eventInput({ id: "event-expense-2" });
    const sameKey = await call(env, "/api/v1/events/batch", {
      method: "POST",
      body: JSON.stringify(batchInput([base, duplicateKey])),
    }, cookie);
    expect(sameKey.status).toBe(422);
    expect((await sameKey.json()).error).toBe("DUPLICATE_IDEMPOTENCY_KEY_IN_BATCH");

    const duplicateId = eventInput({ idempotencyKey: "idem-expense-0002" });
    const sameId = await call(env, "/api/v1/events/batch", {
      method: "POST",
      body: JSON.stringify(batchInput([base, duplicateId])),
    }, cookie);
    expect(sameId.status).toBe(422);
    expect((await sameId.json()).error).toBe("DUPLICATE_EVENT_ID_IN_BATCH");
    expect(neonMock.query).not.toHaveBeenCalled();
  });

  it("rejects mismatched event and payload timestamps", async () => {
    const env = makeEnv();
    const { cookie } = await login(env);
    const input = eventInput({ occurredAt: "2026-11-29T11:00:00.000Z" });
    const response = await call(env, "/api/v1/events/batch", {
      method: "POST",
      body: JSON.stringify(batchInput([input])),
    }, cookie);
    expect(response.status).toBe(422);
    expect(neonMock.query).not.toHaveBeenCalled();
  });

  it("fails closed when Preview has no explicit Neon branch identity", async () => {
    const env = makeEnv({ APP_ENV: "preview" });
    const { cookie } = await login(env);
    const response = await call(env, "/api/v1/events/batch", {
      method: "POST",
      body: JSON.stringify(batchInput()),
    }, cookie);
    expect(response.status).toBe(503);
    expect((await response.json()).error).toBe("PREVIEW_DATABASE_ISOLATION_REQUIRED");
    expect(neonMock.query).not.toHaveBeenCalled();
  });

  it("fails closed when the connected Preview database has no matching guard row", async () => {
    const env = makeEnv({ APP_ENV: "preview", PREVIEW_NEON_BRANCH_ID: "br-preview-test" });
    const { cookie } = await login(env);
    neonMock.query.mockResolvedValue([]);
    const response = await call(env, "/api/v1/events/batch", {
      method: "POST",
      body: JSON.stringify(batchInput()),
    }, cookie);
    expect(response.status).toBe(503);
    expect((await response.json()).error).toBe("PREVIEW_DATABASE_ISOLATION_REQUIRED");
    expect(neonMock.query).toHaveBeenCalledTimes(1);
  });

  it("appends a validated batch and returns the committed sequence", async () => {
    const env = makeEnv();
    const { cookie } = await login(env);
    const input = eventInput();
    neonMock.query.mockResolvedValue([{ result: {
      ok: true, duplicate: false, lastSeq: 1, events: [savedEvent(input)],
    } }]);
    const response = await call(env, "/api/v1/events/batch", {
      method: "POST",
      body: JSON.stringify(batchInput([input], 0)),
    }, cookie);
    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.lastSeq).toBe(1);
    expect(body.events).toHaveLength(1);
    expect(neonMock.query).toHaveBeenCalledTimes(1);
  });

  it("returns an idempotent retry as HTTP 200 without creating a second event", async () => {
    const env = makeEnv();
    const { cookie } = await login(env);
    const input = eventInput();
    neonMock.query.mockResolvedValue([{ result: {
      ok: true, duplicate: true, lastSeq: 1, events: [savedEvent(input)],
    } }]);
    const response = await call(env, "/api/v1/events/batch", {
      method: "POST",
      body: JSON.stringify(batchInput([input], 0)),
    }, cookie);
    expect(response.status).toBe(200);
    expect((await response.json()).duplicate).toBe(true);
  });

  it("maps sequence and closed-period conflicts to HTTP 409", async () => {
    const env = makeEnv();
    const { cookie } = await login(env);
    neonMock.query.mockRejectedValueOnce(new Error("TS_SEQUENCE_CONFLICT"));
    const sequence = await call(env, "/api/v1/events/batch", {
      method: "POST", body: JSON.stringify(batchInput()),
    }, cookie);
    expect(sequence.status).toBe(409);
    expect((await sequence.json()).error).toBe("SEQUENCE_CONFLICT");

    neonMock.query.mockRejectedValueOnce(new Error("TS_CLOSED_PERIOD_IMMUTABLE"));
    const period = await call(env, "/api/v1/events/batch", {
      method: "POST", body: JSON.stringify(batchInput()),
    }, cookie);
    expect(period.status).toBe(409);
    expect((await period.json()).error).toBe("TS_CLOSED_PERIOD_IMMUTABLE");
  });

  it("maps an event primary-key collision to an explicit HTTP 409 conflict", async () => {
    const env = makeEnv();
    const { cookie } = await login(env);
    neonMock.query.mockRejectedValue(new Error('duplicate key value violates unique constraint "events_pkey"'));
    const response = await call(env, "/api/v1/events/batch", {
      method: "POST", body: JSON.stringify(batchInput()),
    }, cookie);
    expect(response.status).toBe(409);
    expect((await response.json()).error).toBe("EVENT_ID_ALREADY_EXISTS");
  });

  it("does not leak database errors when the transaction request fails", async () => {
    const env = makeEnv();
    const { cookie } = await login(env);
    neonMock.query.mockRejectedValue(new Error("connection string secret must not be exposed"));
    const response = await call(env, "/api/v1/events/batch", {
      method: "POST", body: JSON.stringify(batchInput()),
    }, cookie);
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.error).toBe("DATABASE_OPERATION_FAILED");
    expect(JSON.stringify(body)).not.toContain("connection string");
  });

  it("normalizes payloads and produces the same hash regardless of input key order", async () => {
    const env = makeEnv();
    const { cookie } = await login(env);
    const first = eventInput();
    const second = eventInput({ payload: {
      sourceMoney: "LACI",
      amount: 5_000,
      description: "Gas",
      occurredAt: first.occurredAt,
      id: "expense-1",
    } });
    neonMock.query.mockResolvedValue([{ result: {
      ok: true, duplicate: false, lastSeq: 1, events: [savedEvent(first)],
    } }]);
    await call(env, "/api/v1/events/batch", { method: "POST", body: JSON.stringify(batchInput([first])) }, cookie);
    await call(env, "/api/v1/events/batch", { method: "POST", body: JSON.stringify(batchInput([second])) }, cookie);
    const firstEvents = JSON.parse(neonMock.query.mock.calls[0][3] as string);
    const secondEvents = JSON.parse(neonMock.query.mock.calls[1][3] as string);
    expect(firstEvents[0].payloadSha256).toBe(secondEvents[0].payloadSha256);
  });
});
