import { describe, expect, it } from "vitest";
import {
  findActiveCorrectionSourceEvent,
  findActiveRelatedSaleEvent,
  type CorrectionSourceEvent,
} from "@/domain/correction-source";

const source = (overrides: Partial<CorrectionSourceEvent> = {}): CorrectionSourceEvent => ({
  id: "purchase-event-1",
  seq: 1,
  kind: "purchase",
  payload: { id: "purchase-1" },
  supersedes_event_id: null,
  ...overrides,
});

describe("correction source references", () => {
  it("returns the active source event and ignores superseded history", () => {
    const events = [
      source(),
      source({
        id: "purchase-event-2",
        seq: 2,
        payload: { id: "purchase-1", totalCost: 25000 },
        supersedes_event_id: "purchase-event-1",
      }),
    ];
    expect(findActiveCorrectionSourceEvent(events, "PURCHASE", "purchase-1")?.id)
      .toBe("purchase-event-2");
  });

  it("resolves the correct source kind for expenses and deposits", () => {
    const events = [
      source({ id: "expense-event", kind: "expense", payload: { id: "expense-1" } }),
      source({ id: "deposit-event", kind: "deposit", payload: { id: "deposit-1" } }),
    ];
    expect(findActiveCorrectionSourceEvent(events, "EXPENSE", "expense-1")?.id)
      .toBe("expense-event");
    expect(findActiveCorrectionSourceEvent(events, "DEPOSIT", "deposit-1")?.id)
      .toBe("deposit-event");
  });

  it("does not return a missing, mismatched, or fully superseded source", () => {
    const events = [
      source(),
      source({
        id: "record-removal",
        seq: 2,
        kind: "record_removed",
        payload: { targetType: "purchase", id: "purchase-1" },
        supersedes_event_id: "purchase-event-1",
      }),
    ];
    expect(findActiveCorrectionSourceEvent(events, "PURCHASE", "purchase-1")).toBeNull();
    expect(findActiveCorrectionSourceEvent(events, "PURCHASE", "other-id")).toBeNull();
  });

  it("returns an active related sale event only when it exists", () => {
    const sale = source({
      id: "sale-event-1",
      seq: 4,
      kind: "sale",
      payload: { id: "sale-1" },
    });
    expect(findActiveRelatedSaleEvent([sale], "sale-1")?.id).toBe("sale-event-1");
    expect(findActiveRelatedSaleEvent([sale], "missing")).toBeNull();
  });
});
