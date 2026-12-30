import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { showSakalaToast } from '@/components/ui/SakalaToast';
import { findClosedPeriodForDate } from '@/domain/correction-helpers';
import {
  cancelHistoryEntriesCleanly,
  cancelOperationalRecord,
  cancelStockCheckMovements,
  type HistoryCancellationTarget,
  type RemovedHistoryEntries,
} from '@/domain/ledger-void';
import { syncOpenProductDerivedSales } from '@/engine/v1/engineBridge';
import type { TokoSakalaPayload } from '@/storage';
import type { ProductItem } from '@/screens/appShared';
import type { ConfirmActionSheetState } from '@/hooks/usePurchaseCart';

export interface UseHistoryAndVoidActionsParams {
  docPayload: TokoSakalaPayload;
  docPayloadRef: MutableRefObject<TokoSakalaPayload>;
  catalogList: ProductItem[];
  setStockCounts: Dispatch<SetStateAction<Record<string, number | null>>>;
  setCheckedTodayIds: Dispatch<SetStateAction<Set<string>>>;
  setSelectedStokIds: Dispatch<SetStateAction<Set<string>>>;
  setStokMultiSelect: Dispatch<SetStateAction<boolean>>;
  setSelectedHomeHistoryIds: Dispatch<SetStateAction<Set<string>>>;
  setHomeActivityMultiSelect: Dispatch<SetStateAction<boolean>>;
  setSelectedRiwayatIds: Dispatch<SetStateAction<Set<string>>>;
  setRiwayatMultiSelect: Dispatch<SetStateAction<boolean>>;
  setSelectedSavedCheckIds: Dispatch<SetStateAction<Set<string>>>;
  setSavedChecksMultiSelect: Dispatch<SetStateAction<boolean>>;
  setConfirmActionSheet: Dispatch<SetStateAction<ConfirmActionSheetState | null>>;
  onClearDetailModal: () => void;
  executeSaveTransaction: (
    nextPayload: TokoSakalaPayload,
    successTitle: string,
    options?: { skipToast?: boolean }
  ) => Promise<boolean>;
  showToast: (msg: string) => void;
}

