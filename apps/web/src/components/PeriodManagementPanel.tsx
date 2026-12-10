import { useEffect, useMemo, useState } from "react";
import { calculatePeriodSummary, runStoreFinancialEngine, type CatalogProduct } from "@/engine/v1/engineBridge";
import type { TokoSakalaPayload } from "@/storage/types";
import type { ApiEvent } from "@/api/client";
import { findActiveCorrectionSourceEvent, findActiveRelatedSaleEvent } from "@/domain/correction-source";
import { ResponsiveSheet } from "./ResponsiveSheet";

type ClosedPeriod = TokoSakalaPayload["closedPeriods"][number];
type CorrectionType = "PURCHASE" | "EXPENSE" | "DEPOSIT" | "STOCK_COUNT" | "OTHER_INCOME" | "OWNER_WITHDRAWAL";

interface Props {
  payload: TokoSakalaPayload;
  ledgerEvents: ApiEvent[];
  catalog: CatalogProduct[];
  serverDataLoaded: boolean;
  onSave: (payload: TokoSakalaPayload, successTitle: string) => Promise<boolean>;
}

const money = (value: number) => {
  const truncated = Math.trunc(value);
  const formatted = new Intl.NumberFormat("id-ID").format(Math.abs(truncated));
  return truncated < 0 ? `−Rp ${formatted}` : `Rp ${formatted}`;
};
const dateInput = (date: Date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};
const localDate = (value: string) => new Date(`${value}T00:00:00`);
const endOfLocalDate = (value: string) => new Date(`${value}T23:59:59.999`);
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

