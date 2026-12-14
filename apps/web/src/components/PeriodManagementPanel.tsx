import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  History,
  LockOpen,
  Redo2,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { type CatalogProduct } from "@/engine/v1/engineBridge";
import type { ClosedPeriodRecord, TokoSakalaPayload } from "@/storage/types";
import type { ApiEvent } from "@/api/client";
import { findActiveCorrectionSourceEvent, findActiveRelatedSaleEvent } from "@/domain/correction-source";
import { runStoreFinancialEngine } from "@/engine/v1/engineBridge";
import {
  buildConsolidatedDeletionGroups,
  computeClosedPeriodPreview,
  DELETION_CATEGORY_LABELS,
  executeManualRedoDeletions,
  executeManualRestoreDeletions,
  filterConsolidatedDeletionGroups,
  formatDateTimeLocalInput,
  getPeriodCloseBlockers,
  parseDateTimeLocalInput,
  suggestNextPeriodRange,
  validatePeriodCloseRange,
  type DeletionGroupDatePreset,
  type DeletionGroupTypeFilter,
} from "@/domain/period-close";
import { ResponsiveSheet } from "./ResponsiveSheet";

type CorrectionType = "PURCHASE" | "EXPENSE" | "DEPOSIT" | "STOCK_COUNT" | "OTHER_INCOME" | "OWNER_WITHDRAWAL";

interface Props {
  payload: TokoSakalaPayload;
  ledgerEvents: ApiEvent[];
  catalog: CatalogProduct[];
  serverDataLoaded: boolean;
  onSave: (payload: TokoSakalaPayload, successTitle: string) => Promise<boolean>;
  onPeriodClosed?: (closedPeriod: ClosedPeriodRecord) => void;
  onNavigateToStockCheck?: () => void;
}

const PERIOD_LABEL_TEMPLATES = [
  "Tutup Shift Hari Ini",
  "Tutup Pekan Ini",
  "Tutup Akhir Bulan",
];

const PERIOD_NOTE_TEMPLATES = [
  "Kas & stok fisik sudah dicocokkan",
  "Periode berjalan normal tanpa selisih",
];

const VARIANCE_NOTE_TEMPLATES = [
  "Kurang setor dicatat selesai pada periode ini",
  "Lebih setor dicatat informasional pada periode ini",
  "Setoran pas sesuai catatan penjualan",
];

const ARCHIVE_REASON_TEMPLATES = [
  "Salah hapus",
  "Nota ditemukan kembali",
  "Koreksi data lama",
  "Kembalikan catatan penjualan",
];

const CORRECTION_REASON_TEMPLATES = [
  "Salah ketik angka",
  "Sesuaikan nota fisik",
  "Revisi jumlah stok fisik",
  "Salah sumber dana",
];

const money = (value: number) => {
  const truncated = Math.trunc(value);
  const formatted = new Intl.NumberFormat("id-ID").format(Math.abs(truncated));
  return truncated < 0 ? `−Rp ${formatted}` : `Rp ${formatted}`;
};

