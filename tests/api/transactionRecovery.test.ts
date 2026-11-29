import { describe, expect, it } from "vitest";
import { classifyTransactionRecovery } from "@/api/transactionRecovery";

const pending = [
  {
    id: "purchase:1:hash1", kind: "purchase", idempotencyKey: "ts:hash1",
    occurredAt: "2026-11-29T08:00:00.000Z", payload: { id: "purchase-1", productId: "p1", totalCost: 24000 },
    supersedesEventId: null,
  },
  {
    id: "expense:2:hash2", kind: "expense", idempotencyKey: "ts:hash2",
    occurredAt: "2026-11-29T09:00:00.000Z", payload: { id: "expense-2", amount: 5000 },
    supersedesEventId: null,
  },
];

describe("ambiguous transaction write recovery", () => {
  it("confirms commit only when every event matches its ID, kind and idempotency key", () => {
    const persisted = [
      {
        id: "purchase:1:hash1", kind: "purchase", idempotency_key: "ts:hash1",
        occurred_at: "2026-11-29T08:00:00.000Z", payload: { productId: "p1", totalCost: 24000, id: "purchase-1" },
        supersedes_event_id: null,
      },
      {
        id: "expense:2:hash2", kind: "expense", idempotency_key: "ts:hash2",
        occurred_at: "2026-11-29T09:00:00.000Z", payload: { amount: 5000, id: "expense-2" },
        supersedes_event_id: null,
      },
    ];
    expect(classifyTransactionRecovery(pending, persisted)).toBe("COMMITTED");
  });

  it("treats omitted JSON fields and undefined object properties as the same payload", () => {
    const expected = [{
      id: "purchase:undefined:hash", kind: "purchase", idempotencyKey: "ts:undefined",
      occurredAt: "2026-11-29T08:00:00.000Z",
      payload: { id: "purchase-undefined", productId: "p1", note: undefined, totalCost: 24000 },
      supersedesEventId: null,
    }];
    const persisted = [{
      id: "purchase:undefined:hash", kind: "purchase", idempotency_key: "ts:undefined",
      occurred_at: "2026-11-29T08:00:00.000Z",
      payload: { id: "purchase-undefined", productId: "p1", totalCost: 24000 },
      supersedes_event_id: null,
    }];
    expect(classifyTransactionRecovery(expected, persisted)).toBe("COMMITTED");
  });

  it("confirms no commit when none of the attempted events is in the ledger", () => {
    expect(classifyTransactionRecovery(pending, [])).toBe("NOT_COMMITTED");
  });

  it("never treats a partial batch as a successful commit", () => {
    const persisted = [
      {
        id: "purchase:1:hash1", kind: "purchase", idempotency_key: "ts:hash1",
        occurred_at: "2026-11-29T08:00:00.000Z", payload: { id: "purchase-1", productId: "p1", totalCost: 24000 },
        supersedes_event_id: null,
      },
    ];
    expect(classifyTransactionRecovery(pending, persisted)).toBe("PARTIAL_OR_CONFLICT");
  });

  it("detects an idempotency key reused by a different event", () => {
    const persisted = [
      {
        id: "purchase:other:hash", kind: "purchase", idempotency_key: "ts:hash1",
        occurred_at: "2026-11-29T08:00:00.000Z", payload: { id: "purchase-1", productId: "p1", totalCost: 24000 },
        supersedes_event_id: null,
      },
    ];
    expect(classifyTransactionRecovery([pending[0]], persisted)).toBe("PARTIAL_OR_CONFLICT");
  });

  it("treats undefined optional payload properties as absent after JSON transport", () => {
    const expected = [{
      ...pending[0],
      payload: { ...pending[0].payload, receiptRef: undefined },
    }];
    const persisted = [{
      id: "purchase:1:hash1", kind: "purchase", idempotency_key: "ts:hash1",
      occurred_at: "2026-11-29T08:00:00.000Z",
      payload: { id: "purchase-1", productId: "p1", totalCost: 24000 },
      supersedes_event_id: null,
    }];
    expect(classifyTransactionRecovery(expected, persisted)).toBe("COMMITTED");
  });

  it("does not confirm the same event ID and key when the payload differs", () => {
    const persisted = [{
      id: "purchase:1:hash1", kind: "purchase", idempotency_key: "ts:hash1",
      occurred_at: "2026-11-29T08:00:00.000Z",
      payload: { id: "purchase-1", productId: "p1", totalCost: 99000 },
      supersedes_event_id: null,
    }];
    expect(classifyTransactionRecovery([pending[0]], persisted)).toBe("PARTIAL_OR_CONFLICT");
  });

  it("does not confirm an event when the superseded historical event differs", () => {
    const expected = { ...pending[0], supersedesEventId: "purchase:old" };
    const persisted = [{
      id: "purchase:1:hash1", kind: "purchase", idempotency_key: "ts:hash1",
      occurred_at: "2026-11-29T08:00:00.000Z", payload: expected.payload,
      supersedes_event_id: null,
    }];
    expect(classifyTransactionRecovery([expected], persisted)).toBe("PARTIAL_OR_CONFLICT");
  });

  it("does not confirm the same event ID with a changed kind", () => {
    const persisted = [
      {
        id: "purchase:1:hash1", kind: "expense", idempotency_key: "ts:hash1",
        occurred_at: "2026-11-29T08:00:00.000Z", payload: { id: "purchase-1", productId: "p1", totalCost: 24000 },
        supersedes_event_id: null,
      },
    ];
    expect(classifyTransactionRecovery([pending[0]], persisted)).toBe("PARTIAL_OR_CONFLICT");
  });
});
