import { describe, expect, it } from "vitest";
import { payloadToEvents } from "@/domain/eventMapper";
import { createDefaultPayload } from "@/storage/storageAdapter";

describe("immutable event identity", () => {
  it("creates a new event identity when the same entity changes", () => {
    const first = createDefaultPayload();
    first.products = [{
      id: "mie-aceh", name: "Mie Aceh", category: "Makanan", unit: "Dus (24 pcs)",
      packSize: 24, costPerPack: null, sellingPricePerUnit: 7000, icon: "🍜", active: true,
    }];
    const second = structuredClone(first);
    second.products[0] = { ...second.products[0], sellingPricePerUnit: 7500 };

    const firstEvent = payloadToEvents(first).find(event => event.kind === "product_upsert");
    const secondEvent = payloadToEvents(second).find(event => event.kind === "product_upsert");

    expect(firstEvent).toBeDefined();
    expect(secondEvent).toBeDefined();
    expect(firstEvent?.payload).toMatchObject({ id: "mie-aceh" });
    expect(secondEvent?.payload).toMatchObject({ id: "mie-aceh" });
    expect(secondEvent?.id).not.toBe(firstEvent?.id);
    expect(secondEvent?.idempotencyKey).not.toBe(firstEvent?.idempotencyKey);
  });

  it("keeps the event identity stable for an identical immutable version", () => {
    const payload = createDefaultPayload();
    payload.products = [{
      id: "mie-aceh", name: "Mie Aceh", category: "Makanan", unit: "Dus (24 pcs)",
      packSize: 24, costPerPack: null, sellingPricePerUnit: 7000, icon: "🍜", active: true,
    }];
    const a = payloadToEvents(payload).find(event => event.kind === "product_upsert");
    const b = payloadToEvents(structuredClone(payload)).find(event => event.kind === "product_upsert");
    expect(b?.id).toBe(a?.id);
    expect(b?.idempotencyKey).toBe(a?.idempotencyKey);
  });
});