const formatDateTimeShort = (iso: string) => {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return iso;
  return d.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const toDateKeyLocal = (date: Date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const correctionValue = (json: string, type: string) => {
  try {
    const parsed = JSON.parse(json) as Record<string, unknown>;
    const record = (parsed.targetRecord && typeof parsed.targetRecord === "object"
      ? parsed.targetRecord : parsed) as Record<string, unknown>;
    const field = type === "PURCHASE" ? "totalCost"
      : type === "EXPENSE" || type === "OWNER_WITHDRAWAL" ? "amount"
      : type === "DEPOSIT" ? "receivedAmount"
      : type === "OTHER_INCOME" ? "nominal" : "quantity";
    const value = record[field];
    return typeof value === "number" ? (type === "STOCK_COUNT" ? `${value} pcs` : money(value)) : String(value ?? "Kosong");
  } catch {
    return "Kosong";
  }
};

export function PeriodManagementPanel({
  payload,
  ledgerEvents,
  catalog,
  serverDataLoaded,
  onSave,
  onPeriodClosed,
  onNavigateToStockCheck,
}: Props) {
  const initialSuggestion = useMemo(() => suggestNextPeriodRange(payload), [payload.closedPeriods.length]);

  const [periodStart, setPeriodStart] = useState(initialSuggestion.startLocal);
  const [periodEnd, setPeriodEnd] = useState(initialSuggestion.endLocal);
  const [periodLabel, setPeriodLabel] = useState("");
  const [periodNotes, setPeriodNotes] = useState("");
  const [varianceNote, setVarianceNote] = useState("");
  const [showOptionalMeta, setShowOptionalMeta] = useState(false);
  const [showPreviewDetails, setShowPreviewDetails] = useState(false);
  const [expandedClosedId, setExpandedClosedId] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [lastClosedSnapshot, setLastClosedSnapshot] = useState<ClosedPeriodRecord | null>(null);

  // Action Hub Drawers
  const [showArchiveDrawer, setShowArchiveDrawer] = useState(false);
  const [showCorrectionDrawer, setShowCorrectionDrawer] = useState(false);
  const [showCorrectionHistory, setShowCorrectionHistory] = useState(false);

  // Archive Filter & Manual Selection State
  const [archiveSearch, setArchiveSearch] = useState("");
  const [archiveTypeFilter, setArchiveTypeFilter] = useState<DeletionGroupTypeFilter>("semua");
  const [archiveStatusFilter, setArchiveStatusFilter] = useState<"semua" | "DELETED" | "RESTORED">("DELETED");
  const [archiveDatePreset, setArchiveDatePreset] = useState<DeletionGroupDatePreset>("semua");
  const [archiveStartDateKey, setArchiveStartDateKey] = useState(() => toDateKeyLocal(new Date(Date.now() - 7 * 86_400_000)));
  const [archiveEndDateKey, setArchiveEndDateKey] = useState(() => toDateKeyLocal(new Date()));
  const [selectedDeletionIds, setSelectedDeletionIds] = useState<string[]>([]);
  const [expandedGroupIds, setExpandedGroupIds] = useState<Record<string, boolean>>({});
  const [auditReasonInput, setAuditReasonInput] = useState("");
  const [showAuditTrail, setShowAuditTrail] = useState(false);
  const [auditLimit, setAuditLimit] = useState(8);

  // Linked Correction Form
  const [correctionPeriodId, setCorrectionPeriodId] = useState("OPEN_RANGE");
  const [correctionType, setCorrectionType] = useState<CorrectionType>("EXPENSE");
  const [targetId, setTargetId] = useState("");
  const [reason, setReason] = useState("");
  const [correctedValue, setCorrectedValue] = useState("");

  const closedPeriods = payload.closedPeriods || [];
  useEffect(() => {
    const suggested = suggestNextPeriodRange(payload);
    setPeriodStart(suggested.startLocal);
    setPeriodEnd(suggested.endLocal);
  }, [closedPeriods.length]);

  const parsedStart = parseDateTimeLocalInput(periodStart);
  const parsedEnd = parseDateTimeLocalInput(periodEnd);
  const startIso = parsedStart ? parsedStart.toISOString() : "";
  const endIso = parsedEnd ? parsedEnd.toISOString() : "";

  const rangeValidation = useMemo(
    () => validatePeriodCloseRange(closedPeriods, startIso, endIso),
    [closedPeriods, startIso, endIso],
  );
  const { rangeValid, periodComplete, overlap } = rangeValidation;

  const preview = useMemo(() => {
    if (!rangeValid) return null;
    return computeClosedPeriodPreview({
      payload,
      catalog,
      startIso,
      endIso,
      label: periodLabel,
      notes: periodNotes,
      varianceNote,
    });
  }, [payload, catalog, rangeValid, startIso, endIso, periodLabel, periodNotes, varianceNote]);

  const blockers = useMemo(() => {
    if (!rangeValid) return null;
    return getPeriodCloseBlockers(payload, catalog, endIso);
  }, [payload, catalog, rangeValid, endIso]);

  const summary = preview?.summary ?? null;
  const endEngine = preview?.endEngine ?? null;
  const depositReadyToLock = Boolean(endEngine && endEngine.depositCertainty === "PASTI");

  // Consolidated Deletion Archive Groups
  const consolidatedGroups = useMemo(
    () => buildConsolidatedDeletionGroups(payload),
    [payload],
  );

  const filteredGroups = useMemo(
    () =>
      filterConsolidatedDeletionGroups(consolidatedGroups, {
        typeFilter: archiveTypeFilter,
        statusFilter: archiveStatusFilter,
        datePreset: archiveDatePreset,
        startDateKey: archiveStartDateKey,
        endDateKey: archiveEndDateKey,
        searchQuery: archiveSearch,
      }),
    [
      consolidatedGroups,
      archiveTypeFilter,
      archiveStatusFilter,
      archiveDatePreset,
      archiveStartDateKey,
      archiveEndDateKey,
      archiveSearch,
    ],
  );

  const deletedGroupCount = useMemo(
    () => consolidatedGroups.filter((g) => g.status === "DELETED" || g.status === "PARTIAL").length,
    [consolidatedGroups],
  );
  const restoredGroupCount = useMemo(
    () => consolidatedGroups.filter((g) => g.status === "RESTORED").length,
    [consolidatedGroups],
  );

  const deletionStatusById = useMemo(() => {
    const map = new Map<string, "DELETED" | "RESTORED">();
    for (const log of payload.deletionLogs || []) {
      map.set(log.id, log.status);
    }
    return map;
  }, [payload.deletionLogs]);

  const selectedDeletedIds = useMemo(
    () => selectedDeletionIds.filter((id) => deletionStatusById.get(id) === "DELETED"),
    [selectedDeletionIds, deletionStatusById],
  );
  const selectedRestoredIds = useMemo(
    () => selectedDeletionIds.filter((id) => deletionStatusById.get(id) === "RESTORED"),
    [selectedDeletionIds, deletionStatusById],
  );

  type CorrectionPeriodRange = Pick<ClosedPeriodRecord, "id" | "periodStart" | "periodEnd"> & { isClosed: boolean };
  const selectedClosedPeriod = closedPeriods.find(period => period.id === correctionPeriodId);
  const selectedPeriod: CorrectionPeriodRange | undefined = selectedClosedPeriod
    ? { ...selectedClosedPeriod, isClosed: true }
    : correctionPeriodId === "OPEN_RANGE" && rangeValid && periodComplete && !overlap
    ? { id: "OPEN_RANGE", periodStart: startIso, periodEnd: endIso, isClosed: false }
    : undefined;

  const productName = (productId: string) => catalog.find(product => product.id === productId)?.name || productId;

  const openRangeValid = rangeValid && periodComplete && !overlap;

  useEffect(() => {
    if (!showCorrectionDrawer) return;
    const hasCurrentClosed = closedPeriods.some((p) => p.id === correctionPeriodId);
    if (correctionPeriodId === "OPEN_RANGE" && openRangeValid) return;
    if (hasCurrentClosed) return;
    if (openRangeValid) {
      setCorrectionPeriodId("OPEN_RANGE");
    } else if (closedPeriods.length > 0) {
      const latestClosed = [...closedPeriods].sort(
        (a, b) => Date.parse(b.periodEnd) - Date.parse(a.periodEnd)
      )[0];
      setCorrectionPeriodId(latestClosed.id);
    }
  }, [showCorrectionDrawer, correctionPeriodId, openRangeValid, closedPeriods]);

  const correctionCountsByType = useMemo(() => {
    const counts: Record<CorrectionType, number> = {
      EXPENSE: 0,
      PURCHASE: 0,
      DEPOSIT: 0,
      OTHER_INCOME: 0,
      OWNER_WITHDRAWAL: 0,
      STOCK_COUNT: 0,
    };
    if (!selectedPeriod) return counts;
    const startMs = Date.parse(selectedPeriod.periodStart);
    const endMs = Date.parse(selectedPeriod.periodEnd);
    const inPeriod = (value: string) => {
      const time = Date.parse(value);
      return time >= startMs && time <= endMs;
    };
    counts.EXPENSE = payload.expenses.filter((i) => inPeriod(i.occurredAt)).length;
    counts.PURCHASE = payload.purchaseRecords.filter((i) => inPeriod(i.occurredAt)).length;
    counts.DEPOSIT = payload.deposits.filter((i) => inPeriod(i.occurredAt)).length;
    counts.OTHER_INCOME = payload.otherIncomes.filter((i) => inPeriod(i.occurredAt)).length;
    counts.OWNER_WITHDRAWAL = payload.ownerWithdrawals.filter((i) => inPeriod(i.occurredAt)).length;
    counts.STOCK_COUNT = payload.stockMovements.filter(
      (i) => i.type === "CHECK_ADJUSTMENT" && inPeriod(i.occurredAt)
    ).length;
    return counts;
  }, [payload, selectedPeriod]);

  const availableTargets = useMemo(() => {
    if (!selectedPeriod) return [];
    const inPeriod = (value: string) => {
      const time = Date.parse(value);
      return time >= Date.parse(selectedPeriod.periodStart) && time <= Date.parse(selectedPeriod.periodEnd);
    };
    const withSource = (id: string, label: string) => {
      const source = findActiveCorrectionSourceEvent(ledgerEvents, correctionType, id);
      return {
        id,
        label: `${label} · ${source ? `Catatan sumber #${source.seq}` : "Referensi sumber tidak tersedia"}`,
        sourceEventId: source?.id ?? null,
        sourceSeq: source?.seq ?? null,
      };
    };
    if (correctionType === "PURCHASE") return payload.purchaseRecords.filter(item => inPeriod(item.occurredAt)).map(item =>
      withSource(item.id, `Belanja · ${productName(item.productId)} · ${money(item.totalCost)} · ${new Date(item.occurredAt).toLocaleDateString("id-ID")}`));
    if (correctionType === "EXPENSE") return payload.expenses.filter(item => inPeriod(item.occurredAt)).map(item =>
      withSource(item.id, `${item.description} · ${money(item.amount)} · ${new Date(item.occurredAt).toLocaleDateString("id-ID")}`));
    if (correctionType === "DEPOSIT") return payload.deposits.filter(item => inPeriod(item.occurredAt)).map(item =>
      withSource(item.id, `Setoran · ${money(item.receivedAmount)} · ${new Date(item.occurredAt).toLocaleDateString("id-ID")}`));
    if (correctionType === "OTHER_INCOME") return payload.otherIncomes.filter(item => inPeriod(item.occurredAt)).map(item =>
      withSource(item.id, `${item.name} · ${money(item.totalAmount)} · ${new Date(item.occurredAt).toLocaleDateString("id-ID")}`));
    if (correctionType === "OWNER_WITHDRAWAL") return payload.ownerWithdrawals.filter(item => inPeriod(item.occurredAt)).map(item =>
      withSource(item.id, `Pengambilan pemilik · ${money(item.amount)} · ${new Date(item.occurredAt).toLocaleDateString("id-ID")}`));
    return payload.stockMovements.filter(item => item.type === "CHECK_ADJUSTMENT" && inPeriod(item.occurredAt)).map(item =>
      withSource(item.id, `Cek stok · ${productName(item.productId)} · ${item.quantity} pcs · ${new Date(item.occurredAt).toLocaleDateString("id-ID")}`));
  }, [payload, ledgerEvents, selectedPeriod, correctionType, catalog]);

  const targetRecord = useMemo((): Record<string, unknown> | null => {
    if (!targetId.trim()) return null;
    if (correctionType === "PURCHASE") return (payload.purchaseRecords || []).find(item => item.id === targetId) as unknown as Record<string, unknown> || null;
    if (correctionType === "EXPENSE") return (payload.expenses || []).find(item => item.id === targetId) as unknown as Record<string, unknown> || null;
    if (correctionType === "DEPOSIT") return (payload.deposits || []).find(item => item.id === targetId) as unknown as Record<string, unknown> || null;
    if (correctionType === "OTHER_INCOME") return (payload.otherIncomes || []).find(item => item.id === targetId) as unknown as Record<string, unknown> || null;
    if (correctionType === "OWNER_WITHDRAWAL") return (payload.ownerWithdrawals || []).find(item => item.id === targetId) as unknown as Record<string, unknown> || null;
    return (payload.stockMovements || []).find(item => item.id === targetId && item.type === "CHECK_ADJUSTMENT") as unknown as Record<string, unknown> || null;
  }, [payload, correctionType, targetId]);

  const fieldName = correctionType === "PURCHASE" ? "totalCost"
    : correctionType === "EXPENSE" || correctionType === "OWNER_WITHDRAWAL" ? "amount"
    : correctionType === "DEPOSIT" ? "receivedAmount"
    : correctionType === "OTHER_INCOME" ? "nominal" : "quantity";

  const sourceEvent = useMemo(
    () => targetId ? findActiveCorrectionSourceEvent(ledgerEvents, correctionType, targetId) : null,
    [ledgerEvents, correctionType, targetId],
  );
  const targetDate = typeof targetRecord?.occurredAt === "string" ? Date.parse(targetRecord.occurredAt) : NaN;
  const targetInsidePeriod = Boolean(selectedPeriod && Number.isFinite(targetDate) &&
    targetDate >= Date.parse(selectedPeriod.periodStart) && targetDate <= Date.parse(selectedPeriod.periodEnd));
  const currentValue = targetRecord?.[fieldName];

  useEffect(() => {
    setCorrectedValue(currentValue === undefined ? "" : String(currentValue));
  }, [targetId, correctionType, currentValue]);

  const handleSetEndToNow = () => {
    const nowFloored = new Date(Math.floor(Date.now() / 60_000) * 60_000);
    setPeriodEnd(formatDateTimeLocalInput(nowFloored));
  };

  const handleSetEndYesterday = () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    d.setHours(23, 59, 0, 0);
    setPeriodEnd(formatDateTimeLocalInput(d));
  };

  const handleManualConfirmZeroCheck = async (productId: string, name: string) => {
    if (!serverDataLoaded || busy) return;
    setFormError(null);
    const targetIso = endIso && Date.parse(endIso) <= Date.now()
      ? endIso
      : new Date(Math.floor(Date.now() / 60_000) * 60_000).toISOString();
    const newMovement = {
      id: `mov-zero-${crypto.randomUUID()}`,
      occurredAt: targetIso,
      productId,
      type: "CHECK_ADJUSTMENT" as const,
      quantity: 0,
      unit: "pcs",
      notes: "Konfirmasi stok fisik 0 pcs saat tutup periode",
    };
    setBusy(true);
    try {
      const saved = await onSave(
        {
          ...payload,
          stockMovements: [newMovement, ...(payload.stockMovements || [])],
        },
        `Stok ${name} dicatat 0 pcs`,
      );
      if (!saved) {
        setFormError("Gagal mencatat cek stok 0 pcs. Coba lagi.");
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Gagal mencatat cek stok.");
    } finally {
      setBusy(false);
    }
  };

  const handleClosePeriod = async () => {
    setFormError(null);
    if (!preview || !summary || !endEngine || !rangeValid) {
      setFormError("Rentang waktu tidak valid.");
      return;
    }
    if (!periodComplete) {
      setFormError("Periode hanya dapat ditutup setelah waktu akhirnya tercapai.");
      return;
    }
    if (overlap) {
      setFormError("Rentang ini bertumpang tindih dengan periode yang sudah ditutup.");
      return;
    }
    if (!depositReadyToLock) {
      setFormError(endEngine.depositReviewReason || "Periode belum dapat ditutup karena masih ada selisih cek stok yang perlu diperiksa.");
      return;
    }
    setBusy(true);
    try {
      const freshPreview = computeClosedPeriodPreview({
        payload,
        catalog,
        startIso,
        endIso,
        label: periodLabel,
        notes: periodNotes,
        varianceNote,
      });
      const saved = await onSave(
        { ...payload, closedPeriods: [...closedPeriods, freshPreview.snapshot] },
        "Periode berhasil ditutup",
      );
      if (saved) {
        setShowCloseConfirm(false);
        setLastClosedSnapshot(freshPreview.snapshot);
        setPeriodLabel("");
        setPeriodNotes("");
        setVarianceNote("");
        onPeriodClosed?.(freshPreview.snapshot);
      } else {
        setFormError("Periode belum tersimpan. Periksa koneksi dan coba lagi.");
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Periode gagal ditutup.");
    } finally {
      setBusy(false);
    }
  };

  const toggleGroupSelection = (ids: string[]) => {
    setSelectedDeletionIds((prev) => {
      const prevSet = new Set(prev);
      const allSelected = ids.length > 0 && ids.every((id) => prevSet.has(id));
      if (allSelected) {
        return prev.filter((id) => !ids.includes(id));
      }
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      return [...next];
    });
  };

  const toggleSingleDeletionId = (id: string) => {
    setSelectedDeletionIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleRestoreSelected = async () => {
    if (selectedDeletedIds.length === 0) return;
    setFormError(null);
    const result = executeManualRestoreDeletions(payload, selectedDeletedIds, auditReasonInput);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setBusy(true);
    try {
      const saved = await onSave(
        result.nextPayload,
        `Berhasil pulihkan ${result.processedCount} catatan pilihan`,
      );
      if (saved) {
        setSelectedDeletionIds((prev) => prev.filter((id) => !selectedDeletedIds.includes(id)));
        setAuditReasonInput("");
      } else {
        setFormError("Pemulihan belum tersimpan. Periksa koneksi dan coba lagi.");
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Gagal memulihkan catatan.");
    } finally {
      setBusy(false);
    }
  };

  const handleRedoSelected = async () => {
    if (selectedRestoredIds.length === 0) return;
    setFormError(null);
    const result = executeManualRedoDeletions(payload, selectedRestoredIds, auditReasonInput);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setBusy(true);
    try {
      const saved = await onSave(
        result.nextPayload,
        `Dihapus kembali (${result.processedCount} catatan pilihan)`,
      );
      if (saved) {
        setSelectedDeletionIds((prev) => prev.filter((id) => !selectedRestoredIds.includes(id)));
        setAuditReasonInput("");
      } else {
        setFormError("Redo penghapusan belum tersimpan. Periksa koneksi dan coba lagi.");
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Gagal menerapkan Redo penghapusan.");
    } finally {
      setBusy(false);
    }
  };

  const handleCorrection = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    if (!selectedPeriod || !targetRecord || !targetInsidePeriod) {
      setFormError("Pilih periode dan catatan yang benar-benar berada di dalam periode tersebut.");
      return;
    }
    if (!sourceEvent) {
      setFormError("Referensi catatan sumber tidak ditemukan. Muat ulang data toko sebelum membuat koreksi.");
      return;
    }
    const value = Number(correctedValue);
    if (!Number.isFinite(value) || value < 0 || !Number.isSafeInteger(value) ||
      (["PURCHASE", "EXPENSE", "OTHER_INCOME", "OWNER_WITHDRAWAL"].includes(correctionType) && value <= 0)) {
      setFormError("Nilai koreksi harus berupa bilangan bulat yang valid untuk jenis catatan.");
      return;
    }
    if (value === currentValue) {
      setFormError("Nilai baru sama dengan nilai sebelumnya. Tidak ada koreksi yang perlu dicatat.");
      return;
    }

    const updatedRecord: Record<string, unknown> = { ...targetRecord, [fieldName]: value };
    if (correctionType === "DEPOSIT") {
      updatedRecord.discrepancy = value - Number(targetRecord.expectedAmount || 0);
    }
    if (correctionType === "OTHER_INCOME") {
      updatedRecord.totalAmount = value * Number(targetRecord.quantity || 1);
    }
    const now = new Date().toISOString();
    const relatedSale = correctionType === "STOCK_COUNT"
      ? payload.salesRecords.find(item => item.productId === String(targetRecord.productId) && item.occurredAt === String(targetRecord.occurredAt)) || null
      : null;
    const relatedSaleSource = relatedSale
      ? findActiveRelatedSaleEvent(ledgerEvents, relatedSale.id)
      : null;
    if (relatedSale && !relatedSaleSource) {
      setFormError("Catatan penjualan terkait tidak ditemukan di riwayat sumber. Muat ulang data sebelum koreksi.");
      return;
    }
    let updatedSale = relatedSale;
    if (correctionType === "STOCK_COUNT" && relatedSale) {
      const beforeCheck = new Date(Date.parse(String(targetRecord.occurredAt)) - 1).toISOString();
      const availableBeforeCheck = runStoreFinancialEngine(payload, catalog, beforeCheck).stockByProduct.get(String(targetRecord.productId))?.availableUnits ?? 0;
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
    const correction = {
      id: `correction-${crypto.randomUUID()}`,
      occurredAt: now,
      targetType: correctionType,
      targetId,
      sourceEventId: sourceEvent.id,
      sourceSeq: sourceEvent.seq,
      relatedSourceEventIds: relatedSaleSource ? [relatedSaleSource.id] : [],
      ...(selectedPeriod.isClosed ? { closedPeriodId: selectedPeriod.id } : {}),
      reason: reason.trim(),
      previousValueJson: JSON.stringify({ targetRecord, relatedSale }),
      newValueJson: JSON.stringify({ targetRecord: updatedRecord, relatedSale: updatedSale }),
      authorizedBy: "owner",
    };

    let nextPayload: TokoSakalaPayload = { ...payload, corrections: [...(payload.corrections || []), correction] };
    const saleToSave = updatedSale;
    if (correctionType === "PURCHASE") {
      nextPayload = { ...nextPayload, purchaseRecords: payload.purchaseRecords.map(item => item.id === targetId ? updatedRecord as unknown as typeof item : item) };
    } else if (correctionType === "EXPENSE") {
      nextPayload = { ...nextPayload, expenses: payload.expenses.map(item => item.id === targetId ? updatedRecord as unknown as typeof item : item) };
    } else if (correctionType === "DEPOSIT") {
      nextPayload = { ...nextPayload, deposits: payload.deposits.map(item => item.id === targetId ? updatedRecord as unknown as typeof item : item) };
    } else if (correctionType === "OTHER_INCOME") {
      nextPayload = { ...nextPayload, otherIncomes: payload.otherIncomes.map(item => item.id === targetId ? updatedRecord as unknown as typeof item : item) };
    } else if (correctionType === "OWNER_WITHDRAWAL") {
      nextPayload = { ...nextPayload, ownerWithdrawals: payload.ownerWithdrawals.map(item => item.id === targetId ? updatedRecord as unknown as typeof item : item) };
    } else {
      nextPayload = {
        ...nextPayload,
        stockMovements: payload.stockMovements.map(item => item.id === targetId ? updatedRecord as unknown as typeof item : item),
        salesRecords: saleToSave
          ? payload.salesRecords.map(item => item.id === saleToSave.id ? saleToSave : item)
          : payload.salesRecords,
      };
    }

    setBusy(true);
    try {
      const saved = await onSave(nextPayload, "Koreksi periode berhasil dicatat");
      if (saved) {
        setTargetId("");
        setReason("");
        setCorrectedValue("");
      } else {
        setFormError("Koreksi belum tersimpan. Periksa koneksi dan coba lagi.");
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Koreksi gagal disimpan.");
    } finally {
      setBusy(false);
    }
  };

  const periodAuditLogs = payload.periodAuditLogs || [];
  const labelStyle: React.CSSProperties = {
    display: "block",
    fontSize: "12px",
    fontWeight: 700,
    marginBottom: "6px",
    color: "var(--muted)",
  };
  const inputStyle: React.CSSProperties = {
    width: "100%",
    minHeight: "44px",
    border: "1px solid var(--rim-light)",
    borderRadius: "14px",
    padding: "8px 12px",
    background: "var(--surface-subtle)",
    color: "var(--ink)",
    font: "inherit",
    fontSize: "13px",
    boxSizing: "border-box",
  };
  const targetTypeLabelMap: Record<string, string> = {
    EXPENSE: "Biaya Operasional",
    PURCHASE: "Belanja Barang",
    DEPOSIT: "Setoran Mitra",
    OTHER_INCOME: "Pemasukan Lain",
    OWNER_WITHDRAWAL: "Prive Pemilik",
    STOCK_COUNT: "Penyesuaian Stok",
  };

  const varianceLabel = (status?: "SHORTAGE" | "SURPLUS" | "SETTLED", discrepancy?: number) => {
    if (status === "SHORTAGE" || (discrepancy !== undefined && discrepancy < 0)) {
      return { text: "Kurang Setor", color: "var(--red)" };
    }
    if (status === "SURPLUS" || (discrepancy !== undefined && discrepancy > 0)) {
      return { text: "Lebih Setor", color: "var(--blue)" };
    }
    return { text: "Pas / Selesai", color: "var(--green)" };
  };

  const statusPill = !rangeValid || !periodComplete || overlap
    ? { text: "Cek Rentang", tone: "danger" as const }
    : !depositReadyToLock
    ? { text: "Perlu Cek Stok", tone: "warning" as const }
    : { text: "Siap Dikunci", tone: "ready" as const };

  return (
    <section aria-labelledby="period-management-title" className="period-suite">
      {/* CARD 1: FLEXIBLE PERIOD CLOSE */}
      <div className="period-bento-card">
        <div className="period-card-head">
          <div style={{ minWidth: 0 }}>
            <h2 id="period-management-title" className="period-card-title">
              Tutup Periode
            </h2>
            <p className="period-card-sub">
              Kunci laporan per rentang tanggal &amp; jam. Sisa stok otomatis lanjut.
            </p>
          </div>
          <span className={`period-status-pill ${statusPill.tone}`}>
            <LockOpen size={13} strokeWidth={1.75} aria-hidden="true" />
            <span>{statusPill.text}</span>
          </span>
        </div>

        {/* Miller's Law + Goal-Gradient 3-Step Progress */}
        {(() => {
          const step1Done = rangeValid && periodComplete && !overlap;
          const step2Done = step1Done && depositReadyToLock;
          const closeProgressPct = step2Done ? 100 : step1Done ? 66 : 33;
          return (
            <div style={{ marginBottom: "12px" }}>
              <div className="period-step-strip" aria-label="Tahapan tutup periode">
                <span className={`period-step-pill ${step1Done ? "is-done" : "is-attention"}`}>
                  1. Rentang
                </span>
                <span className={`period-step-pill ${step2Done ? "is-done" : step1Done ? "is-attention" : ""}`}>
                  2. Cek Stok
                </span>
                <span className={`period-step-pill ${step2Done ? "is-active" : ""}`}>
                  3. Kunci
                </span>
              </div>
              <div className="ux-progress-track" aria-hidden="true">
                <div
                  className={`ux-progress-fill ${step2Done ? "is-ready" : ""}`}
                  style={{ width: `${closeProgressPct}%` }}
                />
              </div>
            </div>
          );
        })()}

        {/* Date-Time Picker */}
        <div className="period-date-grid">
          <label style={{ minWidth: 0 }}>
            <span style={labelStyle}>Mulai periode</span>
            <input
              aria-label="Mulai periode"
              type="datetime-local"
              className="field-input tabular-nums"
              value={periodStart}
              onChange={e => setPeriodStart(e.target.value)}
              style={{ ...inputStyle, fontSize: "12.5px", padding: "10px" }}
            />
          </label>
          <label style={{ minWidth: 0 }}>
            <span style={labelStyle}>Akhir periode</span>
            <input
              aria-label="Akhir periode"
              type="datetime-local"
              className="field-input tabular-nums"
              value={periodEnd}
              onChange={e => setPeriodEnd(e.target.value)}
              style={{ ...inputStyle, fontSize: "12.5px", padding: "10px" }}
            />
          </label>
        </div>

        <div className="period-chip-strip">
          <button
            type="button"
            className="period-quick-chip"
            onClick={handleSetEndToNow}
          >
            Akhir: Sekarang
          </button>
          <button
            type="button"
            className="period-quick-chip"
            onClick={handleSetEndYesterday}
          >
            Akhir: Kemarin 23:59
          </button>
          <button
            type="button"
            className={`period-quick-chip ${showOptionalMeta ? "active" : ""}`}
            aria-pressed={showOptionalMeta}
            onClick={() => setShowOptionalMeta(v => !v)}
          >
            <span>Label &amp; Catatan</span>
            {showOptionalMeta ? <ChevronUp size={14} strokeWidth={1.75} /> : <ChevronDown size={14} strokeWidth={1.75} />}
          </button>
        </div>

        {showOptionalMeta && (
          <div className="period-optional-box">
            <div>
              <label htmlFor="pm-label" style={labelStyle}>Label periode (opsional)</label>
              <div className="template-chip-row">
                {PERIOD_LABEL_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl}
                    type="button"
                    className={`template-chip-btn ${periodLabel === tpl ? "active" : ""}`}
                    aria-pressed={periodLabel === tpl}
                    onClick={() => setPeriodLabel(tpl)}
                  >
                    {tpl}
                  </button>
                ))}
              </div>
              <input
                id="pm-label"
                type="text"
                maxLength={100}
                value={periodLabel}
                onChange={e => setPeriodLabel(e.target.value)}
                placeholder="Atau ketik label singkat"
                style={inputStyle}
              />
            </div>

            <div>
              <label htmlFor="pm-notes" style={labelStyle}>Catatan penutupan (opsional)</label>
              <div className="template-chip-row">
                {PERIOD_NOTE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl}
                    type="button"
                    className={`template-chip-btn ${periodNotes === tpl ? "active" : ""}`}
                    aria-pressed={periodNotes === tpl}
                    onClick={() => setPeriodNotes(tpl)}
                  >
                    {tpl}
                  </button>
                ))}
              </div>
              <input
                id="pm-notes"
                type="text"
                maxLength={300}
                value={periodNotes}
                onChange={e => setPeriodNotes(e.target.value)}
                placeholder="Catatan singkat periode ini"
                style={inputStyle}
              />
            </div>

            <div>
              <label htmlFor="pm-variance-note" style={labelStyle}>Catatan selisih setoran (opsional)</label>
              <div className="template-chip-row">
                {VARIANCE_NOTE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl}
                    type="button"
                    className={`template-chip-btn ${varianceNote === tpl ? "active" : ""}`}
                    aria-pressed={varianceNote === tpl}
                    onClick={() => setVarianceNote(tpl)}
                  >
                    {tpl}
                  </button>
                ))}
              </div>
              <input
                id="pm-variance-note"
                type="text"
                maxLength={300}
                value={varianceNote}
                onChange={e => setVarianceNote(e.target.value)}
                placeholder="Penjelasan jika ada selisih"
                style={inputStyle}
              />
            </div>
          </div>
        )}

        {/* Executive 2x2 Snapshot Grid */}
        {preview && summary && endEngine && (
          <div className="period-snapshot-block">
            <div className="period-metric-grid tabular-nums">
              <div className="period-metric-tile">
                <span className="period-metric-label">Saldo akhir toko periode</span>
                <strong className={`period-metric-val ${preview.finalCashBalance < 0 ? "amber" : ""}`}>
                  {money(preview.finalCashBalance)}
                </strong>
                {preview.finalCashBalance < 0 && summary.depositDiscrepancy > 0 && (
                  <span className="period-metric-hint">Karena lebih setor (periode ini saja)</span>
                )}
              </div>
              <div className="period-metric-tile">
                <span className="period-metric-label">Stok terbawa lanjut</span>
                <strong className="period-metric-val">
                  {new Intl.NumberFormat("id-ID").format(preview.carryoverStockUnits)} pcs
                </strong>
              </div>
              <div className="period-metric-tile">
                <span className="period-metric-label">Omzet bersih periode</span>
                <strong className="period-metric-val">{money(summary.omzetBersih.min)}</strong>
              </div>
              <div className="period-metric-tile">
                <span className="period-metric-label">Selisih setoran mitra</span>
                <strong
                  className={`period-metric-val ${
                    summary.depositDiscrepancy < 0
                      ? "red"
                      : summary.depositDiscrepancy > 0
                      ? "blue"
                      : "green"
                  }`}
                >
                  {summary.depositDiscrepancy === 0
                    ? "Pas (Rp 0)"
                    : `${summary.depositDiscrepancy < 0 ? "Kurang " : "Lebih "}${money(Math.abs(summary.depositDiscrepancy))}`}
                </strong>
              </div>
            </div>

            <button
              type="button"
              className="period-details-toggle"
              onClick={() => setShowPreviewDetails(v => !v)}
              aria-expanded={showPreviewDetails}
            >
              <span>
                Rincian kas periode ({preview.deletionsInRange.length} catatan terhapus)
              </span>
              {showPreviewDetails ? <ChevronUp size={16} strokeWidth={1.75} /> : <ChevronDown size={16} strokeWidth={1.75} />}
            </button>

            {showPreviewDetails && (
              <div className="period-details-panel tabular-nums">
                <div><span style={labelStyle}>Barang terjual</span><strong>{money(summary.grossSales.min)}</strong></div>
                <div><span style={labelStyle}>Pemasukan lain</span><strong>{money(summary.otherIncomeTotal)}</strong></div>
                <div><span style={labelStyle}>Biaya operasional</span><strong style={{ color: summary.expensesOperational > 0 ? "var(--red)" : "var(--ink)" }}>{summary.expensesOperational > 0 ? money(-summary.expensesOperational) : money(0)}</strong></div>
                <div><span style={labelStyle}>Diskon manual (masuk biaya)</span><strong style={{ color: summary.discountTotal.max > 0 ? "var(--red)" : "var(--ink)" }}>{summary.discountTotal.max > 0 ? money(-summary.discountTotal.max) : money(0)}</strong></div>
                <div><span style={labelStyle}>Barang rusak</span><strong style={{ color: summary.damageLossRetailTotal > 0 ? "var(--red)" : "var(--ink)" }}>{summary.damageLossRetailTotal > 0 ? money(-summary.damageLossRetailTotal) : money(0)}</strong></div>
                <div><span style={labelStyle}>Sisa barang</span><strong style={{ color: summary.sisaBarangRetail > 0 ? "var(--red)" : "var(--ink)" }}>{summary.sisaBarangRetail > 0 ? money(-summary.sisaBarangRetail) : money(0)}</strong></div>
                <div><span style={labelStyle}>Omzet bersih / Seharusnya</span><strong>{money(summary.omzetBersih.min)}</strong></div>
                <div><span style={labelStyle}>Setoran diterima</span><strong>{money(summary.depositsTotal)}</strong></div>
              </div>
            )}
          </div>
        )}

        {/* Validation & Actionable Blocker Checklist */}
        {rangeValidation.errorMessage && (
          <p role="alert" className="period-inline-alert danger">
            {rangeValidation.errorMessage}
          </p>
        )}

        {!serverDataLoaded && (
          <p role="status" className="period-inline-alert muted">
            Memuat data server...
          </p>
        )}

        {blockers && !depositReadyToLock && (
          <div className="period-blocker-card" role="alert">
            <div className="period-blocker-head">
              <AlertTriangle size={16} strokeWidth={1.75} aria-hidden="true" />
              <strong>Lengkapi sebelum mengunci periode</strong>
            </div>

            {blockers.uncheckedProducts.length > 0 && (
              <div className="period-blocker-list">
                <div className="period-blocker-sub">
                  {blockers.uncheckedProducts.length} barang belum memiliki cek sisa di rentang ini:
                </div>
                {blockers.uncheckedProducts.slice(0, 6).map((item) => (
                  <div key={item.productId} className="period-blocker-row">
                    <span className="period-blocker-name">
                      {item.name}
                      {!item.active ? " (nonaktif)" : ""} · <span className="tabular-nums">sisa {item.availableUnits} pcs</span>
                    </span>
                    {item.availableUnits === 0 && (
                      <button
                        type="button"
                        className="period-mini-action"
                        disabled={!serverDataLoaded || busy}
                        onClick={() => handleManualConfirmZeroCheck(item.productId, item.name)}
                      >
                        Catat 0 pcs
                      </button>
                    )}
                  </div>
                ))}
                {blockers.uncheckedProducts.length > 6 && (
                  <div className="period-blocker-more">
                    +{blockers.uncheckedProducts.length - 6} barang lainnya belum dicek
                  </div>
                )}
              </div>
            )}

            {blockers.excessStockProducts.length > 0 && (
              <div className="period-blocker-sub">
                Cek selisih lebih pada: {blockers.excessStockProducts.map((p) => p.name).join(", ")}.
              </div>
            )}

            {blockers.hasDiscountReview && (
              <div className="period-blocker-sub">
                Isi jumlah terjual saat diskon pada cek stok terakhir.
              </div>
            )}

            {onNavigateToStockCheck && blockers.uncheckedProducts.length > 0 && (
              <button
                type="button"
                className="btn btn-paper period-blocker-cta"
                onClick={onNavigateToStockCheck}
              >
                <span>Buka Cek Sisa Stok</span>
                <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          className="btn btn-primary"
          aria-busy={busy}
          disabled={!serverDataLoaded || busy || !preview || !rangeValid || !periodComplete || overlap || !depositReadyToLock}
          onClick={() => setShowCloseConfirm(true)}
          style={{ width: "100%", minHeight: "48px", marginTop: "14px" }}
        >
          {busy ? "Memproses..." : "Tutup dan kunci periode"}
        </button>

        {/* Peak-End Rule: Clear post-close confirmation summary + safe next steps */}
        {lastClosedSnapshot && (
          <div className="period-peak-summary" role="status" aria-live="polite">
            <div className="period-peak-head">
              <span className="period-peak-title">
                <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />
                <span>Periode Berhasil Dikunci</span>
              </span>
              <button
                type="button"
                className="period-peak-dismiss"
                onClick={() => setLastClosedSnapshot(null)}
              >
                Tutup
              </button>
            </div>
            <div style={{ fontSize: "12px", color: "var(--ink)", fontWeight: 600 }}>
              {lastClosedSnapshot.label || `${formatDateTimeShort(lastClosedSnapshot.periodStart)} – ${formatDateTimeShort(lastClosedSnapshot.periodEnd)}`}
            </div>
            <div className="period-peak-grid">
              <div>
                <span style={labelStyle}>Saldo kas laci</span>
                <strong>{money(lastClosedSnapshot.finalCashBalance)}</strong>
              </div>
              <div>
                <span style={labelStyle}>Stok lanjut</span>
                <strong>{lastClosedSnapshot.carryoverStockUnits !== undefined ? `${lastClosedSnapshot.carryoverStockUnits} pcs` : "Utuh tercatat"}</strong>
              </div>
            </div>
            <div className="period-peak-actions">
              <button
                type="button"
                className="btn btn-paper"
                onClick={() => setShowArchiveDrawer(true)}
              >
                Arsip Terhapus
              </button>
              <button
                type="button"
                className="btn btn-paper"
                onClick={() => setShowCorrectionDrawer(true)}
              >
                Koreksi Catatan
              </button>
            </div>
          </div>
        )}

        <ResponsiveSheet
          open={showCloseConfirm}
          onOpenChange={(open) => {
            if (!open && !busy) setShowCloseConfirm(false);
          }}
          title="Konfirmasi tutup periode"
          description={preview ? `${formatDateTimeShort(preview.startIso)} – ${formatDateTimeShort(preview.endIso)}` : ""}
        >
          {preview && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", fontSize: "12px", padding: "12px", borderRadius: "14px", background: "var(--canvas)", border: "1px solid var(--border-hairline)", fontVariantNumeric: "tabular-nums" }}>
              <div><span style={labelStyle}>Omzet bersih</span><strong>{money(summary?.omzetBersih.min ?? 0)}</strong></div>
              <div><span style={labelStyle}>Saldo akhir toko</span><strong>{money(preview.finalCashBalance)}</strong></div>
              <div><span style={labelStyle}>Setoran diterima</span><strong>{money(summary?.depositsTotal ?? 0)}</strong></div>
              <div><span style={labelStyle}>Stok lanjut utuh</span><strong>{new Intl.NumberFormat("id-ID").format(preview.carryoverStockUnits)} pcs</strong></div>
            </div>
          )}
          <p style={{ fontSize: "12px", lineHeight: 1.5, margin: 0, color: "var(--muted)" }}>
            Angka periode yang dikunci tetap aman. Perubahan selanjutnya lewat Koreksi Catatan atau Pemulihan Arsip.
          </p>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", justifyContent: "flex-end" }}>
            <button
              type="button"
              className="btn btn-paper"
              disabled={busy}
              onClick={() => setShowCloseConfirm(false)}
              style={{ flex: 1, minHeight: "48px" }}
            >
              Periksa ulang
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy || !serverDataLoaded || !preview || !rangeValid || !periodComplete || overlap || !depositReadyToLock}
              onClick={handleClosePeriod}
              style={{ flex: 1, minHeight: "48px" }}
            >
              {busy ? "Menyimpan..." : "Ya, kunci periode"}
            </button>
          </div>
        </ResponsiveSheet>
      </div>

      {/* CARD 2: ACTION HUB (2 Clean Drawers: Archive + Correction) */}
      <div className="period-action-hub">
        <button
          type="button"
          className="period-hub-row"
          onClick={() => setShowArchiveDrawer(true)}
        >
          <div className="period-hub-icon tone-neutral">
            <History size={18} strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="period-hub-copy">
            <strong>Arsip Terhapus &amp; Pemulihan</strong>
            <span>
              {consolidatedGroups.length === 0
                ? "Belum ada item terhapus"
                : `${deletedGroupCount} terhapus · ${restoredGroupCount} dipulihkan`}
            </span>
          </div>
          <span className="period-hub-cta">
            <span>Buka</span>
            <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
          </span>
        </button>

        <button
          type="button"
          className="period-hub-row"
          onClick={() => setShowCorrectionDrawer(true)}
        >
          <div className="period-hub-icon tone-brand">
            <ShieldCheck size={18} strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="period-hub-copy">
            <strong>Koreksi Catatan</strong>
            <span>
              Perbaiki angka tanpa hapus riwayat ({payload.corrections.length} tercatat)
            </span>
          </div>
          <span className="period-hub-cta">
            <span>Atur</span>
            <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
          </span>
        </button>
      </div>

      {/* CARD 3: CLOSED PERIODS SNAPSHOTS */}
      {closedPeriods.length > 0 && (
        <div className="period-bento-card">
          <div className="period-card-head" style={{ marginBottom: "10px" }}>
            <h3 style={{ fontSize: "14px", fontWeight: 800, margin: 0 }}>
              Periode Ditutup ({closedPeriods.length})
            </h3>
            <span style={{ fontSize: "12px", color: "var(--muted)", fontWeight: 600 }}>Terkunci</span>
          </div>
          <div style={{ display: "grid", gap: "8px" }}>
            {closedPeriods
              .slice()
              .sort((a, b) => Date.parse(b.periodEnd) - Date.parse(a.periodEnd))
              .map(period => {
                const isOpen = expandedClosedId === period.id;
                const vBadge = varianceLabel(period.varianceStatus, period.depositDiscrepancy);
                return (
                  <div key={period.id} className="period-closed-item tabular-nums">
                    <button
                      type="button"
                      className="period-closed-trigger"
                      onClick={() => setExpandedClosedId(isOpen ? null : period.id)}
                      aria-expanded={isOpen}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: "12.5px" }}>
                          {period.label || `${formatDateTimeShort(period.periodStart)} – ${formatDateTimeShort(period.periodEnd)}`}
                        </div>
                        {period.label && (
                          <div style={{ fontSize: "12px", color: "var(--muted)", marginTop: "2px" }}>
                            {formatDateTimeShort(period.periodStart)} – {formatDateTimeShort(period.periodEnd)}
                          </div>
                        )}
                      </div>
                      <div style={{ textAlign: "right", flexShrink: 0 }}>
                        <div style={{ fontWeight: 800, fontSize: "13px" }}>{money(period.finalCashBalance)}</div>
                        <span style={{ fontSize: "12px", fontWeight: 700, color: vBadge.color }}>{vBadge.text}</span>
                      </div>
                    </button>

                    {isOpen && (
                      <div className="period-closed-details">
                        <div><span style={labelStyle}>Penjualan</span><strong>{money(period.totalSales)}</strong></div>
                        <div><span style={labelStyle}>Setoran diterima</span><strong>{money(period.totalDeposits)}</strong></div>
                        <div><span style={labelStyle}>Selisih setoran</span><strong>{money(period.depositDiscrepancy ?? 0)}</strong></div>
                        <div><span style={labelStyle}>Stok terbawa</span><strong>{period.carryoverStockUnits !== undefined ? `${period.carryoverStockUnits} pcs` : "Utuh tercatat"}</strong></div>
                        {period.varianceNote && (
                          <div style={{ gridColumn: "1 / -1", color: "var(--muted)" }}>
                            <strong>Catatan selisih:</strong> {period.varianceNote}
                          </div>
                        )}
                        {period.notes && (
                          <div style={{ gridColumn: "1 / -1", color: "var(--muted)" }}>
                            <strong>Catatan periode:</strong> {period.notes}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {formError && <p role="alert" className="period-inline-alert danger">{formError}</p>}

      {/* DRAWER 1: ARSIP TERHAPUS & PEMULIHAN MANUAL */}
      <ResponsiveSheet
        open={showArchiveDrawer}
        onOpenChange={(open) => {
          if (!open && !busy) setShowArchiveDrawer(false);
        }}
        title="Arsip Terhapus & Pemulihan"
        description="Pilih manual item yang ingin dipulihkan (Undo) atau dihapus ulang (Redo). Tidak ada perubahan otomatis."
      >
        {/* Filter Stack: Date Preset, Type, Status, Search */}
        <div className="archive-filter-stack">
          <div className="archive-search-wrap">
            <Search size={15} strokeWidth={1.75} aria-hidden="true" />
            <input
              type="search"
              value={archiveSearch}
              onChange={(e) => setArchiveSearch(e.target.value)}
              placeholder="Cari nama barang atau alasan..."
              aria-label="Cari catatan terhapus"
              className="archive-search-input"
            />
          </div>

          {/* Date/Time Filter */}
          <div>
            <span className="archive-filter-label">
              <Calendar size={13} strokeWidth={1.75} aria-hidden="true" /> Waktu &amp; Tanggal
            </span>
            <div className="template-chip-row" style={{ marginBottom: archiveDatePreset === "kustom" ? "8px" : 0 }}>
              {(
                [
                  { id: "semua", label: "Semua Waktu" },
                  { id: "hari_ini", label: "Hari Ini" },
                  { id: "7_hari", label: "7 Hari" },
                  { id: "30_hari", label: "30 Hari" },
                  { id: "kustom", label: "Kustom" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`template-chip-btn ${archiveDatePreset === opt.id ? "active" : ""}`}
                  aria-pressed={archiveDatePreset === opt.id}
                  onClick={() => setArchiveDatePreset(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {archiveDatePreset === "kustom" && (
              <div className="period-date-grid">
                <label style={{ minWidth: 0 }}>
                  <span style={labelStyle}>Dari tanggal</span>
                  <input
                    type="date"
                    className="field-input"
                    value={archiveStartDateKey}
                    onChange={(e) => setArchiveStartDateKey(e.target.value)}
                    style={{ ...inputStyle, fontSize: "12.5px" }}
                  />
                </label>
                <label style={{ minWidth: 0 }}>
                  <span style={labelStyle}>Sampai tanggal</span>
                  <input
                    type="date"
                    className="field-input"
                    value={archiveEndDateKey}
                    onChange={(e) => setArchiveEndDateKey(e.target.value)}
                    style={{ ...inputStyle, fontSize: "12.5px" }}
                  />
                </label>
              </div>
            )}
          </div>

          {/* Type Filter */}
          <div>
            <span className="archive-filter-label">
              <SlidersHorizontal size={13} strokeWidth={1.75} aria-hidden="true" /> Jenis Catatan
            </span>
            <div className="template-chip-row" style={{ marginBottom: 0 }}>
              {(
                [
                  { id: "semua", label: "Semua" },
                  { id: "barang_terjual", label: "Terjual" },
                  { id: "belanja_barang", label: "Belanja" },
                  { id: "cek_stok", label: "Cek Stok" },
                  { id: "operasional", label: "Biaya & Kas" },
                  { id: "lainnya", label: "Lainnya" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`template-chip-btn ${archiveTypeFilter === opt.id ? "active" : ""}`}
                  aria-pressed={archiveTypeFilter === opt.id}
                  onClick={() => setArchiveTypeFilter(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Status Filter */}
          <div className="segmented-tabs-bar" style={{ gridTemplateColumns: "repeat(3, 1fr)", marginBottom: 0 }}>
            {(
              [
                { id: "DELETED", label: `Terhapus (${deletedGroupCount})` },
                { id: "RESTORED", label: `Dipulihkan (${restoredGroupCount})` },
                { id: "semua", label: `Semua (${consolidatedGroups.length})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`segmented-tab-btn ${archiveStatusFilter === opt.id ? "active" : ""}`}
                aria-pressed={archiveStatusFilter === opt.id}
                onClick={() => setArchiveStatusFilter(opt.id)}
                style={{ fontSize: "12px", minHeight: "44px", padding: "6px 4px" }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Manual Selection Toolbar */}
        {filteredGroups.length > 0 && (
          <div className="archive-select-bar">
            <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--muted)" }}>
              {filteredGroups.length} item tampil · {selectedDeletionIds.length} terpilih manual
            </span>
            <div style={{ display: "flex", gap: "6px" }}>
              <button
                type="button"
                className="period-mini-action"
                onClick={() => {
                  const visibleIds = filteredGroups.flatMap((g) => g.deletionIds);
                  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedDeletionIds.includes(id));
                  if (allSelected) {
                    setSelectedDeletionIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
                  } else {
                    setSelectedDeletionIds((prev) => [...new Set([...prev, ...visibleIds])]);
                  }
                }}
              >
                {filteredGroups.flatMap((g) => g.deletionIds).every((id) => selectedDeletionIds.includes(id))
                  ? "Batal semua"
                  : "Pilih tampil"}
              </button>
              {selectedDeletionIds.length > 0 && (
                <button
                  type="button"
                  className="period-mini-action"
                  onClick={() => setSelectedDeletionIds([])}
                >
                  Kosongkan
                </button>
              )}
            </div>
          </div>
        )}

        {/* Consolidated Group List */}
        {filteredGroups.length === 0 ? (
          <div className="archive-empty-box">
            Tidak ada catatan yang sesuai filter saat ini.
          </div>
        ) : (
          <div className="archive-group-list">
            {filteredGroups.map((group) => {
              const selectedSet = new Set(selectedDeletionIds);
              const selectedMemberCount = group.deletionIds.filter((id) => selectedSet.has(id)).length;
              const isAllChecked = selectedMemberCount === group.deletionIds.length;
              const isPartialChecked = selectedMemberCount > 0 && !isAllChecked;
              const isExpanded = Boolean(expandedGroupIds[group.groupId]);
              const isRestored = group.status === "RESTORED";

              return (
                <div key={group.groupId} className={`archive-group-card ${isAllChecked || isPartialChecked ? "selected" : ""}`}>
                  <div className="archive-group-top">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={isAllChecked ? true : isPartialChecked ? "mixed" : false}
                      aria-label={`Pilih ${group.title}`}
                      className={`archive-check-btn ${isAllChecked ? "checked" : isPartialChecked ? "mixed" : ""}`}
                      onClick={() => toggleGroupSelection(group.deletionIds)}
                    >
                      {(isAllChecked || isPartialChecked) && <Check size={14} strokeWidth={2.2} aria-hidden="true" />}
                    </button>

                    <div className="archive-group-body" onClick={() => toggleGroupSelection(group.deletionIds)}>
                      <div className="archive-group-badges">
                        <span className={`archive-cat-badge ${group.primaryCategory === "barang_terjual" ? "sale" : isRestored ? "restored" : "deleted"}`}>
                          {group.primaryCategoryLabel}
                        </span>
                        <span className={`archive-state-tag ${isRestored ? "restored" : "deleted"}`}>
                          {group.status === "RESTORED"
                            ? "Dipulihkan"
                            : group.status === "PARTIAL"
                            ? "Sebagian Pulih"
                            : "Terhapus"}
                        </span>
                      </div>

                      <div className="archive-group-title-row tabular-nums">
                        <strong className="archive-group-title">{group.title}</strong>
                        {(group.amount !== null || group.quantity !== null) && (
                          <span className="archive-group-amount">
                            {group.amount !== null ? money(group.amount) : ""}
                            {group.quantity !== null ? `${group.amount !== null ? " · " : ""}${group.quantity} pcs` : ""}
                          </span>
                        )}
                      </div>

                      {group.subtitle && (
                        <div className="archive-group-sub">{group.subtitle}</div>
                      )}

                      <div className="archive-group-meta tabular-nums">
                        <span>{group.reason}</span>
                        <span>
                          {isRestored
                            ? `Dipulihkan: ${formatDateTimeShort(group.restoredAt || group.deletedAt)}`
                            : `Dihapus: ${formatDateTimeShort(group.deletedAt)}`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {group.entries.length > 1 && (
                    <div className="archive-group-expand-bar">
                      <button
                        type="button"
                        className="archive-expand-btn"
                        aria-expanded={isExpanded}
                        onClick={() =>
                          setExpandedGroupIds((prev) => ({
                            ...prev,
                            [group.groupId]: !isExpanded,
                          }))
                        }
                      >
                        <span>Rincian komponen ({group.entries.length})</span>
                        {isExpanded ? <ChevronUp size={15} strokeWidth={1.75} /> : <ChevronDown size={15} strokeWidth={1.75} />}
                      </button>

                      {isExpanded && (
                        <div className="archive-member-list">
                          {group.entries.map((entry) => {
                            const checked = selectedSet.has(entry.id);
                            return (
                              <button
                                key={entry.id}
                                type="button"
                                role="checkbox"
                                aria-checked={checked}
                                className={`archive-member-row ${checked ? "checked" : ""}`}
                                onClick={() => toggleSingleDeletionId(entry.id)}
                              >
                                <span className={`archive-mini-check ${checked ? "checked" : ""}`}>
                                  {checked && <Check size={12} strokeWidth={2.2} aria-hidden="true" />}
                                </span>
                                <span className="archive-member-label">
                                  {DELETION_CATEGORY_LABELS[entry.category]} · {entry.label}
                                </span>
                                <span className="archive-member-val tabular-nums">
                                  {entry.amount !== null && entry.amount !== undefined ? money(entry.amount) : ""}
                                  {entry.quantity !== null && entry.quantity !== undefined
                                    ? `${entry.amount ? " · " : ""}${entry.quantity} pcs`
                                    : ""}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Reason Templates + Manual Execute Bar */}
        {consolidatedGroups.length > 0 && (
          <div className="archive-action-footer">
            <div>
              <label htmlFor="archive-reason-input" style={labelStyle}>
                Alasan tindakan (opsional · klik template atau ketik)
              </label>
              <div className="template-chip-row">
                {ARCHIVE_REASON_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl}
                    type="button"
                    className={`template-chip-btn ${auditReasonInput === tpl ? "active" : ""}`}
                    aria-pressed={auditReasonInput === tpl}
                    onClick={() => setAuditReasonInput(tpl)}
                  >
                    {tpl}
                  </button>
                ))}
              </div>
              <input
                id="archive-reason-input"
                type="text"
                maxLength={200}
                value={auditReasonInput}
                onChange={(e) => setAuditReasonInput(e.target.value)}
                placeholder="Alasan pemulihan / hapus ulang"
                style={inputStyle}
              />
            </div>

            <div className="archive-cta-row">
              {selectedDeletedIds.length > 0 && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!serverDataLoaded || busy}
                  onClick={handleRestoreSelected}
                  style={{ flex: 1, minHeight: "48px", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "6px" }}
                >
                  <RotateCcw size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span>Pulihkan Pilihan ({selectedDeletedIds.length})</span>
                </button>
              )}
              {selectedRestoredIds.length > 0 && (
                <button
                  type="button"
                  className="btn btn-paper"
                  disabled={!serverDataLoaded || busy}
                  onClick={handleRedoSelected}
                  style={{ flex: 1, minHeight: "48px", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "6px" }}
                >
                  <Redo2 size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span>Hapus Lagi Pilihan ({selectedRestoredIds.length})</span>
                </button>
              )}
              {selectedDeletedIds.length === 0 && selectedRestoredIds.length === 0 && (
                <div className="archive-selection-hint">
                  <CheckCircle2 size={15} strokeWidth={1.75} aria-hidden="true" />
                  <span>Centang item di atas untuk memulihkan (Undo) atau menghapus ulang (Redo).</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Collapsible Audit Trail */}
        {periodAuditLogs.length > 0 && (
          <div style={{ borderTop: "1px solid var(--border-hairline)", paddingTop: "12px" }}>
            <button
              type="button"
              className="period-details-toggle"
              aria-expanded={showAuditTrail}
              onClick={() => setShowAuditTrail((v) => !v)}
            >
              <span>Jejak Audit Penghapusan &amp; Undo/Redo ({periodAuditLogs.length})</span>
              {showAuditTrail ? <ChevronUp size={15} strokeWidth={1.75} /> : <ChevronDown size={15} strokeWidth={1.75} />}
            </button>
            {showAuditTrail && (
              <div style={{ marginTop: "8px", padding: "10px 12px", borderRadius: "12px", background: "var(--canvas)", border: "1px solid var(--border-hairline)", display: "grid", gap: "8px", fontSize: "12px" }}>
                {periodAuditLogs.slice(0, auditLimit).map(audit => (
                  <div key={audit.id} style={{ paddingBottom: "8px", borderBottom: "1px solid var(--border-hairline)" }}>
                    <div style={{ fontWeight: 700 }}>
                      {audit.action === "UNDO_RESTORE"
                        ? "Dipulihkan (Undo)"
                        : audit.action === "REDO_DELETE"
                        ? "Dihapus Lagi (Redo)"
                        : "Dihapus"} · {audit.label}
                    </div>
                    <div style={{ color: "var(--muted)", marginTop: "2px" }}>
                      {formatDateTimeShort(audit.occurredAt)}
                      {audit.quantity ? ` · ${audit.quantity} pcs` : ""}
                      {audit.amount ? ` · ${money(audit.amount)}` : ""}
                      {audit.reason ? ` — ${audit.reason}` : ""}
                    </div>
                  </div>
                ))}
                {periodAuditLogs.length > auditLimit && (
                  <button
                    type="button"
                    className="btn btn-paper"
                    onClick={() => setAuditLimit((n) => n + 15)}
                    style={{ minHeight: "44px", fontSize: "12px" }}
                  >
                    Tampilkan {Math.min(15, periodAuditLogs.length - auditLimit)} berikutnya
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </ResponsiveSheet>

      {/* DRAWER 2: KOREKSI CATATAN (APPEND-ONLY) */}
      <ResponsiveSheet
        open={showCorrectionDrawer}
        onOpenChange={(open) => {
          if (!open && !busy) setShowCorrectionDrawer(false);
        }}
        title="Koreksi Catatan"
        description="Perbaiki nominal atau jumlah pada periode berjalan maupun terkunci tanpa menghapus catatan lama."
      >
        <form onSubmit={handleCorrection} className="form-section-stack">
          <label className="period-field-label">
            <span>Rentang catatan</span>
            <select
              value={correctionPeriodId}
              onChange={(e) => {
                setCorrectionPeriodId(e.target.value);
                setTargetId("");
              }}
              required
              className="period-field-input"
            >
              <option value="OPEN_RANGE" disabled={!rangeValid || !periodComplete || overlap}>
                Periode belum ditutup · {periodStart} – {periodEnd}
              </option>
              {closedPeriods.map((period) => (
                <option key={period.id} value={period.id}>
                  {period.label || `${new Date(period.periodStart).toLocaleDateString("id-ID")} – ${new Date(period.periodEnd).toLocaleDateString("id-ID")}`} · Ditutup
                </option>
              ))}
            </select>
            {overlap && correctionPeriodId === "OPEN_RANGE" && (
              <span role="alert" style={{ color: "var(--red)", fontSize: "12px", fontWeight: 600 }}>
                Rentang aktif bertumpang-tindih dengan periode yang sudah ditutup.
              </span>
            )}
            {!periodComplete && correctionPeriodId === "OPEN_RANGE" && (
              <span role="alert" style={{ color: "var(--amber)", fontSize: "12px", fontWeight: 600 }}>
                Rentang aktif harus berakhir pada waktu sekarang atau sebelumnya.
              </span>
            )}
          </label>

          <div>
            <span className="period-field-label" style={{ marginBottom: "6px" }}>Jenis catatan</span>
            <div className="template-chip-row" style={{ marginBottom: 0 }}>
              {(
                [
                  { id: "EXPENSE", label: "Biaya" },
                  { id: "PURCHASE", label: "Belanja" },
                  { id: "DEPOSIT", label: "Setoran" },
                  { id: "OTHER_INCOME", label: "Masuk" },
                  { id: "OWNER_WITHDRAWAL", label: "Prive" },
                  { id: "STOCK_COUNT", label: "Cek Stok" },
                ] as const
              ).map((item) => {
                const active = correctionType === item.id;
                const count = correctionCountsByType[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`template-chip-btn ${active ? "active" : ""}`}
                    aria-pressed={active}
                    onClick={() => {
                      setCorrectionType(item.id);
                      setTargetId("");
                    }}
                  >
                    {item.label} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="period-field-label" style={{ marginBottom: "6px" }}>Pilih catatan yang dikoreksi</span>
            {availableTargets.length === 0 ? (
              <div className="archive-empty-box" style={{ padding: "14px 12px" }}>
                Belum ada catatan jenis ini pada rentang waktu terpilih.
              </div>
            ) : (
              <div className="period-target-list" data-lenis-prevent role="listbox" aria-label="Pilih catatan yang dikoreksi">
                {availableTargets.map((item) => {
                  const selected = targetId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`period-target-btn ${selected ? "active" : ""}`}
                      onClick={() => setTargetId(item.id)}
                    >
                      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>
                        {item.label}
                      </span>
                      {selected && <Check size={15} strokeWidth={2.2} style={{ flexShrink: 0 }} aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {targetRecord && <div style={{ padding: "10px", background: "var(--canvas)", border: "1px solid var(--border-hairline)", borderRadius: "10px", fontSize: "12px", display: "grid", gap: "5px" }}>
            <strong>Nilai saat ini: {String(currentValue)}</strong>
            <span style={{ color: targetInsidePeriod && sourceEvent ? "var(--green)" : "var(--red)", fontWeight: 700 }}>
              {targetInsidePeriod ? "Catatan berada dalam periode" : "Catatan di luar periode"}
            </span>
            {sourceEvent
              ? <span>Terhubung ke catatan sumber #{sourceEvent.seq}{selectedPeriod?.isClosed ? " · periode tertutup" : " · periode berjalan"}</span>
              : <span style={{ color: "var(--red)", fontWeight: 700 }}>Referensi sumber tidak tersedia. Koreksi tidak dapat disimpan.</span>}
          </div>}

          <label><span style={labelStyle}>{correctionType === "STOCK_COUNT" ? "Sisa fisik baru (pcs)" : correctionType === "OTHER_INCOME" ? "Nominal per satuan baru (Rupiah)" : "Nominal baru (Rupiah)"}</span>
            <input inputMode="numeric" value={correctedValue} onChange={e => setCorrectedValue(e.target.value.replace(/[^0-9]/g, ""))} placeholder="Masukkan nilai koreksi" required style={inputStyle} />
          </label>

          <div>
            <label htmlFor="corr-reason-input" style={labelStyle}>Alasan koreksi (klik template atau ketik)</label>
            <div className="template-chip-row">
              {CORRECTION_REASON_TEMPLATES.map((tpl) => (
                <button
                  key={tpl}
                  type="button"
                  className={`template-chip-btn ${reason === tpl ? "active" : ""}`}
                  aria-pressed={reason === tpl}
                  onClick={() => setReason(tpl)}
                >
                  {tpl}
                </button>
              ))}
            </div>
            <textarea
              id="corr-reason-input"
              value={reason}
              onChange={e => setReason(e.target.value)}
              minLength={3}
              maxLength={300}
              required
              rows={2}
              placeholder="Jelaskan alasan koreksi"
              style={{ ...inputStyle, minHeight: "64px", resize: "vertical" }}
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={!serverDataLoaded || busy || !selectedPeriod || !targetRecord || !targetInsidePeriod || !sourceEvent || reason.trim().length < 3 || correctedValue === ""}
            style={{ width: "100%", minHeight: "48px" }}
          >
            {busy ? "Menyimpan..." : "Simpan koreksi sebagai catatan baru"}
          </button>
        </form>

        {payload.corrections.length > 0 && (
          <div style={{ marginTop: "6px", borderTop: "1px solid var(--border-hairline)", paddingTop: "10px" }}>
            <button
              type="button"
              className="period-details-toggle"
              aria-expanded={showCorrectionHistory}
              onClick={() => setShowCorrectionHistory((v) => !v)}
            >
              <span>Riwayat koreksi ({payload.corrections.length})</span>
              {showCorrectionHistory ? <ChevronUp size={15} strokeWidth={1.75} /> : <ChevronDown size={15} strokeWidth={1.75} />}
            </button>
            {showCorrectionHistory && (
              <div style={{ marginTop: "8px", display: "grid", gap: "8px" }}>
                {payload.corrections.slice().sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)).map(item => (
                  <div key={item.id} style={{ padding: "10px", borderRadius: "12px", background: "var(--canvas)", border: "1px solid var(--border-hairline)", fontSize: "12px", fontVariantNumeric: "tabular-nums" }}>
                    <strong>{targetTypeLabelMap[item.targetType] ?? item.targetType.replaceAll("_", " ")}</strong>
                    <div style={{ fontSize: "12px", marginTop: "3px" }}>
                      {correctionValue(item.previousValueJson, item.targetType)} <span style={{ color: "var(--muted)" }}>→</span> <strong>{correctionValue(item.newValueJson, item.targetType)}</strong>
                    </div>
                    <div style={{ color: "var(--blue)", fontWeight: 700, fontSize: "12px", marginTop: "2px" }}>
                      {item.sourceSeq ? `Terhubung ke catatan sumber #${item.sourceSeq}` : "Koreksi lama · referensi sumber belum tersedia"}
                      {item.relatedSourceEventIds?.length ? ` · ${item.relatedSourceEventIds.length} catatan terkait` : ""}
                    </div>
                    <div style={{ color: "var(--muted)", fontSize: "12px", marginTop: "2px" }}>{item.reason}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </ResponsiveSheet>
    </section>
  );
}
