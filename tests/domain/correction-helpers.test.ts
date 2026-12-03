import { describe, expect, it } from "vitest";
import {
  buildImmutableCorrectionSubmission,
  findClosedPeriodForDate,
  findTargetRecord,
  formatCorrectionFieldValue,
  getCorrectionFieldName,
} from "@/domain/correction-helpers";
import type { ApiEvent } from "@/api/client";
import type { CatalogProduct } from "@/engine/v1/engineBridge";
import { TokoSakalaPayloadSchema } from "@/storage/types";

const makeEvent = (overrides: Partial<ApiEvent> = {}): ApiEvent => ({
  id: "evt-1",
  seq: 1,
  kind: "expense",
  occurred_at: "2026-12-01T10:00:00.000Z",
  occurred_precision: "INSTANT",
  recorded_at: "2026-12-01T10:00:00.000Z",
  payload: { id: "exp-1" },
  supersedes_event_id: null,
  idempotency_key: "key-1",
  ...overrides,
});

const catalog: CatalogProduct[] = [
  {
    id: "mie-1",
    name: "Mie Instan",
    category: "Makanan",
    unit: "1 dus (24 pcs)",
    packSize: 24,
    costPerPack: 72000,
    sellingPricePerUnit: 4000,
    icon: "🍜",
    active: true,
    discountDay: "Jumat",
    discountPerUnit: 500,
  },
];

