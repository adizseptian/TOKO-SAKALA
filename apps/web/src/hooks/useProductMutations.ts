import type { Dispatch, SetStateAction } from 'react';
import { preloadResponsiveSheet } from '@/components/ResponsiveSheet';
import { showSakalaToast } from '@/components/ui/SakalaToast';
import type { CatatSheetMode } from '@/components/ui/CatatBottomSheet';
import {
  getProductRemovalImpact,
  removeProductsCleanly,
  setProductsActiveState,
} from '@/domain/ledger-void';
import { assertTransactionDateAllowed } from '@/domain/period-close';
import {
  getProductAverageUnitCost,
  validateStockDeductionsAllowed,
  type StoreFinancialSummary,
} from '@/engine/v1/engineBridge';
import { importWithRetry } from '@/lib/lazyWithRetry';
import type { PurchaseRecord, StockMovementRecord, TokoSakalaPayload } from '@/storage';
import type { ProductCategory } from '@/storage/types';
import { buildNormalizedUnitString, extractPackUnitLabel } from '@/utils/catalogUnits';
import { toLocalDateKey } from '@/utils/localDate';
import { resolveNonBlockingProductSaveTarget } from '@/utils/productNameSuggestions';
import {
  cleanupReceiptDraft,
  type ReceiptImageDraft,
  type ReceiptRotationDeg,
} from '@/utils/receiptImageOptimizer';
import {
  RECEIPT_PACKAGING_OPTIONS,
  createBlankReceiptDraftItem,
  getDefaultEmojiForCategory,
  type ReceiptOcrProvider,
  type ReceiptReviewDraft,
  type ReceiptSaveResult,
} from '@/utils/receiptParser';
import {
  processReceiptImageSource,
  type ReceiptProcessResult,
} from '@/utils/receiptPipeline';
import {
  parseRupiahInput,
  type ProductItem,
  type PurchaseCartItem,
  type Screen,
} from '@/screens/appShared';
import type { ConfirmActionSheetState } from '@/hooks/usePurchaseCart';

export interface ReceiptSingleMeta {
  supplierName: string;
  receiptDateKey: string;
  sourceProvider?: ReceiptOcrProvider;
}

export interface UseProductMutationsParams {
  docPayload: TokoSakalaPayload;
  catalogList: ProductItem[];
  inactiveCatalogList: ProductItem[];
  storeSummary: StoreFinancialSummary;
  checkedTodayIds: Set<string>;
  setCheckedTodayIds: Dispatch<SetStateAction<Set<string>>>;
  stockCounts: Record<string, number | null>;
  setStockCounts: Dispatch<SetStateAction<Record<string, number | null>>>;
  selectedProduct: ProductItem;
  setSelectedProduct: Dispatch<SetStateAction<ProductItem>>;
  setPurchaseCart: Dispatch<SetStateAction<PurchaseCartItem[]>>;
  setSelectedCartIds: Dispatch<SetStateAction<Set<string>>>;
  setSelectedKatalogIds: Dispatch<SetStateAction<Set<string>>>;
  setKatalogMultiSelect: Dispatch<SetStateAction<boolean>>;
  setSelectedStokIds: Dispatch<SetStateAction<Set<string>>>;
  setStokMultiSelect: Dispatch<SetStateAction<boolean>>;
  katalogStockFilter: 'SEMUA' | 'TERSEDIA' | 'HABIS' | 'NONAKTIF';
  setKatalogStockFilter: Dispatch<SetStateAction<'SEMUA' | 'TERSEDIA' | 'HABIS' | 'NONAKTIF'>>;
  setStokTab: Dispatch<SetStateAction<'CEK' | 'KATALOG'>>;
  setStokCategory: Dispatch<SetStateAction<string>>;
  setStokStatusFilter: Dispatch<
    SetStateAction<'SEMUA' | 'PERLU_DICEK' | 'STOK_KOSONG' | 'SUDAH_DICEK'>
  >;
  setStokSearch: Dispatch<SetStateAction<string>>;
  setShowPriceCheckModal: Dispatch<SetStateAction<boolean>>;
  purchaseSourceMoney: 'SETORAN' | 'PRIBADI';
  setPurchaseSourceMoney: Dispatch<SetStateAction<'SETORAN' | 'PRIBADI'>>;
  // Quick Restok state
  quickRestokProductId: string | null;
  setQuickRestokProductId: Dispatch<SetStateAction<string | null>>;
  quickRestokQty: number;
  setQuickRestokQty: Dispatch<SetStateAction<number>>;
  quickRestokUnit: 'kemasan' | 'pcs';
  setQuickRestokUnit: Dispatch<SetStateAction<'kemasan' | 'pcs'>>;
  quickRestokCostStr: string;
  setQuickRestokCostStr: Dispatch<SetStateAction<string>>;
  quickRestokCostUnknown: boolean;
  setQuickRestokCostUnknown: Dispatch<SetStateAction<boolean>>;
  quickRestokSourceMoney: 'SETORAN' | 'PRIBADI';
  setQuickRestokSourceMoney: Dispatch<SetStateAction<'SETORAN' | 'PRIBADI'>>;
  setShowQuickRestokModal: Dispatch<SetStateAction<boolean>>;
  // Add / Edit Product modal state
  showAddProductModal: boolean;
  setShowAddProductModal: Dispatch<SetStateAction<boolean>>;
  editingProductId: string | null;
  setEditingProductId: Dispatch<SetStateAction<string | null>>;
  newProdName: string;
  setNewProdName: Dispatch<SetStateAction<string>>;
  newProdCategory: ProductCategory;
  setNewProdCategory: Dispatch<SetStateAction<ProductCategory>>;
  newProdIcon: string;
  setNewProdIcon: Dispatch<SetStateAction<string>>;
  newProdPreset: string;
  setNewProdPreset: Dispatch<SetStateAction<string>>;
  newProdUnit: string;
  setNewProdUnit: Dispatch<SetStateAction<string>>;
  newProdPackSize: number;
  setNewProdPackSize: Dispatch<SetStateAction<number>>;
  newProdPurchasePacks: number;
  setNewProdPurchasePacks: Dispatch<SetStateAction<number>>;
  newProdCostPerPack: string;
  setNewProdCostPerPack: Dispatch<SetStateAction<string>>;
  newProdIsCostUnknown: boolean;
  setNewProdIsCostUnknown: Dispatch<SetStateAction<boolean>>;
  newProdSellingPrice: string;
  setNewProdSellingPrice: Dispatch<SetStateAction<string>>;
  newProdInitialStock: string;
  setNewProdInitialStock: Dispatch<SetStateAction<string>>;
  newProdReuseMode: 'reuse_existing' | 'create_new';
  setNewProdReuseMode: Dispatch<SetStateAction<'reuse_existing' | 'create_new'>>;
  newProdReuseTargetId: string | null;
  setNewProdReuseTargetId: Dispatch<SetStateAction<string | null>>;
  editOriginalStockUnits: number;
  setEditOriginalStockUnits: Dispatch<SetStateAction<number>>;
  editStockDirty: boolean;
  setEditStockDirty: Dispatch<SetStateAction<boolean>>;
  // Receipt scan state
  setReceiptPackSizeCheck: Dispatch<SetStateAction<boolean>>;
  receiptSingleImageDraft: ReceiptImageDraft | null;
  setReceiptSingleImageDraft: Dispatch<SetStateAction<ReceiptImageDraft | null>>;
  receiptSingleSourceMoney: 'SETORAN' | 'PRIBADI' | null;
  setReceiptSingleSourceMoney: Dispatch<SetStateAction<'SETORAN' | 'PRIBADI' | null>>;
  receiptSingleMeta: ReceiptSingleMeta | null;
  setReceiptSingleMeta: Dispatch<SetStateAction<ReceiptSingleMeta | null>>;
  receiptSingleReprocessing: boolean;
  setReceiptSingleReprocessing: Dispatch<SetStateAction<boolean>>;
  receiptReviewImageDraft: ReceiptImageDraft | null;
  setReceiptReviewImageDraft: Dispatch<SetStateAction<ReceiptImageDraft | null>>;
  setReceiptReviewInitialDraft: Dispatch<SetStateAction<ReceiptReviewDraft | null>>;
  setShowReceiptReviewSheet: Dispatch<SetStateAction<boolean>>;
  // Quick Price state
  quickPriceTarget: ProductItem | null;
  setQuickPriceTarget: Dispatch<SetStateAction<ProductItem | null>>;
  quickPriceInput: string;
  setQuickPriceInput: Dispatch<SetStateAction<string>>;
  // Quick Catat sheet handoff
  setMountedLazySheets: Dispatch<
    SetStateAction<{
      catat: boolean;
      receipt: boolean;
      receiptReview: boolean;
      exportSheet: boolean;
      pack: boolean;
      katalogFilter: boolean;
      stokFilter: boolean;
      catatFilter: boolean;
      riwayatFilter: boolean;
      timelineFilter: boolean;
      modals: boolean;
    }>
  >;
  setCatatInitialProductId: Dispatch<SetStateAction<string | null>>;
  setCatatSheetMode: Dispatch<SetStateAction<CatatSheetMode>>;
  setShowCatatSheet: Dispatch<SetStateAction<boolean>>;
  setConfirmActionSheet: Dispatch<SetStateAction<ConfirmActionSheetState | null>>;
  openCatatForProduct: (prod: ProductItem) => void;
  executeSaveTransaction: (
    nextPayload: TokoSakalaPayload,
    successTitle: string,
    options?: { skipToast?: boolean }
  ) => Promise<boolean>;
  navigateToScreen: (nextScreen: Screen, options?: { replace?: boolean }) => void;
  showToast: (msg: string) => void;
}

