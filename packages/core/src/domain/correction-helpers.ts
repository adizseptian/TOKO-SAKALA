import { runStoreFinancialEngine, type CatalogProduct } from "@/engine/v1/engineBridge";
import type { TokoSakalaPayload } from "@/storage/types";
import {
  findActiveCorrectionSourceEvent,
  findActiveRelatedSaleEvent,
  type CorrectionSourceEvent,
} from "@/domain/correction-source";

export type CorrectionType =
  | "PURCHASE"
  | "EXPENSE"
  | "DEPOSIT"
  | "STOCK_COUNT"
  | "OTHER_INCOME"
  | "OWNER_WITHDRAWAL";

export type ClosedPeriodSnapshot = TokoSakalaPayload["closedPeriods"][number];

export function getCorrectionFieldName(type: CorrectionType): string {
  if (type === "PURCHASE") return "totalCost";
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
      return "Setoran karyawan";
    case "OTHER_INCOME":
      return "Pemasukan lain";
    case "OWNER_WITHDRAWAL":
      return "Pengambilan pemilik";
    case "STOCK_COUNT":
      return "Cek sisa stok";
  }
}

export function getCorrectionValueLabel(type: CorrectionType): string {
  if (type === "STOCK_COUNT") return "Sisa fisik baru (pcs)";
  if (type === "OTHER_INCOME") return "Nominal per satuan baru (Rp)";
  return "Nominal baru (Rp)";
}

export function formatCorrectionFieldValue(type: CorrectionType, value: unknown): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return String(value ?? "Kosong");
  }
  const formatted = new Intl.NumberFormat("id-ID").format(value);
  return type === "STOCK_COUNT" ? `${formatted} pcs` : `Rp ${formatted}`;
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

  const fieldName = getCorrectionFieldName(correctionType);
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

  if (value === currentValue) {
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
  if (correctionType === "DEPOSIT") {
    updatedRecord.discrepancy = value - Number(targetRecord.expectedAmount || 0);
  }
  if (correctionType === "OTHER_INCOME") {
    updatedRecord.totalAmount = value * Number(targetRecord.quantity || 1);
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

  let updatedSale = relatedSale;
  if (correctionType === "STOCK_COUNT" && relatedSale) {
    const beforeCheck = new Date(Date.parse(String(targetRecord.occurredAt)) - 1).toISOString();
    const availableBeforeCheck =
      runStoreFinancialEngine(payload, catalog, beforeCheck).stockByProduct.get(String(targetRecord.productId))?.availableUnits ?? 0;
    const correctedSoldUnits = Math.max(0, availableBeforeCheck - value);
    const priorDiscountUnits = updatedRecord.discountSoldUnits;
    if (priorDiscountUnits !== null && priorDiscountUnits !== undefined && correctedSoldUnits < Number(priorDiscountUnits)) {
      updatedRecord.discountSoldUnits = null;
    }
    updatedSale = {
      ...relatedSale,
      soldUnits: correctedSoldUnits,
      totalSalesValue: correctedSoldUnits * relatedSale.unitSellingPrice,
    };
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
    relatedSourceEventIds: relatedSaleSource ? [relatedSaleSource.id] : [],
    ...(effectiveClosedPeriodId ? { closedPeriodId: effectiveClosedPeriodId } : {}),
    reason: trimmedReason,
    previousValueJson: JSON.stringify({ targetRecord, relatedSale }),
    newValueJson: JSON.stringify({ targetRecord: updatedRecord, relatedSale: updatedSale }),
    authorizedBy: "owner",
  };

  let nextPayload: TokoSakalaPayload = {
    ...payload,
    corrections: [...(payload.corrections || []), correction],
  };

  const saleToSave = updatedSale;
  if (correctionType === "PURCHASE") {
    nextPayload = {
      ...nextPayload,
      purchaseRecords: payload.purchaseRecords.map((item) =>
        item.id === targetId ? (updatedRecord as unknown as typeof item) : item,
      ),
    };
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
    nextPayload = {
      ...nextPayload,
      stockMovements: payload.stockMovements.map((item) =>
        item.id === targetId ? (updatedRecord as unknown as typeof item) : item,
      ),
      salesRecords: saleToSave
        ? payload.salesRecords.map((item) => (item.id === saleToSave.id ? saleToSave : item))
        : payload.salesRecords,
    };
  }

  return { ok: true, nextPayload, correction };
}
