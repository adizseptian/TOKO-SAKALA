import type { Dispatch, SetStateAction } from 'react';
import type { HistoryCancellationTarget } from '@/domain/ledger-void';
import type { StoreFinancialSummary } from '@/engine/v1/engineBridge';
import type { ProductItem, PurchaseCartItem, Screen, UnifiedHistoryItem } from '@/screens/appShared';

export interface MultiSelectDockInput {
  currentScreen: Screen;
  stokTab: 'CEK' | 'KATALOG';
  katalogMultiSelect: boolean;
  setKatalogMultiSelect: Dispatch<SetStateAction<boolean>>;
  selectedKatalogIds: Set<string>;
  setSelectedKatalogIds: Dispatch<SetStateAction<Set<string>>>;
  katalogStockFilter: 'SEMUA' | 'TERSEDIA' | 'HABIS' | 'NONAKTIF';
  stokMultiSelect: boolean;
  setStokMultiSelect: Dispatch<SetStateAction<boolean>>;
  selectedStokIds: Set<string>;
  setSelectedStokIds: Dispatch<SetStateAction<Set<string>>>;
  checkedTodayIds: Set<string>;
  setCheckedTodayIds: Dispatch<SetStateAction<Set<string>>>;
  setStockCounts: Dispatch<SetStateAction<Record<string, number | null>>>;
  activeStoreSummary: StoreFinancialSummary;
  homeActivityMultiSelect: boolean;
  setHomeActivityMultiSelect: Dispatch<SetStateAction<boolean>>;
  selectedHomeHistoryIds: Set<string>;
  setSelectedHomeHistoryIds: Dispatch<SetStateAction<Set<string>>>;
  riwayatMultiSelect: boolean;
  setRiwayatMultiSelect: Dispatch<SetStateAction<boolean>>;
  selectedRiwayatIds: Set<string>;
  setSelectedRiwayatIds: Dispatch<SetStateAction<Set<string>>>;
  riwayatPageSize: number;
  catatMultiSelect: boolean;
  setCatatMultiSelect: Dispatch<SetStateAction<boolean>>;
  selectedCartIds: Set<string>;
  setSelectedCartIds: Dispatch<SetStateAction<Set<string>>>;
  purchaseCart: PurchaseCartItem[];
  setPurchaseCart: Dispatch<SetStateAction<PurchaseCartItem[]>>;
  activeCatalogList: ProductItem[];
  inactiveCatalogList: ProductItem[];
  ringkasanRange: { start: string; end: string };
  allHistoryItems: UnifiedHistoryItem[];
  filteredSortedHistory: UnifiedHistoryItem[];
  requestRemoveProducts: (productIds: string[], label?: string) => void;
  requestVoidHistoryTargets: (targets: HistoryCancellationTarget[], label?: string, direct?: boolean) => void;
  showToast: (msg: string) => void;
}

export interface MultiSelectDockState {
  multiSelectActive: boolean;
  selectedCount: number;
  allSelected: boolean;
  canCheckAction: boolean;
  canUndoAction: boolean;
  onToggleSelectAll?: () => void;
  onBulkCheck?: () => void;
  onBulkUndo?: () => void;
  onBulkDelete?: () => void;
  onCancelMultiSelect: () => void;
}

