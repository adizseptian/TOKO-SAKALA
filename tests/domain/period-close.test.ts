import { describe, expect, it } from "vitest";
import { TokoSakalaPayloadSchema } from "@/storage/types";
import { calculatePeriodSummary, runStoreFinancialEngine } from "@/engine/v1/engineBridge";
import { eventsToPayload, payloadToEvents, prepareEventsForAppend } from "@/domain/eventMapper";
import {
  assertTransactionDateAllowed,
  buildConsolidatedDeletionGroups,
  computeClosedPeriodPreview,
  executeManualRedoDeletions,
  executeManualRestoreDeletions,
  executePostCloseRedoDeletion,
  executePostCloseUndoDeletion,
  filterConsolidatedDeletionGroups,
  getAvailableStockProducts,
  getLatestClosedPeriodDepositNotice,
  getPeriodCloseBlockers,
  suggestNextPeriodRange,
  validatePeriodCloseRange,
} from "@/domain/period-close";

function withSeq(events: ReturnType<typeof payloadToEvents>, start = 1) {
  return events.map((event, index) => ({ ...event, seq: start + index }));
}

const catalog = [
  {
    id: "mie-1",
    name: "Mie Goreng",
    category: "Makanan" as const,
    unit: "Dus (24 pcs)",
    packSize: 24,
    costPerPack: 96000,
    sellingPricePerUnit: 5000,
    icon: "🍜",
    active: true,
  },
  {
    id: "teh-1",
    name: "Teh Botol",
    category: "Minuman" as const,
    unit: "Dus (12 pcs)",
    packSize: 12,
    costPerPack: 36000,
    sellingPricePerUnit: 4000,
    icon: "🥤",
    active: true,
  },
];

