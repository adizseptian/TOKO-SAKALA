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
    expect(getCorrectionFieldName("PURCHASE", "packs")).toBe("packs");
    expect(formatCorrectionFieldValue("STOCK_COUNT", 12)).toBe("12 pcs");
    expect(formatCorrectionFieldValue("PURCHASE", 2, "packs", 24)).toBe("2 kemasan (48 pcs)");
    expect(findClosedPeriodForDate(payload.closedPeriods, "2026-12-01T10:00:00.000Z")).toBeNull();
  });

  it("corrects PURCHASE packs + totalCost atomically with paired IN_PURCHASE, derived sales, and forensic cleanliness", async () => {
    const { formatCorrectionHistorySummary } = await import("@/domain/correction-helpers");
    const { runForensicAudit } = await import("@/domain/forensic-audit");
    const mieCatalog: CatalogProduct[] = [
      {
        id: "mie-suksess",
        name: "Mie Suksess Rendang & Ayam Kecap",
        category: "Makanan",
        unit: "1 dus (24 pcs)",
        packSize: 24,
        costPerPack: 140000,
        sellingPricePerUnit: 7000,
        icon: "🍜",
        active: true,
      },
    ];

    const payload = TokoSakalaPayloadSchema.parse({
      purchaseRecords: [
        {
          id: "pur-dec14",
          occurredAt: "2026-12-14T08:00:00.000Z",
          productId: "mie-suksess",
          packs: 4, // salah ketik 4 dus (96 pcs), harusnya 2 dus (48 pcs)
          unitsPerPack: 24,
          totalCost: 560000,
          sourceMoney: "SETORAN",
        },
      ],
      stockMovements: [
        {
          id: "in-dec14",
          occurredAt: "2026-12-14T08:00:00.000Z",
          productId: "mie-suksess",
          type: "IN_PURCHASE",
          quantity: 96,
          unit: "pcs",
        },
        {
          id: "chk-dec14",
          occurredAt: "2026-12-14T20:00:00.000Z",
          productId: "mie-suksess",
          type: "CHECK_ADJUSTMENT",
          quantity: 0,
          unit: "pcs",
        },
      ],
      salesRecords: [
        {
          id: "sale-dec14",
          occurredAt: "2026-12-14T20:00:00.000Z",
          productId: "mie-suksess",
          soldUnits: 96,
          unitSellingPrice: 7000,
          totalSalesValue: 672000,
          isCalculatedFromStockCheck: true,
        },
      ],
    });

    const events = [
      makeEvent({ id: "evt-pur", seq: 10, kind: "purchase", payload: { id: "pur-dec14" } }),
      makeEvent({ id: "evt-in", seq: 11, kind: "stock_movement", payload: { id: "in-dec14", type: "IN_PURCHASE" } }),
      makeEvent({ id: "evt-chk", seq: 12, kind: "stock_movement", payload: { id: "chk-dec14", type: "CHECK_ADJUSTMENT" } }),
      makeEvent({ id: "evt-sale", seq: 13, kind: "sale", payload: { id: "sale-dec14" } }),
    ];

    const res = buildImmutableCorrectionSubmission({
      payload,
      ledgerEvents: events,
      catalog: mieCatalog,
      correctionType: "PURCHASE",
      targetId: "pur-dec14",
      purchaseField: "packs",
      rawNewValue: "2",
      rawSecondaryValue: "280000",
      reason: "Koreksi belanja tanggal 14 jadi 2 dus (48 pcs)",
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.nextPayload.purchaseRecords[0].packs).toBe(2);
    expect(res.nextPayload.purchaseRecords[0].totalCost).toBe(280000);
    expect(res.nextPayload.stockMovements.find((m) => m.id === "in-dec14")?.quantity).toBe(48);
    expect(res.nextPayload.salesRecords.find((s) => s.id === "sale-dec14")?.soldUnits).toBe(48);
    expect(res.nextPayload.salesRecords.find((s) => s.id === "sale-dec14")?.totalSalesValue).toBe(336000);
    expect(res.correction.relatedSourceEventIds).toEqual(["evt-in", "evt-sale"]);

    const audit = runForensicAudit(res.nextPayload, mieCatalog);
    expect(audit.findings.some((f) => f.code === "UNMATCHED_IN_PURCHASE")).toBe(false);
    expect(formatCorrectionHistorySummary(res.correction.newValueJson, "PURCHASE")).toBe("2 kemasan (48 pcs) · Rp 280.000");
  });

  it("blocks downward PURCHASE packs correction that creates LOSS_EXCEEDS_STOCK and handles same-ms STOCK_COUNT", () => {
    const payloadWithLoss = TokoSakalaPayloadSchema.parse({
      purchaseRecords: [
        {
          id: "pur-1",
          occurredAt: "2026-12-01T08:00:00.000Z",
          productId: "mie-1",
          packs: 2,
          unitsPerPack: 24,
          totalCost: 144000,
          sourceMoney: "SETORAN",
        },
      ],
      stockMovements: [
        {
          id: "in-1",
          occurredAt: "2026-12-01T08:00:00.000Z",
          productId: "mie-1",
          type: "IN_PURCHASE",
          quantity: 48,
          unit: "pcs",
        },
        {
          id: "loss-1",
          occurredAt: "2026-12-01T12:00:00.000Z",
          productId: "mie-1",
          type: "LOSS_DAMAGE",
          quantity: 30,
          unit: "pcs",
        },
      ],
    });
    const lossEvents = [
      makeEvent({ id: "evt-pur-1", seq: 1, kind: "purchase", payload: { id: "pur-1" } }),
      makeEvent({ id: "evt-in-1", seq: 2, kind: "stock_movement", payload: { id: "in-1", type: "IN_PURCHASE" } }),
    ];

    const blocked = buildImmutableCorrectionSubmission({
      payload: payloadWithLoss,
      ledgerEvents: lossEvents,
      catalog,
      correctionType: "PURCHASE",
      targetId: "pur-1",
      purchaseField: "packs",
      rawNewValue: "1",
      reason: "Kurangi belanja di bawah barang rusak",
    });
    expect(blocked.ok).toBe(false);

    // Same-millisecond purchase + check without prior salesRecord -> creates positive SalesRecord when reduced
    const sameMsPayload = TokoSakalaPayloadSchema.parse({
      purchaseRecords: [
        {
          id: "pur-same",
          occurredAt: "2026-12-05T10:00:00.000Z",
          productId: "mie-1",
          packs: 1,
          unitsPerPack: 24,
          totalCost: 72000,
          sourceMoney: "SETORAN",
        },
      ],
      stockMovements: [
        {
          id: "chk-same",
          occurredAt: "2026-12-05T10:00:00.000Z",
          productId: "mie-1",
          type: "CHECK_ADJUSTMENT",
          quantity: 24,
          unit: "pcs",
        },
      ],
      salesRecords: [],
    });
    const sameMsEvents = [
      makeEvent({ id: "evt-chk-same", seq: 1, kind: "stock_movement", payload: { id: "chk-same", type: "CHECK_ADJUSTMENT" } }),
    ];

    const sameMsRes = buildImmutableCorrectionSubmission({
      payload: sameMsPayload,
      ledgerEvents: sameMsEvents,
      catalog,
      correctionType: "STOCK_COUNT",
      targetId: "chk-same",
      rawNewValue: "14",
      reason: "Koreksi cek stok pada milidetik yang sama dengan belanja",
    });
    expect(sameMsRes.ok).toBe(true);
    if (!sameMsRes.ok) return;
    expect(sameMsRes.nextPayload.salesRecords).toHaveLength(1);
    expect(sameMsRes.nextPayload.salesRecords[0].soldUnits).toBe(10);
    expect(sameMsRes.nextPayload.salesRecords[0].totalSalesValue).toBe(40000);
  });
});

