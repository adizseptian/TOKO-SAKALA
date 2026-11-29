import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockSql } = vi.hoisted(() => ({ mockSql: vi.fn() }));

vi.mock("@neondatabase/serverless", () => ({
  neon: vi.fn(() => (...args: unknown[]) => mockSql(...args)),
}));

import worker from "../../worker/index";

const ORIGIN = "https://preview.toko-sakala.test";
const OWNER_KEY = "test-owner-access-key";
const DATABASE_URL = "postgresql://test.invalid/test";
const baseEnv = {
  TOKO_OWNER_API_KEY: OWNER_KEY,
  NEON_DATABASE_URL: DATABASE_URL,
  ASSETS: { fetch: vi.fn(async () => new Response("asset")) },
};
const env = baseEnv as never;

function request(path: string, init: RequestInit = {}) {
  return new Request(new URL(path, ORIGIN), init);
}

async function ownerCookie(): Promise<string> {
  const response = await worker.fetch(request("/api/auth/session", {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/json" },
    body: JSON.stringify({ apiKey: OWNER_KEY }),
  }), env);
  expect(response.status).toBe(200);
  const cookie = response.headers.get("set-cookie");
  expect(cookie).toContain("HttpOnly");
  expect(cookie).toContain("Secure");
  expect(cookie).toContain("SameSite=Strict");
  return cookie!.split(";")[0];
}

function validPurchaseEvent(overrides: Record<string, unknown> = {}) {
  const occurredAt = "2026-11-29T08:00:00.000Z";
  return {
    id: "purchase:purchase-1:0000000000000000",
    kind: "purchase",
    occurredAt,
    occurredPrecision: "INSTANT",
    idempotencyKey: "ts:purchase-1-unique",
    payload: {
      id: "purchase-1",
      occurredAt,
      productId: "product-1",
      packs: 1,
      unitsPerPack: 24,
      totalCost: 24000,
      sourceMoney: "SETORAN",
    },
    ...overrides,
  };
}

async function postBatch(cookie: string, events: unknown[], expectedLastSeq = 0, targetEnv = env) {
  return worker.fetch(request("/api/v1/events/batch", {
    method: "POST",
    headers: {
      origin: ORIGIN,
      cookie,
      "content-type": "application/json",
    },
    body: JSON.stringify({ expectedLastSeq, events }),
  }), targetEnv);
}