export function resolveMultiSelectDockState(input: MultiSelectDockInput): MultiSelectDockState {
  const {
    currentScreen,
    stokTab,
    katalogMultiSelect,
    setKatalogMultiSelect,
    selectedKatalogIds,
    setSelectedKatalogIds,
    katalogStockFilter,
    stokMultiSelect,
    setStokMultiSelect,
    selectedStokIds,
    setSelectedStokIds,
    checkedTodayIds,
    setCheckedTodayIds,
    setStockCounts,
    activeStoreSummary,
    homeActivityMultiSelect,
    setHomeActivityMultiSelect,
    selectedHomeHistoryIds,
    setSelectedHomeHistoryIds,
    riwayatMultiSelect,
    setRiwayatMultiSelect,
    selectedRiwayatIds,
    setSelectedRiwayatIds,
    riwayatPageSize,
    catatMultiSelect,
    setCatatMultiSelect,
    selectedCartIds,
    setSelectedCartIds,
    purchaseCart,
    setPurchaseCart,
    activeCatalogList,
    inactiveCatalogList,
    ringkasanRange,
    allHistoryItems,
    filteredSortedHistory,
    requestRemoveProducts,
    requestVoidHistoryTargets,
    showToast,
  } = input;

  const isKatalogMulti =
    katalogMultiSelect &&
    (currentScreen === 'barang' || (currentScreen === 'stok' && stokTab === 'KATALOG'));
  const isStokCekMulti = stokMultiSelect && currentScreen === 'stok' && stokTab === 'CEK';
  const isHomeMulti = homeActivityMultiSelect && currentScreen === 'beranda';
  const isRiwayatMulti = riwayatMultiSelect && currentScreen === 'riwayat';
  const isCatatMulti = catatMultiSelect && currentScreen === 'catat';

  const multiSelectActive =
    isKatalogMulti || isStokCekMulti || isHomeMulti || isRiwayatMulti || isCatatMulti;

  let selectedCount = 0;
  let allSelected = false;
  let canCheckAction = false;
  let canUndoAction = false;
  let onToggleSelectAll: (() => void) | undefined;
  let onBulkCheck: (() => void) | undefined;
  let onBulkUndo: (() => void) | undefined;
  let onBulkDelete: (() => void) | undefined;
  let onCancelMultiSelect = () => {
    setKatalogMultiSelect(false);
    setSelectedKatalogIds(new Set());
    setStokMultiSelect(false);
    setSelectedStokIds(new Set());
    setHomeActivityMultiSelect(false);
    setSelectedHomeHistoryIds(new Set());
    setRiwayatMultiSelect(false);
    setSelectedRiwayatIds(new Set());
    setCatatMultiSelect(false);
    setSelectedCartIds(new Set());
  };

  if (isStokCekMulti) {
    const allIds = activeCatalogList.map((p) => p.id);
    selectedCount = selectedStokIds.size;
    allSelected = allIds.length > 0 && selectedCount >= allIds.length;
    canCheckAction = true;
    canUndoAction = Array.from(selectedStokIds).some((id) => checkedTodayIds.has(id));
    onToggleSelectAll = () => {
      if (allSelected) setSelectedStokIds(new Set());
      else setSelectedStokIds(new Set(allIds));
    };
    onBulkCheck = () => {
      const ids = Array.from(selectedStokIds);
      if (ids.length === 0) return;
      setCheckedTodayIds((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.add(id));
        return next;
      });
      setStockCounts((prev) => {
        const next = { ...prev };
        ids.forEach((id) => {
          if (next[id] === null || next[id] === undefined) {
            next[id] = activeStoreSummary.stockByProduct.get(id)?.availableUnits ?? 0;
          }
        });
        return next;
      });
      showToast(`${ids.length} barang ditandai sudah dicek ✓`);
      setStokMultiSelect(false);
      setSelectedStokIds(new Set());
    };
    onBulkUndo = () => {
      const ids = Array.from(selectedStokIds);
      if (ids.length === 0) return;
      setCheckedTodayIds((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      });
      setStockCounts((prev) => {
        const next = { ...prev };
        ids.forEach((id) => {
          delete next[id];
        });
        return next;
      });
      showToast(`${ids.length} cek stok diurungkan.`);
      setStokMultiSelect(false);
      setSelectedStokIds(new Set());
    };
    onBulkDelete = () => {
      const ids = Array.from(selectedStokIds);
      if (ids.length > 0) requestRemoveProducts(ids);
    };
    onCancelMultiSelect = () => {
      setStokMultiSelect(false);
      setSelectedStokIds(new Set());
    };
  } else if (isKatalogMulti) {
    const pool = katalogStockFilter === 'NONAKTIF' ? inactiveCatalogList : activeCatalogList;
    const allIds = pool.map((p) => p.id);
    selectedCount = selectedKatalogIds.size;
    allSelected = allIds.length > 0 && selectedCount >= allIds.length;
    onToggleSelectAll = () => {
      if (allSelected) setSelectedKatalogIds(new Set());
      else setSelectedKatalogIds(new Set(allIds));
    };
    onBulkDelete = () => {
      const ids = Array.from(selectedKatalogIds);
      if (ids.length > 0) requestRemoveProducts(ids);
    };
    onCancelMultiSelect = () => {
      setKatalogMultiSelect(false);
      setSelectedKatalogIds(new Set());
    };
  } else if (isHomeMulti) {
    const homeStartMs = Date.parse(ringkasanRange.start);
    const homeEndMs = Date.parse(ringkasanRange.end);
    const selectable = allHistoryItems
      .filter((it) => Number.isFinite(it.timeMs) && it.timeMs >= homeStartMs && it.timeMs <= homeEndMs)
      .slice(0, 3)
      .filter((it) => Boolean(it.rawId && it.recordType));
    const targets: HistoryCancellationTarget[] = selectable
      .filter((it) => selectedHomeHistoryIds.has(it.id))
      .map((it) => ({ id: it.rawId!, recordType: it.recordType! }));
    selectedCount = targets.length;
    allSelected = selectable.length > 0 && targets.length === selectable.length;
    onToggleSelectAll = () => {
      if (allSelected) setSelectedHomeHistoryIds(new Set());
      else setSelectedHomeHistoryIds(new Set(selectable.map((it) => it.id)));
    };
    onBulkDelete = () => {
      if (targets.length > 0) requestVoidHistoryTargets(targets);
    };
    onCancelMultiSelect = () => {
      setHomeActivityMultiSelect(false);
      setSelectedHomeHistoryIds(new Set());
    };
  } else if (isRiwayatMulti) {
    const selectable = filteredSortedHistory
      .slice(0, riwayatPageSize)
      .filter((it) => Boolean(it.rawId && it.recordType));
    const targets: HistoryCancellationTarget[] = selectable
      .filter((it) => selectedRiwayatIds.has(it.id))
      .map((it) => ({ id: it.rawId!, recordType: it.recordType! }));
    selectedCount = targets.length;
    allSelected = selectable.length > 0 && targets.length === selectable.length;
    onToggleSelectAll = () => {
      if (allSelected) setSelectedRiwayatIds(new Set());
      else setSelectedRiwayatIds(new Set(selectable.map((it) => it.id)));
    };
    onBulkDelete = () => {
      if (targets.length > 0) requestVoidHistoryTargets(targets);
    };
    onCancelMultiSelect = () => {
      setRiwayatMultiSelect(false);
      setSelectedRiwayatIds(new Set());
    };
  } else if (isCatatMulti) {
    const allIds = purchaseCart.map((c) => c.productId);
    selectedCount = selectedCartIds.size;
    allSelected = allIds.length > 0 && selectedCount >= allIds.length;
    onToggleSelectAll = () => {
      if (allSelected) setSelectedCartIds(new Set());
      else setSelectedCartIds(new Set(allIds));
    };
    onBulkDelete = () => {
      if (selectedCartIds.size === 0) return;
      setPurchaseCart((prev) => prev.filter((c) => !selectedCartIds.has(c.productId)));
      setSelectedCartIds(new Set());
      setCatatMultiSelect(false);
      showToast('Barang terpilih dihapus dari keranjang.');
    };
    onCancelMultiSelect = () => {
      setCatatMultiSelect(false);
      setSelectedCartIds(new Set());
    };
  }

  return {
    multiSelectActive,
    selectedCount,
    allSelected,
    canCheckAction,
    canUndoAction,
    onToggleSelectAll,
    onBulkCheck,
    onBulkUndo,
    onBulkDelete,
    onCancelMultiSelect,
  };
}
