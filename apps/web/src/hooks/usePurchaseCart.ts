import { useMemo, type Dispatch, type SetStateAction } from 'react';
import { showSakalaToast } from '@/components/ui/SakalaToast';
import { assertTransactionDateAllowed } from '@/domain/period-close';
import { getProductAverageUnitCost } from '@/engine/v1/engineBridge';
import { calculateCartRetailSummary } from '@/engine/v1/purchase-preview';
import type { PurchaseRecord, StockMovementRecord, TokoSakalaPayload } from '@/storage';
import { extractPackUnitLabel } from '@/utils/catalogUnits';
import {
  localDateKeyToIso,
  parseLocalDateKey,
  toLocalDateKey,
  yesterdayLocalDateKey,
} from '@/utils/localDate';
import { prefersReducedMotion } from '@/utils/motion';
import {
  parseRupiahInput,
  type ProductItem,
  type PurchaseCartItem,
  type Screen,
} from '@/screens/appShared';

export interface ConfirmActionSheetState {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void | Promise<void>;
}

export interface UsePurchaseCartParams {
  docPayload: TokoSakalaPayload;
  catalogList: ProductItem[];
  purchaseCart: PurchaseCartItem[];
  setPurchaseCart: Dispatch<SetStateAction<PurchaseCartItem[]>>;
  openedCardId: string | null;
  setOpenedCardId: Dispatch<SetStateAction<string | null>>;
  cardDraftQty: number;
  setCardDraftQty: Dispatch<SetStateAction<number>>;
  cardDraftUnit: 'kemasan' | 'pcs';
  setCardDraftUnit: Dispatch<SetStateAction<'kemasan' | 'pcs'>>;
  cardDraftPackType: string;
  setCardDraftPackType: Dispatch<SetStateAction<string>>;
  cardDraftUnitsPerPack: number;
  setCardDraftUnitsPerPack: Dispatch<SetStateAction<number>>;
  cardDraftCostStr: string;
  setCardDraftCostStr: Dispatch<SetStateAction<string>>;
  cardDraftSourceMoney: 'SETORAN' | 'PRIBADI';
  setCardDraftSourceMoney: Dispatch<SetStateAction<'SETORAN' | 'PRIBADI'>>;
  setCardValidationError: Dispatch<SetStateAction<string | null>>;
  setSelectedProduct: Dispatch<SetStateAction<ProductItem>>;
  setSelectedCartIds: Dispatch<SetStateAction<Set<string>>>;
  setCatatMultiSelect: Dispatch<SetStateAction<boolean>>;
  setShowCartSheet: Dispatch<SetStateAction<boolean>>;
  setCatatCategory: Dispatch<SetStateAction<string>>;
  setCatatSearch: Dispatch<SetStateAction<string>>;
  catatAsOfIso: string | null;
  setCatatAsOfIso: Dispatch<SetStateAction<string | null>>;
  purchaseSourceMoney: 'SETORAN' | 'PRIBADI';
  setPurchaseSourceMoney: Dispatch<SetStateAction<'SETORAN' | 'PRIBADI'>>;
  purchaseDateTab: 'HARI_INI' | 'KEMARIN' | 'PILIH_TANGGAL';
  setPurchaseDateTab: Dispatch<SetStateAction<'HARI_INI' | 'KEMARIN' | 'PILIH_TANGGAL'>>;
  purchaseDateKey: string;
  setPurchaseDateKey: Dispatch<SetStateAction<string>>;
  setConfirmActionSheet: Dispatch<SetStateAction<ConfirmActionSheetState | null>>;
  executeSaveTransaction: (
    nextPayload: TokoSakalaPayload,
    successTitle: string,
    options?: { skipToast?: boolean }
  ) => Promise<boolean>;
  navigateToScreen: (nextScreen: Screen, options?: { replace?: boolean }) => void;
  showToast: (msg: string) => void;
}