describe("Cloudflare Worker P0 transaction boundary", () => {
  beforeEach(() => {
    mockSql.mockReset();
  });

  it("fails closed when transaction writes have no owner session", async () => {
    const response = await worker.fetch(request("/api/v1/events/batch", {
      method: "POST",
      headers: { origin: ORIGIN, "content-type": "application/json" },
      body: JSON.stringify({ expectedLastSeq: 0, events: [validPurchaseEvent()] }),
    }), env);

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ ok: false, error: "OWNER_SESSION_REQUIRED" });
    expect(mockSql).not.toHaveBeenCalled();
  });

  it("rejects cross-origin transaction writes before database access", async () => {
    const cookie = await ownerCookie();
    const response = await worker.fetch(request("/api/v1/events/batch", {
      method: "POST",
      headers: {
        origin: "https://attacker.invalid",
        cookie,
        "content-type": "application/json",
      },
      body: JSON.stringify({ expectedLastSeq: 0, events: [validPurchaseEvent()] }),
    }), env);

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: "ORIGIN_NOT_ALLOWED" });
    expect(mockSql).not.toHaveBeenCalled();
  });

  it("rejects malformed purchase payloads instead of accepting arbitrary JSON", async () => {
    const cookie = await ownerCookie();
    const event = validPurchaseEvent({
      payload: {
        id: "purchase-1",
        occurredAt: "2026-11-29T08:00:00.000Z",
        productId: "product-1",
        packs: 1,
        totalCost: "dua puluh empat ribu",
      },
    });
    const response = await postBatch(cookie, [event]);

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ ok: false, error: "VALIDATION_FAILED" });
    expect(mockSql).not.toHaveBeenCalled();
  });

  it("rejects an envelope timestamp that differs from the domain payload timestamp", async () => {
    const cookie = await ownerCookie();
    const event = validPurchaseEvent({ occurredAt: "2026-11-29T09:00:00.000Z" });
    const response = await postBatch(cookie, [event]);

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ ok: false, error: "VALIDATION_FAILED" });
    expect(mockSql).not.toHaveBeenCalled();
  });

  it("rejects duplicate idempotency keys within one batch before database access", async () => {
    const cookie = await ownerCookie();
    const first = validPurchaseEvent();
    const second = validPurchaseEvent({ id: "purchase:purchase-2:0000000000000000" });
    const response = await postBatch(cookie, [first, second]);

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ error: "DUPLICATE_IDEMPOTENCY_KEY_IN_BATCH" });
    expect(mockSql).not.toHaveBeenCalled();
  });

  it("returns the database duplicate result as a successful idempotent retry", async () => {
    const cookie = await ownerCookie();
    mockSql.mockResolvedValueOnce([{
      result: {
        ok: true,
        duplicate: true,
        lastSeq: 7,
        events: [{ id: "purchase:purchase-1:0000000000000000", seq: 7, kind: "purchase" }],
      },
    }]);

    const response = await postBatch(cookie, [validPurchaseEvent()], 0);

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, duplicate: true, lastSeq: 7 });
    expect(mockSql).toHaveBeenCalledTimes(1);
  });

  it("maps stale sequence conflicts to HTTP 409 without reporting success", async () => {
    const cookie = await ownerCookie();
    mockSql.mockRejectedValueOnce(new Error("TS_SEQUENCE_CONFLICT"));

    const response = await postBatch(cookie, [validPurchaseEvent()], 2);

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ ok: false, error: "SEQUENCE_CONFLICT" });
  });

  it("returns a controlled failure when the database is unavailable", async () => {
    const cookie = await ownerCookie();
    mockSql.mockRejectedValueOnce(new Error("network connection failed"));

    const response = await postBatch(cookie, [validPurchaseEvent()]);

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ ok: false, error: "DATABASE_OPERATION_FAILED" });
  });

  it("rejects corrections that do not match the required immutable-period contract", async () => {
    const cookie = await ownerCookie();
    const event = {
      id: "correction:correction-1:0000000000000000",
      kind: "correction",
      occurredAt: "2026-11-29T08:00:00.000Z",
      occurredPrecision: "INSTANT",
      idempotencyKey: "ts:correction-invalid",
      payload: {
        id: "correction-1",
        occurredAt: "2026-11-29T08:00:00.000Z",
        targetType: "PURCHASE",
        targetId: "purchase-1",
        reason: "Koreksi nota",
        previousValueJson: "{}",
        newValueJson: "{}",
      },
    };
    const response = await postBatch(cookie, [event]);

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ ok: false, error: "VALIDATION_FAILED" });
    expect(mockSql).not.toHaveBeenCalled();
  });

  it("maps database period-overlap rejection to HTTP 409", async () => {
    const cookie = await ownerCookie();
    const event = {
      id: "period_closed:period-2:0000000000000000",
      kind: "period_closed",
      occurredAt: "2026-12-07T00:00:00.000Z",
      occurredPrecision: "INSTANT",
      idempotencyKey: "ts:period-2-unique",
      payload: {
        id: "period-2",
        periodStart: "2026-11-30T00:00:00.000Z",
        periodEnd: "2026-12-06T23:59:59.999Z",
        closedAt: "2026-12-07T00:00:00.000Z",
        totalSales: 100000,
        totalExpenses: 10000,
        totalDeposits: 90000,
        finalCashBalance: 0,
        isLocked: true,
      },
    };
    mockSql.mockRejectedValueOnce(new Error("TS_CLOSED_PERIOD_OVERLAP"));

    const response = await postBatch(cookie, [event]);

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ ok: false, error: "TS_CLOSED_PERIOD_OVERLAP" });
    expect(mockSql).toHaveBeenCalledTimes(1);
  });

  it("maps a correction with valid shape but missing target to HTTP 409", async () => {
    const cookie = await ownerCookie();
    const occurredAt = "2026-12-08T08:00:00.000Z";
    const event = {
      id: "correction:correction-2:0000000000000000",
      kind: "correction",
      occurredAt,
      occurredPrecision: "INSTANT",
      idempotencyKey: "ts:correction-2-unique",
      payload: {
        id: "correction-2",
        occurredAt,
        targetType: "PURCHASE",
        targetId: "purchase-missing",
        closedPeriodId: "period-1",
        reason: "Koreksi nota salah",
        previousValueJson: JSON.stringify({ totalCost: 24000 }),
        newValueJson: JSON.stringify({ totalCost: 26000 }),
      },
    };
    mockSql.mockRejectedValueOnce(new Error("TS_CORRECTION_TARGET_NOT_FOUND"));

    const response = await postBatch(cookie, [event]);

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ ok: false, error: "TS_CORRECTION_TARGET_NOT_FOUND" });
    expect(mockSql).toHaveBeenCalledTimes(1);
  });

  it("rejects reuse of an idempotency key with a different payload", async () => {
    const cookie = await ownerCookie();
    mockSql.mockRejectedValueOnce(new Error("TS_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD"));

    const response = await postBatch(cookie, [validPurchaseEvent()]);

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: "IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD",
    });
  });

  it("blocks Preview readiness when the expected Neon branch ID is missing", async () => {
    const unconfiguredPreview = { ...baseEnv, APP_ENV: "preview" } as never;
    const response = await worker.fetch(request("/api/ready"), unconfiguredPreview);

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: "PREVIEW_DATABASE_ISOLATION_REQUIRED",
    });
    expect(mockSql).not.toHaveBeenCalled();
  });

  it("blocks Preview readiness when the connected database has a different branch marker", async () => {
    const previewEnv = {
      ...baseEnv,
      APP_ENV: "preview",
      PREVIEW_NEON_BRANCH_ID: "br-preview-expected",
    } as never;
    mockSql.mockResolvedValueOnce([{
      branch_id: "br-production-or-other",
      environment: "PREVIEW",
    }]);

    const response = await worker.fetch(request("/api/ready"), previewEnv);

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: "PREVIEW_DATABASE_ISOLATION_REQUIRED",
    });
    expect(mockSql).toHaveBeenCalledTimes(1);
  });

  it("blocks Preview transaction writes before append when the Neon branch marker mismatches", async () => {
    const cookie = await ownerCookie();
    const previewEnv = {
      ...baseEnv,
      APP_ENV: "preview",
      PREVIEW_NEON_BRANCH_ID: "br-preview-expected",
    } as never;
    mockSql.mockResolvedValueOnce([{
      branch_id: "br-production-or-other",
      environment: "PREVIEW",
    }]);

    const response = await postBatch(cookie, [validPurchaseEvent()], 0, previewEnv);

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: "PREVIEW_DATABASE_ISOLATION_REQUIRED",
    });
    expect(mockSql).toHaveBeenCalledTimes(1);
  });

  it("allows Preview readiness only when the Neon branch marker exactly matches", async () => {
    const previewEnv = {
      ...baseEnv,
      APP_ENV: "preview",
      PREVIEW_NEON_BRANCH_ID: "br-preview-safe",
    } as never;
    mockSql
      .mockResolvedValueOnce([{ branch_id: "br-preview-safe", environment: "PREVIEW" }])
      .mockResolvedValueOnce([{ schema_ready: true, store_ready: true }]);

    const response = await worker.fetch(request("/api/ready"), previewEnv);

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      ok: true,
      dependencies: { schema: "ready" },
    });
    expect(mockSql).toHaveBeenCalledTimes(2);
  });

  it("returns the owner session cookie as HttpOnly, Secure and SameSite=Strict", async () => {
    const response = await worker.fetch(request("/api/auth/session", {
      method: "POST",
      headers: { origin: ORIGIN, "content-type": "application/json" },
      body: JSON.stringify({ apiKey: OWNER_KEY }),
    }), env);
    const cookie = response.headers.get("set-cookie") || "";

    expect(response.status).toBe(200);
    expect(cookie).toContain("__Host-toko_sakala_session=");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Strict");
  });
});