describe("flexible period close, carryover, deletion logging, and post-close undo/redo", () => {
  it("supports arbitrary user-defined start_at/end_at, blocks overlap, and chains the next range strictly past periodEnd", () => {
    const start1 = "2026-11-01T08:00:00.000Z";
    const end1 = "2026-11-07T21:30:00.000Z";
    const nowMs = Date.parse("2026-11-10T10:00:00.000Z");

    const basePayload = TokoSakalaPayloadSchema.parse({
      products: catalog,
      stockMovements: [
        { id: "m-open-mie", occurredAt: "2026-11-01T08:30:00.000Z", productId: "mie-1", type: "CHECK_ADJUSTMENT", quantity: 24, unit: "pcs" },
        { id: "m-open-teh", occurredAt: "2026-11-01T08:30:00.000Z", productId: "teh-1", type: "CHECK_ADJUSTMENT", quantity: 12, unit: "pcs" },
        { id: "m-sale-mie", occurredAt: "2026-11-05T14:00:00.000Z", productId: "mie-1", type: "CHECK_ADJUSTMENT", quantity: 14, unit: "pcs" },
        { id: "m-sale-teh", occurredAt: "2026-11-05T14:00:00.000Z", productId: "teh-1", type: "CHECK_ADJUSTMENT", quantity: 0, unit: "pcs" },
      ],
      expenses: [
        { id: "exp-1", occurredAt: "2026-11-04T12:00:00.000Z", description: "Plastik", amount: 5000, sourceMoney: "LACI" },
      ],
      otherIncomes: [
        { id: "inc-1", occurredAt: "2026-11-06T09:00:00.000Z", name: "Kardus bekas", nominal: 7000, quantity: 1, totalAmount: 7000 },
      ],
      deposits: [
        { id: "dep-1", occurredAt: "2026-11-07T20:00:00.000Z", expectedAmount: 100000, receivedAmount: 85000, discrepancy: -15000 },
      ],
    });

    const validation = validatePeriodCloseRange(basePayload.closedPeriods, start1, end1, nowMs);
    expect(validation.valid).toBe(true);

    const preview = computeClosedPeriodPreview({
      payload: basePayload,
      catalog,
      startIso: start1,
      endIso: end1,
      label: "Pekan 1 Nov",
      notes: "Tutup pekan pertama",
      varianceNote: "Kurang setor Rp 15.000 dibawa ke periode berikutnya",
      closedAtIso: "2026-11-07T22:00:00.000Z",
      periodId: "close-p1",
    });

    // Potensi jual total stok: mie 24 * 5000 (120k) + teh 12 * 4000 (48k) = 168.000
    // Sales: mie 10 * 5000 (50k) + teh 12 * 4000 (48k) = 98.000
    // + other income 7.000 - expense 5.000 - sisa barang 70.000 = 100.000 omzetBersih / expectedDeposit
    // deposited 85.000 => depositDiscrepancy = 85.000 - 100.000 = -15.000 (SHORTAGE 15.000); finalCashBalance = 100.000 - 85.000 = 15.000
    expect(preview.snapshot.totalSales).toBe(98000);
    expect(preview.snapshot.expectedDeposit).toBe(100000);
    expect(preview.snapshot.totalDeposits).toBe(85000);
    expect(preview.snapshot.varianceStatus).toBe("SHORTAGE");
    expect(preview.snapshot.varianceAmount).toBe(15000);
    expect(preview.snapshot.finalCashBalance).toBe(15000);
    expect(preview.snapshot.carryoverStockUnits).toBe(14);
    expect(preview.snapshot.carryoverRetailValue).toBe(70000);
    expect(preview.snapshot.isLocked).toBe(true);

    const closedPayload = TokoSakalaPayloadSchema.parse({
      ...basePayload,
      closedPeriods: [preview.snapshot],
    });

    // Overlapping range must be rejected
    const overlapCheck = validatePeriodCloseRange(
      closedPayload.closedPeriods,
      "2026-11-07T20:00:00.000Z",
      "2026-11-09T20:00:00.000Z",
      nowMs
    );
    expect(overlapCheck.valid).toBe(false);
    expect(overlapCheck.overlap).toBe(true);

    // Auto-chained suggestion starts strictly past previous periodEnd
    const nextSuggestion = suggestNextPeriodRange(closedPayload, new Date(nowMs));
    expect(Date.parse(nextSuggestion.startLocal)).toBeGreaterThan(Date.parse(end1));
    expect(nextSuggestion.chainedFromClosedPeriod?.id).toBe("close-p1");
  });

  it("keeps closed snapshot immutable, carries unsold stock intact, filters catalog to stok > 0 by default, and restores item on restock", () => {
    const start1 = "2026-11-01T08:00:00.000Z";
    const end1 = "2026-11-07T21:00:00.000Z";

    const beforeClose = TokoSakalaPayloadSchema.parse({
      products: catalog,
      stockMovements: [
        { id: "m-1", occurredAt: "2026-11-01T09:00:00.000Z", productId: "mie-1", type: "CHECK_ADJUSTMENT", quantity: 24, unit: "pcs" },
        { id: "m-2", occurredAt: "2026-11-01T09:00:00.000Z", productId: "teh-1", type: "CHECK_ADJUSTMENT", quantity: 12, unit: "pcs" },
        { id: "m-3", occurredAt: "2026-11-05T12:00:00.000Z", productId: "mie-1", type: "CHECK_ADJUSTMENT", quantity: 10, unit: "pcs" },
        { id: "m-4", occurredAt: "2026-11-05T12:00:00.000Z", productId: "teh-1", type: "CHECK_ADJUSTMENT", quantity: 0, unit: "pcs" },
      ],
    });

    const preview = computeClosedPeriodPreview({
      payload: beforeClose,
      catalog,
      startIso: start1,
      endIso: end1,
      varianceNote: "Kurang setor pekan 1",
      closedAtIso: "2026-11-07T21:10:00.000Z",
      periodId: "close-1",
    });

    // Post-close restock of Teh Botol +12 pcs using kas toko (SETORAN)
    const afterRestock = TokoSakalaPayloadSchema.parse({
      ...beforeClose,
      closedPeriods: [preview.snapshot],
      purchaseRecords: [
        {
          id: "purch-post-1",
          occurredAt: "2026-11-08T09:00:00.000Z",
          productId: "teh-1",
          packs: 1,
          unitsPerPack: 12,
          totalCost: 36000,
          sourceMoney: "SETORAN",
        },
      ],
      stockMovements: [
        ...beforeClose.stockMovements,
        { id: "m-restok-teh", occurredAt: "2026-11-08T09:00:00.000Z", productId: "teh-1", type: "IN_PURCHASE", quantity: 12, unit: "pcs" },
      ],
    });

    // Before restock: only Mie Goreng (10 pcs) has stok > 0
    const engineAtClose = runStoreFinancialEngine(
      { ...beforeClose, closedPeriods: [preview.snapshot] },
      catalog
    );
    const activeDefaultAtClose = getAvailableStockProducts(catalog, engineAtClose.stockByProduct, { showOutOfStock: false });
    expect(activeDefaultAtClose.map((p) => p.id)).toEqual(["mie-1"]);
    const withOutOfStock = getAvailableStockProducts(catalog, engineAtClose.stockByProduct, { showOutOfStock: true });
    expect(withOutOfStock.map((p) => p.id)).toEqual(["mie-1", "teh-1"]);

    // After restock: Teh Botol automatically reappears in default stok > 0 catalog, and restock does not inflate expected deposit
    const engineAfterRestock = runStoreFinancialEngine(afterRestock, catalog);
    const activeAfterRestock = getAvailableStockProducts(catalog, engineAfterRestock.stockByProduct, { showOutOfStock: false });
    expect(activeAfterRestock.map((p) => p.id)).toEqual(["mie-1", "teh-1"]);
    expect(engineAfterRestock.stockByProduct.get("mie-1")?.availableUnits).toBe(10);
    expect(engineAfterRestock.stockByProduct.get("teh-1")?.availableUnits).toBe(12);

    // Tutup Periode mengisolasi periode lama: expectedDeposit periode aktif = 0 (tidak membawa 118.000 dari periode ditutup)
    expect(engineAfterRestock.expectedDeposit).toBe(0);
    expect(afterRestock.closedPeriods[0].finalCashBalance).toBe(preview.snapshot.finalCashBalance);

    // Deposit notice surfaces closed period shortage + note without altering current cycle math
    const notice = getLatestClosedPeriodDepositNotice(afterRestock);
    expect(notice?.varianceStatus).toBe("SHORTAGE");
    expect(notice?.varianceAmount).toBe(118000);
    expect(notice?.varianceNote).toBe("Kurang setor pekan 1");

    // Backward mutation guard rejects entries inside locked period
    const blocked = assertTransactionDateAllowed(afterRestock.closedPeriods, "2026-11-04T10:00:00.000Z", "Belanja");
    expect(blocked.ok).toBe(false);
    const allowed = assertTransactionDateAllowed(afterRestock.closedPeriods, "2026-11-08T10:00:00.000Z", "Belanja");
    expect(allowed.ok).toBe(true);
  });

  it("attributes barang_rusak, operasional, and pemasukan strictly by occurredAt period boundaries", () => {
    const payload = TokoSakalaPayloadSchema.parse({
      products: catalog,
      stockMovements: [
        { id: "m-open", occurredAt: "2026-11-01T08:00:00.000Z", productId: "mie-1", type: "CHECK_ADJUSTMENT", quantity: 24, unit: "pcs" },
        { id: "m-dmg-p1", occurredAt: "2026-11-03T10:00:00.000Z", productId: "mie-1", type: "LOSS_DAMAGE", quantity: 2, unit: "pcs" },
        { id: "m-dmg-p2", occurredAt: "2026-11-09T10:00:00.000Z", productId: "mie-1", type: "LOSS_DAMAGE", quantity: 3, unit: "pcs" },
      ],
      expenses: [
        { id: "e-p1", occurredAt: "2026-11-03T11:00:00.000Z", description: "Gas P1", amount: 10000, sourceMoney: "LACI" },
        { id: "e-p2", occurredAt: "2026-11-09T11:00:00.000Z", description: "Gas P2", amount: 15000, sourceMoney: "LACI" },
      ],
      otherIncomes: [
        { id: "i-p1", occurredAt: "2026-11-03T12:00:00.000Z", name: "Kardus P1", nominal: 4000, quantity: 1, totalAmount: 4000 },
        { id: "i-p2", occurredAt: "2026-11-09T12:00:00.000Z", name: "Kardus P2", nominal: 9000, quantity: 1, totalAmount: 9000 },
      ],
    });

    const p1 = calculatePeriodSummary(payload, catalog, "2026-11-01T00:00:00.000Z", "2026-11-07T23:59:59.999Z");
    const p2 = calculatePeriodSummary(payload, catalog, "2026-11-08T00:00:00.000Z", "2026-11-14T23:59:59.999Z");

    expect(p1.damageLossRetailTotal).toBe(10000);
    expect(p1.expensesLaciTotal).toBe(10000);
    expect(p1.otherIncomeTotal).toBe(4000);

    expect(p2.damageLossRetailTotal).toBe(15000);
    expect(p2.expensesLaciTotal).toBe(15000);
    expect(p2.otherIncomeTotal).toBe(9000);
  });

  it("logs deleted entries, allows post-close Undo & Redo via append-only events, and keeps closedPeriods immutable", () => {
    const initial = TokoSakalaPayloadSchema.parse({
      products: catalog,
      expenses: [
        { id: "exp-del", occurredAt: "2026-11-03T10:00:00.000Z", description: "Es batu", amount: 8000, sourceMoney: "LACI" },
      ],
    });

    const firstEvents = withSeq(payloadToEvents(initial));

    // Delete exp-del before closing period
    const afterDelete = TokoSakalaPayloadSchema.parse({
      ...initial,
      expenses: [],
    });
    const deleteOut = prepareEventsForAppend(payloadToEvents(afterDelete, initial), firstEvents);
    const removedEvent = deleteOut.find((e) => e.kind === "record_removed");
    expect(removedEvent).toBeDefined();
    expect(removedEvent?.payload.category).toBe("operasional");
    expect(removedEvent?.payload.amount).toBe(8000);

    const eventsAfterDelete = [...firstEvents, ...withSeq(deleteOut, firstEvents.length + 1)];
    const hydratedAfterDelete = eventsToPayload(eventsAfterDelete);
    expect(hydratedAfterDelete.deletionLogs ?? []).toHaveLength(1);
    expect(hydratedAfterDelete.deletionLogs?.[0]?.status).toBe("DELETED");
    expect(hydratedAfterDelete.deletionLogs?.[0]?.label).toContain("Es batu");

    // Close period 1
    const preview = computeClosedPeriodPreview({
      payload: hydratedAfterDelete,
      catalog,
      startIso: "2026-11-01T00:00:00.000Z",
      endIso: "2026-11-07T23:59:59.999Z",
      closedAtIso: "2026-11-07T23:59:59.999Z",
      periodId: "close-audit-1",
    });
    expect(preview.deletionsInRange).toHaveLength(1);

    const payloadWithClose = TokoSakalaPayloadSchema.parse({
      ...hydratedAfterDelete,
      closedPeriods: [preview.snapshot],
    });
    const closeOut = prepareEventsForAppend(payloadToEvents(payloadWithClose, hydratedAfterDelete), eventsAfterDelete);
    const eventsAfterClose = [...eventsAfterDelete, ...withSeq(closeOut, eventsAfterDelete.length + 1)];
    const hydratedClosed = eventsToPayload(eventsAfterClose);

    // Post-close Undo (restore deleted expense)
    const undoRes = executePostCloseUndoDeletion(
      hydratedClosed,
      hydratedClosed.deletionLogs![0].id,
      "Salah hapus sebelum tutup periode",
      "2026-11-08T09:00:00.000Z"
    );
    expect(undoRes.ok).toBe(true);
    if (!undoRes.ok) return;

    const undoEventsOut = prepareEventsForAppend(
      payloadToEvents(undoRes.nextPayload, hydratedClosed),
      eventsAfterClose
    );
    const restoredExpenseEvt = undoEventsOut.find((e) => e.kind === "expense");
    expect(restoredExpenseEvt).toBeDefined();
    expect(restoredExpenseEvt?.supersedesEventId).toBe(removedEvent?.id);

    const eventsAfterUndo = [...eventsAfterClose, ...withSeq(undoEventsOut, eventsAfterClose.length + 1)];
    // Subsequent unrelated check emits zero duplicate restore events
    expect(prepareEventsForAppend(payloadToEvents(undoRes.nextPayload, undoRes.nextPayload), eventsAfterUndo)).toHaveLength(0);

    const hydratedAfterUndo = eventsToPayload(eventsAfterUndo);
    expect(hydratedAfterUndo.expenses).toHaveLength(1);
    expect(hydratedAfterUndo.expenses[0].id).toBe("exp-del");
    expect(hydratedAfterUndo.deletionLogs?.[0]?.status).toBe("RESTORED");
    expect((hydratedAfterUndo.periodAuditLogs ?? []).some((a) => a.action === "UNDO_RESTORE")).toBe(true);
    expect(hydratedAfterUndo.closedPeriods).toEqual(hydratedClosed.closedPeriods);

    // Post-close Redo (delete again)
    const redoRes = executePostCloseRedoDeletion(
      hydratedAfterUndo,
      hydratedAfterUndo.deletionLogs![0].id,
      "Kembalikan penghapusan",
      "2026-11-08T09:05:00.000Z"
    );
    expect(redoRes.ok).toBe(true);
    if (!redoRes.ok) return;

    const redoEventsOut = prepareEventsForAppend(
      payloadToEvents(redoRes.nextPayload, hydratedAfterUndo),
      eventsAfterUndo
    );
    const redoRemovedEvt = redoEventsOut.find((e) => e.kind === "record_removed");
    expect(redoRemovedEvt).toBeDefined();
    expect(redoRemovedEvt?.payload.action).toBe("REDO_DELETE");
    expect(redoRemovedEvt?.supersedesEventId).toBe(restoredExpenseEvt?.id);

    const eventsAfterRedo = [...eventsAfterUndo, ...withSeq(redoEventsOut, eventsAfterUndo.length + 1)];
    const hydratedAfterRedo = eventsToPayload(eventsAfterRedo);
    expect(hydratedAfterRedo.expenses).toHaveLength(0);
    expect(hydratedAfterRedo.deletionLogs?.[0]?.status).toBe("DELETED");
    expect((hydratedAfterRedo.periodAuditLogs ?? []).some((a) => a.action === "REDO_DELETE")).toBe(true);
    expect(hydratedAfterRedo.closedPeriods[0].id).toBe("close-audit-1");
  });

  it("consolidates fragmented deletions (Cloud 9 product + checks + sale) into one Terjual group, supports filters, and restores manually without autonomous mutations while recalculating numbers", () => {
    const cloudCatalog = [
      {
        id: "cloud-9",
        name: "Cloud 9",
        category: "Snack" as const,
        unit: "Box (25 pcs)",
        packSize: 25,
        costPerPack: 15000,
        sellingPricePerUnit: 1000,
        icon: "🍫",
        active: true,
      },
    ];
    const initial = TokoSakalaPayloadSchema.parse({
      products: [
        {
          id: "cloud-9",
          name: "Cloud 9",
          category: "Snack",
          unit: "Box (25 pcs)",
          packSize: 25,
          costPerPack: 15000,
          sellingPricePerUnit: 1000,
          icon: "🍫",
          active: true,
        },
      ],
      stockMovements: [
        { id: "c9-open", occurredAt: "2026-11-01T08:00:00.000Z", productId: "cloud-9", type: "CHECK_ADJUSTMENT", quantity: 25, unit: "pcs" },
        { id: "c9-sell-check", occurredAt: "2026-11-02T17:00:00.000Z", productId: "cloud-9", type: "CHECK_ADJUSTMENT", quantity: 0, unit: "pcs" },
      ],
      salesRecords: [
        { id: "c9-sale", occurredAt: "2026-11-02T17:00:00.000Z", productId: "cloud-9", soldUnits: 25, unitSellingPrice: 1000, totalSalesValue: 25000 },
      ],
      expenses: [
        { id: "exp-other", occurredAt: "2026-11-03T10:00:00.000Z", description: "Plastik", amount: 5000, sourceMoney: "LACI" },
      ],
    });

    const firstEvents = withSeq(payloadToEvents(initial));

    // Delete Cloud 9 completely + delete exp-other later
    const afterDeleteCloud = TokoSakalaPayloadSchema.parse({
      ...initial,
      products: [],
      stockMovements: [],
      salesRecords: [],
    });
    const delCloudOut = prepareEventsForAppend(payloadToEvents(afterDeleteCloud, initial), firstEvents);
    const eventsAfterCloudDel = [...firstEvents, ...withSeq(delCloudOut, firstEvents.length + 1)];
    const hydratedCloudDel = eventsToPayload(eventsAfterCloudDel);

    const afterDeleteExp = TokoSakalaPayloadSchema.parse({
      ...hydratedCloudDel,
      expenses: [],
    });
    const delExpOut = prepareEventsForAppend(payloadToEvents(afterDeleteExp, hydratedCloudDel), eventsAfterCloudDel)
      .map((ev) => ev.kind === "record_removed" ? { ...ev, occurredAt: "2026-11-10T10:00:00.000Z" } : ev);
    const eventsAfterBothDel = [...eventsAfterCloudDel, ...withSeq(delExpOut, eventsAfterCloudDel.length + 1)];
    const hydratedBothDel = eventsToPayload(eventsAfterBothDel);

    // Confirm raw fragmented logs exist (4 Cloud 9 entries + 1 expense = 5)
    expect(hydratedBothDel.deletionLogs).toHaveLength(5);

    // Consolidated grouping collapses the 4 Cloud 9 logs into ONE Terjual group!
    const groups = buildConsolidatedDeletionGroups(hydratedBothDel);
    expect(groups).toHaveLength(2);
    const cloudGroup = groups.find((g) => g.title.includes("Cloud 9"));
    expect(cloudGroup).toBeDefined();
    expect(cloudGroup?.primaryCategory).toBe("barang_terjual");
    expect(cloudGroup?.primaryCategoryLabel).toBe("Terjual");
    expect(cloudGroup?.amount).toBe(25000);
    expect(cloudGroup?.quantity).toBe(25);
    expect(cloudGroup?.deletionIds).toHaveLength(4);

    // Filters: type, status, custom date range, search query
    expect(filterConsolidatedDeletionGroups(groups, { typeFilter: "barang_terjual" })).toHaveLength(1);
    expect(filterConsolidatedDeletionGroups(groups, { typeFilter: "operasional" })).toHaveLength(1);
    expect(filterConsolidatedDeletionGroups(groups, { searchQuery: "cloud" })).toHaveLength(1);
    expect(filterConsolidatedDeletionGroups(groups, { statusFilter: "RESTORED" })).toHaveLength(0);
    expect(
      filterConsolidatedDeletionGroups(groups, {
        datePreset: "kustom",
        startDateKey: "2026-11-01",
        endDateKey: "2026-11-03",
      }).some((g) => g.title.includes("Cloud 9"))
    ).toBe(true);

    // Manual restore of ONLY the sale log does NOT autonomously restore product master!
    const saleOnlyLog = hydratedBothDel.deletionLogs!.find((d) => d.targetType === "sale")!;
    const partialRes = executeManualRestoreDeletions(
      hydratedBothDel,
      [saleOnlyLog.id],
      "Pulihkan manual 1 item saja",
      "2026-11-11T08:00:00.000Z"
    );
    expect(partialRes.ok).toBe(true);
    if (!partialRes.ok) return;
    expect(partialRes.processedCount).toBe(1);
    expect(partialRes.nextPayload.products).toHaveLength(0);
    expect(partialRes.nextPayload.salesRecords).toHaveLength(1);

    // Manual restore of the entire consolidated Cloud 9 group restores product + movements + sale AND recalculates revenue!
    const fullGroupRestore = executeManualRestoreDeletions(
      hydratedBothDel,
      cloudGroup!.deletionIds,
      "Pulihkan transaksi terjual Cloud 9",
      "2026-11-11T09:00:00.000Z"
    );
    expect(fullGroupRestore.ok).toBe(true);
    if (!fullGroupRestore.ok) return;

    expect(fullGroupRestore.processedCount).toBe(4);
    expect(fullGroupRestore.nextPayload.products).toHaveLength(1);
    expect(fullGroupRestore.nextPayload.stockMovements).toHaveLength(2);
    expect(fullGroupRestore.nextPayload.salesRecords).toHaveLength(1);

    const restoredSummary = calculatePeriodSummary(
      fullGroupRestore.nextPayload,
      cloudCatalog,
      "2026-11-01T00:00:00.000Z",
      "2026-11-05T23:59:59.999Z"
    );
    expect(restoredSummary.grossSales.min).toBe(25000);
    expect(restoredSummary.expectedDeposit).toBe(25000);

    const groupsAfterRestore = buildConsolidatedDeletionGroups(fullGroupRestore.nextPayload);
    const restoredCloudGroup = groupsAfterRestore.find((g) => g.title.includes("Cloud 9"));
    expect(restoredCloudGroup?.status).toBe("RESTORED");
    expect(restoredCloudGroup?.primaryCategoryLabel).toBe("Terjual");

    // Manual Redo deletes ONLY the selected restored IDs
    const redoGroup = executeManualRedoDeletions(
      fullGroupRestore.nextPayload,
      restoredCloudGroup!.restoredEntryIds,
      "Hapus kembali pilihan user",
      "2026-11-11T10:00:00.000Z"
    );
    expect(redoGroup.ok).toBe(true);
    if (!redoGroup.ok) return;
    expect(redoGroup.processedCount).toBe(4);
    expect(redoGroup.nextPayload.salesRecords).toHaveLength(0);
  });

  it("identifies exact unchecked products blocking period close", () => {
    const payload = TokoSakalaPayloadSchema.parse({
      products: catalog,
      stockMovements: [
        { id: "m-mie", occurredAt: "2026-11-01T08:00:00.000Z", productId: "mie-1", type: "CHECK_ADJUSTMENT", quantity: 10, unit: "pcs" },
      ],
    });
    const blockers = getPeriodCloseBlockers(payload, catalog, "2026-11-02T23:59:59.999Z");
    expect(blockers.readyToLock).toBe(false);
    expect(blockers.uncheckedProducts.map((p) => p.productId)).toEqual(["teh-1"]);

    const resolvedPayload = TokoSakalaPayloadSchema.parse({
      ...payload,
      stockMovements: [
        ...payload.stockMovements,
        { id: "m-teh", occurredAt: "2026-11-02T12:00:00.000Z", productId: "teh-1", type: "CHECK_ADJUSTMENT", quantity: 0, unit: "pcs" },
      ],
    });
    const cleared = getPeriodCloseBlockers(resolvedPayload, catalog, "2026-11-02T23:59:59.999Z");
    expect(cleared.readyToLock).toBe(true);
    expect(cleared.uncheckedProducts).toHaveLength(0);
  });
});

