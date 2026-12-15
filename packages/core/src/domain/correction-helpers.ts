import {
  findPairedPurchaseMovement,
  getStockCheckContext,
  runStoreFinancialEngine,
  syncOpenProductDerivedSales,
  type CatalogProduct,
} from "@/engine/v1/engineBridge";
import type { TokoSakalaPayload } from "@/storage/types";
import {
  findActiveCorrectionSourceEvent,
  findActiveRelatedSaleEvent,
  findActiveStockMovementEvent,
  type CorrectionSourceEvent,
} from "@/domain/correction-source";
import { runForensicAudit } from "@/domain/forensic-audit";

export type CorrectionType =
  | "PURCHASE"
  | "EXPENSE"
  | "DEPOSIT"
  | "STOCK_COUNT"
  | "OTHER_INCOME"
  | "OWNER_WITHDRAWAL";

export type PurchaseCorrectionField = "totalCost" | "packs";

export type ClosedPeriodSnapshot = TokoSakalaPayload["closedPeriods"][number];

export function getCorrectionFieldName(
  type: CorrectionType,
  purchaseField: PurchaseCorrectionField = "totalCost",
): string {
  if (type === "PURCHASE") return purchaseField === "packs" ? "packs" : "totalCost";
  if (type === "EXPENSE" || type === "OWNER_WITHDRAWAL") return "amount";
  if (type === "DEPOSIT") return "receivedAmount";
  if (type === "OTHER_INCOME") return "nominal";
  return "quantity";
}

export function getCorrectionTypeLabel(type: CorrectionType): string {
  switch (type) {
    case "PURCHASE":
      return "Belanja barang";
    case "EXPENSE":
      return "Pengeluaran";
    case "DEPOSIT":
      return "Setoran mitra";
    case "OTHER_INCOME":
      return "Pemasukan lain";
    case "OWNER_WITHDRAWAL":
      return "Pengambilan pemilik";
    case "STOCK_COUNT":
      return "Cek sisa stok";
  }
}

export function getCorrectionValueLabel(
  type: CorrectionType,
  purchaseField: PurchaseCorrectionField = "totalCost",
): string {
  if (type === "PURCHASE" && purchaseField === "packs") return "Jumlah kemasan baru";
  if (type === "STOCK_COUNT") return "Sisa fisik baru (pcs)";
  if (type === "OTHER_INCOME") return "Nominal per satuan baru (Rp)";
  return "Nominal baru (Rp)";
}

export function formatCorrectionFieldValue(
  type: CorrectionType,
  value: unknown,
  purchaseField: PurchaseCorrectionField = "totalCost",
  unitsPerPack = 1,
): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return String(value ?? "Kosong");
  }
  const formatted = new Intl.NumberFormat("id-ID").format(value);
  if (type === "STOCK_COUNT") return `${formatted} pcs`;
  if (type === "PURCHASE" && purchaseField === "packs") {
    const totalPcs = value * Math.max(1, Math.trunc(unitsPerPack || 1));
    return unitsPerPack > 1
      ? `${formatted} kemasan (${new Intl.NumberFormat("id-ID").format(totalPcs)} pcs)`
      : `${formatted} pcs`;
  }
  return `Rp ${formatted}`;
}

