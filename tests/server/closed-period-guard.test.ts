import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { InMemoryLedgerStore } from "../../apps/server/src/inMemoryLedger";

function sha256(payload: Record<string, unknown>): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function makeClosedPeriodPayload(overrides: Record<string, unknown> = {}) {
  return {
    id: "close-1",
    periodStart: "2026-11-01T00:00:00.000Z",
    periodEnd: "2026-11-07T23:59:59.000Z",
    closedAt: "2026-11-08T00:00:00.000Z",
    totalSales: 100000,
    totalExpenses: 10000,
    totalDeposits: 90000,
    finalCashBalance: 0,
    isLocked: true,
    ...overrides,
  };
}

describe("InMemoryLedgerStore closed-period enforcement", () => {
  it("rejects overlapping closed periods and blocks standard backdated mutations inside a closed range", () => {
    const store = new InMemoryLedgerStore();

    const close1 = makeClosedPeriodPayload();
    store.appendEvent({
      id: "evt-close-1",
      kind: "period_closed",
      occurredAt: close1.closedAt,
      occurredPrecision: "INSTANT",
      idempotencyKey: "k-close-1",
      payload: close1,
      payloadSha256: sha256(close1),
      supersedesEventId: null,
    });

    // Duplicate ID / immutable snapshot blocked
    expect(() =>
      store.appendEvent({
        id: "evt-close-1-dup",
        kind: "period_closed",
        occurredAt: close1.closedAt,
        occurredPrecision: "INSTANT",
        idempotencyKey: "k-close-1-dup",
        payload: close1,
        payloadSha256: sha256(close1),
        supersedesEventId: null,
      })
    ).toThrow("TS_CLOSED_PERIOD_IMMUTABLE");

    // Overlapping closed range blocked
    const overlapClose = makeClosedPeriodPayload({
      id: "close-2",
      periodStart: "2026-11-07T12:00:00.000Z",
      periodEnd: "2026-11-10T23:59:59.000Z",
      closedAt: "2026-11-11T00:00:00.000Z",
    });
    expect(() =>
      store.appendEvent({
        id: "evt-close-2",
        kind: "period_closed",
        occurredAt: overlapClose.closedAt,
        occurredPrecision: "INSTANT",
        idempotencyKey: "k-close-2",
        payload: overlapClose,
        payloadSha256: sha256(overlapClose),
        supersedesEventId: null,
      })
    ).toThrow("TS_CLOSED_PERIOD_OVERLAP");

    // Backdated expense inside locked window blocked
    const backdatedExpense = {
      id: "exp-backdated",
      occurredAt: "2026-11-04T10:00:00.000Z",
      description: "Backdated gas",
      amount: 5000,
      sourceMoney: "LACI",
    };
    expect(() =>
      store.appendEvent({
        id: "evt-exp-backdated",
        kind: "expense",
        occurredAt: backdatedExpense.occurredAt,
        occurredPrecision: "INSTANT",
        idempotencyKey: "k-exp-backdated",
        payload: backdatedExpense,
        payloadSha256: sha256(backdatedExpense),
        supersedesEventId: null,
      })
    ).toThrow("TS_CLOSED_PERIOD_MUTATION_BLOCKED");

    // Current-period expense after periodEnd succeeds
    const validExpense = {
      id: "exp-open",
      occurredAt: "2026-11-08T10:00:00.000Z",
      description: "Open gas",
      amount: 5000,
      sourceMoney: "LACI",
    };
    const res = store.appendEvent({
      id: "evt-exp-open",
      kind: "expense",
      occurredAt: validExpense.occurredAt,
      occurredPrecision: "INSTANT",
      idempotencyKey: "k-exp-open",
      payload: validExpense,
      payloadSha256: sha256(validExpense),
      supersedesEventId: null,
    });
    expect(res.ok).toBe(true);
  });

  it("permits post-close Undo (superseding record_removed) and Redo (superseding Undo) while blocking arbitrary post-close deletion", () => {
    const store = new InMemoryLedgerStore();

    // 1. Original expense recorded and deleted before closing
    const exp = {
      id: "exp-1",
      occurredAt: "2026-11-02T09:00:00.000Z",
      description: "Es batu",
      amount: 6000,
      sourceMoney: "LACI",
    };
    store.appendEvent({
      id: "evt-exp-1",
      kind: "expense",
      occurredAt: exp.occurredAt,
      occurredPrecision: "INSTANT",
      idempotencyKey: "k-exp-1",
      payload: exp,
      payloadSha256: sha256(exp),
      supersedesEventId: null,
    });

    const delPayload = {
      targetType: "expense",
      targetId: "exp-1",
      category: "operasional",
      label: "Biaya: Es batu",
      amount: 6000,
    };
    store.appendEvent({
      id: "evt-del-1",
      kind: "record_removed",
      occurredAt: "2026-11-02T10:00:00.000Z",
      occurredPrecision: "INSTANT",
      idempotencyKey: "k-del-1",
      payload: delPayload,
      payloadSha256: sha256(delPayload),
      supersedesEventId: "evt-exp-1",
    });

    // Also add another expense that was NOT deleted before closing
    const exp2 = {
      id: "exp-2",
      occurredAt: "2026-11-03T09:00:00.000Z",
      description: "Plastik",
      amount: 4000,
      sourceMoney: "LACI",
    };
    store.appendEvent({
      id: "evt-exp-2",
      kind: "expense",
      occurredAt: exp2.occurredAt,
      occurredPrecision: "INSTANT",
      idempotencyKey: "k-exp-2",
      payload: exp2,
      payloadSha256: sha256(exp2),
      supersedesEventId: null,
    });

    // 2. Close the period
    const close = makeClosedPeriodPayload();
    store.appendEvent({
      id: "evt-close-1",
      kind: "period_closed",
      occurredAt: close.closedAt,
      occurredPrecision: "INSTANT",
      idempotencyKey: "k-close",
      payload: close,
      payloadSha256: sha256(close),
      supersedesEventId: null,
    });

    // Arbitrary deletion of exp-2 inside closed period is blocked
    const badDelete = { targetType: "expense", targetId: "exp-2" };
    expect(() =>
      store.appendEvent({
        id: "evt-bad-del",
        kind: "record_removed",
        occurredAt: "2026-11-08T09:00:00.000Z",
        occurredPrecision: "INSTANT",
        idempotencyKey: "k-bad-del",
        payload: badDelete,
        payloadSha256: sha256(badDelete),
        supersedesEventId: "evt-exp-2",
      })
    ).toThrow("TS_CLOSED_PERIOD_MUTATION_BLOCKED");

    // 3. Post-close Undo of exp-1 (superseding evt-del-1) succeeds
    const undoRes = store.appendEvent({
      id: "evt-undo-1",
      kind: "expense",
      occurredAt: exp.occurredAt,
      occurredPrecision: "INSTANT",
      idempotencyKey: "k-undo-1",
      payload: exp,
      payloadSha256: sha256(exp),
      supersedesEventId: "evt-del-1",
    });
    expect(undoRes.ok).toBe(true);

    // 4. Post-close Redo of exp-1 (action REDO_DELETE superseding evt-undo-1) succeeds
    const redoPayload = {
      ...delPayload,
      action: "REDO_DELETE",
      reason: "Hapus kembali setelah diperiksa",
    };
    const redoRes = store.appendEvent({
      id: "evt-redo-1",
      kind: "record_removed",
      occurredAt: "2026-11-08T09:05:00.000Z",
      occurredPrecision: "INSTANT",
      idempotencyKey: "k-redo-1",
      payload: redoPayload,
      payloadSha256: sha256(redoPayload),
      supersedesEventId: "evt-undo-1",
    });
    expect(redoRes.ok).toBe(true);
  });
});