describe("direct immutable correction helpers", () => {
  it("links expense correction to the active source event and auto-detects closed period", () => {
    const payload = TokoSakalaPayloadSchema.parse({
      expenses: [
        {
          id: "exp-1",
          occurredAt: "2026-11-15T09:00:00.000Z",
          description: "Listrik toko",
          amount: 50000,
          sourceMoney: "LACI",
        },
      ],
      closedPeriods: [
        {
          id: "period-nov",
          periodStart: "2026-11-01T00:00:00.000Z",
          periodEnd: "2026-11-30T23:59:59.000Z",
          closedAt: "2026-12-01T08:00:00.000Z",
          totalSales: 100000,
          totalExpenses: 50000,
          totalDeposits: 50000,
          finalCashBalance: 50000,
          isLocked: true,
        },
      ],
    });

    const events = [
      makeEvent({ id: "evt-exp-1", seq: 11, kind: "expense", payload: { id: "exp-1" } }),
    ];

    const result = buildImmutableCorrectionSubmission({
      payload,
      ledgerEvents: events,
      catalog,
      correctionType: "EXPENSE",
      targetId: "exp-1",
      rawNewValue: "65000",
      reason: "Sesuaikan struk listrik",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.correction.sourceEventId).toBe("evt-exp-1");
    expect(result.correction.sourceSeq).toBe(11);
    expect(result.correction.closedPeriodId).toBe("period-nov");
    expect(result.nextPayload.expenses[0].amount).toBe(65000);
    expect(result.nextPayload.corrections).toHaveLength(1);
  });

  it("recalculates deposit discrepancy and other income totalAmount on correction", () => {
    const payload = TokoSakalaPayloadSchema.parse({
      deposits: [
        {
          id: "dep-1",
          occurredAt: "2026-12-01T12:00:00.000Z",
          expectedAmount: 100000,
          receivedAmount: 90000,
          discrepancy: -10000,
        },
      ],
      otherIncomes: [
        {
          id: "inc-1",
          occurredAt: "2026-12-01T13:00:00.000Z",
          name: "Jasa seduh mie",
          nominal: 2000,
          quantity: 4,
          totalAmount: 8000,
        },
      ],
    });

    const events = [
      makeEvent({ id: "evt-dep-1", seq: 2, kind: "deposit", payload: { id: "dep-1" } }),
      makeEvent({ id: "evt-inc-1", seq: 3, kind: "other_income", payload: { id: "inc-1" } }),
    ];

    const depRes = buildImmutableCorrectionSubmission({
      payload,
      ledgerEvents: events,
      catalog,
      correctionType: "DEPOSIT",
      targetId: "dep-1",
      rawNewValue: "100000",
      reason: "Uang tambahan ditemukan di laci",
    });
    expect(depRes.ok).toBe(true);
    if (depRes.ok) {
      expect(depRes.nextPayload.deposits[0].receivedAmount).toBe(100000);
      expect(depRes.nextPayload.deposits[0].discrepancy).toBe(0);
    }

    const incRes = buildImmutableCorrectionSubmission({
      payload,
      ledgerEvents: events,
      catalog,
      correctionType: "OTHER_INCOME",
      targetId: "inc-1",
      rawNewValue: "2500",
      reason: "Tarif seduh diperbarui",
    });
    expect(incRes.ok).toBe(true);
    if (incRes.ok) {
      expect(incRes.nextPayload.otherIncomes[0].nominal).toBe(2500);
      expect(incRes.nextPayload.otherIncomes[0].totalAmount).toBe(10000);
    }
  });

  it("recalculates linked sales and clears invalid discount counts when correcting STOCK_COUNT", () => {
    const payload = TokoSakalaPayloadSchema.parse({
      purchaseRecords: [
        {
          id: "pur-1",
          occurredAt: "2026-12-01T08:00:00.000Z",
          productId: "mie-1",
          packs: 1,
          unitsPerPack: 24,
          totalCost: 72000,
          sourceMoney: "SETORAN",
        },
      ],
      stockMovements: [
        {
          id: "stk-1",
          occurredAt: "2026-12-01T18:00:00.000Z",
          productId: "mie-1",
          type: "CHECK_ADJUSTMENT",
          quantity: 14,
          unit: "pcs",
          discountSoldUnits: 8,
        },
      ],
      salesRecords: [
        {
          id: "sale-1",
          occurredAt: "2026-12-01T18:00:00.000Z",
          productId: "mie-1",
          soldUnits: 10,
          unitSellingPrice: 4000,
          totalSalesValue: 40000,
          isCalculatedFromStockCheck: true,
        },
      ],
    });

    const events = [
      makeEvent({
        id: "evt-stk-1",
        seq: 5,
        kind: "stock_movement",
        payload: { id: "stk-1", type: "CHECK_ADJUSTMENT" },
      }),
      makeEvent({
        id: "evt-sale-1",
        seq: 6,
        kind: "sale",
        payload: { id: "sale-1" },
      }),
    ];

    const res = buildImmutableCorrectionSubmission({
      payload,
      ledgerEvents: events,
      catalog,
      correctionType: "STOCK_COUNT",
      targetId: "stk-1",
      rawNewValue: "20",
      reason: "Salah hitung sisa rak",
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.correction.sourceEventId).toBe("evt-stk-1");
    expect(res.correction.relatedSourceEventIds).toEqual(["evt-sale-1"]);
    expect(res.nextPayload.stockMovements[0].quantity).toBe(20);
    expect(res.nextPayload.stockMovements[0].discountSoldUnits).toBeNull();
    expect(res.nextPayload.salesRecords[0].soldUnits).toBe(4);
    expect(res.nextPayload.salesRecords[0].totalSalesValue).toBe(16000);
  });

  it("rejects missing source events, invalid numbers, unchanged values, and LOSS_DAMAGE movements", () => {
    const payload = TokoSakalaPayloadSchema.parse({
      expenses: [
        {
          id: "exp-1",
          occurredAt: "2026-12-01T10:00:00.000Z",
          description: "Gas",
          amount: 25000,
          sourceMoney: "LACI",
        },
      ],
      stockMovements: [
        {
          id: "loss-1",
          occurredAt: "2026-12-01T11:00:00.000Z",
          productId: "mie-1",
          type: "LOSS_DAMAGE",
          quantity: 2,
          unit: "pcs",
        },
      ],
    });

    expect(findTargetRecord(payload, "STOCK_COUNT", "loss-1")).toBeNull();

    const noSource = buildImmutableCorrectionSubmission({
      payload,
      ledgerEvents: [],
      catalog,
      correctionType: "EXPENSE",
      targetId: "exp-1",
      rawNewValue: "30000",
      reason: "Koreksi",
    });
    expect(noSource.ok).toBe(false);

    const events = [makeEvent({ id: "evt-exp-1", seq: 1, kind: "expense", payload: { id: "exp-1" } })];

    const blankZero = buildImmutableCorrectionSubmission({
      payload,
      ledgerEvents: events,
      catalog,
      correctionType: "EXPENSE",
      targetId: "exp-1",
      rawNewValue: "  ",
      reason: "Koreksi",
    });
    expect(blankZero.ok).toBe(false);

    const unchanged = buildImmutableCorrectionSubmission({
      payload,
      ledgerEvents: events,
      catalog,
      correctionType: "EXPENSE",
      targetId: "exp-1",
      rawNewValue: "25000",
      reason: "Koreksi",
    });
    expect(unchanged.ok).toBe(false);

    expect(getCorrectionFieldName("PURCHASE")).toBe("totalCost");
    expect(formatCorrectionFieldValue("STOCK_COUNT", 12)).toBe("12 pcs");
    expect(findClosedPeriodForDate(payload.closedPeriods, "2026-12-01T10:00:00.000Z")).toBeNull();
  });
});