export function usePurchaseCart({
  docPayload,
  catalogList,
  purchaseCart,
  setPurchaseCart,
  openedCardId,
  setOpenedCardId,
  cardDraftQty,
  setCardDraftQty,
  cardDraftUnit,
  setCardDraftUnit,
  cardDraftPackType,
  setCardDraftPackType,
  cardDraftUnitsPerPack,
  setCardDraftUnitsPerPack,
  cardDraftCostStr,
  setCardDraftCostStr,
  cardDraftSourceMoney,
  setCardDraftSourceMoney,
  setCardValidationError,
  setSelectedProduct,
  setSelectedCartIds,
  setCatatMultiSelect,
  setShowCartSheet,
  setCatatCategory,
  setCatatSearch,
  catatAsOfIso,
  setCatatAsOfIso,
  purchaseSourceMoney,
  setPurchaseSourceMoney,
  purchaseDateTab,
  setPurchaseDateTab,
  purchaseDateKey,
  setPurchaseDateKey,
  setConfirmActionSheet,
  executeSaveTransaction,
  navigateToScreen,
  showToast,
}: UsePurchaseCartParams) {
  const cartSummary = useMemo(() => {
    const items = purchaseCart.map((c) => {
      const prod = catalogList.find((p) => p.id === c.productId);
      const unitsPerPack = c.unitsPerPack ?? (prod ? prod.packSize : 1);
      const totalUnits = c.unit === 'pcs' ? c.qty : c.qty * unitsPerPack;
      return {
        totalUnits,
        totalCost: c.totalCost || 0,
        sellingPricePerUnit: prod?.sellingPricePerUnit ?? 0,
      };
    });
    return calculateCartRetailSummary(items);
  }, [purchaseCart, catalogList]);
  const cartTotalCost = cartSummary.totalCost;

  const purchaseDateShortLabel = useMemo(() => {
    if (purchaseDateTab === 'HARI_INI') return 'Hari ini';
    if (purchaseDateTab === 'KEMARIN') return 'Kemarin';
    const parsed = parseLocalDateKey(purchaseDateKey);
    if (!parsed) return purchaseDateKey;
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(parsed);
  }, [purchaseDateTab, purchaseDateKey]);

  const resolvePurchaseOccurredAtIso = () => {
    if (catatAsOfIso) return catatAsOfIso;
    if (purchaseDateTab === 'HARI_INI' || purchaseDateKey === toLocalDateKey()) {
      return new Date().toISOString();
    }
    return localDateKeyToIso(purchaseDateKey) ?? new Date().toISOString();
  };

  const handleCatatTemporalChange = (nextIso: string | null) => {
    setCatatAsOfIso(nextIso);
    if (!nextIso) {
      setPurchaseDateTab('HARI_INI');
      setPurchaseDateKey(toLocalDateKey());
      return;
    }
    const dKey = toLocalDateKey(nextIso);
    setPurchaseDateKey(dKey);
    if (dKey === toLocalDateKey()) {
      setPurchaseDateTab('HARI_INI');
    } else if (dKey === yesterdayLocalDateKey()) {
      setPurchaseDateTab('KEMARIN');
    } else {
      setPurchaseDateTab('PILIH_TANGGAL');
    }
  };

  const handleOpenProductCard = (prod: ProductItem) => {
    if (openedCardId === prod.id) return;
    const defaultPackLabel = extractPackUnitLabel(prod.unit) || (prod.packSize > 1 ? 'Dus' : 'Pcs');
    const existing = purchaseCart.find((c) => c.productId === prod.id);
    if (existing) {
      setCardDraftQty(existing.qty);
      setCardDraftUnit(existing.unit);
      setCardDraftPackType(existing.packTypeLabel ?? defaultPackLabel);
      setCardDraftUnitsPerPack(
        existing.unitsPerPack ?? (existing.unit === 'pcs' ? 1 : Math.max(1, prod.packSize))
      );
      setCardDraftCostStr(String(existing.totalCost));
      setCardDraftSourceMoney(existing.sourceMoney);
    } else {
      setCardDraftQty(1);
      const defaultIsPcs = prod.packSize <= 1 && defaultPackLabel.toLowerCase() === 'pcs';
      setCardDraftUnit(defaultIsPcs ? 'pcs' : 'kemasan');
      setCardDraftPackType(defaultPackLabel);
      setCardDraftUnitsPerPack(Math.max(1, prod.packSize));
      const oldModal = getProductAverageUnitCost(prod.id, docPayload, catalogList);
      const defaultPackCost = prod.costPerPack ?? (oldModal ? oldModal * prod.packSize : 0);
      setCardDraftCostStr(defaultPackCost > 0 ? String(defaultPackCost) : '');
      setCardDraftSourceMoney(purchaseSourceMoney);
    }
    setCardValidationError(null);
    setSelectedProduct(prod);
    setOpenedCardId(prod.id);
    if (typeof document !== 'undefined') {
      setTimeout(() => {
        const el = document.getElementById(`prod-card-${prod.id}`);
        if (el) {
          el.scrollIntoView({
            block: 'nearest',
            behavior: prefersReducedMotion() ? 'auto' : 'smooth',
          });
        }
      }, 50);
    }
  };

  const handleCardQtyStep = (delta: number, prod: ProductItem) => {
    setCardDraftQty((prev) => {
      const next = Math.max(1, (prev || 1) + delta);
      const oldModal = getProductAverageUnitCost(prod.id, docPayload, catalogList);
      const packCost = prod.costPerPack ?? (oldModal ? oldModal * prod.packSize : 0);
      if (packCost > 0) {
        const isKemasan = cardDraftUnit !== 'pcs' && cardDraftUnitsPerPack > 1;
        const calcCost = isKemasan
          ? Math.round((next * cardDraftUnitsPerPack * packCost) / Math.max(1, prod.packSize))
          : Math.round((next * packCost) / Math.max(1, prod.packSize));
        setCardDraftCostStr(String(calcCost));
      }
      return next;
    });
    setCardValidationError(null);
  };

  const handleCardQtyChange = (newQty: number, prod: ProductItem) => {
    const q = Math.max(1, newQty);
    setCardDraftQty(q);
    setCardValidationError(null);
    const oldModal = getProductAverageUnitCost(prod.id, docPayload, catalogList);
    const packCost = prod.costPerPack ?? (oldModal ? oldModal * prod.packSize : 0);
    if (packCost > 0) {
      const isKemasan = cardDraftUnit !== 'pcs' && cardDraftUnitsPerPack > 1;
      const calcCost = isKemasan
        ? Math.round((q * cardDraftUnitsPerPack * packCost) / Math.max(1, prod.packSize))
        : Math.round((q * packCost) / Math.max(1, prod.packSize));
      setCardDraftCostStr(String(calcCost));
    }
  };

  const handleCardUnitChange = (newUnit: 'kemasan' | 'pcs', prod: ProductItem) => {
    setCardDraftUnit(newUnit);
    if (newUnit === 'pcs') {
      setCardDraftPackType('Pcs');
      setCardDraftUnitsPerPack(1);
    } else {
      const fallbackLabel = extractPackUnitLabel(prod.unit) || 'Dus';
      if (cardDraftPackType.toLowerCase() === 'pcs') {
        setCardDraftPackType(fallbackLabel === 'pcs' ? 'Dus' : fallbackLabel);
      }
      if (cardDraftUnitsPerPack <= 1) {
        setCardDraftUnitsPerPack(Math.max(1, prod.packSize > 1 ? prod.packSize : 24));
      }
    }
    const oldModal = getProductAverageUnitCost(prod.id, docPayload, catalogList);
    const packCost = prod.costPerPack ?? (oldModal ? oldModal * prod.packSize : 0);
    if (packCost > 0) {
      const isKemasan = newUnit !== 'pcs';
      const unitsPer = isKemasan
        ? Math.max(1, prod.packSize > 1 ? prod.packSize : cardDraftUnitsPerPack)
        : 1;
      const calcCost = Math.round((cardDraftQty * unitsPer * packCost) / Math.max(1, prod.packSize));
      setCardDraftCostStr(String(calcCost));
    }
  };

  const handleAddOrUpdateCart = (prod: ProductItem) => {
    if (cardDraftQty < 1) {
      setCardValidationError('Isi jumlah');
      return;
    }
    const cost = parseRupiahInput(cardDraftCostStr);
    if (cost <= 0) {
      setCardValidationError('Isi total nota');
      return;
    }
    const isPcsMode = cardDraftUnit === 'pcs' || cardDraftPackType.toLowerCase() === 'pcs';
    const effectiveUnitsPerPack = isPcsMode ? 1 : Math.max(1, cardDraftUnitsPerPack || prod.packSize);
    setPurchaseCart((prev) => {
      const filtered = prev.filter((c) => c.productId !== prod.id);
      return [
        ...filtered,
        {
          productId: prod.id,
          qty: cardDraftQty,
          unit: isPcsMode ? 'pcs' : 'kemasan',
          packTypeLabel: isPcsMode ? 'Pcs' : cardDraftPackType,
          unitsPerPack: effectiveUnitsPerPack,
          totalCost: cost,
          sourceMoney: cardDraftSourceMoney,
        },
      ];
    });
    setPurchaseSourceMoney(cardDraftSourceMoney);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('toko_sakala_belanja_source', cardDraftSourceMoney);
    }
    setCardValidationError(null);
    setOpenedCardId(null);
    showToast(`${prod.name} (+${cardDraftQty * effectiveUnitsPerPack} pcs) ditambahkan ke keranjang.`);
  };

  const quickRemoveCartItemWithUndo = (productId: string, label?: string) => {
    const removedItem = purchaseCart.find((c) => c.productId === productId);
    if (!removedItem) return;
    setPurchaseCart((prev) => prev.filter((c) => c.productId !== productId));
    setSelectedCartIds((prev) => {
      const next = new Set(prev);
      next.delete(productId);
      return next;
    });
    if (openedCardId === productId) setOpenedCardId(null);
    showSakalaToast(`${label || 'Item'} dihapus dari keranjang.`, {
      tone: 'success',
      duration: 5500,
      action: {
        label: 'Undo',
        onClick: () => {
          setPurchaseCart((prev) =>
            prev.some((c) => c.productId === removedItem.productId) ? prev : [...prev, removedItem]
          );
        },
      },
    });
  };

  const requestRemoveCartItems = (productIds: string[], label?: string) => {
    if (productIds.length === 0) return;
    setConfirmActionSheet({
      title:
        productIds.length === 1
          ? 'Hapus dari Keranjang?'
          : `Hapus ${productIds.length} Item Keranjang?`,
      message:
        productIds.length === 1
          ? `Hapus ${label || 'barang ini'} dari daftar nota belanja yang sedang disusun?`
          : `Hapus ${productIds.length} barang terpilih dari keranjang belanja saat ini?`,
      confirmLabel: 'Ya, Hapus',
      onConfirm: () => {
        const removeSet = new Set(productIds);
        setPurchaseCart((prev) => prev.filter((c) => !removeSet.has(c.productId)));
        setSelectedCartIds(new Set());
        setCatatMultiSelect(false);
        setOpenedCardId(null);
        setConfirmActionSheet(null);
        showToast(`${productIds.length} item dihapus dari keranjang.`);
      },
    });
  };

  const handleSaveAllCartPurchases = async () => {
    if (purchaseCart.length === 0) return;
    const hasZero = purchaseCart.some((c) => c.totalCost <= 0);
    if (hasZero) {
      showToast('Isi total nota');
      return;
    }

    const nowIso = resolvePurchaseOccurredAtIso();
    const dateCheck = assertTransactionDateAllowed(docPayload.closedPeriods, nowIso, 'Nota belanja');
    if (!dateCheck.ok) {
      showToast(dateCheck.message);
      return;
    }

    let totalPieces = 0;
    const newPurchases: PurchaseRecord[] = [];
    const newMovements: StockMovementRecord[] = [];

    purchaseCart.forEach((c, idx) => {
      const prod = catalogList.find((p) => p.id === c.productId);
      const isKemasan = c.unit !== 'pcs';
      const unitsPerPack = isKemasan ? (c.unitsPerPack ?? prod?.packSize ?? 1) : 1;
      const packLabel = c.packTypeLabel ?? (prod ? extractPackUnitLabel(prod.unit) : 'kemasan');
      const pieces = c.qty * unitsPerPack;
      totalPieces += pieces;

      newPurchases.push({
        id: `purch-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
        occurredAt: nowIso,
        productId: c.productId,
        packs: c.qty,
        unitsPerPack,
        totalCost: c.totalCost,
        sourceMoney: c.sourceMoney,
      });

      newMovements.push({
        id: `mov-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
        occurredAt: nowIso,
        productId: c.productId,
        type: 'IN_PURCHASE',
        quantity: pieces,
        unit: 'pcs',
        notes: `Belanja ${c.qty} ${isKemasan ? `${packLabel} (@${unitsPerPack} pcs)` : 'pcs'}`,
      });
    });

    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      purchaseRecords: [...newPurchases, ...docPayload.purchaseRecords],
      stockMovements: [...newMovements, ...docPayload.stockMovements],
    };

    const dateSuffix = purchaseDateTab === 'HARI_INI' ? '' : ` (${purchaseDateShortLabel})`;
    const ok = await executeSaveTransaction(
      nextPayload,
      `${purchaseCart.length} belanja tersimpan${dateSuffix}`
    );
    if (ok) {
      showToast(`${purchaseCart.length} belanja tersimpan${dateSuffix} · +${totalPieces} pcs`);
      setPurchaseCart([]);
      setSelectedCartIds(new Set());
      setCatatMultiSelect(false);
      setCatatAsOfIso(null);
      setOpenedCardId(null);
      setShowCartSheet(false);
      setPurchaseDateTab('HARI_INI');
      setPurchaseDateKey(toLocalDateKey());
      navigateToScreen('beranda', { replace: true });
    }
  };

  const openCatatForProduct = (prod: ProductItem) => {
    setCatatCategory('Semua');
    setCatatSearch('');
    navigateToScreen('catat');
    setTimeout(() => {
      handleOpenProductCard(prod);
    }, 30);
  };

  return {
    cartSummary,
    cartTotalCost,
    purchaseDateShortLabel,
    handleCatatTemporalChange,
    handleOpenProductCard,
    handleCardQtyStep,
    handleCardQtyChange,
    handleCardUnitChange,
    handleAddOrUpdateCart,
    quickRemoveCartItemWithUndo,
    requestRemoveCartItems,
    handleSaveAllCartPurchases,
    openCatatForProduct,
  };
}
