import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bug,
  Calendar,
  ChevronRight,
  Clock,
  Coins,
  HandCoins,
  PackageX,
  Plus,
  Receipt,
  RotateCcw,
  SearchX,
  ShoppingBag,
  X,
} from 'lucide-react';
import type { CatalogProduct } from '@/engine/v1/engineBridge';
import type { ClosedPeriodRecord } from '@/storage/types';
import { assertTransactionDateAllowed } from '@/domain/period-close';
import { calculatePurchasePreview } from '@/engine/v1/purchase-preview';
import { extractPackUnitLabel } from '@/utils/catalogUnits';
import { toLocalDateKey } from '@/utils/localDate';
import {
  getEnterTransition,
  getExitTransition,
  getSharedLayoutTransition,
  getStaggerDelay,
  SAKALA_DURATIONS,
} from '@/utils/motion';
import { ResponsiveSheet } from '../ResponsiveSheet';
import { OdometerCounter } from '../micro/OdometerStepper';
import { SearchableCombobox } from '../micro/SearchableCombobox';
import { InteractiveSaveIcon } from '../icons/SolarIcons';
import {
  CategorySemanticIcon,
  ExpenseSemanticIcon,
  IncomeSemanticIcon,
  ProductSemanticIcon,
} from './animated-icons';

export type CatatSheetMode = 'BELANJA' | 'BIAYA' | 'PEMASUKAN' | 'RUSAK' | 'PRIVE';

export interface CatatProductStockInfo {
  availableUnits: number;
  latestUnitCost?: number | null;
}

export interface CatatBottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMode?: CatatSheetMode;
  initialProductId?: string | null;
  catalog: CatalogProduct[];
  closedPeriods?: ClosedPeriodRecord[];
  stockByProduct?: Map<string, CatatProductStockInfo>;
  productFrequency?: Record<string, number>;
  canMutate: boolean;
  isSyncing: boolean;
  onSaveQuickPurchase: (params: {
    productId: string;
    qty: number;
    unit: 'kemasan' | 'pcs';
    unitsPerPack: number;
    totalCost: number;
    sourceMoney: 'SETORAN' | 'PRIBADI';
    occurredAt: string;
    notes: string;
  }) => Promise<boolean>;
  onSaveExpense: (params: {
    description: string;
    amount: number;
    sourceMoney: 'LACI' | 'PRIBADI';
    occurredAt?: string;
    expenseCategory?: 'OPERASIONAL' | 'DISKON';
    discountDay?: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Minggu' | null;
  }) => Promise<boolean>;
  onSaveOtherIncome: (params: {
    name: string;
    nominal: number;
    quantity: number;
    notes?: string;
    occurredAt?: string;
  }) => Promise<boolean>;
  onSaveDamage: (params: {
    productId: string;
    quantity: number;
    reason: string;
    occurredAt: string;
  }) => Promise<boolean>;
  onSaveOwnerWithdrawal: (params: {
    amount: number;
    notes: string;
    occurredAt: string;
  }) => Promise<boolean>;
  onOpenFullShoppingCart: (draft?: {
    productId: string;
    qty: number;
    unit: 'kemasan' | 'pcs';
    totalCost: number;
    sourceMoney: 'SETORAN' | 'PRIBADI';
  }) => void;
  onOpenAddProduct: () => void;
  onOpenReceiptScanner?: () => void;
}

const EXPENSE_PRESETS = [
  'Kantong Plastik',
  'Listrik / Token',
  'Gas Elpiji',
  'Air / Galon',
  'Es Batu',
  'Bensin Kurir',
  'Kebersihan',
  'Servis / Alat',
];

const DISCOUNT_PRESETS = [
  'Diskon',
  'Diskon Pelanggan',
  'Promo Harian',
  'Potongan Nota',
  'Diskon Belanja',
];

const DISCOUNT_WEEKDAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'] as const;
type DiscountWeekday = (typeof DISCOUNT_WEEKDAYS)[number];

const INCOME_PRESETS = [
  'Jasa seduh mie',
  'Titip jual',
  'Komisi',
  'Kardus bekas',
  'Es batu / air',
  'Ongkir antar',
  'Tip / bonus',
  'Lainnya',
];

const DAMAGE_REASONS = [
  { key: 'Kedaluwarsa', label: 'Kedaluwarsa', caption: 'Lewat tanggal', Icon: Clock },
  { key: 'Kemasan Pecah', label: 'Pecah / Sobek', caption: 'Jebol fisik', Icon: PackageX },
  { key: 'Hama / Jamur', label: 'Hama / Jamur', caption: 'Gigitan / lembap', Icon: Bug },
  { key: 'Hilang', label: 'Hilang / Susut', caption: 'Selisih rak', Icon: SearchX },
] as const;

const PRIVE_PRESETS = [50_000, 100_000, 200_000, 500_000];
const BELANJA_NOMINAL_PRESETS = [20_000, 50_000, 100_000, 200_000];
const OPS_NOMINAL_PRESETS = [5_000, 10_000, 20_000, 50_000];
const DISCOUNT_NOMINAL_PRESETS = [1_000, 2_000, 5_000, 10_000];

const fmtId = (n: number) => new Intl.NumberFormat('id-ID').format(Math.max(0, Math.round(n)));

const getYesterdayLocalKey = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toLocalDateKey(d);
};

const CATAT_DRAFT_SESSION_KEY = 'sakala_catat_sheet_draft_v1';

interface PersistedCatatDraft {
  draftsByMode: Record<CatatSheetMode, { amountStr: string; notes: string }>;
  dateKey: string;
  selectedProductId: string;
  purchaseQty: number;
  purchaseUnit: 'kemasan' | 'pcs';
  purchaseSource: 'SETORAN' | 'PRIBADI';
  expenseTitle: string;
  expenseSource: 'LACI' | 'PRIBADI';
  expenseCategory: 'OPERASIONAL' | 'DISKON';
  expenseDiscountDay: DiscountWeekday | null;
  incomeTitle: string;
  incomeQty: number;
  damageQty: number;
  damageReason: string;
}

const createEmptyDraftsByMode = (): Record<CatatSheetMode, { amountStr: string; notes: string }> => ({
  BELANJA: { amountStr: '', notes: '' },
  BIAYA: { amountStr: '', notes: '' },
  PEMASUKAN: { amountStr: '', notes: '' },
  RUSAK: { amountStr: '', notes: '' },
  PRIVE: { amountStr: '', notes: '' },
});

function readSessionCatatDraft(): Partial<PersistedCatatDraft> | null {
  if (typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(CATAT_DRAFT_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as Partial<PersistedCatatDraft>;
  } catch {
    return null;
  }
}

function writeSessionCatatDraft(draft: PersistedCatatDraft): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    window.sessionStorage.setItem(CATAT_DRAFT_SESSION_KEY, JSON.stringify(draft));
  } catch {
    // Ignore sessionStorage restrictions
  }
}

