import { describe, expect, it } from "vitest";
import { createDefaultPayload } from "@/storage";
import { eventsToPayload, payloadToEvents } from "@/domain/eventMapper";
import { TokoSakalaPayloadSchema } from "@/storage/types";

describe("event mapper invariants", () => {
  it("round-trips the complete payload through the canonical schema", () => {
    const payload = TokoSakalaPayloadSchema.parse(createDefaultPayload());
    expect(TokoSakalaPayloadSchema.safeParse(eventsToPayload(payloadToEvents(payload))).success).toBe(true);
  });
  it("preserves unknown product cost as null, never coerces it to zero", () => {
    const p = createDefaultPayload();
    p.products = [{ id:"unknown-cost", name:"Barang", category:"Lainnya", unit:"pcs", packSize:1, active:true, costPerPack:null, sellingPricePerUnit:1000, icon:"📦" }];
    const restored = eventsToPayload(payloadToEvents(p));
    expect(restored.products[0].costPerPack).toBeNull();
  });
  it("collapses exact duplicate events without duplicating records", () => {
    const p = createDefaultPayload();
    const ev = payloadToEvents(p);
    expect(eventsToPayload([...ev,...ev])).toEqual(eventsToPayload(ev));
  });
  it("rejects conflicting reuse of an event id", () => {
    const p = createDefaultPayload();
    const ev = payloadToEvents(p);
    if (!ev.length) return;
    const changed = {...ev[0], payload:{...ev[0].payload, changed:true}};
    expect(() => eventsToPayload([ev[0],changed])).toThrow(/EVENT_ID_COLLISION/);
  });
  it("does not overwrite a closed period with a conflicting snapshot", () => {
    const p = createDefaultPayload();
    const base = payloadToEvents(p);
    const snapshot = {id:"closed-1",periodStart:"2026-01-01T00:00:00.000Z",periodEnd:"2026-01-08T00:00:00.000Z",closedAt:"2026-01-08T00:00:00.000Z",totalSales:100,totalExpenses:0,totalDeposits:100,finalCashBalance:0,isLocked:true as const};
    const first = {id:"period_closed:closed-1",seq:base.length+1,kind:"period_closed" as const,occurredAt:snapshot.closedAt,idempotencyKey:"ts:period:closed-1",payload:snapshot};
    const second = {...first, seq:base.length+2, payload:{...snapshot,totalSales:200}};
    expect(() => eventsToPayload([...base,first,second])).toThrow(/CLOSED_PERIOD_IMMUTABLE/);
  });
});
