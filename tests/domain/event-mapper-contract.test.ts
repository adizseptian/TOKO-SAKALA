import { describe, expect, it } from "vitest";
import { createDefaultPayload } from "@/storage/storageAdapter";
import { eventsToPayload, payloadToEvents } from "@/domain/eventMapper";

describe("Neon event contract", () => {
  it("marks records without an occurrence timestamp as NOT_APPLICABLE", () => {
    const events = payloadToEvents(createDefaultPayload());
    const timeless = events.filter(event => event.occurredAt === null);
    expect(timeless.length).toBeGreaterThan(0);
    expect(timeless.every(event => event.occurredPrecision === "NOT_APPLICABLE")).toBe(true);
  });

  it("rebuilds a payload without applying a reviewed duplicate event", () => {
    const payload = createDefaultPayload();
    const now = "2026-11-28T10:00:00.000Z";
    payload.otherIncomes = [{
      id: "income-canonical",
      occurredAt: now,
      name: "Jasa seduh mie",
      nominal: 2000,
      quantity: 3,
      totalAmount: 6000,
    }];

    const base = payloadToEvents(payload);
    const canonical = base.find(event => event.kind === "other_income");
    expect(canonical).toBeDefined();
    if (!canonical) throw new Error("canonical event missing");

    const duplicateId = "legacy-duplicate-income-event";
    const duplicate = {
      ...canonical,
      id: duplicateId,
      seq: base.length + 1,
      idempotencyKey: "legacy-duplicate-key-0001",
    };
    const marker = {
      id: "duplicate-marker-income-0001",
      seq: base.length + 2,
      kind: "duplicate_marked" as const,
      occurredAt: now,
      occurredPrecision: "INSTANT" as const,
      recordedAt: now,
      idempotencyKey: "duplicate-marker-key-0001",
      payload: {
        duplicateEventId: duplicateId,
        canonicalEventId: canonical.id,
        reason: "Duplikasi historis diverifikasi",
      },
      supersedesEventId: null,
    };

    const rebuilt = eventsToPayload([...base, duplicate, marker]);
    expect(rebuilt.otherIncomes).toHaveLength(1);
    expect(rebuilt.otherIncomes[0].id).toBe("income-canonical");
    expect(rebuilt.otherIncomes[0].totalAmount).toBe(6000);
  });
});
