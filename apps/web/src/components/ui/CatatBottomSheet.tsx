import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Check, ChevronDown, ChevronRight, Plus, X } from 'lucide-react';
import { SolarBagCheckBoldDuotone, SolarBillListBoldDuotone, SolarBoxMinimalisticBoldDuotone, SolarBugBoldDuotone, SolarCalendarLinear, SolarClockCircleBoldDuotone, SolarDangerCircleLinear, SolarDangerTriangleBoldDuotone, SolarDangerTriangleLinear, SolarMagniferZoomOutBoldDuotone, SolarRestartLinear, SolarWadOfMoneyBoldDuotone, SolarWalletMoneyBoldDuotone } from '../icons/SolarFocusIcons';
import type { CatalogProduct } from '@/engine/v1/engineBridge';
import type { ClosedPeriodRecord } from '@/storage/types';
import { assertTransactionDateAllowed } from '@/domain/period-close';
import { calculatePurchasePreview } from '@/engine/v1/purchase-preview';
import { extractPackUnitLabel } from '@/utils/catalogUnits';
import { toLocalDateKey } from '@/utils/localDate';
import {
  getEnterTransition,
  getSharedLayoutTransition,
  SAKALA_DURATIONS,
  SAKALA_EASE_OUT,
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
  initialExpenseCategory?: 'OPERASIONAL' | 'DISKON' | null;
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
  onOpenAddProduct: (prefillName?: string) => void;
  onOpenReceiptScanner?: () => void;
  reversibleZeroCheckProductIds?: ReadonlySet<string>;
  onOpenFixZeroStockWithDamage?: (productId: string) => void;
  onToast?: (message: string) => void;
}

const EXPENSE_PRESETS = [
  'Kantong Plastik',
  'Gas Elpiji',
  'Es Batu',
  'Sabun Cuci',
] as const;

const DISCOUNT_PRESETS = [
  'Diskon',
  'Diskon Gas',
  'Diskon Token',
  'Berkah Jumat',
] as const;

const DISCOUNT_WEEKDAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'] as const;
type DiscountWeekday = (typeof DISCOUNT_WEEKDAYS)[number];

const INCOME_PRESETS = [
  'Jasa seduh mie',
  'Titip jual',
  'Komisi',
  'Kardus bekas',
] as const;

const DAMAGE_REASONS = [
  { key: 'Kedaluwarsa', label: 'Kedaluwarsa', caption: 'Lewat tanggal', Icon: SolarClockCircleBoldDuotone },
  { key: 'Kemasan Pecah', label: 'Pecah / Sobek', caption: 'Jebol fisik', Icon: SolarBoxMinimalisticBoldDuotone },
  { key: 'Hama / Jamur', label: 'Hama / Jamur', caption: 'Gigitan / lembap', Icon: SolarBugBoldDuotone },
  { key: 'Hilang', label: 'Hilang / Susut', caption: 'Selisih rak', Icon: SolarMagniferZoomOutBoldDuotone },
] as const;