export function PeriodManagementPanel({ payload, ledgerEvents, catalog, serverDataLoaded, onSave }: Props) {
  const today = new Date();
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  const [periodStart, setPeriodStart] = useState(dateInput(monday));
  const [periodEnd, setPeriodEnd] = useState(dateInput(sunday));
  const [busy, setBusy] = useState(false);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [correctionPeriodId, setCorrectionPeriodId] = useState("");
  const [correctionType, setCorrectionType] = useState<CorrectionType>("EXPENSE");
  const [targetId, setTargetId] = useState("");
  const [reason, setReason] = useState("");
  const [correctedValue, setCorrectedValue] = useState("");

  const start = localDate(periodStart);
  const end = endOfLocalDate(periodEnd);
  const rangeValid = Number.isFinite(start.getTime()) && Number.isFinite(end.getTime()) && start <= end;
  const periodComplete = rangeValid && end.getTime() <= Date.now();
  const startIso = rangeValid ? start.toISOString() : "";
  const endIso = rangeValid ? end.toISOString() : "";

  const summary = useMemo(() => rangeValid
    ? calculatePeriodSummary(payload, catalog, startIso, endIso)
    : null, [payload, catalog, rangeValid, startIso, endIso]);
  const endEngine = useMemo(() => rangeValid
    ? runStoreFinancialEngine(payload, catalog, endIso)
    : null, [payload, catalog, rangeValid, endIso]);

  const overlap = useMemo(() => payload.closedPeriods.some(period => {
    const a = Date.parse(period.periodStart), b = Date.parse(period.periodEnd);
    return start.getTime() <= b && end.getTime() >= a;
  }), [payload.closedPeriods, periodStart, periodEnd, rangeValid]);

  const closedPeriods = payload.closedPeriods || [];
  type CorrectionPeriodRange = Pick<ClosedPeriod, "id" | "periodStart" | "periodEnd"> & { isClosed: boolean };
  const selectedClosedPeriod = closedPeriods.find(period => period.id === correctionPeriodId);
  const selectedPeriod: CorrectionPeriodRange | undefined = selectedClosedPeriod
    ? { ...selectedClosedPeriod, isClosed: true }
    : correctionPeriodId === "OPEN_RANGE" && rangeValid && periodComplete && !overlap
    ? { id: "OPEN_RANGE", periodStart: startIso, periodEnd: endIso, isClosed: false }
    : undefined;
  const productName = (productId: string) => catalog.find(product => product.id === productId)?.name || productId;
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

  const handleClosePeriod = async () => {
    setFormError(null);
    if (!summary || !endEngine || !rangeValid) {
      setFormError("Rentang tanggal tidak valid.");
      return;
    }
    if (!periodComplete) {
      setFormError("Periode belum berakhir. Tutup setelah tanggal akhir periode selesai.");
      return;
    }
    if (overlap) {
      setFormError("Rentang ini bertumpang tindih dengan periode yang sudah ditutup.");
      return;
    }
    if (endEngine.certainty !== "PASTI") {
      setFormError("Periode belum dapat ditutup karena masih ada angka yang perlu diperiksa atau belum diketahui.");
      return;
    }
    setBusy(true);
    try {
      const snapshot: ClosedPeriod = {
        id: `close-${crypto.randomUUID()}`,
        periodStart: start.toISOString(),
        periodEnd: end.toISOString(),
        closedAt: new Date().toISOString(),
        totalSales: summary.grossSales.min,
        totalExpenses: summary.expensesTotal,
        totalDeposits: summary.depositsTotal,
        discountTotal: summary.discountTotal.max,
        salesAfterDiscount: summary.untungKotor.min,
        otherIncomeTotal: summary.otherIncomeTotal,
        expensesLaciTotal: summary.expensesLaciTotal,
        expectedDeposit: summary.expectedDeposit,
        depositDiscrepancy: summary.depositDiscrepancy,
        certainty: endEngine.certainty,
        finalCashBalance: endEngine.engineOutput.totals.storeCashAfterDeposits.min - endEngine.discountTotal.max,
        isLocked: true,
      };
      const saved = await onSave({ ...payload, closedPeriods: [...closedPeriods, snapshot] }, "Periode berhasil ditutup");
      if (saved) setShowCloseConfirm(false);
      else setFormError("Periode belum tersimpan. Periksa koneksi dan coba lagi.");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Periode gagal ditutup.");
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

  const panelStyle: React.CSSProperties = {
    background: "var(--paper)", border: "1px solid var(--rim-light)", borderRadius: "24px",
    padding: "18px", boxShadow: "var(--bento-shadow)", color: "var(--ink)",
  };
  const labelStyle: React.CSSProperties = {
    display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "5px", color: "var(--muted)",
  };
  const inputStyle: React.CSSProperties = {
    width: "100%", minHeight: "44px", border: "1px solid var(--rim-light)", borderRadius: "14px",
    padding: "8px 12px", background: "var(--surface-subtle)", color: "var(--ink)", font: "inherit",
  };
  const targetTypeLabelMap: Record<string, string> = {
    EXPENSE: "Biaya Operasional",
    PURCHASE: "Belanja Barang",
    DEPOSIT: "Setoran Karyawan",
    OTHER_INCOME: "Pemasukan Lain",
    OWNER_WITHDRAWAL: "Prive Pemilik",
    STOCK_COUNT: "Penyesuaian Stok",
  };

  return (
    <section aria-labelledby="period-management-title" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <div style={panelStyle}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", alignItems: "center", marginBottom: "10px" }}>
          <div>
            <h2 id="period-management-title" style={{ fontSize: "16px", fontWeight: 700 }}>Penutupan Periode</h2>
            <p style={{ fontSize: "12px", color: "var(--muted)", marginTop: "3px" }}>Kunci laporan periode yang selesai agar angkanya tetap utuh.</p>
          </div>
          <span style={{ fontSize: "12px", fontWeight: 700, background: "var(--brand-tint)", color: "var(--brand-tint-text)", border: "1px solid var(--soft-active-border)", padding: "5px 10px", borderRadius: "999px", flexShrink: 0 }}>Kas Tunai</span>
        </div>
        <div className="period-date-grid">
          <label><span style={labelStyle}>Mulai periode</span><input aria-label="Mulai periode" type="date" value={periodStart} onChange={e => setPeriodStart(e.target.value)} style={{ ...inputStyle, fontSize: "12.5px", padding: "10px 9px", fontVariantNumeric: "tabular-nums" }} /></label>
          <label><span style={labelStyle}>Akhir periode</span><input aria-label="Akhir periode" type="date" value={periodEnd} onChange={e => setPeriodEnd(e.target.value)} style={{ ...inputStyle, fontSize: "12.5px", padding: "10px 9px", fontVariantNumeric: "tabular-nums" }} /></label>
        </div>
        {summary && endEngine && (
          <div style={{ marginTop: "14px", borderTop: "1px solid var(--border-hairline)", paddingTop: "10px", display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "10px 14px", fontVariantNumeric: "tabular-nums" }}>
            <div style={{ paddingBottom: "8px", borderBottom: "1px solid var(--border-hairline)" }}><span style={labelStyle}>Penjualan</span><strong style={{ fontSize: "14px" }}>{money(summary.grossSales.min)}</strong></div>
            <div style={{ paddingBottom: "8px", borderBottom: "1px solid var(--border-hairline)" }}><span style={labelStyle}>Diskon</span><strong style={{ fontSize: "14px", color: summary.discountTotal.max > 0 ? "var(--red)" : "var(--ink)" }}>{summary.discountTotal.max > 0 ? money(-summary.discountTotal.max) : money(0)}</strong></div>
            <div style={{ paddingBottom: "8px", borderBottom: "1px solid var(--border-hairline)" }}><span style={labelStyle}>Pemasukan lain</span><strong style={{ fontSize: "14px" }}>{money(summary.otherIncomeTotal)}</strong></div>
            <div style={{ paddingBottom: "8px", borderBottom: "1px solid var(--border-hairline)" }}><span style={labelStyle}>Pengeluaran laci</span><strong style={{ fontSize: "14px", color: summary.expensesLaciTotal > 0 ? "var(--red)" : "var(--ink)" }}>{summary.expensesLaciTotal > 0 ? money(-summary.expensesLaciTotal) : money(0)}</strong></div>
            <div style={{ paddingBottom: "8px", borderBottom: "1px solid var(--border-hairline)" }}><span style={labelStyle}>Setoran seharusnya</span><strong style={{ fontSize: "14px" }}>{money(summary.expectedDeposit)}</strong></div>
            <div style={{ paddingBottom: "8px", borderBottom: "1px solid var(--border-hairline)" }}><span style={labelStyle}>Setoran diterima</span><strong style={{ fontSize: "14px" }}>{money(summary.depositsTotal)}</strong></div>
            <div style={{ paddingBottom: "8px", borderBottom: "1px solid var(--border-hairline)" }}><span style={labelStyle}>Selisih setoran</span><strong style={{ fontSize: "14px", color: summary.depositDiscrepancy < 0 ? "var(--red)" : summary.depositDiscrepancy > 0 ? "var(--green)" : "var(--ink)" }}>{money(summary.depositDiscrepancy)}</strong></div>
            <div style={{ paddingBottom: "8px", borderBottom: "1px solid var(--border-hairline)" }}><span style={labelStyle}>Saldo kas akhir kumulatif</span><strong style={{ fontSize: "14px" }}>{money(endEngine.engineOutput.totals.storeCashAfterDeposits.min - endEngine.discountTotal.max)}</strong></div>
          </div>
        )}
        <p style={{ fontSize: "12px", color: "var(--muted)", marginTop: "9px", lineHeight: 1.45 }}>
          Saldo kas akhir dihitung menyeluruh sampai tanggal akhir periode.
        </p>
        {!rangeValid && <p role="alert" style={{ color: "var(--red)", fontSize: "12px", marginTop: "8px" }}>Tanggal akhir harus sama atau setelah tanggal mulai.</p>}
        {rangeValid && !periodComplete && (
          <p role="status" style={{ color: "var(--muted)", fontSize: "12px", marginTop: "8px", lineHeight: 1.45 }}>
            Tombol kunci aktif setelah tanggal akhir periode ({new Date(`${periodEnd}T00:00:00`).toLocaleDateString("id-ID")}) selesai.
          </p>
        )}
        {!serverDataLoaded && <p role="status" style={{ color: "var(--muted)", fontSize: "12px", marginTop: "8px" }}>Menunggu data server siap dimuat.</p>}
        {overlap && <p role="alert" style={{ color: "var(--red)", fontSize: "12px", marginTop: "8px" }}>Periode bertumpang tindih dengan periode yang sudah ditutup.</p>}
        {endEngine && endEngine.certainty !== "PASTI" && <p role="alert" style={{ color: "var(--amber)", fontSize: "12px", marginTop: "8px" }}>Angka periode belum pasti. Selesaikan pemeriksaan sebelum penutupan.</p>}
        <button type="button" className="btn btn-primary" disabled={!serverDataLoaded || busy || !summary || !endEngine || !rangeValid || !periodComplete || overlap || endEngine.certainty !== "PASTI"} onClick={() => setShowCloseConfirm(true)}
          style={{ width: "100%", minHeight: "48px", marginTop: "12px" }}>
          {busy ? "Memproses..." : "Tutup dan kunci periode"}
        </button>
        <ResponsiveSheet
          open={showCloseConfirm}
          onOpenChange={(open) => {
            if (!open && !busy) setShowCloseConfirm(false);
          }}
          title="Konfirmasi penutupan periode"
          description={`${new Date(periodStart + "T00:00:00").toLocaleDateString("id-ID")} – ${new Date(periodEnd + "T00:00:00").toLocaleDateString("id-ID")}`}
        >
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", fontSize: "12px", padding: "12px", borderRadius: "12px", background: "var(--canvas)", border: "1px solid var(--border-hairline)", fontVariantNumeric: "tabular-nums" }}>
            <div><span style={labelStyle}>Penjualan</span><strong>{money(summary?.grossSales.min ?? 0)}</strong></div>
            <div><span style={labelStyle}>Pengeluaran laci</span><strong>{money(summary?.expensesLaciTotal ?? 0)}</strong></div>
            <div><span style={labelStyle}>Setoran diterima</span><strong>{money(summary?.depositsTotal ?? 0)}</strong></div>
            <div><span style={labelStyle}>Selisih setoran</span><strong>{money(summary?.depositDiscrepancy ?? 0)}</strong></div>
          </div>
          <p style={{ fontSize: "12px", lineHeight: 1.5, margin: 0, color: "var(--muted)" }}>
            Setelah dikunci, laporan ini tidak bisa diubah. Salah catat tetap bisa dikoreksi sebagai catatan baru.
          </p>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-paper" disabled={busy} onClick={() => setShowCloseConfirm(false)}
              style={{ flex: 1, minHeight: "44px" }}>Kembali periksa</button>
            <button type="button" className="btn btn-primary" disabled={busy || !serverDataLoaded || !summary || !endEngine || !rangeValid || !periodComplete || overlap || endEngine.certainty !== "PASTI"}
              onClick={handleClosePeriod} style={{ flex: 1, minHeight: "44px" }}>
              {busy ? "Menyimpan..." : "Ya, tutup dan kunci"}
            </button>
          </div>
        </ResponsiveSheet>
        {closedPeriods.length > 0 && <div style={{ marginTop: "14px" }}>
          <strong style={{ fontSize: "12.5px" }}>Periode yang sudah ditutup</strong>
          {closedPeriods.slice().sort((a,b) => Date.parse(b.periodStart)-Date.parse(a.periodStart)).map(period => (
            <div key={period.id} style={{ display: "flex", justifyContent: "space-between", gap: "10px", padding: "9px 0", borderBottom: "1px solid var(--line)", fontSize: "12px", fontVariantNumeric: "tabular-nums" }}>
              <span>{new Date(period.periodStart).toLocaleDateString("id-ID")} – {new Date(period.periodEnd).toLocaleDateString("id-ID")}</span>
              <strong>{money(period.totalSales)}</strong>
            </div>
          ))}
        </div>}
      </div>

      <div style={panelStyle}>
        <h2 style={{ fontSize: "16px", fontWeight: 700 }}>Koreksi Catatan</h2>
        <p style={{ fontSize: "12px", color: "var(--muted)", margin: "4px 0 12px", lineHeight: 1.45 }}>
          Perbaiki nominal atau jumlah tanpa menghapus catatan lama.
        </p>
        <form onSubmit={handleCorrection} style={{ display: "grid", gap: "9px" }}>
          <label><span style={labelStyle}>Rentang catatan</span>
            <select value={correctionPeriodId} onChange={e => { setCorrectionPeriodId(e.target.value); setTargetId(""); }} required style={inputStyle}>
              <option value="">Pilih rentang</option>
              <option value="OPEN_RANGE" disabled={!rangeValid || !periodComplete || overlap}>
                Periode belum ditutup · {periodStart} – {periodEnd}
              </option>
              {closedPeriods.map(period => <option key={period.id} value={period.id}>{new Date(period.periodStart).toLocaleDateString("id-ID")} – {new Date(period.periodEnd).toLocaleDateString("id-ID")} · Ditutup</option>)}
            </select>
            {overlap && correctionPeriodId === "OPEN_RANGE" && <span role="alert" style={{ color: "var(--red)", fontSize: "12px" }}>Rentang aktif bertumpang-tindih dengan periode yang sudah ditutup.</span>}
            {!periodComplete && correctionPeriodId === "OPEN_RANGE" && <span role="alert" style={{ color: "var(--amber)", fontSize: "12px" }}>Rentang aktif harus berakhir pada hari ini atau tanggal sebelumnya.</span>}
          </label>
          <label><span style={labelStyle}>Jenis catatan</span>
            <select value={correctionType} onChange={e => { setCorrectionType(e.target.value as CorrectionType); setTargetId(""); }} style={inputStyle}>
              <option value="EXPENSE">Pengeluaran</option><option value="PURCHASE">Belanja barang</option>
              <option value="DEPOSIT">Setoran karyawan</option><option value="OTHER_INCOME">Pemasukan lain</option>
              <option value="OWNER_WITHDRAWAL">Pengambilan pemilik</option><option value="STOCK_COUNT">Cek sisa stok</option>
            </select>
          </label>
          <label><span style={labelStyle}>Catatan yang dikoreksi</span>
            <select value={targetId} onChange={e => setTargetId(e.target.value)} required style={inputStyle}>
              <option value="">Pilih catatan pada periode ini</option>
              {availableTargets.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </label>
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
          <label><span style={labelStyle}>Alasan koreksi</span>
            <textarea value={reason} onChange={e => setReason(e.target.value)} minLength={3} maxLength={300} required rows={2} placeholder="Jelaskan alasan koreksi" style={{ ...inputStyle, minHeight: "72px", resize: "vertical" }} />
          </label>
          <button type="submit" disabled={!serverDataLoaded || busy || !selectedPeriod || !targetRecord || !targetInsidePeriod || !sourceEvent || reason.trim().length < 3 || correctedValue === ""}
            style={{ minHeight: "48px", borderRadius: "14px", background: "var(--blue)", color: "#fffdf6", fontWeight: 700, border: "none", boxShadow: "var(--shadow)" }}>
            {busy ? "Menyimpan..." : "Simpan koreksi sebagai catatan baru"}
          </button>
        </form>
        {payload.corrections.length > 0 && <div style={{ marginTop: "14px" }}>
          <strong style={{ fontSize: "13px" }}>Riwayat koreksi</strong>
          {payload.corrections.slice().sort((a,b) => Date.parse(b.occurredAt)-Date.parse(a.occurredAt)).map(item => (
            <div key={item.id} style={{ padding: "10px 0", borderBottom: "1px solid var(--border-hairline)", fontSize: "12px", fontVariantNumeric: "tabular-nums" }}>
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
        </div>}
      </div>
      {formError && <p role="alert" style={{ color: "var(--red)", fontSize: "12px", fontWeight: 600 }}>{formError}</p>}
    </section>
  );
}
