import { describe, expect, it } from "vitest";
import { eventsToPayload, payloadToEvents } from "@/domain/eventMapper";
import { TokoSakalaPayloadSchema } from "@/storage/types";

const occurredAt = "2026-11-30T10:00:00.000Z";

function sourcePayload() {
  return TokoSakalaPayloadSchema.parse({
    purchaseRecords: [{
      id: "purchase-1",
      occurredAt,
      productId: "mie-aceh",
      packs: 1,
      unitsPerPack: 24,
      totalCost: 96000,
      sourceMoney: "SETORAN",
    }],
  });
}

function correctionPayload(sourceEventId: string, sourceSeq: number) {
  const base = sourcePayload();
  return TokoSakalaPayloadSchema.parse({
    ...base,
    corrections: [{
      id: "correction-1",
      occurredAt: "2026-12-01T10:00:00.000Z",
      targetType: "PURCHASE",
      targetId: "purchase-1",
      sourceEventId,
      sourceSeq,
      reason: "Harga belanja sebelumnya salah dicatat",
      previousValueJson: JSON.stringify({ targetRecord: { totalCost: 96000 } }),
      newValueJson: JSON.stringify({ targetRecord: { totalCost: 98000 } }),
      authorizedBy: "owner",
    }],
  });
}

describe("immutable correction event linkage", () => {
  it("writes the exact source event into supersedesEventId and round-trips the link", () => {
    const base = sourcePayload();
    const source = payloadToEvents(base).find(event => event.kind === "purchase");
    expect(source).toBeDefined();

    const events = payloadToEvents(correctionPayload(source!.id, source!.seq));
    const correction = events.find(event => event.kind === "correction");

    expect(correction?.supersedesEventId).toBe(source!.id);
    expect(eventsToPayload(events).corrections[0].sourceEventId).toBe(source!.id);
    expect(eventsToPayload(events).corrections[0].sourceSeq).toBe(source!.seq);
  });

  it("rejects a correction event whose FK link does not match its payload source ID", () => {
    const base = sourcePayload();
    const source = payloadToEvents(base).find(event => event.kind === "purchase")!;
    const events = payloadToEvents(correctionPayload(source.id, source.seq));
    const mismatched = events.map(event => event.kind === "correction"
      ? { ...event, supersedesEventId: "different-source-event" }
      : event);

    expect(() => eventsToPayload(mismatched)).toThrow(/CORRECTION_SOURCE_LINK_MISMATCH/);
  });

  it("rejects a correction whose original event is absent from the ledger projection", () => {
    const base = sourcePayload();
    const source = payloadToEvents(base).find(event => event.kind === "purchase")!;
    const events = payloadToEvents(correctionPayload(source.id, source.seq))
      .filter(event => event.id !== source.id);

    expect(() => eventsToPayload(events)).toThrow(/CORRECTION_SOURCE_EVENT_NOT_FOUND/);
  });

  it("rejects a mismatched source sequence even when the source ID exists", () => {
    const base = sourcePayload();
    const source = payloadToEvents(base).find(event => event.kind === "purchase")!;
    const events = payloadToEvents(correctionPayload(source.id, source.seq + 1));

    expect(() => eventsToPayload(events)).toThrow(/CORRECTION_SOURCE_SEQUENCE_MISMATCH/);
  });

  it("keeps past-but-not-closed corrections independent of closedPeriodId", () => {
    const base = sourcePayload();
    const source = payloadToEvents(base).find(event => event.kind === "purchase")!;
    const payload = correctionPayload(source.id, source.seq);

    expect(payload.corrections[0].closedPeriodId).toBeUndefined();
    expect(payload.corrections[0].sourceEventId).toBe(source.id);
  });
});