const DISCOUNT_NOMINAL_PRESETS = [1_000, 2_000, 5_000, 10_000];
const INCOME_NOMINAL_PRESETS = [2_000, 5_000];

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
  initialExpenseCategory = null,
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
  reversibleZeroCheckProductIds,
  onOpenFixZeroStockWithDamage,
  onToast,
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

  const [dayDropdownOpen, setDayDropdownOpen] = useState(false);
  const [isSubmittingLocal, setIsSubmittingLocal] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const wasOpenRef = useRef(false);
  const submitGuardRef = useRef(false);
  const selectedProductIdRef = useRef(selectedProductId);
  selectedProductIdRef.current = selectedProductId;
  const dayDropdownRef = useRef<HTMLDivElement>(null);
  const tabButtonRefs = useRef<Partial<Record<CatatSheetMode, HTMLButtonElement | null>>>({});

  // Persist form draft with lightweight debounce so typing digits never blocks animation frames
  useEffect(() => {
    const snapshot: PersistedCatatDraft = {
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
    };
    const timer = window.setTimeout(() => {
      writeSessionCatatDraft(snapshot);
    }, 120);
    return () => {
      window.clearTimeout(timer);
      writeSessionCatatDraft(snapshot);
    };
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
    if (!open) {
      setDayDropdownOpen(false);
      submitGuardRef.current = false;
      setIsSubmittingLocal(false);
      setSubmitAttempted(false);
      return;
    }
    if (!justOpened) return;

    setMode(initialMode);
    setSubmitAttempted(false);
    if (initialMode === 'BIAYA' && initialExpenseCategory) {
      setExpenseCategory(initialExpenseCategory);
      if (initialExpenseCategory === 'DISKON' && !expenseTitle.trim()) {
        setExpenseTitle('Diskon');
      }
    }
    setBelanjaPickerOpen(false);
    setDayDropdownOpen(false);

    // Ensure a persisted session draft date from an earlier closed period never blocks active-period entry
    if (closedPeriods && closedPeriods.length > 0) {
      const todayKey = toLocalDateKey();
      const draftIso = `${dateKey}T12:00:00`;
      const parsedDraft = new Date(draftIso);
      if (!Number.isNaN(parsedDraft.getTime())) {
        const draftGuard = assertTransactionDateAllowed(closedPeriods, parsedDraft.toISOString(), 'Transaksi');
        if (!draftGuard.ok) {
          setDateKey(todayKey);
        }
      }
    }

    if (catalog.length > 0) {
      const curSelected = selectedProductIdRef.current;
      if (initialProductId && catalog.some((c) => c.id === initialProductId)) {
        setSelectedProductId(initialProductId);
      } else if (!curSelected || !catalog.some((c) => c.id === curSelected)) {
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
  }, [open, initialMode, initialExpenseCategory, initialProductId, catalog, stockByProduct]);

  useEffect(() => {
    if (!open) return;
    tabButtonRefs.current[mode]?.scrollIntoView?.({
      block: 'nearest',
      inline: 'nearest',
      behavior: prefersReduced ? 'auto' : 'smooth',
    });
  }, [open, mode, prefersReduced]);

  useEffect(() => {
    if (!dayDropdownOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (dayDropdownRef.current && !dayDropdownRef.current.contains(e.target as Node)) {
        setDayDropdownOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setDayDropdownOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [dayDropdownOpen]);

  useEffect(() => {
    if (catalog.length > 0 && (!selectedProductId || !catalog.some((c) => c.id === selectedProductId))) {
      setSelectedProductId(catalog[0].id);
    }
  }, [catalog, selectedProductId]);

  const frequentProducts = useMemo(() => {
    if (mode === 'RUSAK') {
      const sorted = [...catalog].sort((a, b) => {
        if (stockByProduct) {
          const aHas = (stockByProduct.get(a.id)?.availableUnits ?? 0) > 0 ? 1 : 0;
          const bHas = (stockByProduct.get(b.id)?.availableUnits ?? 0) > 0 ? 1 : 0;
          if (bHas !== aHas) return bHas - aHas;
        }
        return (productFrequency?.[b.id] ?? 0) - (productFrequency?.[a.id] ?? 0);
      });
      return sorted.slice(0, 4);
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

  const focusMissingField = (targetId?: string) => {
    if (!targetId || typeof document === 'undefined') return;
    const el = document.getElementById(targetId) as HTMLElement | null;
    if (!el) return;
    el.focus();
    el.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' });
  };

  const incompleteInfo = useMemo<{
    ctaLabel: string;
    toastMessage: string;
    focusId?: string;
  } | null>(() => {
    if (!canMutate || isSyncing || !closedDateCheck.ok) return null;
    if (mode === 'BELANJA') {
      if (!selectedProduct) {
        return {
          ctaLabel: 'Belum lengkap · Pilih barang',
          toastMessage: 'Belum lengkap: pilih barang belanja terlebih dahulu.',
        };
      }
      if (purchaseQty < 1) {
        return {
          ctaLabel: 'Belum lengkap · Isi jumlah',
          toastMessage: 'Belum lengkap: isi jumlah barang minimal 1.',
        };
      }
      if (numericAmount <= 0) {
        return {
          ctaLabel: 'Belum lengkap · Isi total nota',
          toastMessage: 'Belum lengkap: isi total nota belanja terlebih dahulu.',
          focusId: 'catat-nominal-input',
        };
      }
      return null;
    }
    if (mode === 'BIAYA') {
      const missingName = !expenseTitle.trim();
      const missingNominal = numericAmount <= 0;
      if (missingName && missingNominal) {
        return {
          ctaLabel: 'Belum lengkap · Ada yang belum terisi',
          toastMessage:
            expenseCategory === 'DISKON'
              ? 'Belum lengkap: isi keterangan dan nominal diskon.'
              : 'Belum lengkap: isi nama biaya dan nominal pengeluaran.',
          focusId: 'catat-expense-name',
        };
      }
      if (missingName) {
        return {
          ctaLabel: expenseCategory === 'DISKON' ? 'Belum lengkap · Isi nama diskon' : 'Belum lengkap · Isi nama biaya',
          toastMessage:
            expenseCategory === 'DISKON'
              ? 'Belum lengkap: keterangan diskon wajib diisi.'
              : 'Belum lengkap: nama pengeluaran wajib diisi.',
          focusId: 'catat-expense-name',
        };
      }
      if (missingNominal) {
        return {
          ctaLabel: 'Belum lengkap · Isi nominal',
          toastMessage: 'Belum lengkap: nominal pengeluaran harus lebih dari Rp 0.',
          focusId: 'catat-nominal-input',
        };
      }
      return null;
    }
    if (mode === 'PEMASUKAN') {
      const missingName = !incomeTitle.trim();
      const missingNominal = numericAmount <= 0;
      if (missingName && missingNominal) {
        return {
          ctaLabel: 'Belum lengkap · Ada yang belum terisi',
          toastMessage: 'Belum lengkap: isi nama pemasukan dan nominalnya.',
          focusId: 'catat-income-name',
        };
      }
      if (missingName) {
        return {
          ctaLabel: 'Belum lengkap · Isi nama pemasukan',
          toastMessage: 'Belum lengkap: nama pemasukan wajib diisi.',
          focusId: 'catat-income-name',
        };
      }
      if (incomeQty < 1 || missingNominal) {
        return {
          ctaLabel: 'Belum lengkap · Isi nominal',
          toastMessage: 'Belum lengkap: isi nominal pemasukan lebih dari Rp 0.',
          focusId: 'catat-nominal-input',
        };
      }
      return null;
    }
    if (mode === 'RUSAK') {
      if (!selectedProduct) {
        return {
          ctaLabel: 'Belum lengkap · Pilih barang',
          toastMessage: 'Belum lengkap: pilih barang rusak terlebih dahulu.',
        };
      }
      if (hasKnownStockMap && damageAvail <= 0) {
        return {
          ctaLabel: 'Belum lengkap · Stok barang kosong',
          toastMessage: 'Stok barang ini 0 pcs. Pilih barang lain yang masih memiliki stok.',
        };
      }
      if (effectiveDamageQty < 1) {
        return {
          ctaLabel: 'Belum lengkap · Isi jumlah rusak',
          toastMessage: 'Belum lengkap: isi jumlah barang rusak minimal 1 pcs.',
        };
      }
      return null;
    }
    if (numericAmount <= 0) {
      return {
        ctaLabel: 'Belum lengkap · Isi nominal',
        toastMessage: 'Belum lengkap: isi nominal pengambilan pemilik (> Rp 0).',
        focusId: 'catat-nominal-input',
      };
    }
    return null;
  }, [
    canMutate,
    isSyncing,
    closedDateCheck,
    mode,
    selectedProduct,
    purchaseQty,
    numericAmount,
    expenseTitle,
    expenseCategory,
    incomeTitle,
    incomeQty,
    hasKnownStockMap,
    damageAvail,
    effectiveDamageQty,
  ]);

  const handleSubmit = async () => {
    if (!canMutate || isSyncing || submitGuardRef.current) return;
    if (!canSubmit || incompleteInfo) {
      setSubmitAttempted(true);
      onToast?.(incompleteInfo?.toastMessage ?? 'Belum lengkap: lengkapi bagian wajib sebelum menyimpan.');
      focusMissingField(incompleteInfo?.focusId);
      return;
    }
    submitGuardRef.current = true;
    setIsSubmittingLocal(true);
    try {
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
        setSubmitAttempted(false);
        resetModeDraft(mode);
        onOpenChange(false);
      }
    } finally {
      submitGuardRef.current = false;
      setIsSubmittingLocal(false);
    }
  };

  const tabs: Array<{ id: CatatSheetMode; label: string; Icon: typeof SolarBagCheckBoldDuotone }> = [
    { id: 'BELANJA', label: 'Belanja', Icon: SolarBagCheckBoldDuotone },
    { id: 'BIAYA', label: 'Biaya', Icon: SolarBillListBoldDuotone },
    { id: 'PEMASUKAN', label: 'Masuk', Icon: SolarWadOfMoneyBoldDuotone },
    { id: 'RUSAK', label: 'Rusak', Icon: SolarDangerTriangleBoldDuotone },
    { id: 'PRIVE', label: 'Prive', Icon: SolarWalletMoneyBoldDuotone },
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
    setSubmitAttempted(false);
    setMode(nextMode);
    tabButtonRefs.current[nextMode]?.focus();
  };

  const totalOtherIncomePreview = numericAmount * Math.max(1, incomeQty);

  const sheetTitle = mode === 'RUSAK' ? 'Catat Barang Rusak' : 'Catat Transaksi';
  const defaultDescription =
    mode === 'RUSAK'
      ? 'Pengurangan stok rusak dari rak toko.'
      : 'Belanja, biaya, masuk, rusak, atau prive.';
  const sheetDescription = hasActiveModeDraft ? 'Draft tersimpan selama sesi' : defaultDescription;

  const headerResetAction = hasActiveModeDraft ? (
    <button
      type="button"
      className="catat-header-reset-btn"
      onClick={() => {
        setSubmitAttempted(false);
        resetModeDraft(mode);
      }}
      aria-label="Reset form pencatatan"
    >
      <SolarRestartLinear size={14} strokeWidth={2.2} />
      <span>Reset</span>
    </button>
  ) : null;

  const isBusy = isSyncing || isSubmittingLocal;
  const isIncompleteActive = Boolean(incompleteInfo) && !isBusy && canMutate && closedDateCheck.ok;

  const stickyFooter = (
    <div className="catat-sticky-footer">
      {mode === 'RUSAK' && (
        <p className="catat-footer-micro-note">
          Mengurangi stok fisik &amp; dicatat sebagai rugi modal di Laporan (tidak memotong tagihan setoran kasir).
        </p>
      )}
      <motion.button
        type="button"
        className={`catat-submit-cta ${isIncompleteActive ? 'is-incomplete' : ''}`}
        aria-busy={isBusy}
        aria-disabled={!canMutate || isBusy || !closedDateCheck.ok ? 'true' : undefined}
        data-incomplete={isIncompleteActive ? 'true' : undefined}
        disabled={!canMutate || isBusy || !closedDateCheck.ok}
        onClick={handleSubmit}
        whileTap={!prefersReduced && canSubmit && !isBusy ? { scale: 0.985 } : undefined}
        transition={{ duration: SAKALA_DURATIONS.tap, ease: 'easeOut' }}
      >
        {isIncompleteActive ? null : (
          <InteractiveSaveIcon size={17} active={isBusy} />
        )}
        <span>
          {isBusy
            ? 'Menyimpan...'
            : isIncompleteActive && incompleteInfo
            ? incompleteInfo.ctaLabel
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
      headerActions={headerResetAction}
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
                  onClick={() => {
                    setSubmitAttempted(false);
                    setMode(id);
                  }}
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
                    <span
                      data-motion={active ? 'press' : undefined}
                      style={{ display: 'inline-flex', alignItems: 'center' }}
                    >
                      <Icon size={15} strokeWidth={active ? 2.25 : 1.85} aria-hidden="true" />
                    </span>
                    <span>{label}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>

        <motion.div
          key={mode}
          id={`catat-panel-${mode}`}
          role="tabpanel"
          aria-labelledby={`catat-tab-${mode}`}
          className="catat-mode-panel"
          initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: prefersReduced ? SAKALA_DURATIONS.fade : 0.15, ease: SAKALA_EASE_OUT }}
        >
          {/* BIAYA: Biaya Rutin / Diskon switcher ALWAYS at the very top */}
          {mode === 'BIAYA' && (
            <div className="catat-chip-pair catat-biaya-top-switch" style={{ width: '100%' }}>
              <button
                type="button"
                className={`catat-pill-chip flex-1 ${expenseCategory === 'OPERASIONAL' ? 'active' : ''}`}
                aria-pressed={expenseCategory === 'OPERASIONAL'}
                onClick={() => {
                  setExpenseCategory('OPERASIONAL');
                  setExpenseDiscountDay(null);
                  setDayDropdownOpen(false);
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
                    setExpenseTitle('Diskon');
                  }
                }}
              >
                Diskon
              </button>
            </div>
          )}

          {/* Giant Nominal Input Card (Biaya, Pemasukan, Prive — BELANJA places Nominal after Produk + Qty) */}
          {mode !== 'RUSAK' && mode !== 'BELANJA' && (
            <>
              <div className="catat-nominal-card">
                <div className="catat-nominal-input-row">
                  <span className="catat-nominal-rp">Rp</span>
                  <input
                    id="catat-nominal-input"
                    type="text"
                    inputMode="numeric"
                    data-vaul-no-drag="true"
                    aria-label={mode === 'PEMASUKAN' ? 'Nominal per kali pemasukan' : 'Nominal transaksi'}
                    aria-invalid={submitAttempted && numericAmount <= 0 ? 'true' : undefined}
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
              {((mode === 'BIAYA' && expenseCategory === 'DISKON') || mode === 'PEMASUKAN') && (
                <div className="quick-nominal-row" role="group" aria-label="Pilih cepat nominal">
                  {(mode === 'PEMASUKAN' ? INCOME_NOMINAL_PRESETS : DISCOUNT_NOMINAL_PRESETS).map((amt) => (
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
              )}
            </>
          )}

          {/* Barang Rusak Causal Specimen & Stepper Bento Card (tanpa tombol +1/+5/+10) */}
          {mode === 'RUSAK' && selectedProduct && (
            <div className="catat-damage-hero-card">
              <div className="catat-damage-specimen-head">
                <div className="catat-damage-specimen-left">
                  <div className="product-medallion" style={{ width: '40px', height: '40px', borderRadius: '14px' }}>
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
                  <div className="catat-damage-transition-col">
                    <span className="catat-damage-transition-kicker">Tercatat</span>
                    <strong className="tabular-nums catat-damage-transition-val">
                      {damageAvail} pcs
                    </strong>
                  </div>
                  <div className={`catat-damage-transition-delta tabular-nums ${damageAvail > 0 ? 'is-active' : ''}`}>
                    <span>-{effectiveDamageQty} rusak</span>
                    <ArrowRight size={12} aria-hidden="true" />
                  </div>
                  <div className="catat-damage-transition-col is-right">
                    <span className="catat-damage-transition-kicker">Sisa Baru</span>
                    <strong
                      className={`tabular-nums catat-damage-transition-val ${nextAvailAfterDamage === 0 ? 'is-zero' : ''}`}
                    >
                      {nextAvailAfterDamage} pcs
                    </strong>
                  </div>
                </div>
              )}

              {hasKnownStockMap && damageAvail <= 0 && (
                <div role="alert" className="catat-damage-empty-alert" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <span>
                    {selectedProduct && reversibleZeroCheckProductIds?.has(selectedProduct.id)
                      ? `Stok ${selectedProduct.name} 0 pcs karena sudah dicek Habis. Kalau sebagian rusak/dimakan hama, koreksi di sini:`
                      : hasAnyAvailableStock
                      ? 'Stok barang ini 0 pcs. Pilih barang lain yang masih memiliki stok.'
                      : 'Belum ada stok tersedia di toko. Catat belanja atau stok awal terlebih dahulu.'}
                  </span>
                  {selectedProduct &&
                    reversibleZeroCheckProductIds?.has(selectedProduct.id) &&
                    onOpenFixZeroStockWithDamage && (
                      <button
                        type="button"
                        className="btn btn-paper"
                        style={{ minHeight: '44px', fontSize: '12.5px', fontWeight: 700, alignSelf: 'flex-start' }}
                        onClick={() => {
                          const targetId = selectedProduct.id;
                          onOpenChange(false);
                          onOpenFixZeroStockWithDamage(targetId);
                        }}
                      >
                        Koreksi Habis → Ada Rusak
                      </button>
                    )}
                </div>
              )}

              <div className="catat-damage-qty-row">
                <span className="catat-damage-qty-label">Jumlah rusak</span>
                <div className="catat-stepper-inline" data-vaul-no-drag="true">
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
              </div>
            </div>
          )}

          {/* BELANJA: Aksi Cepat Belanja (Top) -> Barang -> Qty/Kemasan -> Total Nota -> Sumber Uang */}
          {mode === 'BELANJA' && (
            <>
              <div className="catat-belanja-secondary-row" role="group" aria-label="Aksi cepat belanja">
                {catalog.length > 0 && (
                  <motion.button
                    type="button"
                    className="catat-belanja-secondary-btn is-toko-green"
                    aria-label="Tambah produk baru"
                    whileTap={!prefersReduced ? { scale: 0.965 } : undefined}
                    transition={{ duration: 0.12, ease: 'easeOut' }}
                    onClick={() => {
                      onOpenChange(false);
                      onOpenAddProduct();
                    }}
                  >
                    <span className="catat-belanja-secondary-icon" aria-hidden="true">
                      <Plus size={15} strokeWidth={2.2} />
                    </span>
                    <span className="catat-belanja-secondary-label">Produk</span>
                  </motion.button>
                )}
                <motion.button
                  type="button"
                  className="catat-belanja-secondary-btn"
                  aria-label="Buka keranjang belanja banyak barang"
                  whileTap={!prefersReduced ? { scale: 0.965 } : undefined}
                  transition={{ duration: 0.12, ease: 'easeOut' }}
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
                    <SolarBagCheckBoldDuotone size={16} />
                  </span>
                  <span className="catat-belanja-secondary-label">Keranjang</span>
                </motion.button>
                {onOpenReceiptScanner && (
                  <motion.button
                    type="button"
                    className="catat-belanja-secondary-btn"
                    aria-label="Baca nota atau struk belanja"
                    whileTap={!prefersReduced ? { scale: 0.965 } : undefined}
                    transition={{ duration: 0.12, ease: 'easeOut' }}
                    onClick={() => {
                      onOpenChange(false);
                      onOpenReceiptScanner();
                    }}
                  >
                    <span className="catat-belanja-secondary-icon" aria-hidden="true">
                      <SolarBillListBoldDuotone size={16} />
                    </span>
                    <span className="catat-belanja-secondary-label">Baca Nota</span>
                  </motion.button>
                )}
              </div>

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
                            <ProductSemanticIcon name={prod.name} category={prod.category} size={23} />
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
                    onCreateFromQuery={(q) => {
                      onOpenChange(false);
                      onOpenAddProduct(q);
                    }}
                    createFromQueryLabel={(q) => `Pakai / Buat "${q}" di Periode Aktif`}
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
                    <div className="catat-stepper-inline" data-vaul-no-drag="true">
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

                    <div className="catat-chip-pair" role="group" aria-label="Satuan beli">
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
                        <SolarDangerTriangleLinear size={14} strokeWidth={2} />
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
                    id="catat-nominal-input"
                    type="text"
                    inputMode="numeric"
                    data-vaul-no-drag="true"
                    aria-label="Nominal transaksi"
                    aria-invalid={submitAttempted && numericAmount <= 0 ? 'true' : undefined}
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
            </>
          )}

          {/* RUSAK: Frequent 4-Item Grid + Catalog Search + Reason Cards */}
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
                          <ProductSemanticIcon name={prod.name} category={prod.category} size={23} />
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
                        <Icon size={19} />
                        <span className="catat-damage-reason-label">{label}</span>
                        <span className="catat-damage-reason-caption">{caption}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* BIAYA OPERASIONAL & DISKON: Hari Diskon Dropdown (Diskon) -> Pilihan Cepat -> Keterangan -> Sumber Uang */}
          {mode === 'BIAYA' && (
            <>
              {expenseCategory === 'DISKON' && (
                <div className="catat-day-dropdown" ref={dayDropdownRef}>
                  <span className="catat-section-kicker">Hari Diskon (Opsional · Berlaku Kapan Saja)</span>
                  <button
                    type="button"
                    className={`catat-day-trigger ${dayDropdownOpen ? 'open' : ''}`}
                    aria-haspopup="listbox"
                    aria-expanded={dayDropdownOpen}
                    aria-label="Hari Diskon"
                    onClick={() => setDayDropdownOpen((prev) => !prev)}
                  >
                    <span className="catat-day-trigger-left">
                      <span className="catat-day-trigger-icon" aria-hidden="true">
                        <SolarCalendarLinear size={16} strokeWidth={2} />
                      </span>
                      <span className="catat-day-trigger-value">
                        {expenseDiscountDay ?? 'Semua Hari'}
                      </span>
                    </span>
                    <span className="catat-day-trigger-right">
                      <span className="catat-day-status-text">
                        {expenseDiscountDay ? `Tiap ${expenseDiscountDay}` : 'Setiap hari'}
                      </span>
                      <ChevronDown
                        size={17}
                        strokeWidth={2.2}
                        className={`catat-day-chevron ${dayDropdownOpen ? 'rotated' : ''}`}
                        aria-hidden="true"
                      />
                    </span>
                  </button>

                  <AnimatePresence initial={false}>
                    {dayDropdownOpen && (
                      <motion.div
                        role="listbox"
                        aria-label="Pilih hari diskon"
                        className="catat-day-menu"
                        initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.985 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.985 }}
                        transition={getEnterTransition(prefersReduced)}
                      >
                        <button
                          type="button"
                          role="option"
                          aria-selected={expenseDiscountDay === null}
                          className={`catat-day-option ${expenseDiscountDay === null ? 'active' : ''}`}
                          onClick={() => {
                            setExpenseDiscountDay(null);
                            setDayDropdownOpen(false);
                          }}
                        >
                          <span>Semua Hari</span>
                          {expenseDiscountDay === null && <Check size={15} strokeWidth={2.5} aria-hidden="true" />}
                        </button>
                        {DISCOUNT_WEEKDAYS.map((day) => {
                          const isSelected = expenseDiscountDay === day;
                          return (
                            <button
                              key={day}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              className={`catat-day-option ${isSelected ? 'active' : ''}`}
                              onClick={() => {
                                setExpenseDiscountDay(day);
                                setDayDropdownOpen(false);
                              }}
                            >
                              <span>{day}</span>
                              {isSelected && <Check size={15} strokeWidth={2.5} aria-hidden="true" />}
                            </button>
                          );
                        })}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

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
                      onClick={() => setExpenseTitle(preset)}
                    >
                      <span
                        className="catat-quick-tile-icon"
                        style={{ color: isSel ? 'var(--brand-tint-text)' : iconColor }}
                      >
                        <ExpenseSemanticIcon description={preset} size={22} />
                      </span>
                      <span className="catat-quick-tile-name">{preset}</span>
                    </button>
                  );
                })}
              </div>

              <div className="catat-text-field-card">
                <label htmlFor="catat-expense-name" className="catat-text-field-label">
                  {expenseCategory === 'DISKON' ? 'Keterangan Diskon' : 'Keterangan Biaya Operasional'}
                </label>
                <input
                  id="catat-expense-name"
                  type="text"
                  data-vaul-no-drag="true"
                  aria-invalid={submitAttempted && !expenseTitle.trim() ? 'true' : undefined}
                  className="catat-text-input"
                  placeholder={
                    expenseCategory === 'DISKON'
                      ? 'Misal: promo Jumat, potongan...'
                      : 'Misal: plastik, gas, listrik...'
                  }
                  value={expenseTitle}
                  onChange={(e) => setExpenseTitle(e.target.value)}
                />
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

          {/* PEMASUKAN LAIN: Pilihan Cepat -> Sumber Pemasukan Lain -> Jumlah Kali */}
          {mode === 'PEMASUKAN' && (
            <>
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
                        <IncomeSemanticIcon name={preset} size={22} />
                      </span>
                      <span className="catat-quick-tile-name">{preset}</span>
                    </button>
                  );
                })}
              </div>

              <div className="catat-text-field-card">
                <label htmlFor="catat-income-name" className="catat-text-field-label">
                  Sumber Pemasukan Lain
                </label>
                <input
                  id="catat-income-name"
                  type="text"
                  data-vaul-no-drag="true"
                  aria-invalid={submitAttempted && !incomeTitle.trim() ? 'true' : undefined}
                  className="catat-text-input"
                  placeholder="Misal: jasa seduh, kardus..."
                  value={incomeTitle}
                  onChange={(e) => setIncomeTitle(e.target.value)}
                />
              </div>

              <div className="catat-detail-strip">
                <div className="catat-detail-row">
                  <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink)' }}>
                    Jumlah kali
                  </span>
                  <div className="catat-stepper-inline" data-vaul-no-drag="true">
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
                        data-vaul-no-drag="true"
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
              <SolarWalletMoneyBoldDuotone size={16} />
              <span>
                Pengambilan uang pribadi pemilik — dicatat di Riwayat &amp; Laporan tanpa mengubah target setoran mitra.
              </span>
            </div>
          )}
        </motion.div>

        {/* Full-Width Stacked Tanggal & Catatan (.catat-meta-pair 1-col up to 520px drawer) */}
        <div className="catat-meta-section">
          <div className="catat-meta-pair">
            <div className="catat-meta-field">
              <label htmlFor="catat-sheet-date">Tanggal</label>
              <div className="catat-date-row">
                <div className="catat-date-input-wrap">
                  <SolarCalendarLinear size={16} className="catat-date-icon" />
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
                placeholder={
                  mode === 'BELANJA'
                    ? 'Misal: nota supplier, ongkir...'
                    : mode === 'BIAYA'
                    ? expenseCategory === 'DISKON'
                      ? 'Misal: pelanggan tetap, promo...'
                      : 'Misal: toko, listrik, mendadak...'
                    : mode === 'PEMASUKAN'
                    ? 'Misal: titip jual, kardus bekas...'
                    : mode === 'RUSAK'
                    ? 'Misal: kemasan sobek, bocor...'
                    : 'Misal: keperluan pribadi...'
                }
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
              {/* Clickable Note Templates per active mode */}
              <div className="template-chip-row">
                {(mode === 'BELANJA'
                  ? ['Nota supplier', 'Belanja rutin', 'Bayar tunai']
                  : mode === 'BIAYA'
                  ? expenseCategory === 'DISKON'
                    ? ['Berkah Jumat', 'Promo harian', 'Potongan nota']
                    : ['Keperluan toko', 'Listrik / Token', 'Pembelian mendadak']
                  : mode === 'PEMASUKAN'
                  ? ['Transfer masuk', 'Penjualan tambahan']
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
            </div>
          </div>
        </div>

        {!closedDateCheck.ok && (
          <div
            role="alert"
            className="inline-notice-banner danger"
            style={{ flexDirection: 'row', alignItems: 'flex-start', gap: '8px' }}
          >
            <SolarDangerCircleLinear size={16} strokeWidth={1.75} style={{ flexShrink: 0, marginTop: '1px' }} />
            <span>{closedDateCheck.message}</span>
          </div>
        )}
      </div>
    </ResponsiveSheet>
  );
}