export function formatCorrectionHistorySummary(json: string, targetType: string): string {
  try {
    const parsed = JSON.parse(json) as Record<string, unknown>;
    const record = (parsed.targetRecord && typeof parsed.targetRecord === "object"
      ? parsed.targetRecord
      : parsed) as Record<string, unknown>;

    if (targetType === "PURCHASE") {
      const packs = typeof record.packs === "number" ? record.packs : null;
      const unitsPerPack = typeof record.unitsPerPack === "number" ? record.unitsPerPack : 1;
      const totalCost = typeof record.totalCost === "number" ? record.totalCost : null;
      const qtyPart =
        packs !== null
          ? unitsPerPack > 1
            ? `${new Intl.NumberFormat("id-ID").format(packs)} kemasan (${new Intl.NumberFormat("id-ID").format(packs * unitsPerPack)} pcs)`
            : `${new Intl.NumberFormat("id-ID").format(packs)} pcs`
          : null;
      const costPart =
        totalCost !== null ? `Rp ${new Intl.NumberFormat("id-ID").format(totalCost)}` : null;
      if (qtyPart && costPart) return `${qtyPart} · ${costPart}`;
      return costPart ?? qtyPart ?? "Kosong";
    }

    const field = getCorrectionFieldName(targetType as CorrectionType);
    const value = record[field];
    if (typeof value !== "number") return String(value ?? "Kosong");
    return targetType === "STOCK_COUNT"
      ? `${new Intl.NumberFormat("id-ID").format(value)} pcs`
      : `Rp ${new Intl.NumberFormat("id-ID").format(value)}`;
  } catch {
    return "Data koreksi tidak dapat dibaca";
  }
}

export function findTargetRecord(
  payload: TokoSakalaPayload,
  type: CorrectionType,
  targetId: string,
): Record<string, unknown> | null {
  if (!targetId.trim()) return null;
  if (type === "PURCHASE") {
    return ((payload.purchaseRecords || []).find((item) => item.id === targetId) as unknown as Record<string, unknown>) || null;
  }
  if (type === "EXPENSE") {
    return ((payload.expenses || []).find((item) => item.id === targetId) as unknown as Record<string, unknown>) || null;
  }
  if (type === "DEPOSIT") {
    return ((payload.deposits || []).find((item) => item.id === targetId) as unknown as Record<string, unknown>) || null;
  }
  if (type === "OTHER_INCOME") {
    return ((payload.otherIncomes || []).find((item) => item.id === targetId) as unknown as Record<string, unknown>) || null;
  }
  if (type === "OWNER_WITHDRAWAL") {
    return ((payload.ownerWithdrawals || []).find((item) => item.id === targetId) as unknown as Record<string, unknown>) || null;
  }
  return (
    ((payload.stockMovements || []).find(
      (item) => item.id === targetId && item.type === "CHECK_ADJUSTMENT",
    ) as unknown as Record<string, unknown>) || null
  );
}

export function findClosedPeriodForDate(
  closedPeriods: TokoSakalaPayload["closedPeriods"] | undefined,
  occurredAtIso: string,
): ClosedPeriodSnapshot | null {
  const time = Date.parse(occurredAtIso);
  if (!Number.isFinite(time)) return null;
  return (closedPeriods || []).find((period) => {
    const start = Date.parse(period.periodStart);
    const end = Date.parse(period.periodEnd);
    return Number.isFinite(start) && Number.isFinite(end) && time >= start && time <= end;
  }) || null;
}

export interface BuildCorrectionInput {
  payload: TokoSakalaPayload;
  ledgerEvents: readonly CorrectionSourceEvent[];
  catalog: CatalogProduct[];
  correctionType: CorrectionType;
  targetId: string;
  rawNewValue: string;
  reason: string;
  closedPeriodId?: string;
  purchaseField?: PurchaseCorrectionField;
  rawSecondaryValue?: string;
}

export type BuildCorrectionResult =
  | {
      ok: true;
      nextPayload: TokoSakalaPayload;
      correction: TokoSakalaPayload["corrections"][number];
    }
  | {
      ok: false;
      error: string;
    };