export function useHistoryAndVoidActions({
  docPayload,
  docPayloadRef,
  catalogList,
  setStockCounts,
  setCheckedTodayIds,
  setSelectedStokIds,
  setStokMultiSelect,
  setSelectedHomeHistoryIds,
  setHomeActivityMultiSelect,
  setSelectedRiwayatIds,
  setRiwayatMultiSelect,
  setSelectedSavedCheckIds,
  setSavedChecksMultiSelect,
  setConfirmActionSheet,
  onClearDetailModal,
  executeSaveTransaction,
  showToast,
}: UseHistoryAndVoidActionsParams) {
  const requestVoidStockCheckMovements = (movementIds: string[], summaryLabel?: string) => {
    if (movementIds.length === 0) return;
    const idSet = new Set(movementIds);
    const targets = (docPayload.stockMovements || []).filter(
      (m) => idSet.has(m.id) && m.type === 'CHECK_ADJUSTMENT'
    );
    if (targets.length === 0) {
      showToast('Catatan cek sisa stok tidak ditemukan.');
      return;
    }

    const closedTarget = targets.find((m) => findClosedPeriodForDate(docPayload.closedPeriods, m.occurredAt));
    if (closedTarget) {
      showToast('Cek stok berada di periode yang sudah ditutup. Gunakan Tutup dan Koreksi di menu Laporan -> Setoran Mitra.');
      return;
    }

    const affectedProductIds = Array.from(new Set(targets.map((t) => t.productId)));
    const linkedSales = (docPayload.salesRecords || []).filter((s) =>
      targets.some((t) => t.productId === s.productId && t.occurredAt === s.occurredAt)
    );
    const totalSalesReversed = linkedSales.reduce((sum, s) => sum + s.totalSalesValue, 0);
    const totalSoldReversed = linkedSales.reduce((sum, s) => sum + s.soldUnits, 0);

    const salesNotice =
      linkedSales.length > 0
        ? ` Penjualan terkait (${totalSoldReversed} pcs · Rp ${new Intl.NumberFormat('id-ID').format(totalSalesReversed)}) ikut dibatalkan dan Uang Siap Setoran langsung menyesuaikan.`
        : ' Stok catatan barang akan dikembalikan ke posisi sebelum pemeriksaan ini.';

    setConfirmActionSheet({
      title:
        targets.length === 1
          ? `Urungkan Cek ${summaryLabel || 'Stok'}?`
          : `Urungkan ${targets.length} Cek Stok Terpilih?`,
      message: `Catatan cek fisik terpilih akan dibatalkan lewat pencatatan ledger.${salesNotice}`,
      confirmLabel: 'Ya, Urungkan Cek',
      tone: 'danger',
      onConfirm: async () => {
        const result = cancelStockCheckMovements(docPayload, movementIds);
        if (!result.ok) {
          showToast(result.error);
          setConfirmActionSheet(null);
          return;
        }
        setConfirmActionSheet(null);
        const ok = await executeSaveTransaction(
          result.nextPayload,
          targets.length === 1
            ? `Pembatalan cek stok ${summaryLabel || ''}`.trim()
            : `Pembatalan ${targets.length} cek stok`
        );
        if (ok) {
          setStockCounts((prev) => {
            const next = { ...prev };
            affectedProductIds.forEach((pid) => delete next[pid]);
            return next;
          });
          setCheckedTodayIds((prev) => {
            const next = new Set(prev);
            affectedProductIds.forEach((pid) => next.delete(pid));
            return next;
          });
          setSelectedStokIds(new Set());
          setStokMultiSelect(false);
          onClearDetailModal();
        }
      },
    });
  };

  const requestVoidOperationalEntry = (
    targetType: 'EXPENSE' | 'OTHER_INCOME',
    targetId: string,
    label: string,
    occurredAt?: string
  ) => {
    if (occurredAt && findClosedPeriodForDate(docPayload.closedPeriods, occurredAt)) {
      showToast('Catatan berada di periode yang sudah ditutup. Gunakan Tutup dan Koreksi di menu Laporan -> Setoran Mitra.');
      return;
    }

    const isExpense = targetType === 'EXPENSE';
    setConfirmActionSheet({
      title: isExpense ? 'Batalkan Catatan Biaya?' : 'Batalkan Catatan Pemasukan?',
      message: isExpense
        ? `Catat pembatalan untuk ${label}. Target setoran dan kas bersih toko langsung diperbarui otomatis.`
        : `Catat pembatalan untuk ${label}. Target setoran dan kas bersih toko langsung disesuaikan.`,
      confirmLabel: 'Ya, Batalkan Catatan',
      tone: 'danger',
      onConfirm: async () => {
        const result = cancelOperationalRecord(docPayload, targetType, targetId);
        if (!result.ok) {
          showToast(result.error);
          setConfirmActionSheet(null);
          return;
        }
        setConfirmActionSheet(null);
        await executeSaveTransaction(
          result.nextPayload,
          isExpense ? `Biaya dibatalkan (${label})` : `Pemasukan dibatalkan (${label})`
        );
      },
    });
  };

  const restoreVoidedHistoryEntries = async (removedEntries: RemovedHistoryEntries) => {
    const base = docPayloadRef.current;
    const mergeUniqueById = <T extends { id: string }>(restored: T[], existing: T[]): T[] => {
      const seen = new Set(existing.map((entry) => entry.id));
      const filteredRestored = restored.filter((entry) => !seen.has(entry.id));
      return [...filteredRestored, ...existing];
    };

    let restoredPayload: TokoSakalaPayload = {
      ...base,
      purchaseRecords: mergeUniqueById(removedEntries.purchases, base.purchaseRecords || []),
      stockMovements: mergeUniqueById(removedEntries.stockMovements, base.stockMovements || []),
      salesRecords: mergeUniqueById(removedEntries.salesRecords, base.salesRecords || []),
      expenses: mergeUniqueById(removedEntries.expenses, base.expenses || []),
      otherIncomes: mergeUniqueById(removedEntries.otherIncomes, base.otherIncomes || []),
      deposits: mergeUniqueById(removedEntries.deposits, base.deposits || []),
      ownerWithdrawals: mergeUniqueById(removedEntries.ownerWithdrawals, base.ownerWithdrawals || []),
    };

    const affectedProductIds = new Set<string>([
      ...removedEntries.purchases.map((p) => p.productId),
      ...removedEntries.stockMovements.map((m) => m.productId),
    ]);
    for (const pid of affectedProductIds) {
      const synced = syncOpenProductDerivedSales(restoredPayload, catalogList, pid);
      restoredPayload = { ...restoredPayload, salesRecords: synced.salesRecords };
    }

    await executeSaveTransaction(restoredPayload, 'Catatan riwayat dipulihkan');
  };

  const executeVoidHistoryTargets = async (
    targets: readonly HistoryCancellationTarget[],
    summaryLabel?: string
  ) => {
    const result = cancelHistoryEntriesCleanly(docPayloadRef.current, targets, catalogList);
    if (!result.ok) {
      showToast(result.error);
      return;
    }

    const ok = await executeSaveTransaction(
      result.nextPayload,
      targets.length === 1
        ? `${summaryLabel || 'Catatan riwayat'} dihapus`
        : `${result.removedCount} catatan riwayat dihapus`,
      { skipToast: true }
    );
    if (ok) {
      const removedProductIds = Array.from(
        new Set(result.removedEntries.stockMovements.map((m) => m.productId))
      );
      if (removedProductIds.length > 0) {
        setStockCounts((prev) => {
          const next = { ...prev };
          removedProductIds.forEach((pid) => delete next[pid]);
          return next;
        });
        setCheckedTodayIds((prev) => {
          const next = new Set(prev);
          removedProductIds.forEach((pid) => next.delete(pid));
          return next;
        });
      }
      setSelectedHomeHistoryIds(new Set());
      setHomeActivityMultiSelect(false);
      setSelectedRiwayatIds(new Set());
      setRiwayatMultiSelect(false);
      setSelectedSavedCheckIds(new Set());
      setSavedChecksMultiSelect(false);
      onClearDetailModal();

      showSakalaToast(
        targets.length === 1
          ? `${summaryLabel || 'Catatan'} dihapus dari riwayat.`
          : `${result.removedCount} catatan dihapus dari riwayat.`,
        {
          tone: 'success',
          duration: 6000,
          action: {
            label: 'Undo',
            onClick: () => {
              void restoreVoidedHistoryEntries(result.removedEntries);
            },
          },
        }
      );
    }
  };

  const requestVoidHistoryTargets = (
    targets: readonly HistoryCancellationTarget[],
    summaryLabel?: string,
    directWithoutConfirm = false
  ) => {
    if (targets.length === 0) return;
    const preflight = cancelHistoryEntriesCleanly(docPayloadRef.current, targets, catalogList);
    if (!preflight.ok) {
      showToast(preflight.error);
      return;
    }

    if (directWithoutConfirm) {
      void executeVoidHistoryTargets(targets, summaryLabel);
      return;
    }

    setConfirmActionSheet({
      title:
        targets.length === 1
          ? `Hapus Riwayat ${summaryLabel || 'Ini'}?`
          : `Hapus ${targets.length} Catatan Riwayat?`,
      message:
        'Catatan terpilih dan dampaknya ke stok atau setoran akan dibersihkan lewat pencatatan ledger. Kamu masih bisa memakai tombol Undo sesaat setelah dihapus.',
      confirmLabel: 'Ya, Hapus Riwayat',
      tone: 'danger',
      onConfirm: async () => {
        setConfirmActionSheet(null);
        await executeVoidHistoryTargets(targets, summaryLabel);
      },
    });
  };

  return {
    requestVoidStockCheckMovements,
    requestVoidOperationalEntry,
    requestVoidHistoryTargets,
  };
}