export function useProductMutations({
  docPayload,
  catalogList,
  inactiveCatalogList,
  storeSummary,
  checkedTodayIds,
  setCheckedTodayIds,
  stockCounts,
  setStockCounts,
  selectedProduct,
  setSelectedProduct,
  setPurchaseCart,
  setSelectedCartIds,
  setSelectedKatalogIds,
  setKatalogMultiSelect,
  setSelectedStokIds,
  setStokMultiSelect,
  katalogStockFilter,
  setKatalogStockFilter,
  setStokTab,
  setStokCategory,
  setStokStatusFilter,
  setStokSearch,
  setShowPriceCheckModal,
  purchaseSourceMoney,
  setPurchaseSourceMoney,
  quickRestokProductId,
  setQuickRestokProductId,
  quickRestokQty,
  setQuickRestokQty,
  quickRestokUnit,
  setQuickRestokUnit,
  quickRestokCostStr,
  setQuickRestokCostStr,
  quickRestokCostUnknown,
  setQuickRestokCostUnknown,
  quickRestokSourceMoney,
  setQuickRestokSourceMoney,
  setShowQuickRestokModal,
  showAddProductModal,
  setShowAddProductModal,
  editingProductId,
  setEditingProductId,
  newProdName,
  setNewProdName,
  newProdCategory,
  setNewProdCategory,
  newProdIcon,
  setNewProdIcon,
  newProdPreset,
  setNewProdPreset,
  newProdUnit,
  setNewProdUnit,
  newProdPackSize,
  setNewProdPackSize,
  newProdPurchasePacks,
  setNewProdPurchasePacks,
  newProdCostPerPack,
  setNewProdCostPerPack,
  newProdIsCostUnknown,
  setNewProdIsCostUnknown,
  newProdSellingPrice,
  setNewProdSellingPrice,
  newProdInitialStock,
  setNewProdInitialStock,
  newProdReuseMode,
  setNewProdReuseMode,
  newProdReuseTargetId,
  setNewProdReuseTargetId,
  editOriginalStockUnits,
  setEditOriginalStockUnits,
  editStockDirty,
  setEditStockDirty,
  setReceiptPackSizeCheck,
  receiptSingleImageDraft,
  setReceiptSingleImageDraft,
  receiptSingleSourceMoney,
  setReceiptSingleSourceMoney,
  receiptSingleMeta,
  setReceiptSingleMeta,
  receiptSingleReprocessing,
  setReceiptSingleReprocessing,
  receiptReviewImageDraft,
  setReceiptReviewImageDraft,
  setReceiptReviewInitialDraft,
  setShowReceiptReviewSheet,
  quickPriceTarget,
  setQuickPriceTarget,
  quickPriceInput,
  setQuickPriceInput,
  setMountedLazySheets,
  setCatatInitialProductId,
  setCatatSheetMode,
  setShowCatatSheet,
  setConfirmActionSheet,
  openCatatForProduct,
  executeSaveTransaction,
  navigateToScreen,
  showToast,
}: UseProductMutationsParams) {
  const quickCheckProductWithUndo = (
    productId: string,
    productName: string,
    currentAvailable: number
  ) => {
    const wasChecked = checkedTodayIds.has(productId);
    const prevCount = stockCounts[productId];
    setCheckedTodayIds((prev) => new Set(prev).add(productId));
    setStockCounts((prev) => ({
      ...prev,
      [productId]: prev[productId] ?? currentAvailable,
    }));
    showSakalaToast(`${productName} ditandai Sudah Dicek ✓`, {
      tone: 'success',
      duration: 5500,
      action: {
        label: 'Undo',
        onClick: () => {
          setCheckedTodayIds((prev) => {
            const next = new Set(prev);
            if (wasChecked) next.add(productId);
            else next.delete(productId);
            return next;
          });
          setStockCounts((prev) => {
            const next = { ...prev };
            if (prevCount === undefined) delete next[productId];
            else next[productId] = prevCount;
            return next;
          });
        },
      },
    });
  };

  const resetProductModalFields = () => {
    cleanupReceiptDraft(receiptSingleImageDraft);
    setEditingProductId(null);
    setNewProdName('');
    setNewProdCategory('Makanan');
    setNewProdIcon('🍜');
    setNewProdPreset('Dus');
    setNewProdUnit('Dus');
    setNewProdPackSize(24);
    setNewProdPurchasePacks(1);
    setNewProdCostPerPack('');
    setNewProdSellingPrice('');
    setNewProdIsCostUnknown(false);
    setNewProdInitialStock('');
    setEditOriginalStockUnits(0);
    setEditStockDirty(false);
    setReceiptPackSizeCheck(false);
    setReceiptSingleImageDraft(null);
    setReceiptSingleSourceMoney(null);
    setReceiptSingleMeta(null);
    setNewProdReuseMode('reuse_existing');
    setNewProdReuseTargetId(null);
  };

  const requestArchiveProducts = (productIds: string[], label?: string) => {
    if (productIds.length === 0) return;
    setConfirmActionSheet({
      title:
        productIds.length === 1
          ? 'Nonaktifkan dari Katalog?'
          : `Nonaktifkan ${productIds.length} Produk?`,
      message:
        productIds.length === 1
          ? `${label || 'Produk ini'} akan disembunyikan dari katalog aktif & cek stok. Anda tetap dapat mengaktifkannya kembali dari tab Nonaktif.`
          : `${productIds.length} produk terpilih akan disembunyikan dari katalog aktif. Semua riwayat transaksi lama tetap aman.`,
      confirmLabel: 'Ya, Nonaktifkan',
      tone: 'danger',
      onConfirm: async () => {
        const result = setProductsActiveState(docPayload, productIds, false);
        if (!result.ok) {
          showToast(result.error);
          setConfirmActionSheet(null);
          return;
        }
        setConfirmActionSheet(null);
        const ok = await executeSaveTransaction(
          result.nextPayload,
          productIds.length === 1
            ? `${label || 'Produk'} dinonaktifkan`
            : `${productIds.length} produk dinonaktifkan`
        );
        if (ok) {
          const idSet = new Set(productIds);
          setPurchaseCart((prev) => prev.filter((c) => !idSet.has(c.productId)));
          setSelectedKatalogIds(new Set());
          setKatalogMultiSelect(false);
          setSelectedStokIds(new Set());
          setStokMultiSelect(false);
          if (showAddProductModal && editingProductId && idSet.has(editingProductId)) {
            setShowAddProductModal(false);
          }
        }
      },
    });
  };

  const requestReactivateProducts = (productIds: string[], label?: string) => {
    if (productIds.length === 0) return;
    setConfirmActionSheet({
      title:
        productIds.length === 1
          ? 'Aktifkan Kembali Produk?'
          : `Aktifkan ${productIds.length} Produk?`,
      message:
        productIds.length === 1
          ? `${label || 'Produk ini'} akan muncul kembali di Katalog, Catat Belanja, dan Cek Sisa Stok.`
          : `${productIds.length} produk terpilih akan kembali aktif di Katalog, Belanja, dan Cek Stok.`,
      confirmLabel: 'Ya, Aktifkan',
      tone: 'primary',
      onConfirm: async () => {
        const result = setProductsActiveState(docPayload, productIds, true);
        if (!result.ok) {
          showToast(result.error);
          setConfirmActionSheet(null);
          return;
        }
        setConfirmActionSheet(null);
        const ok = await executeSaveTransaction(
          result.nextPayload,
          productIds.length === 1
            ? `${label || 'Produk'} diaktifkan`
            : `${productIds.length} produk diaktifkan`
        );
        if (ok) {
          setSelectedKatalogIds(new Set());
          setKatalogMultiSelect(false);
          if (inactiveCatalogList.length <= productIds.length && katalogStockFilter === 'NONAKTIF') {
            setKatalogStockFilter('SEMUA');
          }
        }
      },
    });
  };

  const requestRemoveProducts = (productIds: string[], label?: string) => {
    if (productIds.length === 0) return;
    const impacts = productIds.map((id) => getProductRemovalImpact(docPayload, id));
    if (impacts.some((imp) => imp.hasClosedPeriodHistory)) {
      showToast('Produk punya catatan di periode ditutup. Gunakan Nonaktifkan agar arsip periode tetap utuh.');
      return;
    }

    const totalLinked = impacts.reduce((sum, imp) => sum + imp.totalLinkedCount, 0);
    const totalPurchases = impacts.reduce((sum, imp) => sum + imp.purchaseCount, 0);
    const totalMovements = impacts.reduce((sum, imp) => sum + imp.movementCount, 0);
    const totalSales = impacts.reduce((sum, imp) => sum + imp.saleCount, 0);

    const impactSummary =
      totalLinked === 0
        ? 'Produk belum memiliki catatan belanja atau cek stok, sehingga aman dihapus bersih dari daftar katalog.'
        : `Penghapusan juga membersihkan ${totalPurchases} belanja, ${totalMovements} catatan stok, dan ${totalSales} penjualan terkait di periode berjalan agar hitung setoran & stok tetap akurat.`;

    setConfirmActionSheet({
      title: productIds.length === 1 ? `Hapus ${label || 'Produk'}?` : `Hapus ${productIds.length} Produk?`,
      message: `${impactSummary} Catatan penghapusan tersimpan aman di riwayat ledger toko.`,
      confirmLabel: 'Ya, Hapus Produk',
      tone: 'danger',
      onConfirm: async () => {
        const result = removeProductsCleanly(docPayload, productIds);
        if (!result.ok) {
          showToast(result.error);
          setConfirmActionSheet(null);
          return;
        }
        setConfirmActionSheet(null);
        const ok = await executeSaveTransaction(
          result.nextPayload,
          productIds.length === 1
            ? `Produk ${label || ''} dihapus`
            : `${productIds.length} produk dihapus`
        );
        if (ok) {
          const idSet = new Set(productIds);
          setPurchaseCart((prev) => prev.filter((c) => !idSet.has(c.productId)));
          setSelectedCartIds((prev) => new Set([...prev].filter((id) => !idSet.has(id))));
          setStockCounts((prev) => {
            const next = { ...prev };
            productIds.forEach((id) => delete next[id]);
            return next;
          });
          setCheckedTodayIds((prev) => new Set([...prev].filter((id) => !idSet.has(id))));
          setSelectedKatalogIds(new Set());
          setKatalogMultiSelect(false);
          setSelectedStokIds(new Set());
          setStokMultiSelect(false);
          if (showAddProductModal && editingProductId && idSet.has(editingProductId)) {
            resetProductModalFields();
            setShowAddProductModal(false);
          }
        }
      },
    });
  };

  const handleUpdateSellingPrice = async (newPrice: number) => {
    if (newPrice <= 0) return;
    const existsInCustom = (docPayload.products || []).some((p) => p.id === selectedProduct.id);
    let updatedProducts: typeof docPayload.products;
    if (existsInCustom) {
      updatedProducts = (docPayload.products || []).map((p) =>
        p.id === selectedProduct.id ? { ...p, sellingPricePerUnit: newPrice } : p
      );
    } else {
      updatedProducts = [
        ...(docPayload.products || []),
        {
          id: selectedProduct.id,
          name: selectedProduct.name,
          category: selectedProduct.category,
          unit: selectedProduct.unit,
          packSize: selectedProduct.packSize,
          costPerPack: selectedProduct.costPerPack,
          sellingPricePerUnit: newPrice,
          icon: selectedProduct.icon,
          active: true,
        },
      ];
    }
    const nextPayload = { ...docPayload, products: updatedProducts };
    const ok = await executeSaveTransaction(
      nextPayload,
      `Harga jual ${selectedProduct.name} diubah menjadi Rp ${new Intl.NumberFormat('id-ID').format(newPrice)}`
    );
    if (ok) {
      setSelectedProduct((prev) => ({ ...prev, sellingPricePerUnit: newPrice }));
      setShowPriceCheckModal(false);
    }
  };

  const openCheckStockForProduct = (prod: ProductItem) => {
    setStokTab('CEK');
    setStokCategory('Semua');
    setStokStatusFilter('SEMUA');
    setStokSearch(prod.name);
    navigateToScreen('stok');
  };

  const openQuickRestokModal = (prod: ProductItem, suggestedPcs?: number) => {
    const usePcs =
      suggestedPcs !== undefined &&
      suggestedPcs > 0 &&
      (prod.packSize <= 1 || suggestedPcs % prod.packSize !== 0);
    const initialUnit: 'kemasan' | 'pcs' = usePcs ? 'pcs' : prod.packSize > 1 ? 'kemasan' : 'pcs';
    const initialQty =
      suggestedPcs && suggestedPcs > 0
        ? initialUnit === 'kemasan'
          ? Math.max(1, Math.round(suggestedPcs / prod.packSize))
          : suggestedPcs
        : 1;
    const avgCostPerPcs = getProductAverageUnitCost(prod.id, docPayload, catalogList);
    const packCost = prod.costPerPack ?? (avgCostPerPcs !== null ? avgCostPerPcs * prod.packSize : null);
    const defaultCost =
      packCost !== null && packCost > 0
        ? initialUnit === 'kemasan'
          ? initialQty * packCost
          : Math.round((initialQty * packCost) / prod.packSize)
        : 0;

    setQuickRestokProductId(prod.id);
    setQuickRestokUnit(initialUnit);
    setQuickRestokQty(initialQty);
    setQuickRestokCostStr(defaultCost > 0 ? String(defaultCost) : '');
    setQuickRestokCostUnknown(false);
    setQuickRestokSourceMoney(purchaseSourceMoney);
    setShowQuickRestokModal(true);
  };

  const handleSaveQuickRestok = async () => {
    const prod = catalogList.find((p) => p.id === quickRestokProductId);
    if (!prod) return;
    const qty = Math.max(1, quickRestokQty);
    const isKemasan = quickRestokUnit !== 'pcs' && prod.packSize > 1;
    const unitsPerPack = isKemasan ? prod.packSize : 1;
    const piecesToAdd = qty * unitsPerPack;
    const totalCost = quickRestokCostUnknown ? 0 : Math.max(0, parseRupiahInput(quickRestokCostStr));

    if (!quickRestokCostUnknown && totalCost <= 0) {
      showToast('Isi total nota belanja atau centang Nota belum ada.');
      return;
    }

    const nowIso = new Date().toISOString();
    const dateCheck = assertTransactionDateAllowed(docPayload.closedPeriods, nowIso, 'Restok cepat');
    if (!dateCheck.ok) {
      showToast(dateCheck.message);
      return;
    }

    const newMovement: StockMovementRecord = {
      id: `mov-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      occurredAt: nowIso,
      productId: prod.id,
      type: 'IN_PURCHASE',
      quantity: piecesToAdd,
      unit: 'pcs',
      notes: quickRestokCostUnknown
        ? `Restok cepat ${qty} ${isKemasan ? extractPackUnitLabel(prod.unit) : 'pcs'} (modal belum dicatat)`
        : `Restok ${qty} ${isKemasan ? extractPackUnitLabel(prod.unit) : 'pcs'}`,
    };

    const nextPurchases = quickRestokCostUnknown
      ? docPayload.purchaseRecords
      : [
          {
            id: `purch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            occurredAt: nowIso,
            productId: prod.id,
            packs: qty,
            unitsPerPack,
            totalCost,
            sourceMoney: quickRestokSourceMoney,
          },
          ...docPayload.purchaseRecords,
        ];

    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      purchaseRecords: nextPurchases,
      stockMovements: [newMovement, ...docPayload.stockMovements],
    };

    const ok = await executeSaveTransaction(nextPayload, `Restok ${prod.name} (+${piecesToAdd} pcs)`);
    if (ok) {
      setPurchaseSourceMoney(quickRestokSourceMoney);
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('toko_sakala_belanja_source', quickRestokSourceMoney);
      }
      // Bersihkan input sisa lebih pada produk ini agar langsung sinkron dengan stok baru
      setStockCounts((prev) => {
        const next = { ...prev };
        delete next[prod.id];
        return next;
      });
      setShowQuickRestokModal(false);
      setQuickRestokProductId(null);
    }
  };

  const closeAddProductModal = () => {
    resetProductModalFields();
    setShowAddProductModal(false);
  };

  const openAddProductModal = (prefillName?: unknown) => {
    resetProductModalFields();
    if (typeof prefillName === 'string' && prefillName.trim()) {
      setNewProdName(prefillName.trim());
    }
    setShowAddProductModal(true);
  };

  const applyProductPresetFromExisting = (prod: ProductItem) => {
    setNewProdName(prod.name);
    setNewProdCategory(prod.category);
    setNewProdIcon(prod.icon || '📦');

    const unitLower = prod.unit.trim().toLowerCase();
    if (unitLower === 'pcs' && prod.packSize === 1) {
      setNewProdPreset('Eceran (1 pcs)');
      setNewProdUnit('Pcs');
    } else if (unitLower.startsWith('dus')) {
      setNewProdPreset('Dus');
      setNewProdUnit('Dus');
    } else if (unitLower.startsWith('pack') || unitLower.startsWith('pak')) {
      setNewProdPreset('Pack');
      setNewProdUnit('Pack');
    } else if (unitLower.startsWith('toples')) {
      setNewProdPreset('Toples');
      setNewProdUnit('Toples');
    } else if (unitLower.startsWith('renceng')) {
      setNewProdPreset('Renceng');
      setNewProdUnit('Renceng');
    } else if (unitLower.startsWith('ball') || unitLower.startsWith('bal')) {
      setNewProdPreset('Ball');
      setNewProdUnit('Ball');
    } else if (unitLower.startsWith('karton')) {
      setNewProdPreset('Karton');
      setNewProdUnit('Karton');
    } else {
      const customLabel = extractPackUnitLabel(prod.unit);
      setNewProdPreset('Kustom');
      setNewProdUnit(customLabel);
    }

    const prodPackSize = Math.max(1, prod.packSize || 1);
    setNewProdPackSize(prodPackSize);
    setNewProdPurchasePacks(1);
    const avgCost = getProductAverageUnitCost(prod.id, docPayload, catalogList);
    const knownPackCost = prod.costPerPack ?? (avgCost !== null ? avgCost * prodPackSize : null);
    const hasKnownCost = knownPackCost !== null && knownPackCost > 0;
    setNewProdIsCostUnknown(!hasKnownCost);
    setNewProdCostPerPack(hasKnownCost ? String(knownPackCost) : '');
    setNewProdSellingPrice(prod.sellingPricePerUnit > 0 ? String(prod.sellingPricePerUnit) : '');
    setNewProdInitialStock('');
    setNewProdReuseMode('reuse_existing');
    setNewProdReuseTargetId(prod.id);
  };

  const handleQuickBelanjaExistingProduct = async (prod: ProductItem) => {
    let latestProd = prod;
    if (prod.active === false) {
      const reactivateRes = setProductsActiveState(docPayload, [prod.id], true);
      if (reactivateRes.ok && reactivateRes.removedCount > 0) {
        const ok = await executeSaveTransaction(
          reactivateRes.nextPayload,
          `${prod.name} diaktifkan kembali untuk belanja periode aktif`
        );
        if (!ok) return;
      }
      latestProd = { ...prod, active: true };
    }
    resetProductModalFields();
    setShowAddProductModal(false);
    setSelectedProduct(latestProd);
    setMountedLazySheets((prev) => (prev.catat ? prev : { ...prev, catat: true }));
    void importWithRetry(() => import('@/components/ui/CatatBottomSheet'));
    void preloadResponsiveSheet();
    setCatatInitialProductId(latestProd.id);
    setCatatSheetMode('BELANJA');
    setShowCatatSheet(true);
  };

  const openReceiptScanner = () => {
    cleanupReceiptDraft(receiptReviewImageDraft);
    setReceiptReviewImageDraft(null);
    setReceiptReviewInitialDraft(null);
    setShowReceiptReviewSheet(true);
  };

  const handleDiscardSingleReceiptImage = () => {
    cleanupReceiptDraft(receiptSingleImageDraft);
    setReceiptSingleImageDraft(null);
    setReceiptSingleReprocessing(false);
    showToast('Foto sementara dibuang dari memori.');
  };

  const handleReceiptScanInAddProduct = (result: ReceiptProcessResult) => {
    if (result.draft.items.length === 1 && result.draft.items[0].mode === 'NEW_PRODUCT') {
      const item = result.draft.items[0];
      const packOpt =
        RECEIPT_PACKAGING_OPTIONS.find((opt) => opt.label === item.kemasanPreset) ??
        RECEIPT_PACKAGING_OPTIONS[0];
      if (receiptSingleImageDraft && receiptSingleImageDraft.id !== result.imageDraft?.id) {
        cleanupReceiptDraft(receiptSingleImageDraft);
      }
      setNewProdName(item.namaProduk);
      setNewProdCategory(item.kategori);
      setNewProdIcon(item.ikonEmoji || getDefaultEmojiForCategory(item.kategori));
      setNewProdPreset(item.kemasanPreset);
      setNewProdUnit(packOpt.unit);
      setNewProdPackSize(Math.max(1, item.isiPerKemasanPcs));
      setNewProdPurchasePacks(Math.max(1, item.jumlahKemasanDibeli));
      setNewProdIsCostUnknown(item.isCostUnknown || !item.modalPerKemasan);
      setNewProdCostPerPack(
        item.modalPerKemasan && item.modalPerKemasan > 0 ? String(item.modalPerKemasan) : ''
      );
      setNewProdSellingPrice('');
      setReceiptPackSizeCheck(item.needsPackSizeCheck);
      setReceiptSingleMeta({
        supplierName: result.draft.supplierName,
        receiptDateKey: result.draft.receiptDateKey,
        sourceProvider: result.draft.sourceProvider,
      });
      setReceiptSingleImageDraft(result.imageDraft);
      setReceiptSingleSourceMoney(null);
      showToast(`${result.statusMessage} Lengkapi Harga Jual (Rp/pcs) *.`);
      return;
    }

    // Multiple items, catalog restock match, or zero parsed lines -> route to consolidated ReceiptReviewSheet
    cleanupReceiptDraft(receiptSingleImageDraft);
    setReceiptSingleImageDraft(null);
    setReceiptSingleMeta(null);
    setReceiptSingleSourceMoney(null);
    setReceiptPackSizeCheck(false);
    setShowAddProductModal(false);

    if (receiptReviewImageDraft && receiptReviewImageDraft.id !== result.imageDraft?.id) {
      cleanupReceiptDraft(receiptReviewImageDraft);
    }
    const nextDraft: ReceiptReviewDraft =
      result.draft.items.length > 0
        ? result.draft
        : { ...result.draft, items: [createBlankReceiptDraftItem(0)] };
    setReceiptReviewInitialDraft(nextDraft);
    setReceiptReviewImageDraft(result.imageDraft);
    setShowReceiptReviewSheet(true);
    showToast(result.statusMessage);
  };

  const handleReprocessSingleReceiptImage = async (nextOpts: {
    rotationDeg: ReceiptRotationDeg;
    grayscale: boolean;
  }) => {
    if (!receiptSingleImageDraft?.sourceBlob || receiptSingleReprocessing) return;
    const sourceBlob = receiptSingleImageDraft.sourceBlob;
    setReceiptSingleReprocessing(true);
    try {
      const result = await processReceiptImageSource(sourceBlob, catalogList, undefined, nextOpts);
      handleReceiptScanInAddProduct(result);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal memproses ulang foto nota.');
    } finally {
      setReceiptSingleReprocessing(false);
    }
  };

  const handleSaveReceiptBatch = async (
    result: ReceiptSaveResult,
    draft: ReceiptReviewDraft
  ): Promise<boolean> => {
    const todayKey = toLocalDateKey();
    const safeDateKey =
      draft.receiptDateKey && draft.receiptDateKey <= todayKey ? draft.receiptDateKey : todayKey;
    const referenceIso =
      result.nextPayload.stockMovements[0]?.occurredAt ||
      (safeDateKey === todayKey
        ? new Date().toISOString()
        : new Date(`${safeDateKey}T12:00:00`).toISOString());

    const dateCheck = assertTransactionDateAllowed(
      docPayload.closedPeriods,
      referenceIso,
      'Nota belanja'
    );
    if (!dateCheck.ok) {
      showToast(dateCheck.message);
      return false;
    }

    const labelSummary = `${result.purchasesCount} item nota tersimpan (+${result.totalPiecesAdded} pcs)`;
    const ok = await executeSaveTransaction(result.nextPayload, labelSummary);
    if (ok) {
      cleanupReceiptDraft(receiptReviewImageDraft);
      setReceiptReviewImageDraft(null);
      setReceiptReviewInitialDraft(null);
      showToast(labelSummary);
    }
    return ok;
  };

  const openEditProductModal = (prod: ProductItem) => {
    cleanupReceiptDraft(receiptSingleImageDraft);
    setReceiptPackSizeCheck(false);
    setReceiptSingleImageDraft(null);
    setReceiptSingleSourceMoney(null);
    setReceiptSingleMeta(null);
    setReceiptSingleReprocessing(false);
    setEditingProductId(prod.id);
    setNewProdName(prod.name);
    setNewProdCategory(prod.category);
    setNewProdIcon(prod.icon || '📦');

    const unitLower = prod.unit.trim().toLowerCase();
    if (unitLower === 'pcs' && prod.packSize === 1) {
      setNewProdPreset('Eceran (1 pcs)');
      setNewProdUnit('Pcs');
    } else if (unitLower.startsWith('dus')) {
      setNewProdPreset('Dus');
      setNewProdUnit('Dus');
    } else if (unitLower.startsWith('pack') || unitLower.startsWith('pak')) {
      setNewProdPreset('Pack');
      setNewProdUnit('Pack');
    } else if (unitLower.startsWith('toples')) {
      setNewProdPreset('Toples');
      setNewProdUnit('Toples');
    } else if (unitLower.startsWith('renceng')) {
      setNewProdPreset('Renceng');
      setNewProdUnit('Renceng');
    } else if (unitLower.startsWith('ball') || unitLower.startsWith('bal')) {
      setNewProdPreset('Ball');
      setNewProdUnit('Ball');
    } else if (unitLower.startsWith('karton')) {
      setNewProdPreset('Karton');
      setNewProdUnit('Karton');
    } else {
      const customLabel = extractPackUnitLabel(prod.unit);
      setNewProdPreset('Kustom');
      setNewProdUnit(customLabel);
    }

    const prodPackSize = Math.max(1, prod.packSize || 1);
    const availUnits = storeSummary.stockByProduct.get(prod.id)?.availableUnits ?? 0;
    setNewProdPackSize(prodPackSize);
    setEditOriginalStockUnits(availUnits);
    setEditStockDirty(false);
    setNewProdPurchasePacks(Math.floor(availUnits / prodPackSize));
    const hasKnownCost = prod.costPerPack !== null && prod.costPerPack !== undefined;
    setNewProdIsCostUnknown(!hasKnownCost);
    setNewProdCostPerPack(hasKnownCost ? String(prod.costPerPack) : '');
    setNewProdSellingPrice(String(prod.sellingPricePerUnit));
    setNewProdInitialStock('');
    setShowAddProductModal(true);
  };

  const handleSaveProduct = async (afterSave: 'stay' | 'catat' = 'stay') => {
    const trimmedName = newProdName.trim();
    if (!trimmedName) {
      showToast('Nama produk tidak boleh kosong.');
      return;
    }
    const packSize = Math.max(1, Number(newProdPackSize) || 1);
    const sellingPrice = Math.max(0, parseRupiahInput(newProdSellingPrice));
    if (sellingPrice <= 0) {
      showToast('Isi harga jual per pcs (lebih dari Rp 0).');
      return;
    }
    const costPerPack =
      newProdIsCostUnknown || !newProdCostPerPack.trim()
        ? null
        : Math.max(0, parseRupiahInput(newProdCostPerPack));
    const normalizedUnit =
      newProdPreset === 'Eceran (1 pcs)' || packSize === 1
        ? newProdUnit.trim() || 'Pcs'
        : buildNormalizedUnitString(newProdUnit || newProdPreset, packSize);

    const totalUnitsFromPacks = Math.max(0, newProdPurchasePacks) * packSize;
    const initialStockUnits = !editingProductId
      ? newProdInitialStock.trim() !== ''
        ? Math.max(0, parseRupiahInput(newProdInitialStock))
        : totalUnitsFromPacks
      : 0;

    const savePlan = resolveNonBlockingProductSaveTarget({
      editingProductId,
      trimmedName,
      catalogProducts: docPayload.products || [],
      mode: newProdReuseMode,
      preferredMatchId: newProdReuseTargetId,
      buildUpdatedProduct: (existing) => ({
        ...(existing ?? {}),
        id:
          existing?.id ||
          `prod-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
        name: trimmedName,
        category: newProdCategory,
        unit: normalizedUnit,
        packSize,
        costPerPack,
        sellingPricePerUnit: sellingPrice,
        icon: newProdIcon || existing?.icon || '📦',
        active: true,
        discountDay: null,
        discountPerUnit: null,
      }),
    });
    const savedProduct = savePlan.targetProduct;
    const isReusingExistingOnCreate = !editingProductId && savePlan.isReusingExisting;

    const isReceiptPurchaseSave = Boolean(
      receiptSingleMeta && !editingProductId && totalUnitsFromPacks > 0
    );
    const todayKey = toLocalDateKey();
    const receiptDateKey =
      receiptSingleMeta?.receiptDateKey && receiptSingleMeta.receiptDateKey <= todayKey
        ? receiptSingleMeta.receiptDateKey
        : todayKey;
    const receiptOccurredAt =
      receiptDateKey === todayKey
        ? new Date().toISOString()
        : new Date(`${receiptDateKey}T12:00:00`).toISOString();

    if (isReceiptPurchaseSave) {
      const receiptDateCheck = assertTransactionDateAllowed(
        docPayload.closedPeriods,
        receiptOccurredAt,
        'Nota produk baru'
      );
      if (!receiptDateCheck.ok) {
        showToast(receiptDateCheck.message);
        return;
      }
      if (!newProdIsCostUnknown && costPerPack !== null && costPerPack > 0 && !receiptSingleSourceMoney) {
        showToast('Pilih sumber uang belanja dulu: Uang Laci Kasir atau Modal Luar Laci.');
        return;
      }
    }

    const existingProducts = docPayload.products || [];
    const targetExistsInProducts = existingProducts.some((p) => p.id === savedProduct.id);
    const nextProducts = targetExistsInProducts
      ? existingProducts.map((p) => (p.id === savedProduct.id ? savedProduct : p))
      : [...existingProducts, savedProduct];

    let openingPurchases: PurchaseRecord[] = [];
    let openingMovement: StockMovementRecord[] = [];

    let stockDeltaOnEdit = 0;
    if (editingProductId) {
      const targetStockUnits = editStockDirty ? totalUnitsFromPacks : editOriginalStockUnits;
      stockDeltaOnEdit = targetStockUnits - editOriginalStockUnits;
      if (editStockDirty && stockDeltaOnEdit !== 0) {
        const nowEditIso = new Date().toISOString();
        const editDateCheck = assertTransactionDateAllowed(
          docPayload.closedPeriods,
          nowEditIso,
          'Penyesuaian stok produk'
        );
        if (!editDateCheck.ok) {
          showToast(editDateCheck.message);
          return;
        }
        if (stockDeltaOnEdit > 0) {
          openingMovement = [
            {
              id: `mov-edit-add-${savedProduct.id}-${Date.now()}`,
              occurredAt: nowEditIso,
              productId: savedProduct.id,
              type: 'IN_PURCHASE',
              quantity: stockDeltaOnEdit,
              unit: 'pcs',
              notes: `Penyesuaian Ubah Produk: ${newProdPurchasePacks} ${normalizedUnit} (+${stockDeltaOnEdit} pcs)`,
            },
          ];
        } else {
          const stockCheck = validateStockDeductionsAllowed(docPayload, catalogList, [
            {
              productId: savedProduct.id,
              quantity: Math.abs(stockDeltaOnEdit),
              occurredAt: nowEditIso,
              label: 'Penyesuaian stok produk',
            },
          ]);
          if (!stockCheck.ok) {
            showToast(stockCheck.message);
            return;
          }
          openingMovement = [
            {
              id: `mov-edit-sub-${savedProduct.id}-${Date.now()}`,
              occurredAt: nowEditIso,
              productId: savedProduct.id,
              type: 'LOSS_UNKNOWN',
              quantity: Math.abs(stockDeltaOnEdit),
              unit: 'pcs',
              notes: `Penyesuaian Ubah Produk: ${newProdPurchasePacks} ${normalizedUnit} (-${Math.abs(stockDeltaOnEdit)} pcs, bukan penjualan)`,
            },
          ];
        }
      }
    } else if (isReceiptPurchaseSave) {
      const trimmedSupplier = receiptSingleMeta?.supplierName?.trim() || '';
      const supplierSuffix = trimmedSupplier ? ` · ${trimmedSupplier}` : '';
      const unitDesc =
        newProdPreset === 'Eceran (1 pcs)' || packSize === 1
          ? 'pcs'
          : `${newProdUnit || newProdPreset} (@${packSize} pcs)`;
      const knownTotalCost =
        !newProdIsCostUnknown && costPerPack !== null && costPerPack > 0
          ? Math.max(1, newProdPurchasePacks) * costPerPack
          : 0;
      if (knownTotalCost > 0 && receiptSingleSourceMoney) {
        openingPurchases = [
          {
            id: `purch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            occurredAt: receiptOccurredAt,
            productId: savedProduct.id,
            packs: Math.max(1, newProdPurchasePacks),
            unitsPerPack: packSize,
            totalCost: knownTotalCost,
            sourceMoney: receiptSingleSourceMoney,
            ...(trimmedSupplier ? { receiptRef: trimmedSupplier.slice(0, 60) } : {}),
          },
        ];
      }
      openingMovement = [
        {
          id: `mov-rcpt-${savedProduct.id}-${Date.now()}`,
          occurredAt: receiptOccurredAt,
          productId: savedProduct.id,
          type: 'IN_PURCHASE',
          quantity: totalUnitsFromPacks,
          unit: 'pcs',
          notes:
            knownTotalCost > 0
              ? `Nota${supplierSuffix}: ${newProdPurchasePacks} ${unitDesc}`
              : `Nota${supplierSuffix}: ${newProdPurchasePacks} ${unitDesc} (modal belum diketahui)`,
        },
      ];
    } else if (isReusingExistingOnCreate && initialStockUnits > 0) {
      const nowBatchIso = new Date().toISOString();
      const batchDateCheck = assertTransactionDateAllowed(
        docPayload.closedPeriods,
        nowBatchIso,
        'Batch periode aktif'
      );
      if (!batchDateCheck.ok) {
        showToast(batchDateCheck.message);
        return;
      }
      const hasPackBatch = newProdPurchasePacks > 0 && costPerPack !== null && costPerPack > 0;
      if (hasPackBatch) {
        openingPurchases = [
          {
            id: `purch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            occurredAt: nowBatchIso,
            productId: savedProduct.id,
            packs: Math.max(1, newProdPurchasePacks),
            unitsPerPack: packSize,
            totalCost: Math.max(1, newProdPurchasePacks) * costPerPack,
            sourceMoney: purchaseSourceMoney,
            receiptRef: `Batch aktif: ${savedProduct.name}`.slice(0, 60),
          },
        ];
      }
      openingMovement = [
        {
          id: `mov-batch-${savedProduct.id}-${Date.now()}`,
          occurredAt: nowBatchIso,
          productId: savedProduct.id,
          type: 'IN_PURCHASE',
          quantity: initialStockUnits,
          unit: 'pcs',
          notes: hasPackBatch
            ? `Batch periode aktif: ${newProdPurchasePacks} ${normalizedUnit} (+${initialStockUnits} pcs)`
            : `Stok masuk periode aktif: +${initialStockUnits} pcs (modal belum diketahui)`,
        },
      ];
    } else if (initialStockUnits > 0) {
      const nowInitIso = new Date().toISOString();
      const initDateCheck = assertTransactionDateAllowed(
        docPayload.closedPeriods,
        nowInitIso,
        'Stok awal produk'
      );
      if (!initDateCheck.ok) {
        showToast(initDateCheck.message);
        return;
      }
      openingMovement = [
        {
          id: `mov-init-${savedProduct.id}-${Date.now()}`,
          occurredAt: nowInitIso,
          productId: savedProduct.id,
          type: 'CHECK_ADJUSTMENT',
          quantity: initialStockUnits,
          unit: 'pcs',
          notes: `Stok awal fisik saat daftar produk: ${initialStockUnits} pcs`,
        },
      ];
    }

    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      products: nextProducts,
      purchaseRecords: [...openingPurchases, ...(docPayload.purchaseRecords || [])],
      stockMovements: [...openingMovement, ...(docPayload.stockMovements || [])],
    };

    const ok = await executeSaveTransaction(
      nextPayload,
      editingProductId
        ? stockDeltaOnEdit !== 0
          ? `Produk ${trimmedName} diperbarui (stok ${stockDeltaOnEdit > 0 ? `+${stockDeltaOnEdit}` : stockDeltaOnEdit} pcs)`
          : `Produk ${trimmedName} berhasil diperbarui`
        : isReceiptPurchaseSave
        ? `Produk ${trimmedName} & belanja nota (+${totalUnitsFromPacks} pcs) tersimpan`
        : isReusingExistingOnCreate
        ? initialStockUnits > 0
          ? `Batch baru ${trimmedName} (+${initialStockUnits} pcs) tersimpan di periode aktif`
          : `Produk ${trimmedName} siap dipakai di periode aktif`
        : initialStockUnits > 0
        ? `Produk ${trimmedName} & stok awal ${initialStockUnits} pcs tersimpan`
        : `Produk ${trimmedName} berhasil didaftarkan`
    );
    if (ok) {
      if (editingProductId && stockDeltaOnEdit !== 0) {
        setStockCounts((prev) => {
          const next = { ...prev };
          delete next[savedProduct.id];
          return next;
        });
      }
      resetProductModalFields();
      setShowAddProductModal(false);
      setSelectedProduct(savedProduct);
      if (afterSave === 'catat') {
        openCatatForProduct(savedProduct);
      }
    }
  };

  const openQuickPriceSheet = (prod: ProductItem) => {
    setQuickPriceTarget(prod);
    setQuickPriceInput(prod.sellingPricePerUnit > 0 ? String(prod.sellingPricePerUnit) : '');
  };

  const handleSaveQuickPrice = async () => {
    if (!quickPriceTarget) return;
    const nextPrice = Math.max(0, parseRupiahInput(quickPriceInput));
    if (nextPrice <= 0) {
      showToast('Harga jual harus lebih dari Rp 0.');
      return;
    }
    const existingRecord = (docPayload.products || []).find((p) => p.id === quickPriceTarget.id);
    const updatedProd = {
      ...(existingRecord ?? quickPriceTarget),
      sellingPricePerUnit: nextPrice,
      costPerPack: existingRecord?.costPerPack ?? quickPriceTarget.costPerPack ?? null,
      active: existingRecord?.active ?? quickPriceTarget.active ?? true,
    };
    const nextProducts = existingRecord
      ? (docPayload.products || []).map((p) => (p.id === updatedProd.id ? updatedProd : p))
      : [...(docPayload.products || []), updatedProd];
    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      products: nextProducts,
    };
    const ok = await executeSaveTransaction(
      nextPayload,
      `Harga jual ${updatedProd.name} diatur ke Rp ${new Intl.NumberFormat('id-ID').format(nextPrice)}/pcs`
    );
    if (ok) {
      if (selectedProduct.id === updatedProd.id) {
        setSelectedProduct(updatedProd);
      }
      setQuickPriceTarget(null);
      setQuickPriceInput('');
    }
  };

  return {
    quickCheckProductWithUndo,
    requestArchiveProducts,
    requestReactivateProducts,
    requestRemoveProducts,
    handleUpdateSellingPrice,
    openCheckStockForProduct,
    openQuickRestokModal,
    handleSaveQuickRestok,
    resetProductModalFields,
    closeAddProductModal,
    openAddProductModal,
    applyProductPresetFromExisting,
    handleQuickBelanjaExistingProduct,
    openReceiptScanner,
    handleDiscardSingleReceiptImage,
    handleReprocessSingleReceiptImage,
    handleReceiptScanInAddProduct,
    handleSaveReceiptBatch,
    openEditProductModal,
    handleSaveProduct,
    openQuickPriceSheet,
    handleSaveQuickPrice,
  };
}