export function buildImmutableCorrectionSubmission(input: BuildCorrectionInput): BuildCorrectionResult {
  const {
    payload,
    ledgerEvents,
    catalog,
    correctionType,
    targetId,
    rawNewValue,
    reason,
    closedPeriodId,
    purchaseField = "totalCost",
    rawSecondaryValue,
  } = input;

  const targetRecord = findTargetRecord(payload, correctionType, targetId);
  if (!targetRecord) {
    return { ok: false, error: "Catatan yang akan dikoreksi tidak ditemukan." };
  }

  const sourceEvent = findActiveCorrectionSourceEvent(ledgerEvents, correctionType, targetId);
  if (!sourceEvent) {
    return {
      ok: false,
      error: "Referensi catatan sumber tidak ditemukan. Muat ulang data toko sebelum membuat koreksi.",
    };
  }

  const fieldName = getCorrectionFieldName(correctionType, purchaseField);
  const currentValue = targetRecord[fieldName];
  const trimmedRaw = rawNewValue.trim();
  const value = Number(trimmedRaw);

  if (
    trimmedRaw === "" ||
    !Number.isFinite(value) ||
    value < 0 ||
    !Number.isSafeInteger(value) ||
    (["PURCHASE", "EXPENSE", "OTHER_INCOME", "OWNER_WITHDRAWAL"].includes(correctionType) && value <= 0)
  ) {
    return {
      ok: false,
      error: "Nilai koreksi harus berupa angka bulat yang valid.",
    };
  }

  let secondaryFieldChanged = false;
  let secondaryValue: number | undefined;
  if (correctionType === "PURCHASE" && rawSecondaryValue !== undefined && rawSecondaryValue.trim() !== "") {
    const parsedSec = Number(rawSecondaryValue.trim());
    if (!Number.isFinite(parsedSec) || parsedSec <= 0 || !Number.isSafeInteger(parsedSec)) {
      return {
        ok: false,
        error:
          purchaseField === "packs"
            ? "Total nota belanja harus berupa angka bulat positif."
            : "Jumlah kemasan belanja harus berupa angka bulat positif.",
      };
    }
    const secField = purchaseField === "packs" ? "totalCost" : "packs";
    secondaryValue = parsedSec;
    secondaryFieldChanged = parsedSec !== targetRecord[secField];
  }

  if (value === currentValue && !secondaryFieldChanged) {
    return {
      ok: false,
      error: "Nilai baru sama dengan nilai sebelumnya. Tidak ada perubahan yang perlu disimpan.",
    };
  }

  const trimmedReason = reason.trim();
  if (trimmedReason.length < 3) {
    return {
      ok: false,
      error: "Isi alasan singkat minimal 3 huruf.",
    };
  }

  const updatedRecord: Record<string, unknown> = { ...targetRecord, [fieldName]: value };
  if (correctionType === "PURCHASE" && secondaryValue !== undefined) {
    const secField = purchaseField === "packs" ? "totalCost" : "packs";
    updatedRecord[secField] = secondaryValue;
  }
  if (correctionType === "DEPOSIT") {
    updatedRecord.discrepancy = value - Number(targetRecord.expectedAmount || 0);
  }
  if (correctionType === "OTHER_INCOME") {
    updatedRecord.totalAmount = value * Number(targetRecord.quantity || 1);
  }

  const relatedSourceEventIds: string[] = [];

  // PURCHASE with packs update: atomically update paired IN_PURCHASE & downstream open derived sales
  let updatedPairedMovement: TokoSakalaPayload["stockMovements"][number] | null = null;
  let originalPairedMovement: TokoSakalaPayload["stockMovements"][number] | null = null;
  if (correctionType === "PURCHASE") {
    const oldPacks = Number(targetRecord.packs || 0);
    const newPacks = Number(updatedRecord.packs || 0);
    const unitsPerPack = Math.max(1, Number(targetRecord.unitsPerPack || 1));

    if (newPacks !== oldPacks) {
      const oldPurchase = targetRecord as unknown as TokoSakalaPayload["purchaseRecords"][number];
      originalPairedMovement = findPairedPurchaseMovement(payload.stockMovements, oldPurchase);
      if (originalPairedMovement) {
        const movSource = findActiveStockMovementEvent(ledgerEvents, originalPairedMovement.id);
        if (!movSource) {
          return {
            ok: false,
            error: "Referensi mutasi stok masuk belanja tidak ditemukan. Muat ulang data sebelum koreksi.",
          };
        }
        relatedSourceEventIds.push(movSource.id);
        updatedPairedMovement = {
          ...originalPairedMovement,
          quantity: newPacks * unitsPerPack,
        };
      }
    }
  }

  const relatedSale = correctionType === "STOCK_COUNT"
    ? payload.salesRecords.find(
        (item) => item.productId === String(targetRecord.productId) && item.occurredAt === String(targetRecord.occurredAt),
      ) || null
    : null;

  const relatedSaleSource = relatedSale ? findActiveRelatedSaleEvent(ledgerEvents, relatedSale.id) : null;
  if (relatedSale && !relatedSaleSource) {
    return {
      ok: false,
      error: "Catatan penjualan terkait tidak ditemukan di riwayat sumber. Muat ulang data sebelum koreksi.",
    };
  }
  if (relatedSaleSource) {
    relatedSourceEventIds.push(relatedSaleSource.id);
  }

  let updatedSale = relatedSale;
  let createdSale: TokoSakalaPayload["salesRecords"][number] | null = null;
  if (correctionType === "STOCK_COUNT") {
    const ctx = getStockCheckContext(payload, catalog, targetId);
    const availableBeforeCheck = ctx
      ? ctx.availableBeforeCheck
      : runStoreFinancialEngine(
          payload,
          catalog,
          new Date(Date.parse(String(targetRecord.occurredAt)) - 1).toISOString(),
        ).stockByProduct.get(String(targetRecord.productId))?.availableUnits ?? 0;

    if (ctx?.isOpeningStock) {
      if (relatedSale) {
        updatedSale = {
          ...relatedSale,
          soldUnits: 0,
          totalSalesValue: 0,
        };
      }
    } else {
      const correctedSoldUnits = Math.max(0, availableBeforeCheck - value);
      const priorDiscountUnits = updatedRecord.discountSoldUnits;
      if (priorDiscountUnits !== null && priorDiscountUnits !== undefined && correctedSoldUnits < Number(priorDiscountUnits)) {
        updatedRecord.discountSoldUnits = null;
      }
      if (relatedSale) {
        updatedSale = {
          ...relatedSale,
          soldUnits: correctedSoldUnits,
          totalSalesValue: correctedSoldUnits * relatedSale.unitSellingPrice,
        };
      } else if (correctedSoldUnits > 0) {
        const sellingPrice =
          ctx?.sellingPricePerUnit ??
          catalog.find((c) => c.id === String(targetRecord.productId))?.sellingPricePerUnit ??
          0;
        createdSale = {
          id: `sale-${String(targetRecord.productId)}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          occurredAt: String(targetRecord.occurredAt),
          productId: String(targetRecord.productId),
          soldUnits: correctedSoldUnits,
          unitSellingPrice: sellingPrice,
          totalSalesValue: correctedSoldUnits * sellingPrice,
          isCalculatedFromStockCheck: true,
        };
      }
    }
  }

  let nextPayload: TokoSakalaPayload = { ...payload };
  const saleToSave = updatedSale;

  if (correctionType === "PURCHASE") {
    nextPayload = {
      ...nextPayload,
      purchaseRecords: payload.purchaseRecords.map((item) =>
        item.id === targetId ? (updatedRecord as unknown as typeof item) : item,
      ),
      stockMovements: updatedPairedMovement
        ? payload.stockMovements.map((mov) =>
            mov.id === updatedPairedMovement!.id ? updatedPairedMovement! : mov,
          )
        : payload.stockMovements,
    };

    if (Number(updatedRecord.packs || 0) < Number(targetRecord.packs || 0)) {
      const productId = String(targetRecord.productId);
      const beforeAudit = runForensicAudit(payload, catalog);
      const afterAudit = runForensicAudit(nextPayload, catalog);
      const newLossExceeds = afterAudit.findings.some(
        (f) =>
          f.code === "LOSS_EXCEEDS_STOCK" &&
          f.message.includes(productId) &&
          !beforeAudit.findings.some((bf) => bf.id === f.id),
      );
      if (newLossExceeds) {
        return {
          ok: false,
          error:
            "Jumlah belanja tidak dapat dikurangi karena ada catatan barang rusak/hilang sesudahnya yang melebihi sisa stok baru.",
        };
      }
    }

    if (Number(updatedRecord.packs || 0) !== Number(targetRecord.packs || 0)) {
      const productId = String(targetRecord.productId);
      const synced = syncOpenProductDerivedSales(nextPayload, catalog, productId);
      nextPayload = { ...nextPayload, salesRecords: synced.salesRecords };
      for (const saleId of synced.updatedSaleIds) {
        const sEv = findActiveRelatedSaleEvent(ledgerEvents, saleId);
        if (sEv && !relatedSourceEventIds.includes(sEv.id)) {
          relatedSourceEventIds.push(sEv.id);
        }
      }
    }
  } else if (correctionType === "EXPENSE") {
    nextPayload = {
      ...nextPayload,
      expenses: payload.expenses.map((item) =>
        item.id === targetId ? (updatedRecord as unknown as typeof item) : item,
      ),
    };
  } else if (correctionType === "DEPOSIT") {
    nextPayload = {
      ...nextPayload,
      deposits: payload.deposits.map((item) =>
        item.id === targetId ? (updatedRecord as unknown as typeof item) : item,
      ),
    };
  } else if (correctionType === "OTHER_INCOME") {
    nextPayload = {
      ...nextPayload,
      otherIncomes: payload.otherIncomes.map((item) =>
        item.id === targetId ? (updatedRecord as unknown as typeof item) : item,
      ),
    };
  } else if (correctionType === "OWNER_WITHDRAWAL") {
    nextPayload = {
      ...nextPayload,
      ownerWithdrawals: payload.ownerWithdrawals.map((item) =>
        item.id === targetId ? (updatedRecord as unknown as typeof item) : item,
      ),
    };
  } else {
    const productId = String(targetRecord.productId);
    const baseSales = saleToSave
      ? payload.salesRecords.map((item) => (item.id === saleToSave.id ? saleToSave : item))
      : createdSale
      ? [createdSale, ...payload.salesRecords]
      : payload.salesRecords;

    nextPayload = {
      ...nextPayload,
      stockMovements: payload.stockMovements.map((item) =>
        item.id === targetId ? (updatedRecord as unknown as typeof item) : item,
      ),
      salesRecords: baseSales,
    };

    const synced = syncOpenProductDerivedSales(nextPayload, catalog, productId, targetId);
    nextPayload = { ...nextPayload, salesRecords: synced.salesRecords };
    for (const saleId of synced.updatedSaleIds) {
      const sEv = findActiveRelatedSaleEvent(ledgerEvents, saleId);
      if (sEv && !relatedSourceEventIds.includes(sEv.id)) {
        relatedSourceEventIds.push(sEv.id);
      }
    }
  }

  const effectiveClosedPeriodId =
    closedPeriodId ??
    (typeof targetRecord.occurredAt === "string"
      ? findClosedPeriodForDate(payload.closedPeriods, targetRecord.occurredAt)?.id
      : undefined);

  const now = new Date().toISOString();
  const correction: TokoSakalaPayload["corrections"][number] = {
    id: `correction-${crypto.randomUUID()}`,
    occurredAt: now,
    targetType: correctionType,
    targetId,
    sourceEventId: sourceEvent.id,
    sourceSeq: sourceEvent.seq,
    relatedSourceEventIds,
    ...(effectiveClosedPeriodId ? { closedPeriodId: effectiveClosedPeriodId } : {}),
    reason: trimmedReason,
    previousValueJson: JSON.stringify({
      targetRecord,
      relatedSale,
      ...(originalPairedMovement ? { pairedMovement: originalPairedMovement } : {}),
    }),
    newValueJson: JSON.stringify({
      targetRecord: updatedRecord,
      relatedSale: updatedSale ?? createdSale,
      ...(updatedPairedMovement ? { pairedMovement: updatedPairedMovement } : {}),
    }),
    authorizedBy: "owner",
  };

  nextPayload = {
    ...nextPayload,
    corrections: [...(payload.corrections || []), correction],
  };

  return { ok: true, nextPayload, correction };
}