export function CatatBottomSheet({
  open,
  onOpenChange,
  initialMode = 'BELANJA',
  initialProductId = null,
  catalog,
  closedPeriods,
  stockByProduct,
  productFrequency,
  canMutate,
  isSyncing,
  onSaveQuickPurchase,
  onSaveExpense,
  onSaveOtherIncome,
  onSaveDamage,
  onSaveOwnerWithdrawal,
  onOpenFullShoppingCart,
  onOpenAddProduct,
  onOpenReceiptScanner,
}: CatatBottomSheetProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const initialSavedDraft = useMemo(() => readSessionCatatDraft(), []);

  const [mode, setMode] = useState<CatatSheetMode>(initialMode);
  const [draftsByMode, setDraftsByMode] = useState<Record<CatatSheetMode, { amountStr: string; notes: string }>>(() => ({
    ...createEmptyDraftsByMode(),
    ...(initialSavedDraft?.draftsByMode ?? {}),
  }));
  const [dateKey, setDateKey] = useState(() =>
    typeof initialSavedDraft?.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(initialSavedDraft.dateKey)
      ? initialSavedDraft.dateKey
      : toLocalDateKey()
  );

  const amountStr = draftsByMode[mode].amountStr;
  const notes = draftsByMode[mode].notes;

  const setAmountStr = (next: string) => {
    setDraftsByMode((prev) => ({
      ...prev,
      [mode]: { ...prev[mode], amountStr: next },
    }));
  };

  const setNotes = (next: string) => {
    setDraftsByMode((prev) => ({
      ...prev,
      [mode]: { ...prev[mode], notes: next },
    }));
  };

  const [selectedProductId, setSelectedProductId] = useState<string>(() =>
    typeof initialSavedDraft?.selectedProductId === 'string' ? initialSavedDraft.selectedProductId : ''
  );
  const [belanjaPickerOpen, setBelanjaPickerOpen] = useState(false);
  const [purchaseQty, setPurchaseQty] = useState(() =>
    typeof initialSavedDraft?.purchaseQty === 'number' && initialSavedDraft.purchaseQty >= 1
      ? initialSavedDraft.purchaseQty
      : 1
  );
  const [purchaseUnit, setPurchaseUnit] = useState<'kemasan' | 'pcs'>(() =>
    initialSavedDraft?.purchaseUnit === 'pcs' ? 'pcs' : 'kemasan'
  );
  const [purchaseSource, setPurchaseSource] = useState<'SETORAN' | 'PRIBADI'>(() =>
    initialSavedDraft?.purchaseSource === 'PRIBADI' ? 'PRIBADI' : 'SETORAN'
  );

  const [expenseTitle, setExpenseTitle] = useState(() =>
    typeof initialSavedDraft?.expenseTitle === 'string' ? initialSavedDraft.expenseTitle : ''
  );
  const [expenseSource, setExpenseSource] = useState<'LACI' | 'PRIBADI'>(() =>
    initialSavedDraft?.expenseSource === 'PRIBADI' ? 'PRIBADI' : 'LACI'
  );
  const [expenseCategory, setExpenseCategory] = useState<'OPERASIONAL' | 'DISKON'>(() =>
    initialSavedDraft?.expenseCategory === 'DISKON' ? 'DISKON' : 'OPERASIONAL'
  );
  const [expenseDiscountDay, setExpenseDiscountDay] = useState<DiscountWeekday | null>(() =>
    DISCOUNT_WEEKDAYS.includes(initialSavedDraft?.expenseDiscountDay as DiscountWeekday)
      ? (initialSavedDraft?.expenseDiscountDay as DiscountWeekday)
      : null
  );

  const [incomeTitle, setIncomeTitle] = useState(() =>
    typeof initialSavedDraft?.incomeTitle === 'string' ? initialSavedDraft.incomeTitle : ''
  );
  const [incomeQty, setIncomeQty] = useState(() =>
    typeof initialSavedDraft?.incomeQty === 'number' && initialSavedDraft.incomeQty >= 1
      ? initialSavedDraft.incomeQty
      : 1
  );

  const [damageQty, setDamageQty] = useState(() =>
    typeof initialSavedDraft?.damageQty === 'number' && initialSavedDraft.damageQty >= 1
      ? initialSavedDraft.damageQty
      : 1
  );
  const [damageReason, setDamageReason] = useState<string>(() =>
    typeof initialSavedDraft?.damageReason === 'string' && initialSavedDraft.damageReason
      ? initialSavedDraft.damageReason
      : 'Kedaluwarsa'
  );

  const wasOpenRef = useRef(false);
  const tabButtonRefs = useRef<Partial<Record<CatatSheetMode, HTMLButtonElement | null>>>({});

  // Persist form draft continuously during the active browser session so accidental swipes/closes never erase typed inputs
  useEffect(() => {
    writeSessionCatatDraft({
      draftsByMode,
      dateKey,
      selectedProductId,
      purchaseQty,
      purchaseUnit,
      purchaseSource,
      expenseTitle,
      expenseSource,
      expenseCategory,
      expenseDiscountDay,
      incomeTitle,
      incomeQty,
      damageQty,
      damageReason,
    });
  }, [
    draftsByMode,
    dateKey,
    selectedProductId,
    purchaseQty,
    purchaseUnit,
    purchaseSource,
    expenseTitle,
    expenseSource,
    expenseCategory,
    expenseDiscountDay,
    incomeTitle,
    incomeQty,
    damageQty,
    damageReason,
  ]);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;

    setMode(initialMode);
    setBelanjaPickerOpen(false);

    if (catalog.length > 0) {
      if (initialProductId && catalog.some((c) => c.id === initialProductId)) {
        setSelectedProductId(initialProductId);
      } else if (!selectedProductId || !catalog.some((c) => c.id === selectedProductId)) {
        if (initialMode === 'RUSAK' && stockByProduct) {
          const firstWithStock = catalog.find(
            (c) => (stockByProduct.get(c.id)?.availableUnits ?? 0) > 0
          );
          setSelectedProductId((firstWithStock ?? catalog[0]).id);
        } else {
          setSelectedProductId(catalog[0].id);
        }
      }
    }
  }, [open, initialMode, initialProductId, catalog, stockByProduct, selectedProductId]);

  useEffect(() => {
    if (catalog.length > 0 && (!selectedProductId || !catalog.some((c) => c.id === selectedProductId))) {
      setSelectedProductId(catalog[0].id);
    }
  }, [catalog, selectedProductId]);

  const frequentProducts = useMemo(() => {
    if (mode === 'RUSAK' && stockByProduct) {
      return [...catalog]
        .sort((a, b) => {
          const aHas = (stockByProduct.get(a.id)?.availableUnits ?? 0) > 0 ? 1 : 0;
          const bHas = (stockByProduct.get(b.id)?.availableUnits ?? 0) > 0 ? 1 : 0;
          if (bHas !== aHas) return bHas - aHas;
          return (productFrequency?.[b.id] ?? 0) - (productFrequency?.[a.id] ?? 0);
        })
        .slice(0, 8);
    }
    if (productFrequency) {
      return [...catalog]
        .sort((a, b) => (productFrequency[b.id] ?? 0) - (productFrequency[a.id] ?? 0))
        .slice(0, 8);
    }
    return catalog.slice(0, 8);
  }, [catalog, mode, stockByProduct, productFrequency]);

  const selectedProduct = useMemo(
    () => catalog.find((c) => c.id === selectedProductId) ?? catalog[0] ?? null,
    [catalog, selectedProductId]
  );

  const numericAmount = Number(amountStr.replace(/\D/g, '')) || 0;

  const unitsPerPack = selectedProduct
    ? purchaseUnit === 'pcs'
      ? 1
      : Math.max(1, Math.trunc(selectedProduct.packSize || 1))
    : 1;
  const totalPurchaseUnits = Math.max(1, purchaseQty) * unitsPerPack;
  const purchasePreview = useMemo(() => {
    if (mode !== 'BELANJA' || !selectedProduct) return null;
    return calculatePurchasePreview({
      packs: 1,
      unitsPerPack: totalPurchaseUnits,
      costPerPack: Math.max(0, Math.trunc(numericAmount)),
      sellingPricePerUnit: Math.max(0, Math.trunc(selectedProduct.sellingPricePerUnit || 0)),
    });
  }, [mode, selectedProduct, totalPurchaseUnits, numericAmount]);

  // Read-only stock & causal loss preview for RUSAK mode (derived strictly from engine stockByProduct)
  const hasKnownStockMap = Boolean(stockByProduct);
  const damageAvail = selectedProduct && stockByProduct
    ? (stockByProduct.get(selectedProduct.id)?.availableUnits ?? 0)
    : 0;
  const effectiveDamageQty = hasKnownStockMap
    ? (damageAvail > 0 ? (damageQty <= 0 ? 0 : Math.min(damageQty, damageAvail)) : 0)
    : Math.max(0, damageQty);
  const damageUnitCost = selectedProduct
    ? (stockByProduct?.get(selectedProduct.id)?.latestUnitCost
      ?? (selectedProduct.costPerPack !== null && selectedProduct.packSize > 0
        ? Math.floor(selectedProduct.costPerPack / selectedProduct.packSize)
        : null))
    : null;
  const estDamageLoss = effectiveDamageQty > 0 && damageUnitCost !== null
    ? effectiveDamageQty * damageUnitCost
    : null;
  const nextAvailAfterDamage = Math.max(0, damageAvail - effectiveDamageQty);
  const hasAnyAvailableStock = useMemo(
    () => !stockByProduct || catalog.some((p) => (stockByProduct.get(p.id)?.availableUnits ?? 0) > 0),
    [catalog, stockByProduct]
  );

  const belanjaComboboxOptions = useMemo(
    () =>
      catalog.map((p) => {
        const prodAvail = stockByProduct?.get(p.id)?.availableUnits;
        return {
          value: p.id,
          label: p.name,
          meta: `${p.category || 'Toko'} · ${extractPackUnitLabel(p.unit)} (${Math.max(1, p.packSize)} pcs)`,
          category: p.category,
          iconName: p.name,
          rightMeta:
            typeof prodAvail === 'number'
              ? `${prodAvail} pcs`
              : p.sellingPricePerUnit > 0
              ? `Rp ${fmtId(p.sellingPricePerUnit)}`
              : undefined,
        };
      }),
    [catalog, stockByProduct]
  );

  const selectedNotInFrequent = useMemo(
    () => Boolean(selectedProduct) && !frequentProducts.some((p) => p.id === selectedProduct?.id),
    [selectedProduct, frequentProducts]
  );

  const damageComboboxOptions = useMemo(
    () =>
      catalog.map((p) => {
        const prodAvail = stockByProduct?.get(p.id)?.availableUnits ?? 0;
        const hasStock = !stockByProduct || prodAvail > 0;
        return {
          value: p.id,
          label: p.name,
          meta: p.category || 'Toko',
          category: p.category,
          iconName: p.name,
          rightMeta: stockByProduct
            ? (prodAvail <= 0 ? 'Habis' : `${prodAvail} pcs`)
            : undefined,
          isOutOfStock: !hasStock,
        };
      }),
    [catalog, stockByProduct]
  );

  const handleMultiplyThousand = () => {
    if (numericAmount === 0) {
      setAmountStr('1000');
    } else if (numericAmount < 1_000_000_000) {
      setAmountStr(String(numericAmount * 1000));
    }
  };

  const buildOccurredAt = () => {
    const todayKey = toLocalDateKey();
    if (dateKey === todayKey) return new Date().toISOString();
    return new Date(`${dateKey}T12:00:00`).toISOString();
  };

  const closedDateCheck = useMemo(() => {
    if (!closedPeriods || closedPeriods.length === 0) {
      return { ok: true as const };
    }
    const todayKey = toLocalDateKey();
    const probeIso =
      !dateKey || dateKey === todayKey
        ? new Date().toISOString()
        : new Date(`${dateKey}T12:00:00`).toISOString();
    return assertTransactionDateAllowed(closedPeriods, probeIso, 'Tanggal catatan');
  }, [closedPeriods, dateKey]);

  const canSubmit = useMemo(() => {
    if (!canMutate || isSyncing || !closedDateCheck.ok) return false;
    if (mode === 'BELANJA') return Boolean(selectedProduct) && numericAmount > 0 && purchaseQty >= 1;
    if (mode === 'BIAYA') return Boolean(expenseTitle.trim()) && numericAmount > 0;
    if (mode === 'PEMASUKAN') return Boolean(incomeTitle.trim()) && numericAmount > 0 && incomeQty >= 1;
    if (mode === 'RUSAK') {
      return Boolean(selectedProduct) && (!hasKnownStockMap || (damageAvail > 0 && effectiveDamageQty >= 1));
    }
    return numericAmount > 0;
  }, [
    canMutate,
    isSyncing,
    closedDateCheck.ok,
    mode,
    selectedProduct,
    numericAmount,
    purchaseQty,
    expenseTitle,
    incomeTitle,
    incomeQty,
    hasKnownStockMap,
    damageAvail,
    effectiveDamageQty,
  ]);

  const resetModeDraft = useCallback((targetMode: CatatSheetMode) => {
    setDraftsByMode((prev) => ({
      ...prev,
      [targetMode]: { amountStr: '', notes: '' },
    }));
    setDateKey(toLocalDateKey());
    if (targetMode === 'BELANJA') {
      setPurchaseQty(1);
      setPurchaseUnit('kemasan');
      setPurchaseSource('SETORAN');
      setBelanjaPickerOpen(false);
    } else if (targetMode === 'BIAYA') {
      setExpenseTitle('');
      setExpenseSource('LACI');
      setExpenseCategory('OPERASIONAL');
      setExpenseDiscountDay(null);
    } else if (targetMode === 'PEMASUKAN') {
      setIncomeTitle('');
      setIncomeQty(1);
    } else if (targetMode === 'RUSAK') {
      setDamageQty(1);
      setDamageReason('Kedaluwarsa');
    }
  }, []);

  const hasActiveModeDraft = useMemo(() => {
    const todayKey = toLocalDateKey();
    if (numericAmount > 0 || notes.trim().length > 0 || dateKey !== todayKey) {
      return true;
    }
    if (mode === 'BELANJA') {
      return purchaseQty !== 1 || purchaseUnit !== 'kemasan' || purchaseSource !== 'SETORAN';
    }
    if (mode === 'BIAYA') {
      return (
        expenseTitle.trim().length > 0 ||
        expenseCategory !== 'OPERASIONAL' ||
        expenseDiscountDay !== null ||
        expenseSource !== 'LACI'
      );
    }
    if (mode === 'PEMASUKAN') {
      return incomeTitle.trim().length > 0 || incomeQty !== 1;
    }
    if (mode === 'RUSAK') {
      return damageQty !== 1 || damageReason !== 'Kedaluwarsa';
    }
    return false;
  }, [
    mode,
    numericAmount,
    notes,
    dateKey,
    purchaseQty,
    purchaseUnit,
    purchaseSource,
    expenseTitle,
    expenseCategory,
    expenseDiscountDay,
    expenseSource,
    incomeTitle,
    incomeQty,
    damageQty,
    damageReason,
  ]);

  const handleSubmit = async () => {
    if (!canSubmit) return;
    const occurredAt = buildOccurredAt();
    let ok = false;

    if (mode === 'BELANJA' && selectedProduct) {
      ok = await onSaveQuickPurchase({
        productId: selectedProduct.id,
        qty: purchaseQty,
        unit: purchaseUnit,
        unitsPerPack: purchaseUnit === 'pcs' ? 1 : Math.max(1, selectedProduct.packSize || 1),
        totalCost: numericAmount,
        sourceMoney: purchaseSource,
        occurredAt,
        notes: notes.trim(),
      });
    } else if (mode === 'BIAYA') {
      const desc = expenseTitle.trim();
      const combinedDescription = notes.trim() ? `${desc} · ${notes.trim()}` : desc;
      ok = await onSaveExpense({
        description: combinedDescription,
        amount: numericAmount,
        sourceMoney: expenseSource,
        expenseCategory,
        discountDay: expenseCategory === 'DISKON' ? expenseDiscountDay : null,
        occurredAt,
      });
    } else if (mode === 'PEMASUKAN') {
      ok = await onSaveOtherIncome({
        name: incomeTitle.trim(),
        nominal: numericAmount,
        quantity: Math.max(1, incomeQty),
        notes: notes.trim() || undefined,
        occurredAt,
      });
    } else if (mode === 'RUSAK' && selectedProduct) {
      ok = await onSaveDamage({
        productId: selectedProduct.id,
        quantity: effectiveDamageQty,
        reason: notes.trim() ? `${damageReason} · ${notes.trim()}` : damageReason,
        occurredAt,
      });
    } else if (mode === 'PRIVE') {
      ok = await onSaveOwnerWithdrawal({
        amount: numericAmount,
        notes: notes.trim() || 'Pengambilan uang pemilik',
        occurredAt,
      });
    }

    if (ok) {
      resetModeDraft(mode);
      onOpenChange(false);
    }
  };

  const tabs: Array<{ id: CatatSheetMode; label: string; Icon: typeof ShoppingBag }> = [
    { id: 'BELANJA', label: 'Belanja', Icon: ShoppingBag },
    { id: 'BIAYA', label: 'Biaya', Icon: Receipt },
    { id: 'PEMASUKAN', label: 'Masuk', Icon: HandCoins },
    { id: 'RUSAK', label: 'Rusak', Icon: AlertTriangle },
    { id: 'PRIVE', label: 'Prive', Icon: Coins },
  ];

  const handleModeTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let nextIndex: number | null = null;
    if (e.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = tabs.length - 1;
    if (nextIndex === null) return;
    e.preventDefault();
    const nextMode = tabs[nextIndex].id;
    setMode(nextMode);
    tabButtonRefs.current[nextMode]?.focus();
  };

  const totalOtherIncomePreview = numericAmount * Math.max(1, incomeQty);

  const sheetTitle = mode === 'RUSAK' ? 'Catat Barang Rusak' : 'Catat Transaksi';
  const sheetDescription =
    mode === 'RUSAK'
      ? 'Pengurangan stok rusak di rak'
      : 'Catat belanja restok, biaya operasional, pemasukan lain, barang rusak, atau prive.';

  const submitReadinessHint = useMemo(() => {
    if (canSubmit || isSyncing) return null;
    if (!canMutate) return 'Menunggu data toko siap...';
    if (!closedDateCheck.ok) return null;
    if (mode === 'BELANJA') {
      if (!selectedProduct) return 'Pilih barang belanja terlebih dahulu';
      if (purchaseQty < 1) return 'Isi jumlah barang minimal 1';
      if (numericAmount <= 0) return 'Isi total nota belanja (> Rp 0)';
      return null;
    }
    if (mode === 'BIAYA') {
      if (!expenseTitle.trim()) return expenseCategory === 'DISKON' ? 'Isi nama diskon terlebih dahulu' : 'Isi nama biaya terlebih dahulu';
      if (numericAmount <= 0) return expenseCategory === 'DISKON' ? 'Isi nominal diskon (> Rp 0)' : 'Isi nominal biaya (> Rp 0)';
      return null;
    }
    if (mode === 'PEMASUKAN') {
      if (!incomeTitle.trim()) return 'Isi nama pemasukan terlebih dahulu';
      if (incomeQty < 1) return 'Isi jumlah kali minimal 1';
      if (numericAmount <= 0) return 'Isi nominal pemasukan (> Rp 0)';
      return null;
    }
    if (mode === 'RUSAK') {
      if (!selectedProduct) return 'Pilih barang rusak terlebih dahulu';
      if (hasKnownStockMap && damageAvail <= 0) return 'Stok barang ini sedang kosong (0 pcs)';
      if (effectiveDamageQty < 1) return 'Isi jumlah barang rusak minimal 1 pcs';
      return null;
    }
    if (numericAmount <= 0) return 'Isi nominal prive (> Rp 0)';
    return null;
  }, [
    canSubmit,
    isSyncing,
    canMutate,
    closedDateCheck.ok,
    mode,
    selectedProduct,
    purchaseQty,
    incomeQty,
    effectiveDamageQty,
    numericAmount,
    expenseTitle,
    expenseCategory,
    incomeTitle,
    hasKnownStockMap,
    damageAvail,
  ]);

  const stickyFooter = (
    <div className="catat-sticky-footer">
      {mode === 'RUSAK' && (
        <p className="catat-footer-micro-note">
          Mengurangi stok fisik &amp; dicatat sebagai rugi modal di Laporan (tidak memotong tagihan setoran kasir).
        </p>
      )}
      {submitReadinessHint && (
        <p className="ux-readiness-hint" role="status">
          {submitReadinessHint}
        </p>
      )}
      <motion.button
        type="button"
        className="catat-submit-cta"
        aria-busy={isSyncing}
        disabled={!canSubmit}
        onClick={handleSubmit}
        whileTap={!prefersReduced && canSubmit ? { scale: 0.985 } : undefined}
        transition={{ duration: SAKALA_DURATIONS.tap, ease: 'easeOut' }}
      >
        <InteractiveSaveIcon size={17} active={isSyncing} />
        <span>
          {isSyncing
            ? 'Menyimpan...'
            : mode === 'RUSAK'
            ? 'Simpan Barang Rusak'
            : 'Simpan'}
        </span>
      </motion.button>
    </div>
  );

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={sheetTitle}
      description={sheetDescription}
      footer={stickyFooter}
    >
      <div className="catat-sheet-stack">
        {/* 5 Segmented Mode Tabs with shared-layout sliding pill */}
        <LayoutGroup id="catat-mode-tabs">
          <div className="catat-mode-tabs" role="tablist" aria-label="Jenis pencatatan transaksi">
            {tabs.map(({ id, label, Icon }, tabIdx) => {
              const active = mode === id;
              return (
                <button
                  key={id}
                  id={`catat-tab-${id}`}
                  ref={(el) => {
                    tabButtonRefs.current[id] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={`catat-panel-${id}`}
                  tabIndex={active ? 0 : -1}
                  className={`catat-mode-tab ${active ? 'active' : ''}`}
                  onClick={() => setMode(id)}
                  onKeyDown={(e) => handleModeTabKeyDown(e, tabIdx)}
                >
                  {active && (
                    <motion.span
                      layoutId={prefersReduced ? undefined : 'catat-mode-pill'}
                      className="catat-mode-pill"
                      initial={prefersReduced ? { opacity: 0 } : false}
                      animate={{ opacity: 1 }}
                      transition={getSharedLayoutTransition(prefersReduced)}
                      aria-hidden="true"
                    />
                  )}
                  <span className="catat-mode-tab-content">
                    <Icon size={15} strokeWidth={2.1} aria-hidden="true" />
                    <span>{label}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>

        {hasActiveModeDraft && (
          <div className="catat-draft-bar">
            <span className="catat-draft-status">Draft tersimpan selama sesi</span>
            <button
              type="button"
              className="catat-reset-btn"
              onClick={() => resetModeDraft(mode)}
              aria-label="Reset form pencatatan"
            >
              <RotateCcw size={13} strokeWidth={2.2} aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        )}

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={mode}
            id={`catat-panel-${mode}`}
            role="tabpanel"
            aria-labelledby={`catat-tab-${mode}`}
            className="catat-mode-panel"
            initial={{ opacity: 0, y: prefersReduced ? 0 : 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: prefersReduced ? 0 : -4, transition: getExitTransition(prefersReduced) }}
            transition={getEnterTransition(prefersReduced)}
          >
            {/* Giant Nominal Input Card (Biaya, Pemasukan, Prive — BELANJA places Nominal after Produk + Qty) */}
            {mode !== 'RUSAK' && mode !== 'BELANJA' && (
              <>
                <div className="catat-nominal-card">
                  <div className="catat-nominal-input-row">
                    <span className="catat-nominal-rp">Rp</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      data-vaul-no-drag="true"
                      aria-label={mode === 'PEMASUKAN' ? 'Nominal per kali pemasukan' : 'Nominal transaksi'}
                      className="catat-nominal-input tabular-nums"
                      placeholder="0"
                      value={numericAmount > 0 ? fmtId(numericAmount) : ''}
                      onChange={(e) => setAmountStr(e.target.value.replace(/\D/g, ''))}
                    />
                  </div>
                  <div className="catat-nominal-actions">
                    {numericAmount > 0 && (
                      <button
                        type="button"
                        className="catat-nominal-clear-btn"
                        onClick={() => setAmountStr('')}
                        aria-label="Hapus nominal"
                      >
                        <X size={15} strokeWidth={2.3} aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      className="catat-thousand-pill"
                      onClick={handleMultiplyThousand}
                      aria-label="Tambah tiga nol ribuan (+000)"
                    >
                      +000
                    </button>
                  </div>
                </div>
                <div className="quick-nominal-row" role="group" aria-label="Pilih cepat nominal">
                  {(mode === 'PRIVE'
                    ? PRIVE_PRESETS
                    : mode === 'BIAYA' && expenseCategory === 'DISKON'
                    ? DISCOUNT_NOMINAL_PRESETS
                    : OPS_NOMINAL_PRESETS
                  ).map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      className={`quick-nominal-chip ${numericAmount === amt ? 'active' : ''}`}
                      aria-pressed={numericAmount === amt}
                      onClick={() => setAmountStr(String(amt))}
                    >
                      {amt >= 1000 ? `${amt / 1000} rb` : `Rp ${fmtId(amt)}`}
                    </button>
                  ))}
                </div>
              </>
            )}

            {/* Barang Rusak Causal Specimen & Stepper Bento Card */}
            {mode === 'RUSAK' && selectedProduct && (
              <div className="catat-damage-hero-card">
                <div className="catat-damage-specimen-head">
                  <div className="catat-damage-specimen-left">
                    <div className="product-medallion" style={{ width: '40px', height: '40px', borderRadius: '12px' }}>
                      <ProductSemanticIcon name={selectedProduct.name} category={selectedProduct.category} size={20} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="catat-damage-specimen-name">{selectedProduct.name}</div>
                      <div className="catat-damage-specimen-meta tabular-nums">
                        {selectedProduct.category || 'Toko'}
                        {damageUnitCost !== null ? ` · Modal Rp ${fmtId(damageUnitCost)}/pcs` : ' · Modal belum diketahui'}
                      </div>
                    </div>
                  </div>
                  <div className="catat-damage-loss-col">
                    <span className="catat-damage-loss-label">Estimasi Rugi</span>
                    <strong
                      className="catat-damage-loss-val tabular-nums"
                      style={{ color: estDamageLoss !== null ? 'var(--red)' : 'var(--muted)' }}
                    >
                      {estDamageLoss !== null ? (
                        <>
                          -<OdometerCounter prefix="Rp " value={estDamageLoss} />
                        </>
                      ) : (
                        '—'
                      )}
                    </strong>
                  </div>
                </div>

                {hasKnownStockMap && (
                  <div className="damage-transition-bar">
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 600 }}>Tercatat</span>
                      <strong className="tabular-nums" style={{ fontSize: '13px', color: 'var(--ink)' }}>
                        {damageAvail} pcs
                      </strong>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        color: damageAvail > 0 ? 'var(--red)' : 'var(--muted)',
                        fontWeight: 700,
                        fontSize: '12px',
                      }}
                      className="tabular-nums"
                    >
                      <span>-{effectiveDamageQty} rusak</span>
                      <ArrowRight size={12} style={{ marginLeft: '4px' }} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', textAlign: 'right' }}>
                      <span style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 600 }}>Sisa Baru</span>
                      <strong
                        className="tabular-nums"
                        style={{ fontSize: '13px', color: nextAvailAfterDamage === 0 ? 'var(--red)' : 'var(--ink)' }}
                      >
                        {nextAvailAfterDamage} pcs
                      </strong>
                    </div>
                  </div>
                )}

                {hasKnownStockMap && damageAvail <= 0 && (
                  <div role="alert" className="catat-damage-empty-alert">
                    {hasAnyAvailableStock
                      ? 'Stok barang ini 0 pcs. Pilih barang lain yang masih memiliki stok.'
                      : 'Belum ada stok tersedia di toko. Catat belanja atau stok awal terlebih dahulu.'}
                  </div>
                )}

                <div className="catat-damage-qty-row">
                  <div className="catat-stepper-inline">
                    <button
                      type="button"
                      className="catat-qty-circle-btn"
                      aria-label="Kurangi jumlah rusak"
                      disabled={(hasKnownStockMap && damageAvail <= 0) || effectiveDamageQty <= 1}
                      onClick={() => setDamageQty((q) => Math.max(1, q - 1))}
                    >
                      −
                    </button>
                    <div className="catat-damage-qty-input-wrap">
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        data-vaul-no-drag="true"
                        aria-label="Jumlah barang rusak (pcs)"
                        className="catat-stepper-input is-damage tabular-nums"
                        disabled={hasKnownStockMap && damageAvail <= 0}
                        value={
                          hasKnownStockMap && damageAvail <= 0
                            ? 0
                            : damageQty <= 0
                            ? ''
                            : effectiveDamageQty
                        }
                        onChange={(e) => {
                          const clean = e.target.value.replace(/\D/g, '');
                          if (clean === '') {
                            setDamageQty(0);
                            return;
                          }
                          const parsed = Number(clean);
                          setDamageQty(
                            hasKnownStockMap && damageAvail > 0
                              ? Math.min(damageAvail, parsed)
                              : Math.min(9999, parsed)
                          );
                        }}
                        onBlur={() => {
                          if (hasKnownStockMap && damageAvail <= 0) return;
                          if (damageQty < 1) setDamageQty(1);
                        }}
                      />
                      <span className="catat-damage-qty-unit" aria-hidden="true">pcs</span>
                    </div>
                    <button
                      type="button"
                      className="catat-qty-circle-btn"
                      aria-label="Tambah jumlah rusak"
                      disabled={hasKnownStockMap && (damageAvail <= 0 || effectiveDamageQty >= damageAvail)}
                      onClick={() =>
                        setDamageQty((q) =>
                          hasKnownStockMap ? Math.min(damageAvail, q + 1) : q + 1
                        )
                      }
                    >
                      +
                    </button>
                  </div>

                  <div className="catat-damage-quick-adds">
                    {[1, 5, 10].map((addVal) => {
                      const atMax = hasKnownStockMap && (damageAvail <= 0 || effectiveDamageQty >= damageAvail);
                      return (
                        <button
                          key={addVal}
                          type="button"
                          className="catat-damage-quick-btn tabular-nums"
                          disabled={atMax}
                          onClick={() =>
                            setDamageQty((q) =>
                              hasKnownStockMap ? Math.min(damageAvail, q + addVal) : q + addVal
                            )
                          }
                        >
                          +{addVal}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* BELANJA: 1-Screen Reordered Flow (Barang -> Qty/Kemasan -> Total Nota -> Sumber Uang) */}
            {mode === 'BELANJA' && (
              <>
                {catalog.length === 0 ? (
                  <div className="catat-empty-catalog-box">
                    <span>Belum ada barang di katalog.</span>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        onOpenChange(false);
                        onOpenAddProduct();
                      }}
                    >
                      + Tambah Produk Pertama
                    </button>
                  </div>
                ) : !belanjaPickerOpen && selectedProduct ? (
                  <div className="catat-selected-product-card">
                    <div className="catat-selected-product-main">
                      <span className="catat-selected-product-icon" aria-hidden="true">
                        <ProductSemanticIcon name={selectedProduct.name} category={selectedProduct.category} size={20} />
                      </span>
                      <div className="catat-selected-product-meta">
                        <strong className="catat-selected-product-name">{selectedProduct.name}</strong>
                        <span className="catat-selected-product-sub tabular-nums">
                          {selectedProduct.category || 'Toko'} · {extractPackUnitLabel(selectedProduct.unit)} ({Math.max(1, selectedProduct.packSize)} pcs)
                          {typeof stockByProduct?.get(selectedProduct.id)?.availableUnits === 'number'
                            ? ` · Stok ${stockByProduct.get(selectedProduct.id)?.availableUnits} pcs`
                            : ''}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="catat-selected-product-change-btn"
                      aria-expanded={false}
                      onClick={() => setBelanjaPickerOpen(true)}
                    >
                      Ganti
                    </button>
                  </div>
                ) : (
                  <div className="catat-belanja-picker-expanded">
                    <div className="catat-section-head">
                      <span className="catat-section-kicker">Sering dipakai</span>
                      {selectedProduct && (
                        <button
                          type="button"
                          className="catat-reset-btn"
                          aria-expanded={true}
                          onClick={() => setBelanjaPickerOpen(false)}
                        >
                          Ringkas
                        </button>
                      )}
                    </div>

                    <div className="catat-quick-grid">
                      {frequentProducts.map((prod, idx) => {
                        const isSel = selectedProduct?.id === prod.id;
                        const toneColors = ['var(--amber)', 'var(--red)', 'var(--green)', 'var(--blue)'];
                        const iconColor = toneColors[idx % toneColors.length];
                        return (
                          <button
                            key={prod.id}
                            type="button"
                            className={`catat-quick-tile ${isSel ? 'active' : ''}`}
                            aria-pressed={isSel}
                            onClick={() => {
                              setSelectedProductId(prod.id);
                              setPurchaseQty(1);
                              setBelanjaPickerOpen(false);
                            }}
                          >
                            <span
                              className="catat-quick-tile-icon"
                              style={{ color: isSel ? 'var(--brand-tint-text)' : iconColor }}
                            >
                              <ProductSemanticIcon name={prod.name} category={prod.category} size={20} />
                            </span>
                            <span className="catat-quick-tile-name">{prod.name}</span>
                          </button>
                        );
                      })}
                    </div>

                    <SearchableCombobox
                      id="catat-belanja-prod"
                      value={selectedProduct?.id || ''}
                      onChange={(val) => {
                        setSelectedProductId(val);
                        setPurchaseQty(1);
                        setBelanjaPickerOpen(false);
                      }}
                      options={belanjaComboboxOptions}
                      sheetTitle="Pilih Barang Belanja"
                      sheetDescription="Cari dari seluruh katalog barang tanpa keluar dari form."
                      searchPlaceholder="Cari nama atau kategori barang..."
                      ariaLabel="Cari barang lain di katalog"
                      zIndex={12080}
                      renderTrigger={({ openPicker, isOpen }) => (
                        <button
                          id="catat-belanja-prod"
                          type="button"
                          className="catat-all-categories-pill"
                          aria-haspopup="dialog"
                          aria-expanded={isOpen}
                          onClick={openPicker}
                        >
                          <span className="catat-all-cat-left">
                            <span className="catat-all-cat-icon">
                              <CategorySemanticIcon category="Semua" size={17} />
                            </span>
                            <span className="catat-all-cat-label-stack">
                              <span>Cari semua barang di katalog</span>
                              {selectedNotInFrequent && selectedProduct && (
                                <small className="catat-selected-outside-note">
                                  Dipilih: {selectedProduct.name}
                                </small>
                              )}
                            </span>
                          </span>
                          <span className="catat-all-cat-right">
                            <span className="catat-count-badge tabular-nums">{catalog.length}</span>
                            <ChevronRight size={16} />
                          </span>
                        </button>
                      )}
                    />
                  </div>
                )}

                {/* 2. Qty & Kemasan */}
                {selectedProduct && (
                  <div className="catat-detail-strip">
                    <div className="catat-detail-row">
                      <div className="catat-stepper-inline">
                        <button
                          type="button"
                          className="catat-mini-step"
                          aria-label="Kurangi jumlah beli"
                          onClick={() => setPurchaseQty((q) => Math.max(1, q - 1))}
                        >
                          −
                        </button>
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          data-vaul-no-drag="true"
                          aria-label="Jumlah beli"
                          className="catat-stepper-input tabular-nums"
                          value={purchaseQty <= 0 ? '' : purchaseQty}
                          onChange={(e) => {
                            const clean = e.target.value.replace(/\D/g, '');
                            setPurchaseQty(clean === '' ? 0 : Math.min(9999, Number(clean)));
                          }}
                          onBlur={() => {
                            if (purchaseQty < 1) setPurchaseQty(1);
                          }}
                        />
                        <button
                          type="button"
                          className="catat-mini-step"
                          aria-label="Tambah jumlah beli"
                          onClick={() => setPurchaseQty((q) => q + 1)}
                        >
                          +
                        </button>
                      </div>

                      <div className="catat-chip-pair">
                        <button
                          type="button"
                          className={`catat-pill-chip ${purchaseUnit === 'kemasan' ? 'active' : ''}`}
                          aria-pressed={purchaseUnit === 'kemasan'}
                          onClick={() => setPurchaseUnit('kemasan')}
                        >
                          {extractPackUnitLabel(selectedProduct.unit)} ({selectedProduct.packSize})
                        </button>
                        <button
                          type="button"
                          className={`catat-pill-chip ${purchaseUnit === 'pcs' ? 'active' : ''}`}
                          aria-pressed={purchaseUnit === 'pcs'}
                          onClick={() => setPurchaseUnit('pcs')}
                        >
                          Pcs
                        </button>
                      </div>
                    </div>

                    {purchasePreview && (
                      <div className="catat-pack-preview-pill">
                        <span className="tabular-nums">
                          {purchaseUnit === 'kemasan' && unitsPerPack > 1
                            ? `${purchaseQty} × ${unitsPerPack} = ${purchasePreview.totalUnits} pcs`
                            : `${purchasePreview.totalUnits} pcs masuk stok`}
                        </span>
                        {numericAmount > 0 ? (
                          <strong className="tabular-nums" style={{ color: 'var(--ink)' }}>
                            Modal ± <OdometerCounter prefix="Rp " value={purchasePreview.unitCostRounded} />/pcs
                          </strong>
                        ) : selectedProduct.sellingPricePerUnit > 0 ? (
                          <span className="tabular-nums">
                            Jual Rp {fmtId(selectedProduct.sellingPricePerUnit)}/pcs
                          </span>
                        ) : null}
                      </div>
                    )}

                    {purchasePreview &&
                      numericAmount > 0 &&
                      selectedProduct.sellingPricePerUnit > 0 &&
                      purchasePreview.unitCostRounded > selectedProduct.sellingPricePerUnit && (
                        <div className="catat-cost-sanity-warn" role="status">
                          <AlertTriangle size={14} aria-hidden="true" />
                          <span>
                            Modal per pcs melebihi harga jual (Rp {fmtId(selectedProduct.sellingPricePerUnit)}/pcs). Cek kembali jumlah atau nominal nota.
                          </span>
                        </div>
                      )}
                  </div>
                )}

                {/* 3. Total Nota */}
                <div className="catat-nominal-card is-compact">
                  <div className="catat-nominal-input-row">
                    <span className="catat-nominal-rp">Rp</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      data-vaul-no-drag="true"
                      aria-label="Nominal transaksi"
                      className="catat-nominal-input tabular-nums"
                      placeholder="0"
                      value={numericAmount > 0 ? fmtId(numericAmount) : ''}
                      onChange={(e) => setAmountStr(e.target.value.replace(/\D/g, ''))}
                    />
                  </div>
                  <div className="catat-nominal-actions">
                    {numericAmount > 0 && (
                      <button
                        type="button"
                        className="catat-nominal-clear-btn"
                        onClick={() => setAmountStr('')}
                        aria-label="Hapus nominal"
                      >
                        <X size={15} strokeWidth={2.3} aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      className="catat-thousand-pill"
                      onClick={handleMultiplyThousand}
                      aria-label="Tambah tiga nol ribuan (+000)"
                    >
                      +000
                    </button>
                  </div>
                </div>
                <div className="quick-nominal-row" role="group" aria-label="Pilih cepat nominal">
                  {BELANJA_NOMINAL_PRESETS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      className={`quick-nominal-chip ${numericAmount === amt ? 'active' : ''}`}
                      aria-pressed={numericAmount === amt}
                      onClick={() => setAmountStr(String(amt))}
                    >
                      {amt >= 1000 ? `${amt / 1000} rb` : `Rp ${fmtId(amt)}`}
                    </button>
                  ))}
                </div>

                {/* 4. Sumber Uang */}
                <div className="catat-chip-pair" style={{ width: '100%' }}>
                  <button
                    type="button"
                    className={`catat-pill-chip flex-1 ${purchaseSource === 'SETORAN' ? 'active' : ''}`}
                    aria-pressed={purchaseSource === 'SETORAN'}
                    onClick={() => setPurchaseSource('SETORAN')}
                  >
                    Uang Toko
                  </button>
                  <button
                    type="button"
                    className={`catat-pill-chip flex-1 ${purchaseSource === 'PRIBADI' ? 'active' : ''}`}
                    aria-pressed={purchaseSource === 'PRIBADI'}
                    onClick={() => setPurchaseSource('PRIBADI')}
                  >
                    Uang Pribadi
                  </button>
                </div>

                {/* Utilities: 1. Produk Baru (Uang Toko green) -> 2. Keranjang Banyak -> 3. Baca Nota / Struk */}
                <div className="catat-belanja-secondary-row" role="group" aria-label="Aksi cepat belanja">
                  {catalog.length > 0 && (
                    <motion.button
                      type="button"
                      className="catat-belanja-secondary-btn is-toko-green"
                      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={getEnterTransition(prefersReduced, getStaggerDelay(0))}
                      whileTap={!prefersReduced ? { scale: 0.965 } : undefined}
                      onClick={() => {
                        onOpenChange(false);
                        onOpenAddProduct();
                      }}
                    >
                      <span className="catat-belanja-secondary-icon" aria-hidden="true">
                        <Plus size={17} strokeWidth={2.1} />
                      </span>
                      <span className="catat-belanja-secondary-label">Produk Baru</span>
                    </motion.button>
                  )}
                  <motion.button
                    type="button"
                    className="catat-belanja-secondary-btn"
                    initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={getEnterTransition(prefersReduced, getStaggerDelay(1))}
                    whileTap={!prefersReduced ? { scale: 0.965 } : undefined}
                    onClick={() => {
                      onOpenChange(false);
                      onOpenFullShoppingCart(
                        selectedProduct
                          ? {
                              productId: selectedProduct.id,
                              qty: Math.max(1, purchaseQty),
                              unit: purchaseUnit,
                              totalCost: numericAmount,
                              sourceMoney: purchaseSource,
                            }
                          : undefined
                      );
                    }}
                  >
                    <span className="catat-belanja-secondary-icon" aria-hidden="true">
                      <ShoppingBag size={17} strokeWidth={1.85} />
                    </span>
                    <span className="catat-belanja-secondary-label">Keranjang Banyak</span>
                  </motion.button>
                  {onOpenReceiptScanner && (
                    <motion.button
                      type="button"
                      className="catat-belanja-secondary-btn"
                      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={getEnterTransition(prefersReduced, getStaggerDelay(2))}
                      whileTap={!prefersReduced ? { scale: 0.965 } : undefined}
                      onClick={() => {
                        onOpenChange(false);
                        onOpenReceiptScanner();
                      }}
                    >
                      <span className="catat-belanja-secondary-icon" aria-hidden="true">
                        <Receipt size={17} strokeWidth={1.85} />
                      </span>
                      <span className="catat-belanja-secondary-label">Baca Nota / Struk</span>
                    </motion.button>
                  )}
                </div>
              </>
            )}

            {/* RUSAK: 4x2 Frequent Grid + Picker */}
            {mode === 'RUSAK' && (
              <>
                <div className="catat-section-head">
                  <span className="catat-section-kicker">Pilih barang rusak</span>
                  <button
                    type="button"
                    className="catat-inline-link"
                    onClick={() => {
                      onOpenChange(false);
                      onOpenAddProduct();
                    }}
                  >
                    <Plus size={14} />
                    <span>Produk Baru</span>
                  </button>
                </div>

                {frequentProducts.length > 0 ? (
                  <div className="catat-quick-grid">
                    {frequentProducts.map((prod, idx) => {
                      const isSel = selectedProduct?.id === prod.id;
                      const toneColors = ['var(--amber)', 'var(--red)', 'var(--green)', 'var(--blue)'];
                      const iconColor = toneColors[idx % toneColors.length];
                      const prodAvail = stockByProduct?.get(prod.id)?.availableUnits ?? 0;
                      const isZeroInDamage = hasKnownStockMap && prodAvail <= 0;
                      return (
                        <button
                          key={prod.id}
                          type="button"
                          className={`catat-quick-tile ${isSel ? 'active' : ''} ${isZeroInDamage ? 'is-muted' : ''}`}
                          aria-pressed={isSel}
                          onClick={() => {
                            setSelectedProductId(prod.id);
                            setDamageQty(1);
                          }}
                        >
                          <span
                            className="catat-quick-tile-icon"
                            style={{ color: isSel ? 'var(--brand-tint-text)' : iconColor }}
                          >
                            <ProductSemanticIcon name={prod.name} category={prod.category} size={20} />
                          </span>
                          <span className="catat-quick-tile-name">{prod.name}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="catat-empty-catalog-box">
                    <span>Belum ada barang di katalog.</span>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        onOpenChange(false);
                        onOpenAddProduct();
                      }}
                    >
                      + Tambah Produk Pertama
                    </button>
                  </div>
                )}

                {catalog.length > 0 && (
                  <SearchableCombobox
                    id="catat-dmg-prod"
                    value={selectedProduct?.id || ''}
                    onChange={(val) => {
                      setSelectedProductId(val);
                      setDamageQty(1);
                    }}
                    options={damageComboboxOptions}
                    sheetTitle="Pilih Barang Rusak"
                    sheetDescription="Cari dari seluruh katalog barang toko beserta sisa stoknya."
                    searchPlaceholder="Cari nama atau kategori barang..."
                    ariaLabel="Semua barang di katalog"
                    zIndex={12080}
                    renderTrigger={({ openPicker, isOpen }) => (
                      <button
                        id="catat-dmg-prod"
                        type="button"
                        className="catat-all-categories-pill"
                        aria-haspopup="dialog"
                        aria-expanded={isOpen}
                        onClick={openPicker}
                      >
                        <span className="catat-all-cat-left">
                          <span className="catat-all-cat-icon">
                            <CategorySemanticIcon category="Semua" size={17} />
                          </span>
                          <span className="catat-all-cat-label-stack">
                            <span>Cari dari semua barang di katalog</span>
                            {selectedNotInFrequent && selectedProduct && (
                              <small className="catat-selected-outside-note">
                                Dipilih: {selectedProduct.name}
                              </small>
                            )}
                          </span>
                        </span>
                        <span className="catat-all-cat-right">
                          <span className="catat-count-badge tabular-nums">{catalog.length}</span>
                          <ChevronRight size={16} />
                        </span>
                      </button>
                    )}
                  />
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <span className="catat-section-kicker">Alasan kerusakan</span>
                  <div className="catat-damage-reason-grid">
                    {DAMAGE_REASONS.map(({ key, label, caption, Icon }) => {
                      const isSel = damageReason === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          className={`catat-damage-reason-card ${isSel ? 'active' : ''}`}
                          aria-pressed={isSel}
                          onClick={() => setDamageReason(key)}
                        >
                          <Icon size={17} strokeWidth={2} aria-hidden="true" />
                          <span className="catat-damage-reason-label">{label}</span>
                          <span className="catat-damage-reason-caption">{caption}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {/* BIAYA OPERASIONAL & DISKON: Jenis + Preset Cepat, Hari Opsional & Sumber Uang */}
            {mode === 'BIAYA' && (
              <>
                <div className="catat-chip-pair" style={{ width: '100%' }}>
                  <button
                    type="button"
                    className={`catat-pill-chip flex-1 ${expenseCategory === 'OPERASIONAL' ? 'active' : ''}`}
                    aria-pressed={expenseCategory === 'OPERASIONAL'}
                    onClick={() => {
                      setExpenseCategory('OPERASIONAL');
                      setExpenseDiscountDay(null);
                      if (DISCOUNT_PRESETS.some((p) => p.toLowerCase() === expenseTitle.trim().toLowerCase())) {
                        setExpenseTitle('');
                      }
                    }}
                  >
                    Biaya Rutin
                  </button>
                  <button
                    type="button"
                    className={`catat-pill-chip flex-1 ${expenseCategory === 'DISKON' ? 'active' : ''}`}
                    aria-pressed={expenseCategory === 'DISKON'}
                    onClick={() => {
                      setExpenseCategory('DISKON');
                      if (
                        !expenseTitle.trim() ||
                        EXPENSE_PRESETS.some((p) => p.toLowerCase() === expenseTitle.trim().toLowerCase())
                      ) {
                        setExpenseTitle('Diskon Pelanggan');
                      }
                    }}
                  >
                    Diskon
                  </button>
                </div>

                {expenseCategory === 'DISKON' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <span className="catat-section-kicker">Hari Diskon (Opsional · Berlaku Kapan Saja)</span>
                    <div className="template-chip-row" style={{ marginBottom: 0 }}>
                      <button
                        type="button"
                        className={`template-chip-btn ${expenseDiscountDay === null ? 'active' : ''}`}
                        aria-pressed={expenseDiscountDay === null}
                        onClick={() => setExpenseDiscountDay(null)}
                      >
                        Semua Hari
                      </button>
                      {DISCOUNT_WEEKDAYS.map((day) => (
                        <button
                          key={day}
                          type="button"
                          className={`template-chip-btn ${expenseDiscountDay === day ? 'active' : ''}`}
                          aria-pressed={expenseDiscountDay === day}
                          onClick={() => setExpenseDiscountDay(day)}
                        >
                          {day}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="catat-text-field-card">
                  <label htmlFor="catat-expense-name" className="catat-text-field-label">
                    {expenseCategory === 'DISKON' ? 'Keterangan Diskon' : 'Keterangan Biaya Operasional'}
                  </label>
                  <input
                    id="catat-expense-name"
                    type="text"
                    data-vaul-no-drag="true"
                    className="catat-text-input"
                    placeholder={
                      expenseCategory === 'DISKON'
                        ? 'Tulis diskon, misal: Diskon pelanggan, Promo harian...'
                        : 'Tulis biaya, misal: Parkir kurir, Plastik, Gas...'
                    }
                    value={expenseTitle}
                    onChange={(e) => setExpenseTitle(e.target.value)}
                  />
                </div>

                <div className="catat-section-head">
                  <span className="catat-section-kicker">
                    {expenseCategory === 'DISKON' ? 'Pilihan cepat diskon' : 'Pilihan cepat biaya'}
                  </span>
                </div>
                <div className="catat-quick-grid">
                  {(expenseCategory === 'DISKON' ? DISCOUNT_PRESETS : EXPENSE_PRESETS).map((preset, idx) => {
                    const isSel = expenseTitle.trim().toLowerCase() === preset.toLowerCase();
                    const toneColors = ['var(--green)', 'var(--amber)', 'var(--red)', 'var(--blue)'];
                    const iconColor = toneColors[idx % toneColors.length];
                    return (
                      <button
                        key={preset}
                        type="button"
                        className={`catat-quick-tile ${isSel ? 'active' : ''}`}
                        aria-pressed={isSel}
                        onClick={() => {
                          setExpenseTitle(preset);
                        }}
                      >
                        <span
                          className="catat-quick-tile-icon"
                          style={{ color: isSel ? 'var(--brand-tint-text)' : iconColor }}
                        >
                          <ExpenseSemanticIcon description={preset} size={18} />
                        </span>
                        <span className="catat-quick-tile-name">{preset}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="catat-chip-pair" style={{ width: '100%' }}>
                  <button
                    type="button"
                    className={`catat-pill-chip flex-1 ${expenseSource === 'LACI' ? 'active' : ''}`}
                    aria-pressed={expenseSource === 'LACI'}
                    onClick={() => setExpenseSource('LACI')}
                  >
                    Laci Kasir (Potong Setoran)
                  </button>
                  <button
                    type="button"
                    className={`catat-pill-chip flex-1 ${expenseSource === 'PRIBADI' ? 'active' : ''}`}
                    aria-pressed={expenseSource === 'PRIBADI'}
                    onClick={() => setExpenseSource('PRIBADI')}
                  >
                    Uang Pribadi
                  </button>
                </div>
              </>
            )}

            {/* PEMASUKAN LAIN: Tulis Bebas + Preset Cepat & Jumlah Kali */}
            {mode === 'PEMASUKAN' && (
              <>
                <div className="catat-text-field-card">
                  <label htmlFor="catat-income-name" className="catat-text-field-label">
                    Sumber Pemasukan Lain
                  </label>
                  <input
                    id="catat-income-name"
                    type="text"
                    data-vaul-no-drag="true"
                    className="catat-text-input"
                    placeholder="Tulis pemasukan, misal: Jasa seduh, Kardus bekas..."
                    value={incomeTitle}
                    onChange={(e) => setIncomeTitle(e.target.value)}
                  />
                </div>

                <div className="catat-section-head">
                  <span className="catat-section-kicker">Pilihan cepat pemasukan</span>
                </div>
                <div className="catat-quick-grid">
                  {INCOME_PRESETS.map((preset, idx) => {
                    const isSel = incomeTitle.trim().toLowerCase() === preset.toLowerCase();
                    const toneColors = ['var(--green)', 'var(--cta-accent)', 'var(--amber)', 'var(--blue)'];
                    const iconColor = toneColors[idx % toneColors.length];
                    return (
                      <button
                        key={preset}
                        type="button"
                        className={`catat-quick-tile ${isSel ? 'active' : ''}`}
                        aria-pressed={isSel}
                        onClick={() => setIncomeTitle(preset)}
                      >
                        <span
                          className="catat-quick-tile-icon"
                          style={{ color: isSel ? 'var(--brand-tint-text)' : iconColor }}
                        >
                          <IncomeSemanticIcon name={preset} size={18} />
                        </span>
                        <span className="catat-quick-tile-name">{preset}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="catat-detail-strip">
                  <div className="catat-detail-row">
                    <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--ink)' }}>
                      Jumlah kali
                    </span>
                    <div className="catat-stepper-inline">
                      <button
                        type="button"
                        className="catat-mini-step"
                        aria-label="Kurangi jumlah kali"
                        onClick={() => setIncomeQty((q) => Math.max(1, q - 1))}
                      >
                        −
                      </button>
                      <div className="catat-damage-qty-input-wrap">
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          aria-label="Jumlah kali pemasukan"
                          className="catat-stepper-input is-income tabular-nums"
                          value={incomeQty <= 0 ? '' : incomeQty}
                          onChange={(e) => {
                            const clean = e.target.value.replace(/\D/g, '');
                            setIncomeQty(clean === '' ? 0 : Math.min(9999, Number(clean)));
                          }}
                          onBlur={() => {
                            if (incomeQty < 1) setIncomeQty(1);
                          }}
                        />
                        <span className="catat-damage-qty-unit" aria-hidden="true">×</span>
                      </div>
                      <button
                        type="button"
                        className="catat-mini-step"
                        aria-label="Tambah jumlah kali"
                        onClick={() => setIncomeQty((q) => q + 1)}
                      >
                        +
                      </button>
                    </div>
                  </div>
                  {numericAmount > 0 && (
                    <div className="catat-pack-preview-pill">
                      <span className="tabular-nums">
                        {incomeQty} × Rp {fmtId(numericAmount)}
                      </span>
                      <strong className="tabular-nums" style={{ color: 'var(--green)' }}>
                        +<OdometerCounter prefix="Rp " value={totalOtherIncomePreview} /> masuk kas &amp; setoran
                      </strong>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* PRIVE: Penjelasan ringkas dampak kas & setoran */}
            {mode === 'PRIVE' && (
              <div className="catat-mode-context-note">
                <Coins size={15} strokeWidth={2} aria-hidden="true" />
                <span>
                  Pengambilan uang pribadi pemilik — dicatat di Riwayat &amp; Laporan tanpa mengubah target setoran mitra.
                </span>
              </div>
            )}

          </motion.div>
        </AnimatePresence>

        {/* Full-Width Stacked Tanggal & Catatan (.catat-meta-pair 1-col up to 520px drawer) */}
        <div className="catat-meta-pair">
          <div className="catat-meta-field">
            <label htmlFor="catat-sheet-date">Tanggal</label>
            <div className="catat-date-row">
              <div className="catat-date-input-wrap">
                <Calendar size={15} className="catat-date-icon" aria-hidden="true" />
                <input
                  id="catat-sheet-date"
                  type="date"
                  data-vaul-no-drag="true"
                  max={toLocalDateKey()}
                  value={dateKey}
                  onChange={(e) => setDateKey(e.target.value)}
                />
              </div>
              <div className="quick-date-chip-bar" role="group" aria-label="Pilih cepat tanggal">
                <button
                  type="button"
                  className={`quick-nominal-chip ${dateKey === toLocalDateKey() ? 'active' : ''}`}
                  aria-pressed={dateKey === toLocalDateKey()}
                  onClick={() => setDateKey(toLocalDateKey())}
                >
                  Hari ini
                </button>
                <button
                  type="button"
                  className={`quick-nominal-chip ${dateKey === getYesterdayLocalKey() ? 'active' : ''}`}
                  aria-pressed={dateKey === getYesterdayLocalKey()}
                  onClick={() => setDateKey(getYesterdayLocalKey())}
                >
                  Kemarin
                </button>
              </div>
            </div>
          </div>
          <div className="catat-meta-field">
            <label htmlFor="catat-sheet-notes">Catatan</label>
            <input
              id="catat-sheet-notes"
              type="text"
              data-vaul-no-drag="true"
              placeholder="opsional"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        {/* Clickable Note Templates per active mode */}
        <div className="template-chip-row" style={{ marginBottom: 0 }}>
          {(mode === 'BELANJA'
            ? ['Nota supplier', 'Belanja rutin', 'Bayar tunai']
            : mode === 'BIAYA'
            ? expenseCategory === 'DISKON'
              ? ['Potongan pelanggan', 'Promo harian', 'Potongan nota']
              : ['Keperluan toko', 'Bayar tunai', 'Pembelian mendadak']
            : mode === 'PEMASUKAN'
            ? ['Bayar tunai', 'Transfer masuk', 'Penjualan tambahan']
            : mode === 'RUSAK'
            ? ['Kemasan sobek', 'Kedaluwarsa', 'Cacat fisik']
            : ['Keperluan pribadi', 'Tarik keuntungan', 'Operasional keluarga']
          ).map((tpl) => (
            <button
              key={tpl}
              type="button"
              className={`template-chip-btn ${notes === tpl ? 'active' : ''}`}
              aria-pressed={notes === tpl}
              onClick={() => setNotes(notes === tpl ? '' : tpl)}
            >
              {tpl}
            </button>
          ))}
        </div>

        {!closedDateCheck.ok && (
          <div
            role="alert"
            className="inline-notice-banner danger"
            style={{ flexDirection: 'row', alignItems: 'flex-start', gap: '8px' }}
          >
            <AlertCircle size={15} strokeWidth={1.75} style={{ flexShrink: 0, marginTop: '1px' }} aria-hidden="true" />
            <span>{closedDateCheck.message}</span>
          </div>
        )}
      </div>
    </ResponsiveSheet>
  );
}

