import { lazy, Suspense, useState, useMemo, useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type TouchEvent as ReactTouchEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Toaster, toast } from 'sonner';
import { useNativeGestures } from '@/hooks/useNativeGestures';
import { TOKO_LEDGER_QUERY_KEY } from '@/lib/queryClient';
import {
  ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Calendar,
  Package, Wallet, ArrowLeft, SlidersHorizontal, Plus,
  Check, ArrowRight,
  Database, ShieldCheck, History, KeyRound,
  CheckCircle2, Undo2,
  Info, Printer, Pencil, Coins, ReceiptText,
  Boxes, TrendingUp, ArrowUpRight, ArrowDownLeft,
  Trash2, CheckSquare, Square, PackageX,
  AlertCircle, BarChart3, Bug, ClipboardCheck, Clock, Home, LayoutGrid, Receipt, RefreshCw, Search, Share2, ShoppingBag
} from 'lucide-react';
import { readEvents, appendEventsBatch, toLedgerEvent, checkApiReady, checkOwnerSessionStatus, createOwnerSession, endOwnerSession, ApiError, type ApiEvent } from '@/api/client';
import { classifyTransactionRecovery, type PendingTransactionEvent } from '@/api/transactionRecovery';
import { sanitizeTransactionFailure, type TransactionDiagnostic, type TransactionDiagnosticOutcome } from '@/api/transactionDiagnostics';
import { payloadToEvents, eventsToPayload, prepareEventsForAppend } from '@/domain/eventMapper';
import { ResponsiveSheet } from '@/components/ResponsiveSheet';
import { TemporalHeadlineBar } from '@/components/TemporalHeadlineBar';
import { ExpandableSearch } from '@/components/ExpandableSearch';
import { LiveStockIntelligenceStrip } from '@/components/LiveStockIntelligenceStrip';
import { SwipeableItemCard } from '@/components/SwipeableItemCard';
import { MoneyDisplay } from '@/components/ui/MoneyDisplay';
import {
  AnimatedBell,
  AnimatedEye,
  AnimatedPlus,
  ProductSemanticIcon,
} from '@/components/ui/animated-icons';
import type { BentoThemeId } from '@/components/ui/ThemeSelectorPanel';
import { FloatingDock, type PrimaryDockTab } from '@/components/ui/FloatingDock';
import type { CatatSheetMode } from '@/components/ui/CatatBottomSheet';
import type { DepositReceiptData } from '@/components/ui/DepositReceiptSheet';
import {
  DuotonePackIcon,
  InteractiveDeleteIcon,
  InteractiveSaveIcon,
  CategoryBadge25D,
} from '@/components/DuotoneIcons';

const OnboardingEmptyCard = lazy(() =>
  import('@/components/OnboardingEmptyCard').then((m) => ({ default: m.OnboardingEmptyCard }))
);
const PeriodManagementPanel = lazy(() =>
  import('@/components/PeriodManagementPanel').then((m) => ({ default: m.PeriodManagementPanel }))
);
const DepositCyclesView = lazy(() =>
  import('@/components/DepositCyclesView').then((m) => ({ default: m.DepositCyclesView }))
);
const FilterBottomSheet = lazy(() =>
  import('@/components/FilterBottomSheet').then((m) => ({ default: m.FilterBottomSheet }))
);
const PackTypePickerSheet = lazy(() =>
  import('@/components/PackTypePickerSheet').then((m) => ({ default: m.PackTypePickerSheet }))
);
const ThemeSelectorPanel = lazy(() =>
  import('@/components/ui/ThemeSelectorPanel').then((m) => ({ default: m.ThemeSelectorPanel }))
);
const CatatBottomSheet = lazy(() =>
  import('@/components/ui/CatatBottomSheet').then((m) => ({ default: m.CatatBottomSheet }))
);
const ReportsChartCard = lazy(() =>
  import('@/components/ui/ReportsChartCard').then((m) => ({ default: m.ReportsChartCard }))
);
const DepositReceiptSheet = lazy(() =>
  import('@/components/ui/DepositReceiptSheet').then((m) => ({ default: m.DepositReceiptSheet }))
);
const SetoranCausalPanel = lazy(() =>
  import('@/components/SetoranCausalPanel').then((m) => ({ default: m.SetoranCausalPanel }))
);
import {
  SolarCalendarIcon,
  SolarFilterIcon,
} from '@/components/icons/SolarIcons';
import {
  OdometerCounter,
  OdometerStepper,
  LeafTabs,
  StrokeChecklist,
  TideProgress,
  HoldToConfirm,
  SwipeToConfirm,
  SearchableCombobox,
  TriStateCheckbox,
  CurrencyInput,
  VirtualizedCardStack,
} from '@/components/micro';
import { PWAInstallButton } from '@/components/PWAInstallButton';
import { buildDepositCycles, getDepositReadinessStatus } from '@/domain/deposit-cycles';
import { computeStockIntelligenceSnapshot, type StockIntelligenceBucket } from '@/domain/stock-intelligence';
import {
  cancelHistoryEntriesCleanly,
  cancelOperationalRecord,
  cancelStockCheckMovements,
  getProductRemovalImpact,
  removeProductsCleanly,
  setProductsActiveState,
  type HistoryCancellationTarget,
  type RemovedHistoryEntries,
} from '@/domain/ledger-void';
import {
  buildImmutableCorrectionSubmission,
  findClosedPeriodForDate,
  findTargetRecord,
  formatCorrectionFieldValue,
  getCorrectionFieldName,
  getCorrectionTypeLabel,
  getCorrectionValueLabel,
  type CorrectionType,
} from '@/domain/correction-helpers';
import { findActiveCorrectionSourceEvent } from '@/domain/correction-source';
import { calculatePurchasePreview, calculateCartRetailSummary } from '@/engine/v1/purchase-preview';
import { PRODUCT_CATEGORIES, type ProductCategory } from '@/storage/types';
import { toLocalDateKey, yesterdayLocalDateKey, parseLocalDateKey, localDateKeyToIso } from '@/utils/localDate';
import { extractPackUnitLabel, formatCatalogUnitDisplay, buildNormalizedUnitString } from '@/utils/catalogUnits';
import {
  runStoreFinancialEngine,
  calculatePeriodSummary,
  getProductAverageUnitCost,
  hasDayInInterval,
  type StoreFinancialSummary,
  type DateRangePeriodSummary,
} from '@/engine/v1/engineBridge';
import {
  createDefaultPayload,
  seedSampleData,
  removeSampleData,
  type TokoSakalaPayload,
  type PurchaseRecord,
  type ExpenseRecord,
  type DepositRecord,
  type OwnerWithdrawalRecord,
  type OtherIncomeRecord,
  type StockMovementRecord,
} from '@/storage';

function handleRoleButtonKeyDown(event: ReactKeyboardEvent<HTMLElement>): void {
  if (event.target !== event.currentTarget) return;
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  event.currentTarget.click();
}

function HoldRepeatStepperButton({
  onStep,
  ariaLabel,
  children,
}: {
  onStep: () => void;
  ariaLabel: string;
  children: ReactNode;
}) {
  const { isPressed, gestureProps } = useNativeGestures({
    onHoldRepeat: onStep,
  });

  return (
    <button
      type="button"
      className={`stepper-btn native-touch-surface ${isPressed ? 'is-pressing' : ''}`}
      onClick={onStep}
      aria-label={ariaLabel}
      {...gestureProps}
    >
      {children}
    </button>
  );
}

function HoldableQuickChip({
  active,
  onSelect,
  onHoldReset,
  children,
}: {
  active?: boolean;
  onSelect: () => void;
  onHoldReset: () => void;
  children: ReactNode;
}) {
  const { isPressed, isHolding, gestureProps } = useNativeGestures({
    onHold: onHoldReset,
  });

  return (
    <button
      type="button"
      className={`quick-amount-chip native-touch-surface ${active ? 'active' : ''} ${isPressed ? 'is-pressing' : ''} ${isHolding ? 'is-holding' : ''}`}
      onClick={onSelect}
      {...gestureProps}
    >
      {children}
    </button>
  );
}

type PrimaryTab = 'beranda' | 'catat' | 'stok' | 'setoran' | 'lainnya';
type Screen = PrimaryTab | 'biaya' | 'laporan' | 'riwayat' | 'barang' | 'asisten' | 'pengaturan';

const VALID_SCREENS: ReadonlyArray<Screen> = [
  'beranda', 'catat', 'stok', 'setoran', 'lainnya',
  'biaya', 'laporan', 'riwayat', 'barang', 'asisten', 'pengaturan',
];

const RIWAYAT_FILTER_ORDER = [
  'semua', 'belanja', 'cek stok', 'biaya', 'jasa', 'rusak', 'setoran', 'prive', 'koreksi',
] as const;

const TIMELINE_FILTER_ORDER = [
  'semua', 'belanja', 'cek stok', 'biaya', 'jasa', 'rusak',
] as const;

interface ProductItem {
  id: string;
  name: string;
  category: ProductCategory;
  unit: string;
  packSize: number;
  costPerPack: number | null;
  sellingPricePerUnit: number;
  icon: string;
  active?: boolean;
  discountDay?: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Minggu' | null;
  discountPerUnit?: number | null;
  isSample?: boolean;
}

const INITIAL_CATALOG: ProductItem[] = [
  { id: 'indomie', name: 'Indomie Goreng', category: 'Makanan', unit: 'Dus (40 pcs)', packSize: 40, costPerPack: 96000, sellingPricePerUnit: 3000, icon: '🍜', discountDay: 'Jumat', discountPerUnit: 1000 },
  { id: 'sedap', name: 'Mie Sedap', category: 'Makanan', unit: 'Dus (40 pcs)', packSize: 40, costPerPack: 92000, sellingPricePerUnit: 2800, icon: '🍜' },
  { id: 'aqua', name: 'Aqua 600ml', category: 'Minuman', unit: 'Dus (24 botol)', packSize: 24, costPerPack: 45000, sellingPricePerUnit: 3000, icon: '💧' },
  { id: 'telur', name: 'Telur Ayam Negeri', category: 'Makanan', unit: 'Kg', packSize: 1, costPerPack: 26000, sellingPricePerUnit: 29000, icon: '🥚' },
  { id: 'gula', name: 'Gula Pasir', category: 'Makanan', unit: 'Kg', packSize: 1, costPerPack: 16000, sellingPricePerUnit: 18000, icon: '🍚' },
  { id: 'chocopie', name: 'ChocoPie', category: 'Makanan', unit: 'Pcs', packSize: 1, costPerPack: 2000, sellingPricePerUnit: 2500, icon: '🍪' },
  { id: 'sampoerna', name: 'Rokok Sampoerna', category: 'Rokok', unit: 'Slop (10 bks)', packSize: 10, costPerPack: 310000, sellingPricePerUnit: 34000, icon: '🚬' },
];

export default function App() {
  const [currentScreen, setCurrentScreen] = useState<Screen>('beranda');

  const navigateToScreen = (nextScreen: Screen, options?: { replace?: boolean }) => {
    setCurrentScreen(nextScreen);
    if (typeof window !== 'undefined') {
      const url = window.location.pathname + window.location.search;
      const state = { screen: nextScreen };
      if (options?.replace) {
        window.history.replaceState(state, '', url);
      } else if (window.history.state?.screen !== nextScreen) {
        window.history.pushState(state, '', url);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!window.history.state?.screen) {
      window.history.replaceState(
        { screen: 'beranda' },
        '',
        window.location.pathname + window.location.search
      );
    }
    const handlePopState = (event: PopStateEvent) => {
      const target = event.state?.screen;
      if (typeof target === 'string' && (VALID_SCREENS as readonly string[]).includes(target)) {
        setCurrentScreen(target as Screen);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);
  const [theme, setTheme] = useState<BentoThemeId>(() => {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem('toko_sakala_theme');
      if (saved === 'emerald' || saved === 'gold' || saved === 'amethyst' || saved === 'obsidian') return saved;
      if (saved === 'dark') return 'obsidian';
    }
    return 'emerald';
  });

  const [privacyHidden, setPrivacyHidden] = useState<boolean>(() => {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem('toko_sakala_privacy_hidden') === '1';
    }
    return false;
  });

  useEffect(() => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('toko_sakala_privacy_hidden', privacyHidden ? '1' : '0');
    }
  }, [privacyHidden]);

  useEffect(() => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('toko_sakala_theme', theme);
    }
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme);
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        const metaColors: Record<BentoThemeId, string> = {
          emerald: '#064E3B',
          gold: '#8C5C0E',
          amethyst: '#5630F0',
          obsidian: '#0B0F17',
        };
        themeMeta.setAttribute('content', metaColors[theme]);
      }
    }
  }, [theme]);

  // Time-Travel & Live WIB Clock State
  const [selectedAsOfIso, setSelectedAsOfIso] = useState<string | null>(null);
  const [liveClockIso, setLiveClockIso] = useState<string>(() => new Date().toISOString());

  // Native Swipe & Hold Auxiliary Sheet/Dock States
  const [bentoPeekBucket, setBentoPeekBucket] = useState<StockIntelligenceBucket | null>(null);
  const [fabDocked, setFabDocked] = useState(false);
  const [showFabActionSheet, setShowFabActionSheet] = useState(false);
  const [showCatatSheet, setShowCatatSheet] = useState(false);
  const [catatSheetMode, setCatatSheetMode] = useState<CatatSheetMode>('BELANJA');
  const [activeReceiptData, setActiveReceiptData] = useState<DepositReceiptData | null>(null);
  const [showReceiptSheet, setShowReceiptSheet] = useState(false);
  const [showNotificationsSheet, setShowNotificationsSheet] = useState(false);
  const [bellRingKey, setBellRingKey] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setLiveClockIso(new Date().toISOString());
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Single validated business data payload from schema + TanStack Query 0ms cache
  const queryClient = useQueryClient();
  const [docPayload, setDocPayload] = useState<TokoSakalaPayload>(() => createDefaultPayload());
  const [ledgerEvents, setLedgerEvents] = useState<ApiEvent[]>([]);
  const [serverDataLoaded, setServerDataLoaded] = useState(false);
  const [ownerSessionChecked, setOwnerSessionChecked] = useState(false);
  const [ownerAuthenticated, setOwnerAuthenticated] = useState(false);
  const [ownerAuthPreviewMode, setOwnerAuthPreviewMode] = useState(false);
  const [ownerKeyInput, setOwnerKeyInput] = useState('');
  const [ownerAuthBusy, setOwnerAuthBusy] = useState(false);
  const [ownerAuthError, setOwnerAuthError] = useState<string | null>(null);
  const [lastLoadedSeq, setLastLoadedSeq] = useState(0);
  const docPayloadRef = useRef<TokoSakalaPayload>(docPayload);
  docPayloadRef.current = docPayload;
  const lastLoadedSeqRef = useRef<number>(lastLoadedSeq);
  lastLoadedSeqRef.current = lastLoadedSeq;
  // Only safe session diagnostics; never store transaction payloads, event IDs, or credentials.
  const [lastTransactionDiagnostic, setLastTransactionDiagnostic] = useState<TransactionDiagnostic | null>(null);

  // Dynamic Catalog: Merges default catalog and user-added custom products from docPayload
  const catalogList = useMemo<ProductItem[]>(() => {
    const custom = (docPayload.products || []).map(p => ({
      id: p.id,
      name: p.name,
      category: p.category as ProductCategory,
      unit: p.unit,
      packSize: p.packSize,
      costPerPack: p.costPerPack ?? null,
      sellingPricePerUnit: p.sellingPricePerUnit,
      icon: p.icon || '📦',
      active: p.active ?? true,
      discountDay: p.discountDay ?? null,
      discountPerUnit: p.discountPerUnit ?? null,
      isSample: p.isSample ?? false,
    }));
    return custom;
  }, [docPayload.products]);

  const activeCatalogList = useMemo<ProductItem[]>(() => {
    return catalogList.filter((p) => p.active !== false);
  }, [catalogList]);

  const inactiveCatalogList = useMemo<ProductItem[]>(() => {
    return catalogList.filter((p) => p.active === false);
  }, [catalogList]);

  // Pure Financial Engine: Menghitung modal bergerak, laba kotor, kas siap setor, dan sisa stok
  const storeSummary = useMemo<StoreFinancialSummary>(() => {
    return runStoreFinancialEngine(docPayload, catalogList);
  }, [docPayload, catalogList]);

  // Point-in-time engine view & Stock Intelligence for TemporalHeadlineBar time-travel
  const activeStoreSummary = useMemo<StoreFinancialSummary>(() => {
    return selectedAsOfIso
      ? runStoreFinancialEngine(docPayload, catalogList, selectedAsOfIso)
      : storeSummary;
  }, [docPayload, catalogList, selectedAsOfIso, storeSummary]);

  const stockIntelligence = useMemo(() => {
    return computeStockIntelligenceSnapshot(docPayload, catalogList, selectedAsOfIso ?? liveClockIso);
  }, [docPayload, catalogList, selectedAsOfIso, liveClockIso]);

function formatRupiahInput(val: string): string {
  const clean = val.replace(/\D/g, '');
  if (!clean) return '';
  return new Intl.NumberFormat('id-ID').format(Number(clean));
}

function parseRupiahInput(val: string): number {
  return Number(val.replace(/\D/g, '')) || 0;
}

function correctionHistoryValue(json: string, targetType: string): string {
  try {
    const parsed = JSON.parse(json) as Record<string, unknown>;
    const record = (parsed.targetRecord && typeof parsed.targetRecord === "object"
      ? parsed.targetRecord : parsed) as Record<string, unknown>;
    const field = targetType === "PURCHASE" ? "totalCost"
      : targetType === "EXPENSE" || targetType === "OWNER_WITHDRAWAL" ? "amount"
      : targetType === "DEPOSIT" ? "receivedAmount"
      : targetType === "OTHER_INCOME" ? "nominal" : "quantity";
    const value = record[field];
    if (typeof value !== "number") return String(value ?? "Kosong");
    return targetType === "STOCK_COUNT"
      ? `${new Intl.NumberFormat("id-ID").format(value)} pcs`
      : `Rp ${new Intl.NumberFormat("id-ID").format(value)}`;
  } catch {
    return "Data koreksi tidak dapat dibaca";
  }
}

const InfoButton: React.FC<{ onClick: () => void; label?: string; size?: number }> = ({ onClick, label = 'Rincian perhitungan', size = 15 }) => (
  <button
    type="button"
    className="info-btn"
    onClick={(e) => {
      e.stopPropagation();
      onClick();
    }}
    aria-label={label}
    style={{
      minWidth: '44px',
      minHeight: '44px',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      cursor: 'pointer',
      padding: 0,
      margin: 0,
    }}
  >
    <Info size={size} />
  </button>
);

  // Screen 2: Catat Belanja State & Keranjang
  interface PurchaseCartItem {
    productId: string;
    qty: number;
    unit: 'kemasan' | 'pcs';
    packTypeLabel?: string;
    unitsPerPack?: number;
    totalCost: number;
    sourceMoney: 'SETORAN' | 'PRIBADI';
  }

  const [openedCardId, setOpenedCardId] = useState<string | null>(null);
  const [purchaseCart, setPurchaseCart] = useState<PurchaseCartItem[]>([]);
  const [showCartSheet, setShowCartSheet] = useState<boolean>(false);
  const [cardDraftQty, setCardDraftQty] = useState<number>(1);
  const [cardDraftUnit, setCardDraftUnit] = useState<'kemasan' | 'pcs'>('kemasan');
  const [cardDraftPackType, setCardDraftPackType] = useState<string>('Dus');
  const [cardDraftUnitsPerPack, setCardDraftUnitsPerPack] = useState<number>(24);
  const [cardDraftCostStr, setCardDraftCostStr] = useState<string>('');
  const [cardDraftSourceMoney, setCardDraftSourceMoney] = useState<'SETORAN' | 'PRIBADI'>('SETORAN');
  const [cardValidationError, setCardValidationError] = useState<string | null>(null);
  const [showPackPickerSheet, setShowPackPickerSheet] = useState<boolean>(false);
  const [showCatatFilterSheet, setShowCatatFilterSheet] = useState<boolean>(false);
  const [catatMultiSelect, setCatatMultiSelect] = useState<boolean>(false);
  const [selectedCartIds, setSelectedCartIds] = useState<Set<string>>(new Set());
  const [catatAsOfIso, setCatatAsOfIso] = useState<string | null>(null);

  const [selectedProduct, setSelectedProduct] = useState<ProductItem>(INITIAL_CATALOG[0]);
  const purchaseQty = cardDraftQty;
  const purchaseUnit = cardDraftUnit;
  const customPurchaseCost = cardDraftCostStr;
  const [catatCategory, setCatatCategory] = useState<string>('Semua');
  const [catatSearch, setCatatSearch] = useState<string>('');
  const [purchaseSourceMoney, setPurchaseSourceMoney] = useState<'SETORAN' | 'PRIBADI'>(() => {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem('toko_sakala_belanja_source');
      if (saved === 'SETORAN' || saved === 'PRIBADI') return saved;
    }
    return 'SETORAN';
  });
  const [catatSort, setCatatSort] = useState<'default' | 'alphabetical'>('default');
  const [purchaseDateTab, setPurchaseDateTab] = useState<'HARI_INI' | 'KEMARIN' | 'PILIH_TANGGAL'>('HARI_INI');
  const [purchaseDateKey, setPurchaseDateKey] = useState<string>(() => toLocalDateKey());
  const [showPurchaseDateModal, setShowPurchaseDateModal] = useState<boolean>(false);
  const [customPurchaseDateInput, setCustomPurchaseDateInput] = useState<string>(() => toLocalDateKey());

  // Master Product Modal State (Tambah & Ubah Produk)
  const [showAddProductModal, setShowAddProductModal] = useState<boolean>(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [newProdName, setNewProdName] = useState<string>('');
  const [newProdCategory, setNewProdCategory] = useState<ProductCategory>('Makanan');
  const [newProdPreset, setNewProdPreset] = useState<string>('Dus (24 pcs)');
  const [newProdUnit, setNewProdUnit] = useState<string>('Dus (24 pcs)');
  const [newProdPackSize, setNewProdPackSize] = useState<number>(24);
  const [newProdPurchasePacks, setNewProdPurchasePacks] = useState<number>(1);
  const [newProdCostPerPack, setNewProdCostPerPack] = useState<string>('');
  const [newProdIsCostUnknown, setNewProdIsCostUnknown] = useState<boolean>(false);
  const [newProdSellingPrice, setNewProdSellingPrice] = useState<string>(''); // Default kosong
  const [newProdIcon, setNewProdIcon] = useState<string>('🍜');
  const [newProdDiscountDay, setNewProdDiscountDay] = useState<'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Minggu' | null>(null);
  const [newProdDiscountPerUnit, setNewProdDiscountPerUnit] = useState<string>('');
  const [newProdInitialStock, setNewProdInitialStock] = useState<string>('');
  const [barangCategory, setBarangCategory] = useState<string>('Semua');
  const [katalogSearch, setKatalogSearch] = useState<string>('');
  const [katalogStockFilter, setKatalogStockFilter] = useState<'SEMUA' | 'TERSEDIA' | 'HABIS' | 'NONAKTIF'>('SEMUA');

  // Screen 3: Unified Katalog & Stok State (Katalog PERTAMA, Cek Sisa Stok KEDUA)
  const [stokTab, setStokTab] = useState<'CEK' | 'KATALOG'>('KATALOG');
  const [stokStatusFilter, setStokStatusFilter] = useState<'SEMUA' | 'PERLU_DICEK' | 'STOK_KOSONG' | 'SUDAH_DICEK'>('SEMUA');
  const [stockCounts, setStockCounts] = useState<Record<string, number | null>>({});
  const [checkedTodayIds, setCheckedTodayIds] = useState<Set<string>>(new Set());
  const [stokCategory, setStokCategory] = useState<string>('Semua');
  const [stokSearch, setStokSearch] = useState<string>('');
  const [stokSort, setStokSort] = useState<'default' | 'alphabetical' | 'stock-desc'>('default');
  const [katalogSort, setKatalogSort] = useState<'default' | 'alphabetical' | 'stock-desc'>('default');
  const [showStokFilterSheet, setShowStokFilterSheet] = useState<boolean>(false);
  const [showKatalogFilterSheet, setShowKatalogFilterSheet] = useState<boolean>(false);
  const [stockIntelBucket, setStockIntelBucket] = useState<StockIntelligenceBucket | null>(null);
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [stokPage, setStokPage] = useState<number>(1);
  const [katalogPage, setKatalogPage] = useState<number>(1);
  const ITEMS_PER_PAGE = 12;
  const [stokMultiSelect, setStokMultiSelect] = useState<boolean>(false);
  const [selectedStokIds, setSelectedStokIds] = useState<Set<string>>(new Set());
  const [katalogMultiSelect, setKatalogMultiSelect] = useState<boolean>(false);
  const [selectedKatalogIds, setSelectedKatalogIds] = useState<Set<string>>(new Set());
  const [homeActivityMultiSelect, setHomeActivityMultiSelect] = useState<boolean>(false);
  const [selectedHomeHistoryIds, setSelectedHomeHistoryIds] = useState<Set<string>>(new Set());
  const [riwayatMultiSelect, setRiwayatMultiSelect] = useState<boolean>(false);
  const [selectedRiwayatIds, setSelectedRiwayatIds] = useState<Set<string>>(new Set());
  const [showSavedChecksSheet, setShowSavedChecksSheet] = useState<boolean>(false);
  const [savedChecksMultiSelect, setSavedChecksMultiSelect] = useState<boolean>(false);
  const [selectedSavedCheckIds, setSelectedSavedCheckIds] = useState<Set<string>>(new Set());
  const [confirmActionSheet, setConfirmActionSheet] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    tone?: 'danger' | 'primary';
    onConfirm: () => void | Promise<void>;
  } | null>(null);
  const [selectedCatalogProductDetail, setSelectedCatalogProductDetail] = useState<ProductItem | null>(null);

  // Quick Restok Modal (terhubung langsung dari Cek Sisa Stok & Katalog)
  const [showQuickRestokModal, setShowQuickRestokModal] = useState<boolean>(false);
  const [quickRestokProductId, setQuickRestokProductId] = useState<string | null>(null);
  const [quickRestokQty, setQuickRestokQty] = useState<number>(1);
  const [quickRestokUnit, setQuickRestokUnit] = useState<'kemasan' | 'pcs'>('kemasan');
  const [quickRestokCostStr, setQuickRestokCostStr] = useState<string>('');
  const [quickRestokCostUnknown, setQuickRestokCostUnknown] = useState<boolean>(false);
  const [quickRestokSourceMoney, setQuickRestokSourceMoney] = useState<'SETORAN' | 'PRIBADI'>('SETORAN');

  // Screen 4: Setoran Karyawan State — dihitung dinamis dari kas penjualan riil
  const expectedAmount = storeSummary.expectedDeposit;
  const [receivedAmountInput, setReceivedAmountInput] = useState<number | null>(null);
  const receivedAmount = receivedAmountInput ?? expectedAmount;
  const [depositNote, setDepositNote] = useState<string>('');
  const [showDepositNoteInput, setShowDepositNoteInput] = useState<boolean>(false);
  const [selectedDateTab, setSelectedDateTab] = useState<'HARI_INI' | 'KEMARIN' | 'PILIH_TANGGAL'>('HARI_INI');
  const [depositDateIso, setDepositDateIso] = useState<string>(() => new Date().toISOString());
  const [depositDate, setDepositDate] = useState<string>(() => {
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date());
  });

  // Secondary Screen: Biaya Toko State
  const [expenseName, setExpenseName] = useState<string>('');
  const [expenseAmount, setExpenseAmount] = useState<number>(0);
  const [expenseAmountStr, setExpenseAmountStr] = useState<string>('');
  const [expenseSourceMoney, setExpenseSourceMoney] = useState<'LACI' | 'PRIBADI'>(() => {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem('toko_sakala_expense_source');
      if (saved === 'LACI' || saved === 'PRIBADI') return saved;
    }
    return 'LACI';
  });

  // Tab switch in Screen Biaya (Pengeluaran vs Pemasukan Lain)
  const [biayaTab, setBiayaTab] = useState<'PENGELUARAN' | 'PEMASUKAN'>('PENGELUARAN');

  // Tab switch in Screen Laporan (Ringkasan vs Tutup & Koreksi)
  const [laporanTab, setLaporanTab] = useState<'RINGKASAN' | 'KELOLA'>('RINGKASAN');

  // Modal Cek Harga Jual saat modal naik
  const [showPriceCheckModal, setShowPriceCheckModal] = useState<boolean>(false);
  const [newSellingPriceInput, setNewSellingPriceInput] = useState<string>('');

  // Pemasukan Lain State (Jasa seduh, titip barang, dll) — form langsung di tab
  const [otherIncomeName, setOtherIncomeName] = useState<string>('');
  const [otherIncomeNominalStr, setOtherIncomeNominalStr] = useState<string>('');
  const [otherIncomeQty, setOtherIncomeQty] = useState<number>(1);
  const [otherIncomeNotes, setOtherIncomeNotes] = useState<string>('');

  // Barang Rusak State (Rusak, Cacat, Dimakan Tikus)
  const [showDamageModal, setShowDamageModal] = useState<boolean>(false);
  const [damageProductId, setDamageProductId] = useState<string>('');
  const [damageQty, setDamageQty] = useState<number>(1);
  const [damageReason, setDamageReason] = useState<'rusak' | 'cacat' | 'dimakan tikus'>('rusak');

  // Diskon Cek Sisa Stok State: "Terjual saat diskon (pcs)"
  const [discountCounts, setDiscountCounts] = useState<Record<string, number | null>>({});

  // Helper cek apakah barang sudah punya rekaman pergerakan / pembelian stok
  const hasRecordedStock = (productId: string) => {
    return (docPayload.stockMovements || []).some(m => m.productId === productId) ||
           (docPayload.purchaseRecords || []).some(pr => pr.productId === productId);
  };

  // Modal Pengambilan Pribadi (Owner Withdrawal)
  const [showWithdrawModal, setShowWithdrawModal] = useState<boolean>(false);
  const [withdrawAmountStr, setWithdrawAmountStr] = useState<string>('');
  const [withdrawNote, setWithdrawNote] = useState<string>('');

  // Bottom Sheet Modal Rincian Hitungan (ikon ⓘ)
  const [detailModal, setDetailModal] = useState<{
    title: string;
    formula: string;
    rows: Array<{ label: string; value: string; isNegative?: boolean; isHighlight?: boolean }>;
    note?: string;
    showItemsLink?: boolean;
    itemsBreakdown?: Array<{ name: string; calculation: string; total: string }>;
    correctionTarget?: { type: CorrectionType; targetId: string; title: string };
    cancelEntryAction?: { label: string; onTrigger: () => void };
  } | null>(null);
  const [directCorrectionTarget, setDirectCorrectionTarget] = useState<{
    type: CorrectionType;
    targetId: string;
    title: string;
  } | null>(null);
  const [directCorrectionValue, setDirectCorrectionValue] = useState<string>('');
  const [directCorrectionReason, setDirectCorrectionReason] = useState<string>('');
  const [directCorrectionError, setDirectCorrectionError] = useState<string | null>(null);
  const [showItemsBreakdownModal, setShowItemsBreakdownModal] = useState<Array<{ name: string; calculation: string; total: string }> | null>(null);
  const [showDeleteSampleModal, setShowDeleteSampleModal] = useState<boolean>(false);

  // Internal Modals State
  const [showDateModal, setShowDateModal] = useState<boolean>(false);
  const [customDateInput, setCustomDateInput] = useState<string>('');
  const [showAmountModal, setShowAmountModal] = useState<boolean>(false);
  const [customAmountInput, setCustomAmountInput] = useState<string>('');
  const [showDiscrepancyModal, setShowDiscrepancyModal] = useState<boolean>(false);
  const [showCalculationWhyModal, setShowCalculationWhyModal] = useState<boolean>(false);

  // Beranda = Ringkasan State (Hari / Minggu / Bulan / Tahun + Anchor Date)
  const [ringkasanPeriod, setRingkasanPeriod] = useState<'HARI' | 'MINGGU' | 'BULAN' | 'TAHUN'>('HARI');
  const [ringkasanAnchorDate, setRingkasanAnchorDate] = useState<string>(() => toLocalDateKey());
  const [showRingkasanDatePicker, setShowRingkasanDatePicker] = useState<boolean>(false);

  // Riwayat Catatan State (Urut, Filter Jenis, Tampilan Kartu / Tabel, Paginasi)
  const [riwayatSort, setRiwayatSort] = useState<'terbaru' | 'terlama' | 'nominal'>('terbaru');
  const [riwayatFilter, setRiwayatFilter] = useState<'semua' | 'belanja' | 'cek stok' | 'biaya' | 'jasa' | 'rusak' | 'setoran' | 'prive' | 'koreksi'>('semua');
  const [riwayatSearch, setRiwayatSearch] = useState<string>('');
  const [riwayatViewMode, setRiwayatViewMode] = useState<'siklus' | 'kartu' | 'tabel'>('siklus');
  const [riwayatPageSize, setRiwayatPageSize] = useState<number>(20);
  const [showRiwayatFilterSheet, setShowRiwayatFilterSheet] = useState<boolean>(false);

  // Periode Berjalan Bottom Sheet State
  const [showTimelineSheet, setShowTimelineSheet] = useState<boolean>(false);
  const [showTimelineFilterSheet, setShowTimelineFilterSheet] = useState<boolean>(false);
  const [timelineFilter, setTimelineFilter] = useState<'semua' | 'belanja' | 'cek stok' | 'biaya' | 'jasa' | 'rusak'>('semua');
  const [expandedDays, setExpandedDays] = useState<Record<string, boolean>>({});

  const formatRelativeTime = (isoString: string): string => {
    const d = new Date(isoString);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    if (diffMs < 0) return 'Baru saja';
    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHour = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHour / 24);

    if (diffMin < 1) return 'Baru saja';
    if (diffMin < 60) return `${diffMin} mnt lalu`;
    if (diffHour < 24) return `${diffHour} jam lalu`;
    if (diffDay === 1) return 'Kemarin';
    if (diffDay < 7) return `${diffDay} hr lalu`;
    return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(d);
  };

  // Modal hasil simpan transaksi
  const [saveResultModal, setSaveResultModal] = useState<{
    isOpen: boolean;
    title: string;
    itemsChecked?: number;
    unitsSold?: number;
    salesRevenue?: number;
    cogsKnown?: number;
    grossProfit?: number | null;
    certainty?: 'PASTI' | 'PERLU_DIPERIKSA' | 'BELUM_DIKETAHUI';
    notes?: string;
  } | null>(null);

  // Status jaringan saja; tidak ada database lokal atau antrean transaksi offline.
  const [syncStatus, setSyncStatus] = useState({
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : false,
    isSyncing: false, lastSyncedAt: null as string | null, lastError: null as string | null,
  });

  useEffect(() => {
    const updateNetwork = () => setSyncStatus(status => ({
      ...status,
      isOnline: typeof navigator !== 'undefined' ? navigator.onLine : false,
    }));
    window.addEventListener('online', updateNetwork);
    window.addEventListener('offline', updateNetwork);
    updateNetwork();
    return () => {
      window.removeEventListener('online', updateNetwork);
      window.removeEventListener('offline', updateNetwork);
    };
  }, []);

  useEffect(() => {
    if (catalogList.length > 0 && !catalogList.some(product => product.id === selectedProduct.id)) {
      setSelectedProduct(catalogList[0]);
    }
  }, [catalogList, selectedProduct.id]);

  useEffect(() => {
    if (catalogList.length > 0 && !catalogList.some(product => product.id === damageProductId)) {
      const firstWithStock = catalogList.find(
        product => (storeSummary.stockByProduct.get(product.id)?.availableUnits ?? 0) > 0
      );
      setDamageProductId((firstWithStock || catalogList[0]).id);
    }
  }, [catalogList, damageProductId, storeSummary.stockByProduct]);

  const [mountedLazySheets, setMountedLazySheets] = useState({
    catat: false,
    receipt: false,
    pack: false,
    katalogFilter: false,
    stokFilter: false,
    catatFilter: false,
    riwayatFilter: false,
    timelineFilter: false,
  });

  // Mobile bottom navigation dock remains persistently accessible across primary screens.
  const isDockHiddenOnScroll = false;

  const fetchAuthoritativeSnapshot = async (): Promise<{ payload: TokoSakalaPayload; lastSeq: number; events: ApiEvent[] }> => {
    if (!(await checkApiReady())) throw new ApiError(503, 'DATABASE_UNAVAILABLE');
    const remote = await readEvents();
    return {
      payload: eventsToPayload(remote.map(toLedgerEvent)),
      lastSeq: remote.reduce((max, event) => Math.max(max, Number(event.seq)), 0),
      events: remote,
    };
  };

  // Verify the owner session before reading the store's business data.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setSyncStatus(s => ({ ...s, isSyncing: true, lastError: null }));
      try {
        const sessionStatus = await checkOwnerSessionStatus();
        if (cancelled) return;
        setOwnerAuthPreviewMode(sessionStatus.previewMode);
        if (sessionStatus.ok) {
          const snapshot = await fetchAuthoritativeSnapshot();
          if (cancelled) return;
          queryClient.setQueryData(TOKO_LEDGER_QUERY_KEY, snapshot);
          setDocPayload(snapshot.payload);
          setLedgerEvents(snapshot.events);
          setLastLoadedSeq(snapshot.lastSeq);
          setServerDataLoaded(true);
          setOwnerAuthenticated(true);
          setSyncStatus(s => ({ ...s, isSyncing: false, lastSyncedAt: new Date().toISOString(), lastError: null }));
        } else {
          setOwnerAuthenticated(false);
          setSyncStatus(s => ({ ...s, isSyncing: false, lastError: null }));
        }
      } catch {
        if (!cancelled) {
          setOwnerAuthenticated(false);
          const message = typeof navigator !== 'undefined' && !navigator.onLine
            ? 'Koneksi internet terputus. Data toko belum dapat dimuat.'
            : 'Data toko belum dapat dimuat. Coba lagi.';
          setSyncStatus(s => ({ ...s, isSyncing: false, lastError: message }));
          showToast(message);
        }
      } finally {
        if (!cancelled) setOwnerSessionChecked(true);
      }
    })();
    return () => { cancelled = true; };
  }, [queryClient]);

  const handleOwnerLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!ownerKeyInput.trim() || ownerAuthBusy) return;
    setOwnerAuthBusy(true);
    setOwnerAuthError(null);
    try {
      await createOwnerSession(ownerKeyInput.trim());
      const snapshot = await fetchAuthoritativeSnapshot();
      queryClient.setQueryData(TOKO_LEDGER_QUERY_KEY, snapshot);
      setDocPayload(snapshot.payload);
      setLedgerEvents(snapshot.events);
      setLastLoadedSeq(snapshot.lastSeq);
      setServerDataLoaded(true);
      setOwnerAuthenticated(true);
      setOwnerKeyInput('');
      setSyncStatus(s => ({ ...s, isSyncing: false, lastSyncedAt: new Date().toISOString(), lastError: null }));
    } catch (error) {
      const message = error instanceof ApiError && error.code === 'INVALID_OWNER_CREDENTIALS'
        ? 'Kunci pemilik tidak valid.'
        : error instanceof ApiError && error.status === 429
        ? 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.'
        : error instanceof ApiError && error.code === 'OWNER_SESSION_REQUIRED'
        ? 'Sesi pemilik tidak tersimpan di browser. Izinkan cookie untuk situs ini atau buka di tab baru, lalu coba lagi.'
        : error instanceof ApiError && error.code === 'ORIGIN_NOT_ALLOWED'
        ? 'Origin permintaan ditolak server. Muat ulang halaman lalu coba lagi.'
        : error instanceof ApiError && ['DATABASE_UNAVAILABLE', 'DATABASE_NOT_CONFIGURED', 'STORE_NOT_INITIALIZED'].includes(error.code)
        ? 'Database toko belum siap atau tidak terjangkau. Coba lagi.'
        : 'Akses toko belum dapat diverifikasi. Periksa koneksi lalu coba lagi.';
      setOwnerAuthError(message);
      setOwnerAuthenticated(false);
      setSyncStatus(s => ({ ...s, isSyncing: false, lastError: message }));
    } finally {
      setOwnerSessionChecked(true);
      setOwnerAuthBusy(false);
    }
  };

  const handleOwnerLogout = async () => {
    try {
      await endOwnerSession();
      setOwnerAuthenticated(false);
      setServerDataLoaded(false);
      setDocPayload(createDefaultPayload());
      setLedgerEvents([]);
      setLastLoadedSeq(0);
      setOwnerKeyInput('');
      setOwnerAuthError(null);
      navigateToScreen('beranda', { replace: true });
      showToast('Sesi pemilik ditutup');
    } catch {
      showToast('Sesi belum dapat ditutup. Periksa koneksi lalu coba lagi.');
    }
  };

  const handleManualRefresh = async () => {
    if (syncStatus.isSyncing) return;
    setSyncStatus(s => ({ ...s, isSyncing: true, lastError: null }));
    try {
      const snapshot = await fetchAuthoritativeSnapshot();
      queryClient.setQueryData(TOKO_LEDGER_QUERY_KEY, snapshot);
      setDocPayload(snapshot.payload);
      setLedgerEvents(snapshot.events);
      setLastLoadedSeq(snapshot.lastSeq);
      setServerDataLoaded(true);
      setSyncStatus(s => ({ ...s, isSyncing: false, lastSyncedAt: new Date().toISOString(), lastError: null }));
      showToast('Data toko diperbarui');
    } catch {
      const message = typeof navigator !== 'undefined' && !navigator.onLine
        ? 'Koneksi internet terputus. Data toko belum dapat diperbarui.'
        : 'Data toko belum dapat diperbarui. Coba lagi.';
      setSyncStatus(s => ({ ...s, isSyncing: false, lastError: message }));
      showToast(message);
    }
  };

  const isSavingRef = useRef(false);

  const executeSaveTransaction = async (
    nextPayload: TokoSakalaPayload,
    successTitle: string,
    options?: { skipToast?: boolean }
  ): Promise<boolean> => {
    if (isSavingRef.current) {
      return false;
    }

    const activeSeq = lastLoadedSeqRef.current;
    const activePayload = docPayloadRef.current;
    const startedAt = Date.now();
    let stage = 'Pemeriksaan awal';
    let expectedSeq: number | null = activeSeq;
    let observedSeq: number | null = null;
    let eventCount = 0;
    let attemptedEvents: PendingTransactionEvent[] = [];
    let appendAttempted = false;

    const finishDiagnostic = (
      outcome: TransactionDiagnosticOutcome,
      summary: string,
      failure?: { httpStatus: number | null; errorCode: string } | null,
    ) => {
      setLastTransactionDiagnostic({
        at: new Date().toISOString(),
        durationMs: Math.max(0, Date.now() - startedAt),
        outcome,
        stage,
        eventCount,
        expectedLastSeq: expectedSeq,
        observedLastSeq: observedSeq,
        httpStatus: failure?.httpStatus ?? null,
        errorCode: failure?.errorCode ?? null,
        summary,
      });
    };

    if (!navigator.onLine) {
      finishDiagnostic('BLOCKED', 'Tidak ada koneksi internet. Tidak ada permintaan simpan yang dikirim.', {
        httpStatus: null, errorCode: 'CLIENT_OFFLINE',
      });
      showToast('Tidak ada koneksi internet. Transaksi belum disimpan.');
      return false;
    }
    if (!serverDataLoaded) {
      finishDiagnostic('BLOCKED', 'Data server belum siap. Tidak ada permintaan simpan yang dikirim.', {
        httpStatus: null, errorCode: 'SERVER_DATA_NOT_READY',
      });
      showToast('Data toko belum siap. Coba lagi.');
      return false;
    }

    isSavingRef.current = true;
    finishDiagnostic('IN_PROGRESS', 'Memeriksa data toko terbaru sebelum menyimpan.');
    setSyncStatus(s => ({ ...s, isSyncing: true, lastError: null }));

    // 0ms Optimistic UI via TanStack Query cache & React state before Neon append settles
    const previousCacheSnapshot = queryClient.getQueryData<{ payload: TokoSakalaPayload; lastSeq: number; events: ApiEvent[] }>(TOKO_LEDGER_QUERY_KEY);
    void queryClient.cancelQueries({ queryKey: TOKO_LEDGER_QUERY_KEY });
    queryClient.setQueryData(TOKO_LEDGER_QUERY_KEY, {
      payload: nextPayload,
      lastSeq: activeSeq,
      events: ledgerEvents,
    });
    setDocPayload(nextPayload);

    try {
      stage = 'Memuat data toko';
      const remote = await readEvents();
      const remoteLastSeq = remote.reduce((max, event) => Math.max(max, Number(event.seq)), 0);
      observedSeq = remoteLastSeq;

      stage = 'Membandingkan versi data';
      if (remoteLastSeq !== activeSeq) {
        const latestPayload = eventsToPayload(remote.map(toLedgerEvent));
        docPayloadRef.current = latestPayload;
        lastLoadedSeqRef.current = remoteLastSeq;
        setDocPayload(latestPayload);
        setLedgerEvents(remote);
        setLastLoadedSeq(remoteLastSeq);
        setSyncStatus(s => ({ ...s, isSyncing: false, lastSyncedAt: new Date().toISOString(), lastError: 'Data berubah dari perangkat lain' }));
        finishDiagnostic('CONFLICT', 'Ada catatan baru dari perangkat lain. Data terbaru dimuat; silakan ulangi simpan.', {
          httpStatus: null, errorCode: 'STALE_LOCAL_SEQUENCE',
        });
        showToast('Data berubah dari perangkat lain. Data terbaru dimuat; periksa lalu ulangi tindakan.');
        return false;
      }

      stage = 'Menyiapkan catatan transaksi';
      const outgoing = prepareEventsForAppend(
        payloadToEvents(nextPayload, activePayload),
        remote.map(toLedgerEvent),
      );
      eventCount = outgoing.length;
      expectedSeq = activeSeq;

      if (outgoing.length > 0) {
        attemptedEvents = outgoing.map(event => ({
          id: event.id,
          kind: event.kind,
          idempotencyKey: event.idempotencyKey,
          occurredAt: event.occurredAt,
          payload: event.payload,
          supersedesEventId: event.supersedesEventId ?? null,
        }));
        stage = 'Menyimpan catatan ke server';
        appendAttempted = true;
        await appendEventsBatch(activeSeq, outgoing.map(event => ({
          id: event.id,
          kind: event.kind,
          occurredAt: event.occurredAt,
          occurredPrecision: event.occurredPrecision ?? (event.occurredAt === null ? 'NOT_APPLICABLE' : 'INSTANT'),
          idempotencyKey: event.idempotencyKey,
          payload: event.payload,
          supersedesEventId: event.supersedesEventId ?? null,
        })));
      }

      stage = 'Memastikan catatan tersimpan';
      const verifiedRemote = await readEvents();
      const verification = attemptedEvents.length > 0
        ? classifyTransactionRecovery(attemptedEvents, verifiedRemote)
        : 'COMMITTED';
      const verifiedPayload = eventsToPayload(verifiedRemote.map(toLedgerEvent));
      const verifiedLastSeq = verifiedRemote.reduce((max, event) => Math.max(max, Number(event.seq)), 0);
      observedSeq = verifiedLastSeq;
      docPayloadRef.current = verifiedPayload;
      lastLoadedSeqRef.current = verifiedLastSeq;
      setDocPayload(verifiedPayload);
      setLedgerEvents(verifiedRemote);
      setLastLoadedSeq(verifiedLastSeq);
      setSyncStatus(s => ({ ...s, isSyncing: false, lastSyncedAt: new Date().toISOString(), lastError: null }));

      if (verification === 'COMMITTED') {
        finishDiagnostic('SAVED', 'Semua catatan tersimpan dan cocok dengan data toko.', null);
        if (!options?.skipToast) {
          showToast(`${successTitle} tersimpan dan terverifikasi.`);
        }
        return true;
      }

      setServerDataLoaded(false);
      setOwnerAuthenticated(false);
      setOwnerAuthError('Catatan belum cocok dengan data toko di server. Masuk kembali untuk memuat data terbaru.');
      setSyncStatus(s => ({ ...s, isSyncing: false, lastError: 'Hasil transaksi perlu rekonsiliasi' }));
      if (verification === 'NOT_COMMITTED') {
        finishDiagnostic('NOT_SAVED', 'Catatan baru belum ditemukan di server. Pencatatan dikunci sampai data toko dimuat ulang.', {
          httpStatus: null, errorCode: 'LEDGER_READBACK_MISSING',
        });
      } else {
        finishDiagnostic('REVIEW_REQUIRED', 'Sebagian catatan belum lengkap. Pencatatan dikunci sementara untuk mencegah data ganda.', {
          httpStatus: null, errorCode: 'LEDGER_READBACK_CONFLICT',
        });
      }
      showToast('Hasil transaksi belum konsisten. Pencatatan dikunci sampai data toko dimuat ulang.');
      return false;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && error.code === 'OWNER_SESSION_REQUIRED') {
        stage = 'Memeriksa sesi pemilik';
        setOwnerAuthenticated(false);
        setServerDataLoaded(false);
        setDocPayload(createDefaultPayload());
        setLedgerEvents([]);
        setLastLoadedSeq(0);
        setOwnerAuthError('Sesi pemilik berakhir. Masuk kembali untuk melanjutkan.');
        setSyncStatus(s => ({ ...s, isSyncing: false, lastError: 'Sesi pemilik berakhir' }));
        finishDiagnostic('AUTH_REQUIRED', 'Sesi pemilik berakhir. Data bisnis tidak lagi dapat diakses.', sanitizeTransactionFailure(error));
        showToast('Sesi pemilik berakhir. Silakan masuk kembali.');
        return false;
      }

      if (error instanceof ApiError && error.status === 409 && error.code === 'SEQUENCE_CONFLICT') {
        stage = 'Memuat ulang data terbaru';
        try {
          const latest = await readEvents();
          const latestSeq = latest.reduce((max, event) => Math.max(max, Number(event.seq)), 0);
          observedSeq = latestSeq;
          setDocPayload(eventsToPayload(latest.map(toLedgerEvent)));
          setLedgerEvents(latest);
          setLastLoadedSeq(latestSeq);
          setSyncStatus(s => ({ ...s, isSyncing: false, lastSyncedAt: new Date().toISOString(), lastError: 'Data berubah dari perangkat lain' }));
          finishDiagnostic('CONFLICT', 'Data di server sudah berubah dari perangkat lain. Data terbaru dimuat; silakan ulangi tindakan.', sanitizeTransactionFailure(error));
          showToast('Data berubah dari perangkat lain. Data terbaru dimuat; periksa lalu ulangi tindakan.');
        } catch (reloadError) {
          setSyncStatus(s => ({ ...s, isSyncing: false, lastError: 'Konflik data dan gagal memuat ulang' }));
          finishDiagnostic('FAILED', 'Data berubah dan gagal memuat ulang data toko terbaru.', sanitizeTransactionFailure(reloadError));
          showToast('Terjadi konflik data. Muat ulang aplikasi sebelum mencoba lagi.');
        }
        return false;
      }

      if (appendAttempted) {
        stage = 'Memeriksa status simpan di server';
        try {
          const latest = await readEvents();
          const recovery = classifyTransactionRecovery(attemptedEvents, latest);
          const latestPayload = eventsToPayload(latest.map(toLedgerEvent));
          const latestSeq = latest.reduce((max, event) => Math.max(max, Number(event.seq)), 0);
          observedSeq = latestSeq;
          setDocPayload(latestPayload);
          setLedgerEvents(latest);
          setLastLoadedSeq(latestSeq);
          setSyncStatus(s => ({ ...s, isSyncing: false, lastSyncedAt: new Date().toISOString(), lastError: null }));

          if (recovery === 'COMMITTED') {
            finishDiagnostic('RECOVERY_COMMITTED', 'Sinyal sempat putus, tetapi seluruh catatan sudah tersimpan di server.', sanitizeTransactionFailure(error));
            showToast(`${successTitle} berhasil tersimpan.`);
            return true;
          }
          if (recovery === 'NOT_COMMITTED') {
            finishDiagnostic('RECOVERY_NOT_COMMITTED', 'Catatan belum masuk ke server. Data terbaru sudah dimuat; coba simpan lagi.', sanitizeTransactionFailure(error));
            showToast('Transaksi belum tercatat di server. Data terbaru sudah dimuat; periksa lalu coba lagi.');
            return false;
          }

          setServerDataLoaded(false);
          setOwnerAuthenticated(false);
          setOwnerAuthError('Sebagian catatan belum cocok dengan data server. Masuk kembali untuk memuat data terbaru.');
          setSyncStatus(s => ({ ...s, isSyncing: false, lastError: 'Hasil transaksi perlu rekonsiliasi' }));
          finishDiagnostic('REVIEW_REQUIRED', 'Sebagian catatan berbeda dengan data server. Pencatatan dikunci sementara.', {
            httpStatus: null, errorCode: 'LEDGER_PARTIAL_OR_CONFLICT',
          });
          showToast('Hasil transaksi belum konsisten. Akses pencatatan dikunci sampai data server dimuat ulang.');
          return false;
        } catch (recoveryError) {
          setServerDataLoaded(false);
          setOwnerAuthenticated(false);
          setOwnerAuthError('Hasil transaksi belum dapat diverifikasi. Masuk kembali setelah koneksi pulih agar data server dimuat ulang sebelum pencatatan dilanjutkan.');
          setSyncStatus(s => ({ ...s, isSyncing: false, lastError: 'Hasil transaksi belum dapat diverifikasi' }));
          finishDiagnostic('RECOVERY_FAILED', 'Data toko tidak dapat dibaca setelah koneksi terganggu. Status simpan belum pasti.', sanitizeTransactionFailure(recoveryError));
          showToast('Status transaksi belum dapat dipastikan. Pencatatan dikunci sementara; masuk kembali setelah koneksi pulih.');
          return false;
        }
      }

      if (previousCacheSnapshot) {
        queryClient.setQueryData(TOKO_LEDGER_QUERY_KEY, previousCacheSnapshot);
      }
      setDocPayload(activePayload);
      setSyncStatus(s => ({ ...s, isSyncing: false, lastError: 'Perubahan belum tersimpan' }));
      finishDiagnostic('FAILED', 'Permintaan gagal sebelum simpan selesai. Tidak ada perubahan tersimpan.', sanitizeTransactionFailure(error));
      showToast(`Gagal menyimpan: ${error instanceof Error ? error.message : 'Periksa koneksi lalu coba lagi.'}`);
      return false;
    } finally {
      isSavingRef.current = false;
    }
  };

  const sampleStats = useMemo(() => {
    const pCount = (docPayload.products || []).filter(p => p.isSample).length;
    const buyCount = (docPayload.purchaseRecords || []).filter(p => p.isSample).length;
    const smCount = (docPayload.stockMovements || []).filter(p => p.isSample).length;
    const expCount = (docPayload.expenses || []).filter(p => p.isSample).length;
    const incCount = (docPayload.otherIncomes || []).filter(p => p.isSample).length;
    const depCount = (docPayload.deposits || []).filter(p => p.isSample).length;
    const total = pCount + buyCount + smCount + expCount + incCount + depCount;
    return { count: total, products: pCount, transactions: total - pCount };
  }, [docPayload]);

  const handleLoadSampleData = async () => {
    const nextPayload = seedSampleData(docPayload);
    const ok = await executeSaveTransaction(nextPayload, 'Data contoh');
    if (ok) {
      showToast('Data contoh 1 minggu (25 barang) berhasil dimuat!');
    }
  };

  const handleConfirmDeleteSample = async () => {
    const nextPayload = removeSampleData(docPayload);
    setShowDeleteSampleModal(false);
    const ok = await executeSaveTransaction(nextPayload, 'Semua data contoh');
    if (ok) {
      showToast('Semua data contoh berhasil dihapus!');
    }
  };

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

  const depositCycles = useMemo(() => {
    return buildDepositCycles(docPayload, catalogList);
  }, [docPayload, catalogList]);

  const depositReadiness = useMemo(() => {
    return getDepositReadinessStatus(docPayload, catalogList, storeSummary);
  }, [docPayload, catalogList, storeSummary]);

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
      setCardDraftUnitsPerPack(existing.unitsPerPack ?? (existing.unit === 'pcs' ? 1 : Math.max(1, prod.packSize)));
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
          el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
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
      const unitsPer = isKemasan ? Math.max(1, prod.packSize > 1 ? prod.packSize : cardDraftUnitsPerPack) : 1;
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

  const quickCheckProductWithUndo = (productId: string, productName: string, currentAvailable: number) => {
    const wasChecked = checkedTodayIds.has(productId);
    const prevCount = stockCounts[productId];
    setCheckedTodayIds((prev) => new Set(prev).add(productId));
    setStockCounts((prev) => ({
      ...prev,
      [productId]: prev[productId] ?? currentAvailable,
    }));
    toast.success(`${productName} ditandai Sudah Dicek ✓`, {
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
    toast.success(`${label || 'Item'} dihapus dari keranjang.`, {
      action: {
        label: 'Undo',
        onClick: () => {
          setPurchaseCart((prev) => (prev.some((c) => c.productId === removedItem.productId) ? prev : [...prev, removedItem]));
        },
      },
    });
  };

  const requestRemoveCartItems = (productIds: string[], label?: string) => {
    if (productIds.length === 0) return;
    setConfirmActionSheet({
      title: productIds.length === 1 ? 'Hapus dari Keranjang?' : `Hapus ${productIds.length} Item Keranjang?`,
      message: productIds.length === 1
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

  const requestArchiveProducts = (productIds: string[], label?: string) => {
    if (productIds.length === 0) return;
    setConfirmActionSheet({
      title: productIds.length === 1 ? 'Nonaktifkan dari Katalog?' : `Nonaktifkan ${productIds.length} Produk?`,
      message: productIds.length === 1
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
          productIds.length === 1 ? `${label || 'Produk'} dinonaktifkan` : `${productIds.length} produk dinonaktifkan`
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
      title: productIds.length === 1 ? 'Aktifkan Kembali Produk?' : `Aktifkan ${productIds.length} Produk?`,
      message: productIds.length === 1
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
          productIds.length === 1 ? `${label || 'Produk'} diaktifkan` : `${productIds.length} produk diaktifkan`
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
          productIds.length === 1 ? `Produk ${label || ''} dihapus` : `${productIds.length} produk dihapus`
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
          setDiscountCounts((prev) => {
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
      showToast('Cek stok berada di periode yang sudah ditutup. Gunakan Tutup & Koreksi di menu Laporan.');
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
      title: targets.length === 1 ? `Urungkan Cek ${summaryLabel || 'Stok'}?` : `Urungkan ${targets.length} Cek Stok Terpilih?`,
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
          targets.length === 1 ? `Pembatalan cek stok ${summaryLabel || ''}`.trim() : `Pembatalan ${targets.length} cek stok`
        );
        if (ok) {
          setStockCounts((prev) => {
            const next = { ...prev };
            affectedProductIds.forEach((pid) => delete next[pid]);
            return next;
          });
          setDiscountCounts((prev) => {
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
          setDetailModal(null);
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
      showToast('Catatan berada di periode yang sudah ditutup. Gunakan Tutup & Koreksi di menu Laporan.');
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

    const restoredPayload: TokoSakalaPayload = {
      ...base,
      purchaseRecords: mergeUniqueById(removedEntries.purchases, base.purchaseRecords || []),
      stockMovements: mergeUniqueById(removedEntries.stockMovements, base.stockMovements || []),
      salesRecords: mergeUniqueById(removedEntries.salesRecords, base.salesRecords || []),
      expenses: mergeUniqueById(removedEntries.expenses, base.expenses || []),
      otherIncomes: mergeUniqueById(removedEntries.otherIncomes, base.otherIncomes || []),
      deposits: mergeUniqueById(removedEntries.deposits, base.deposits || []),
      ownerWithdrawals: mergeUniqueById(removedEntries.ownerWithdrawals, base.ownerWithdrawals || []),
    };

    await executeSaveTransaction(restoredPayload, 'Catatan riwayat dipulihkan');
  };

  const executeVoidHistoryTargets = async (
    targets: readonly HistoryCancellationTarget[],
    summaryLabel?: string
  ) => {
    const result = cancelHistoryEntriesCleanly(docPayloadRef.current, targets);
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
      setDetailModal(null);

      toast.success(
        targets.length === 1
          ? `${summaryLabel || 'Catatan'} dihapus dari riwayat.`
          : `${result.removedCount} catatan dihapus dari riwayat.`,
        {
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
    const preflight = cancelHistoryEntriesCleanly(docPayloadRef.current, targets);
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

  const handleSaveAllCartPurchases = async () => {
    if (purchaseCart.length === 0) return;
    const hasZero = purchaseCart.some((c) => c.totalCost <= 0);
    if (hasZero) {
      showToast('Isi total nota');
      return;
    }

    const nowIso = resolvePurchaseOccurredAtIso();
    const closedPeriod = findClosedPeriodForDate(docPayload.closedPeriods, nowIso);
    if (closedPeriod) {
      showToast('Tanggal nota belanja berada di periode yang sudah ditutup. Pilih tanggal lain.');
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
    const ok = await executeSaveTransaction(nextPayload, `${purchaseCart.length} belanja tersimpan${dateSuffix}`);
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

  const handleUpdateSellingPrice = async (newPrice: number) => {
    if (newPrice <= 0) return;
    const existsInCustom = (docPayload.products || []).some(p => p.id === selectedProduct.id);
    let updatedProducts: typeof docPayload.products;
    if (existsInCustom) {
      updatedProducts = (docPayload.products || []).map(p =>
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
      setSelectedProduct(prev => ({ ...prev, sellingPricePerUnit: newPrice }));
      setShowPriceCheckModal(false);
    }
  };

  const formatPhysicalBreakdown = (units: number, packSize: number, unitLabel: string): string | null => {
    if (packSize <= 1 || units <= 0) return null;
    const packName = extractPackUnitLabel(unitLabel);
    const packs = Math.floor(units / packSize);
    const remainder = units % packSize;
    if (packs <= 0) return null;
    if (remainder === 0) return `${packs} ${packName} pas`;
    return `${packs} ${packName} + ${remainder} pcs`;
  };

  const openCatatForProduct = (prod: ProductItem) => {
    setCatatCategory('Semua');
    setCatatSearch('');
    navigateToScreen('catat');
    setTimeout(() => {
      handleOpenProductCard(prod);
    }, 30);
  };

  const openCheckStockForProduct = (prod: ProductItem) => {
    setStokTab('CEK');
    setStokCategory('Semua');
    setStokStatusFilter('SEMUA');
    setStokSearch(prod.name);
    navigateToScreen('stok');
  };

  const openQuickRestokModal = (prod: ProductItem, suggestedPcs?: number) => {
    const usePcs = suggestedPcs !== undefined && suggestedPcs > 0 && (prod.packSize <= 1 || suggestedPcs % prod.packSize !== 0);
    const initialUnit: 'kemasan' | 'pcs' = usePcs ? 'pcs' : (prod.packSize > 1 ? 'kemasan' : 'pcs');
    const initialQty = suggestedPcs && suggestedPcs > 0
      ? (initialUnit === 'kemasan' ? Math.max(1, Math.round(suggestedPcs / prod.packSize)) : suggestedPcs)
      : 1;
    const avgCostPerPcs = getProductAverageUnitCost(prod.id, docPayload, catalogList);
    const packCost = prod.costPerPack ?? (avgCostPerPcs !== null ? avgCostPerPcs * prod.packSize : null);
    const defaultCost = packCost !== null && packCost > 0
      ? (initialUnit === 'kemasan' ? initialQty * packCost : Math.round((initialQty * packCost) / prod.packSize))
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
    const closedPeriod = findClosedPeriodForDate(docPayload.closedPeriods, nowIso);
    if (closedPeriod) {
      showToast('Tanggal hari ini berada di periode yang sudah ditutup.');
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

  const resetProductModalFields = () => {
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
    setNewProdDiscountDay(null);
    setNewProdDiscountPerUnit('');
    setNewProdInitialStock('');
  };

  const openAddProductModal = () => {
    resetProductModalFields();
    setShowAddProductModal(true);
  };

  const openEditProductModal = (prod: ProductItem) => {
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

    setNewProdPackSize(Math.max(1, prod.packSize || 1));
    setNewProdPurchasePacks(0);
    const hasKnownCost = prod.costPerPack !== null && prod.costPerPack !== undefined;
    setNewProdIsCostUnknown(!hasKnownCost);
    setNewProdCostPerPack(hasKnownCost ? String(prod.costPerPack) : '');
    setNewProdSellingPrice(String(prod.sellingPricePerUnit));
    setNewProdDiscountDay(prod.discountDay ?? null);
    setNewProdDiscountPerUnit(prod.discountPerUnit ? String(prod.discountPerUnit) : '');
    setNewProdInitialStock('');
    setShowAddProductModal(true);
  };

  const handleSaveProduct = async (afterSave: 'stay' | 'catat' = 'stay') => {
    const trimmedName = newProdName.trim();
    if (!trimmedName) {
      showToast('Nama produk tidak boleh kosong.');
      return;
    }
    const exists = catalogList.some(
      (p) => p.id !== editingProductId && p.name.toLowerCase() === trimmedName.toLowerCase()
    );
    if (exists) {
      showToast('Produk dengan nama tersebut sudah ada.');
      return;
    }
    const packSize = Math.max(1, Number(newProdPackSize) || 1);
    const sellingPrice = Math.max(0, parseRupiahInput(newProdSellingPrice));
    const costPerPack = newProdIsCostUnknown || !newProdCostPerPack.trim()
      ? null
      : Math.max(0, parseRupiahInput(newProdCostPerPack));
    const normalizedUnit = newProdPreset === 'Eceran (1 pcs)' || packSize === 1
      ? (newProdUnit.trim() || 'Pcs')
      : buildNormalizedUnitString(newProdUnit || newProdPreset, packSize);

    const discountAmount = newProdDiscountDay ? Math.max(0, parseRupiahInput(newProdDiscountPerUnit)) : 0;
    if (newProdDiscountDay && discountAmount <= 0) {
      showToast('Isi nominal potongan diskon atau pilih Tidak ada diskon.');
      return;
    }

    const totalUnitsFromPacks = Math.max(0, newProdPurchasePacks) * packSize;
    const initialStockUnits = !editingProductId
      ? (newProdInitialStock.trim() !== ''
        ? Math.max(0, parseRupiahInput(newProdInitialStock))
        : totalUnitsFromPacks)
      : 0;

    const existingRecord = editingProductId
      ? (docPayload.products || []).find((p) => p.id === editingProductId)
      : undefined;

    const savedProduct = {
      ...(existingRecord ?? {}),
      id: editingProductId || `prod-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
      name: trimmedName,
      category: newProdCategory,
      unit: normalizedUnit,
      packSize,
      costPerPack,
      sellingPricePerUnit: sellingPrice,
      icon: newProdIcon || '📦',
      active: existingRecord?.active ?? true,
      discountDay: newProdDiscountDay ?? null,
      discountPerUnit: newProdDiscountDay ? discountAmount : null,
    };

    const nextProducts = editingProductId
      ? (docPayload.products || []).some((p) => p.id === editingProductId)
        ? (docPayload.products || []).map((p) => (p.id === editingProductId ? savedProduct : p))
        : [...(docPayload.products || []), savedProduct]
      : [...(docPayload.products || []), savedProduct];

    const openingMovement: StockMovementRecord[] = initialStockUnits > 0
      ? [{
          id: `mov-init-${savedProduct.id}-${Date.now()}`,
          occurredAt: new Date().toISOString(),
          productId: savedProduct.id,
          type: 'CHECK_ADJUSTMENT',
          quantity: initialStockUnits,
          unit: 'pcs',
          notes: `Stok awal fisik saat daftar produk: ${initialStockUnits} pcs`,
        }]
      : [];

    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      products: nextProducts,
      stockMovements: [...openingMovement, ...(docPayload.stockMovements || [])],
    };

    const ok = await executeSaveTransaction(
      nextPayload,
      editingProductId
        ? `Produk ${trimmedName} berhasil diperbarui`
        : initialStockUnits > 0
        ? `Produk ${trimmedName} & stok awal ${initialStockUnits} pcs tersimpan`
        : `Produk ${trimmedName} berhasil didaftarkan`
    );
    if (ok) {
      resetProductModalFields();
      setShowAddProductModal(false);
      setSelectedProduct(savedProduct);
      if (afterSave === 'catat') {
        openCatatForProduct(savedProduct);
      }
    }
  };

  const handleSaveStockCheck = async () => {
    const nowIso = new Date().toISOString();
    const entries = Object.entries(stockCounts).filter(
      ([_, count]) => count !== null && count !== undefined
    );

    if (entries.length === 0) {
      showToast('Belum ada item sisa fisik yang diisi untuk disimpan.');
      return;
    }

    const newMovements: typeof docPayload.stockMovements = [];
    const newSales: typeof docPayload.salesRecords = [];
    let totalPcsSold = 0;
    let totalSalesRevenue = 0;
    let totalCogs = 0;
    let itemsCounted = 0;
    let openingStockCount = 0;

    for (const [pId, count] of entries) {
      const prod = catalogList.find(c => c.id === pId);
      if (!prod) continue;
      itemsCounted++;
      const currentAvailable = storeSummary.stockByProduct.get(pId)?.availableUnits ?? 0;
      const physicalCount = Number(count);
      const isInitial = !hasRecordedStock(pId);

      if (isInitial) {
        openingStockCount++;
      }

      const discountSoldVal = discountCounts[pId] !== undefined && discountCounts[pId] !== null ? Number(discountCounts[pId]) : null;
      const calculatedSoldUnits = !isInitial && physicalCount < currentAvailable
        ? currentAvailable - physicalCount
        : 0;
      if (discountSoldVal !== null && discountSoldVal > calculatedSoldUnits) {
        showToast(`Jumlah terjual saat diskon untuk ${prod.name} tidak boleh melebihi ${calculatedSoldUnits} pcs.`);
        return;
      }

      newMovements.push({
        id: `mov-stock-${pId}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        occurredAt: nowIso,
        productId: pId,
        type: 'CHECK_ADJUSTMENT' as const,
        quantity: physicalCount,
        unit: 'pcs',
        discountSoldUnits: discountSoldVal,
        notes: isInitial
          ? `Stok awal fisik: ${physicalCount} pcs`
          : `Cek fisik sisa stok: ${physicalCount} pcs (catatan: ${currentAvailable} pcs)`,
      });

      // Penjualan HANYA dihitung jika barang BUKAN stok awal dan physicalCount < currentAvailable
      if (!isInitial && physicalCount < currentAvailable) {
        const soldUnits = currentAvailable - physicalCount;
        const totalSalesValue = soldUnits * prod.sellingPricePerUnit;
        const latestUnitCost = getProductAverageUnitCost(pId, docPayload, catalogList);

        totalPcsSold += soldUnits;
        totalSalesRevenue += totalSalesValue;
        if (latestUnitCost !== null) {
          totalCogs += soldUnits * latestUnitCost;
        }

        newSales.push({
          id: `sale-${pId}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          occurredAt: nowIso,
          productId: pId,
          soldUnits,
          unitSellingPrice: prod.sellingPricePerUnit,
          totalSalesValue,
          isCalculatedFromStockCheck: true,
        });
      }
    }

    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      stockMovements: [...newMovements, ...docPayload.stockMovements],
      salesRecords: [...newSales, ...docPayload.salesRecords],
    };

    const ok = await executeSaveTransaction(
      nextPayload,
      `Pemeriksaan sisa stok (${itemsCounted} barang)`
    );
    if (ok) {
      let notes = '';
      if (openingStockCount > 0) {
        notes = `${openingStockCount} barang disimpan sebagai stok awal. Penjualan mulai dihitung pada cek berikutnya.${totalPcsSold > 0 ? ` ${totalPcsSold} pcs terjual dari barang lain.` : ''}`;
      } else if (totalPcsSold > 0) {
        notes = `${totalPcsSold} pcs terjual dihitung otomatis dari selisih catatan dan fisik.`;
      } else {
        notes = 'Sisa fisik sesuai atau lebih besar dari catatan. Tidak ada penjualan yang dihitung.';
      }

      setSaveResultModal({
        isOpen: true,
        title: 'Hasil Cek Sisa Stok Disimpan',
        itemsChecked: itemsCounted,
        unitsSold: totalPcsSold,
        salesRevenue: totalSalesRevenue,
        cogsKnown: totalCogs,
        grossProfit: totalSalesRevenue - totalCogs,
        certainty: storeSummary.certainty,
        notes,
      });

      // Tandai item yang sudah dicek hari ini, dan jangan reset hitungan kembali ke 0
      const newlyChecked = new Set(checkedTodayIds);
      entries.forEach(([pId]) => newlyChecked.add(pId));
      setCheckedTodayIds(newlyChecked);
      if (typeof window !== 'undefined') {
        window.history.replaceState(
          { screen: 'stok', committed: 'stock_check' },
          '',
          window.location.pathname + window.location.search
        );
      }
    }
  };

  const handleSaveDeposit = async () => {
    const isCashCounted = receivedAmountInput !== null;
    if (!isCashCounted) {
      showToast('Harap isi nominal uang fisik terlebih dahulu.');
      return;
    }

    const actualReceived = receivedAmount;
    const expected = storeSummary.expectedDeposit;
    const discrepancy = actualReceived - expected;
    const depositItem: DepositRecord = {
      id: `dep-${Date.now()}`,
      occurredAt: depositDateIso || new Date().toISOString(),
      expectedAmount: expected,
      receivedAmount: actualReceived,
      discrepancy,
      notes: depositNote.trim() ? `${depositDate} - ${depositNote.trim()}` : depositDate,
    };

    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      deposits: [depositItem, ...docPayload.deposits],
    };

    const ok = await executeSaveTransaction(nextPayload, 'Setoran karyawan');
    if (ok) {
      const depositNumber = (docPayload.deposits?.length || 0) + 1;
      setActiveReceiptData({
        depositNumber,
        occurredAt: depositItem.occurredAt,
        expectedAmount: expected,
        receivedAmount: actualReceived,
        discrepancy,
        grossSalesAfterDiscount: storeSummary.untungKotor.min,
        otherIncomeTotal: storeSummary.otherIncomeTotal,
        expensesLaci: storeSummary.expensesLaci,
        notes: depositItem.notes,
      });
      setShowReceiptSheet(true);
      setDepositNote('');
      setShowDepositNoteInput(false);
      setReceivedAmountInput(null);
      navigateToScreen('beranda', { replace: true });
    }
  };

  const saveExpenseRecord = async (params: {
    description: string;
    amount: number;
    sourceMoney: 'LACI' | 'PRIBADI';
    occurredAt?: string;
  }): Promise<boolean> => {
    const trimmed = params.description.trim();
    if (!trimmed) {
      showToast('Nama pengeluaran tidak boleh kosong.');
      return false;
    }
    if (params.amount <= 0) {
      showToast('Nominal pengeluaran harus lebih besar dari Rp 0.');
      return false;
    }
    const targetIso = params.occurredAt || new Date().toISOString();
    if (findClosedPeriodForDate(docPayload.closedPeriods, targetIso)) {
      showToast('Tanggal transaksi berada di periode yang sudah ditutup.');
      return false;
    }

    const newExpense: ExpenseRecord = {
      id: `exp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      occurredAt: targetIso,
      description: trimmed,
      amount: params.amount,
      sourceMoney: params.sourceMoney,
    };

    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      expenses: [newExpense, ...docPayload.expenses],
    };

    return executeSaveTransaction(nextPayload, `Biaya: ${trimmed}`);
  };

  const handleQuickCatatPurchase = async (params: {
    productId: string;
    qty: number;
    unit: 'kemasan' | 'pcs';
    unitsPerPack: number;
    totalCost: number;
    sourceMoney: 'SETORAN' | 'PRIBADI';
    occurredAt: string;
    notes: string;
  }): Promise<boolean> => {
    const prod = catalogList.find((p) => p.id === params.productId);
    if (!prod) {
      showToast('Pilih barang terlebih dahulu.');
      return false;
    }
    if (findClosedPeriodForDate(docPayload.closedPeriods, params.occurredAt)) {
      showToast('Tanggal transaksi berada di periode yang sudah ditutup.');
      return false;
    }
    const pieces = params.qty * params.unitsPerPack;
    const newMovement: StockMovementRecord = {
      id: `mov-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      occurredAt: params.occurredAt,
      productId: prod.id,
      type: 'IN_PURCHASE',
      quantity: pieces,
      unit: 'pcs',
      notes: params.notes || `Belanja cepat ${params.qty} ${params.unit === 'pcs' ? 'pcs' : extractPackUnitLabel(prod.unit)}`,
    };
    const newPurchase: PurchaseRecord = {
      id: `purch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      occurredAt: params.occurredAt,
      productId: prod.id,
      packs: params.qty,
      unitsPerPack: params.unitsPerPack,
      totalCost: params.totalCost,
      sourceMoney: params.sourceMoney,
    };
    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      purchaseRecords: [newPurchase, ...docPayload.purchaseRecords],
      stockMovements: [newMovement, ...docPayload.stockMovements],
    };
    return executeSaveTransaction(nextPayload, `Belanja ${prod.name} (+${pieces} pcs)`);
  };

  const handleQuickCatatDamage = async (params: {
    productId: string;
    quantity: number;
    reason: string;
    occurredAt: string;
  }): Promise<boolean> => {
    const prod = catalogList.find((p) => p.id === params.productId);
    if (!prod) {
      showToast('Pilih barang terlebih dahulu.');
      return false;
    }
    const available = storeSummary.stockByProduct.get(prod.id)?.availableUnits ?? 0;
    if (available <= 0) {
      showToast(`Stok ${prod.name} masih 0 pcs.`);
      return false;
    }
    if (params.quantity > available) {
      showToast(`Jumlah rusak (${params.quantity} pcs) melebihi stok tersedia (${available} pcs).`);
      return false;
    }
    if (findClosedPeriodForDate(docPayload.closedPeriods, params.occurredAt)) {
      showToast('Tanggal transaksi berada di periode yang sudah ditutup.');
      return false;
    }
    const newMovement: StockMovementRecord = {
      id: `mov-loss-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      occurredAt: params.occurredAt,
      productId: prod.id,
      type: 'LOSS_DAMAGE',
      quantity: params.quantity,
      unit: 'pcs',
      notes: `Barang rusak: ${params.reason}`,
    };
    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      stockMovements: [newMovement, ...(docPayload.stockMovements || [])],
    };
    return executeSaveTransaction(nextPayload, `Barang rusak: ${prod.name} (-${params.quantity} pcs)`);
  };

  const handleQuickCatatOwnerWithdrawal = async (params: {
    amount: number;
    notes: string;
    occurredAt: string;
  }): Promise<boolean> => {
    if (params.amount <= 0) {
      showToast('Nominal pengambilan harus lebih besar dari Rp 0.');
      return false;
    }
    if (findClosedPeriodForDate(docPayload.closedPeriods, params.occurredAt)) {
      showToast('Tanggal transaksi berada di periode yang sudah ditutup.');
      return false;
    }
    const newWd: OwnerWithdrawalRecord = {
      id: `wd-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      occurredAt: params.occurredAt,
      amount: params.amount,
      notes: params.notes || 'Pengambilan pemilik',
    };
    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      ownerWithdrawals: [newWd, ...(docPayload.ownerWithdrawals || [])],
    };
    return executeSaveTransaction(nextPayload, `Ambil Prive: Rp ${new Intl.NumberFormat('id-ID').format(params.amount)}`);
  };

  const handleSaveExpense = async () => {
    const nominal = parseRupiahInput(expenseAmountStr) || expenseAmount;
    const ok = await saveExpenseRecord({
      description: expenseName,
      amount: nominal,
      sourceMoney: expenseSourceMoney,
    });
    if (ok) {
      setExpenseName('');
      setExpenseAmount(0);
      setExpenseAmountStr('');
    }
  };

  const saveOtherIncomeRecord = async (params: {
    name: string;
    nominal: number;
    quantity: number;
    notes?: string;
    occurredAt?: string;
  }): Promise<boolean> => {
    const trimmed = params.name.trim();
    if (!trimmed) {
      showToast('Nama pemasukan tidak boleh kosong.');
      return false;
    }
    if (params.nominal <= 0) {
      showToast('Nominal per kali harus lebih besar dari Rp 0.');
      return false;
    }
    const targetIso = params.occurredAt || new Date().toISOString();
    if (findClosedPeriodForDate(docPayload.closedPeriods, targetIso)) {
      showToast('Tanggal transaksi berada di periode yang sudah ditutup.');
      return false;
    }
    const qty = Math.max(1, params.quantity);
    const totalAmount = params.nominal * qty;

    const newRecord: OtherIncomeRecord = {
      id: `inc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      occurredAt: targetIso,
      name: trimmed,
      nominal: params.nominal,
      quantity: qty,
      totalAmount,
      notes: params.notes?.trim() || undefined,
    };

    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      otherIncomes: [newRecord, ...(docPayload.otherIncomes || [])],
    };

    return executeSaveTransaction(
      nextPayload,
      `Pemasukan lain: ${trimmed} (${qty}x = Rp ${new Intl.NumberFormat('id-ID').format(totalAmount)})`
    );
  };

  const handleSaveOtherIncome = async () => {
    const ok = await saveOtherIncomeRecord({
      name: otherIncomeName,
      nominal: parseRupiahInput(otherIncomeNominalStr),
      quantity: otherIncomeQty,
      notes: otherIncomeNotes,
    });
    if (ok) {
      setOtherIncomeName('');
      setOtherIncomeNominalStr('');
      setOtherIncomeQty(1);
      setOtherIncomeNotes('');
    }
  };

  const openDirectCorrection = (target: { type: CorrectionType; targetId: string; title: string }) => {
    const record = findTargetRecord(docPayload, target.type, target.targetId);
    const fieldName = getCorrectionFieldName(target.type);
    const current = record?.[fieldName];
    setDetailModal(null);
    setDirectCorrectionTarget(target);
    setDirectCorrectionValue(current === undefined || current === null ? '' : String(current));
    setDirectCorrectionReason('');
    setDirectCorrectionError(null);
  };

  const handleSaveDirectCorrection = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!directCorrectionTarget) return;
    setDirectCorrectionError(null);

    const result = buildImmutableCorrectionSubmission({
      payload: docPayload,
      ledgerEvents,
      catalog: catalogList,
      correctionType: directCorrectionTarget.type,
      targetId: directCorrectionTarget.targetId,
      rawNewValue: directCorrectionValue,
      reason: directCorrectionReason,
    });

    if (!result.ok) {
      setDirectCorrectionError(result.error);
      return;
    }

    const saved = await executeSaveTransaction(
      result.nextPayload,
      `Koreksi ${getCorrectionTypeLabel(directCorrectionTarget.type)}`
    );
    if (saved) {
      setDirectCorrectionTarget(null);
      setDirectCorrectionValue('');
      setDirectCorrectionReason('');
      setDirectCorrectionError(null);
    } else {
      setDirectCorrectionError('Koreksi belum tersimpan. Periksa koneksi lalu coba lagi.');
    }
  };

  const handleSaveDamagedProduct = async () => {
    const prod = catalogList.find(p => p.id === damageProductId);
    if (!prod) {
      showToast('Pilih barang terlebih dahulu.');
      return;
    }
    const available = storeSummary.stockByProduct.get(damageProductId)?.availableUnits ?? 0;
    if (available <= 0) {
      showToast(`Stok ${prod.name} masih 0 pcs. Pilih barang yang masih memiliki stok.`);
      return;
    }
    const qty = Math.max(1, damageQty);
    if (qty > available) {
      showToast(`Jumlah rusak (${qty} pcs) melebihi stok yang tersedia (${available} pcs).`);
      return;
    }

    const nowIso = new Date().toISOString();
    const newMovement = {
      id: `mov-loss-${Date.now()}`,
      occurredAt: nowIso,
      productId: damageProductId,
      type: 'LOSS_DAMAGE' as const,
      quantity: qty,
      unit: 'pcs',
      notes: `Barang rusak: ${damageReason}`,
    };

    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      stockMovements: [newMovement, ...(docPayload.stockMovements || [])],
    };

    const ok = await executeSaveTransaction(
      nextPayload,
      `Barang rusak: ${prod.name} (-${qty} pcs, ${damageReason})`
    );
    if (ok) {
      setShowDamageModal(false);
      setDamageQty(1);
      setDamageReason('rusak');
    }
  };

  const handleSaveWithdrawal = async () => {
    const nominal = parseRupiahInput(withdrawAmountStr);
    if (nominal <= 0) {
      showToast('Nominal pengambilan harus lebih besar dari Rp 0.');
      return;
    }

    const newWd: OwnerWithdrawalRecord = {
      id: `wd-${Date.now()}`,
      occurredAt: new Date().toISOString(),
      amount: nominal,
      notes: withdrawNote.trim() || 'Pengambilan pemilik',
    };

    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      ownerWithdrawals: [newWd, ...(docPayload.ownerWithdrawals || [])],
    };

    const ok = await executeSaveTransaction(
      nextPayload,
      `Ambil Uang Pribadi: Rp ${new Intl.NumberFormat('id-ID').format(nominal)}`
    );
    if (ok) {
      setShowWithdrawModal(false);
      setWithdrawAmountStr('');
      setWithdrawNote('');
    }
  };

  const showToast = (msg: string) => {
    const isPositive = /tersimpan|berhasil|dimuat|dipulihkan|tersinkron|cocok|disalin|terhubung|ditandai|dihapus|dinonaktifkan/i.test(msg);
    const isError = /gagal|tidak boleh|harus|putus|terputus|konflik|habis masa|berakhir/i.test(msg);
    if (isError) {
      toast.error(msg);
    } else if (isPositive) {
      toast.success(msg);
    } else {
      toast(msg);
    }
  };


  const tabSwipeGestures = useNativeGestures({
    swipeThresholdPx: 56,
    onSwipeLeft: () => {
      if (stokTab === 'KATALOG') setStokTab('CEK');
    },
    onSwipeRight: () => {
      if (stokTab === 'CEK') setStokTab('KATALOG');
    },
  });

  const guardedTabSwipeProps = {
    ...tabSwipeGestures.gestureProps,
    onTouchStart: (e: ReactTouchEvent<HTMLElement>) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          '.swipe-card-shell, .temporal-headline-bar, .intel-strip-grid, .stock-corner-fab, .stock-corner-fab-docked, .bulk-floating-bar, input, textarea, select',
        )
      ) {
        return;
      }
      tabSwipeGestures.gestureProps.onTouchStart(e);
    },
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          '.swipe-card-shell, .temporal-headline-bar, .intel-strip-grid, .stock-corner-fab, .stock-corner-fab-docked, .bulk-floating-bar, input, textarea, select',
        )
      ) {
        return;
      }
      tabSwipeGestures.gestureProps.onPointerDown(e);
    },
  };

  const setoranNominalHoldGestures = useNativeGestures({
    onHold: () => {
      const targetNominal = receivedAmountInput ?? expectedAmount;
      const formatted = new Intl.NumberFormat('id-ID').format(targetNominal);
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(String(targetNominal)).catch(() => {});
      }
      toast.success(`Nominal Rp ${formatted} disalin ke papan klip.`, {
        action: {
          label: 'Reset 0',
          onClick: () => setReceivedAmountInput(0),
        },
      });
    },
  });

  const guardedSetoranHoldProps = {
    ...setoranNominalHoldGestures.gestureProps,
    onTouchStart: (e: ReactTouchEvent<HTMLElement>) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, button')) return;
      setoranNominalHoldGestures.gestureProps.onTouchStart(e);
    },
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, button')) return;
      setoranNominalHoldGestures.gestureProps.onPointerDown(e);
    },
  };

  const fabGestures = useNativeGestures({
    swipeThresholdPx: 36,
    onSwipeRight: () => {
      setFabDocked(true);
      toast.success('Tombol simpan diringkas ke tepi kanan. Ketuk untuk membuka lagi.');
    },
    onHold: () => {
      setShowFabActionSheet(true);
    },
  });

  useEffect(() => {
    setMountedLazySheets((prev) => {
      const nextCatat = prev.catat || showCatatSheet;
      const nextReceipt = prev.receipt || showReceiptSheet;
      const nextPack = prev.pack || showPackPickerSheet;
      const nextKatalogFilter = prev.katalogFilter || showKatalogFilterSheet;
      const nextStokFilter = prev.stokFilter || showStokFilterSheet;
      const nextCatatFilter = prev.catatFilter || showCatatFilterSheet;
      const nextRiwayatFilter = prev.riwayatFilter || showRiwayatFilterSheet;
      const nextTimelineFilter = prev.timelineFilter || showTimelineFilterSheet;
      if (
        nextCatat === prev.catat &&
        nextReceipt === prev.receipt &&
        nextPack === prev.pack &&
        nextKatalogFilter === prev.katalogFilter &&
        nextStokFilter === prev.stokFilter &&
        nextCatatFilter === prev.catatFilter &&
        nextRiwayatFilter === prev.riwayatFilter &&
        nextTimelineFilter === prev.timelineFilter
      ) {
        return prev;
      }
      return {
        catat: nextCatat,
        receipt: nextReceipt,
        pack: nextPack,
        katalogFilter: nextKatalogFilter,
        stokFilter: nextStokFilter,
        catatFilter: nextCatatFilter,
        riwayatFilter: nextRiwayatFilter,
        timelineFilter: nextTimelineFilter,
      };
    });
  }, [
    showCatatSheet,
    showReceiptSheet,
    showPackPickerSheet,
    showKatalogFilterSheet,
    showStokFilterSheet,
    showCatatFilterSheet,
    showRiwayatFilterSheet,
    showTimelineFilterSheet,
  ]);

  // 1. Rentang waktu Ringkasan (Hari / Minggu / Bulan / Tahun)
  const ringkasanRange = useMemo(() => {
    const parts = ringkasanAnchorDate.split('-');
    const year = Number(parts[0]) || new Date().getFullYear();
    const month = (Number(parts[1]) || 1) - 1;
    const date = Number(parts[2]) || 1;

    if (ringkasanPeriod === 'HARI') {
      const start = new Date(year, month, date, 0, 0, 0, 0).toISOString();
      const end = new Date(year, month, date, 23, 59, 59, 999).toISOString();
      return { start, end };
    } else if (ringkasanPeriod === 'MINGGU') {
      const d = new Date(year, month, date);
      const day = d.getDay(); // 0 is Sunday
      const diffToMonday = (day + 6) % 7;
      const monday = new Date(year, month, date - diffToMonday, 0, 0, 0, 0);
      const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6, 23, 59, 59, 999);
      return { start: monday.toISOString(), end: sunday.toISOString() };
    } else if (ringkasanPeriod === 'BULAN') {
      const firstDay = new Date(year, month, 1, 0, 0, 0, 0).toISOString();
      const lastDay = new Date(year, month + 1, 0, 23, 59, 59, 999).toISOString();
      return { start: firstDay, end: lastDay };
    } else {
      // TAHUN
      const firstDay = new Date(year, 0, 1, 0, 0, 0, 0).toISOString();
      const lastDay = new Date(year, 11, 31, 23, 59, 59, 999).toISOString();
      return { start: firstDay, end: lastDay };
    }
  }, [ringkasanPeriod, ringkasanAnchorDate]);

  const ringkasanData = useMemo<DateRangePeriodSummary>(() => {
    return calculatePeriodSummary(docPayload, catalogList, ringkasanRange.start, ringkasanRange.end);
  }, [docPayload, catalogList, ringkasanRange]);

  // Report range totals and store position are deliberately separate:
  // range totals belong to the selected period; inventory/cash position is as of its end.
  const laporanAsOfEngine = useMemo<StoreFinancialSummary>(() => {
    return runStoreFinancialEngine(docPayload, catalogList, ringkasanRange.end);
  }, [docPayload, catalogList, ringkasanRange.end]);

  const formattedAnchorDate = useMemo(() => {
    const parts = ringkasanAnchorDate.split('-');
    const d = new Date(Number(parts[0]), (Number(parts[1]) || 1) - 1, Number(parts[2]) || 1);
    return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
  }, [ringkasanAnchorDate]);

  const laporanPeriodCapsuleLabel = useMemo(() => {
    const parts = ringkasanAnchorDate.split('-');
    const d = new Date(Number(parts[0]), (Number(parts[1]) || 1) - 1, Number(parts[2]) || 1);
    if (ringkasanPeriod === 'BULAN') {
      return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(d);
    }
    if (ringkasanPeriod === 'TAHUN') {
      return String(d.getFullYear());
    }
    return formattedAnchorDate;
  }, [ringkasanAnchorDate, ringkasanPeriod, formattedAnchorDate]);

  const computeSteppedAnchorDate = (direction: -1 | 1): string => {
    const base = parseLocalDateKey(ringkasanAnchorDate) ?? new Date();
    const next = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 12, 0, 0, 0);
    if (ringkasanPeriod === 'HARI') {
      next.setDate(next.getDate() + direction);
    } else if (ringkasanPeriod === 'MINGGU') {
      next.setDate(next.getDate() + direction * 7);
    } else if (ringkasanPeriod === 'BULAN') {
      next.setMonth(next.getMonth() + direction);
    } else {
      next.setFullYear(next.getFullYear() + direction);
    }
    const todayKey = toLocalDateKey();
    const nextKey = toLocalDateKey(next);
    return nextKey > todayKey ? todayKey : nextKey;
  };

  const canStepForwardAnchorDate = ringkasanAnchorDate < toLocalDateKey();

  const handleShareReport = async () => {
    const fmt = (val: number) => `Rp ${new Intl.NumberFormat('id-ID').format(Math.round(val))}`;
    const summaryText = [
      `Laporan Toko Sakala (${laporanPeriodCapsuleLabel})`,
      `• Penjualan Kotor: ${fmt(ringkasanData.grossSales.min)}`,
      `• Omzet Bersih: ${fmt(ringkasanData.untungKotor.min)}`,
      `• Biaya Operasional: ${fmt(ringkasanData.expensesTotal)}`,
      `• Kas Bersih Toko: ${ringkasanData.untungBersih ? fmt(ringkasanData.untungBersih.min) : 'Belum pasti'}`,
      `• Setoran Diterima: ${fmt(ringkasanData.depositsTotal)}`,
    ].join('\n');

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Laporan Toko Sakala — ${laporanPeriodCapsuleLabel}`,
          text: summaryText,
        });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(summaryText);
        showToast('Ringkasan laporan disalin');
        return;
      } catch {
        // Fallback toast below
      }
    }
    showToast('Ringkasan siap dibagikan melalui tombol Cetak / PDF');
  };

  // 2. Periode Berjalan (Sejak setoran terakhir disimpan hingga sekarang)
  const currentPeriodData = useMemo(() => {
    const sortedDeposits = [...(docPayload.deposits || [])].sort(
      (a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt)
    );
    const lastDeposit = sortedDeposits.length > 0 ? sortedDeposits[sortedDeposits.length - 1] : null;
    const sinceTimeMs = lastDeposit ? Date.parse(lastDeposit.occurredAt) : 0;
    const depositNumber = sortedDeposits.length + 1;

    type PeriodEventItem = {
      id: string;
      time: string;
      timeMs: number;
      type: 'belanja' | 'cek stok' | 'biaya' | 'jasa' | 'rusak';
      title: string;
      desc: string;
      impactText?: string;
      amountText?: string;
      color: string;
    };

    const items: PeriodEventItem[] = [];

    // Belanja di tengah periode
    (docPayload.purchaseRecords || []).forEach((p) => {
      const t = Date.parse(p.occurredAt);
      if (t > sinceTimeMs) {
        const prod = catalogList.find((c) => c.id === p.productId);
        const pcs = p.packs * p.unitsPerPack;
        items.push({
          id: p.id,
          time: p.occurredAt,
          timeMs: t,
          type: 'belanja',
          title: `Belanja ${prod?.name || 'Barang'}`,
          desc: `${p.packs} ${p.unitsPerPack > 1 ? `kemasan (@${p.unitsPerPack} pcs)` : 'pcs'} · Rp ${new Intl.NumberFormat('id-ID').format(p.totalCost)}`,
          impactText: `+${pcs} pcs stok tersedia`,
          amountText: `-Rp ${new Intl.NumberFormat('id-ID').format(p.totalCost)}`,
          color: 'var(--blue)',
        });
      }
    });

    // Cek Stok & Barang Rusak
    (docPayload.stockMovements || []).forEach((m) => {
      const t = Date.parse(m.occurredAt);
      if (t > sinceTimeMs) {
        const prod = catalogList.find((c) => c.id === m.productId);
        if (m.type === 'CHECK_ADJUSTMENT') {
          items.push({
            id: m.id,
            time: m.occurredAt,
            timeMs: t,
            type: 'cek stok',
            title: `Cek Sisa Stok ${prod?.name || 'Barang'}`,
            desc: m.notes || `Sisa fisik: ${m.quantity} pcs`,
            impactText: `Sisa ${m.quantity} pcs`,
            color: 'var(--lime)',
          });
        } else if (m.type === 'LOSS_DAMAGE' || m.type === 'LOSS_UNKNOWN') {
          items.push({
            id: m.id,
            time: m.occurredAt,
            timeMs: t,
            type: 'rusak',
            title: `Barang Rusak ${prod?.name || 'Barang'}`,
            desc: `${m.quantity} pcs (${m.notes || 'rusak/cacat'})`,
            impactText: `-${m.quantity} pcs stok berkurang`,
            color: 'var(--red)',
          });
        }
      }
    });

    // Biaya
    (docPayload.expenses || []).forEach((e) => {
      const t = Date.parse(e.occurredAt);
      if (t > sinceTimeMs) {
        items.push({
          id: e.id,
          time: e.occurredAt,
          timeMs: t,
          type: 'biaya',
          title: `Biaya: ${e.description}`,
          desc: e.sourceMoney === 'LACI' ? 'Uang Laci Kasir' : 'Uang Pribadi',
          amountText: `-Rp ${new Intl.NumberFormat('id-ID').format(e.amount)}`,
          color: 'var(--ink)',
        });
      }
    });

    // Pemasukan Lain
    (docPayload.otherIncomes || []).forEach((inc) => {
      const t = Date.parse(inc.occurredAt);
      if (t > sinceTimeMs) {
        items.push({
          id: inc.id,
          time: inc.occurredAt,
          timeMs: t,
          type: 'jasa',
          title: `Pemasukan: ${inc.name}`,
          desc: `${inc.quantity} kali @ Rp ${new Intl.NumberFormat('id-ID').format(inc.nominal)}`,
          amountText: `+Rp ${new Intl.NumberFormat('id-ID').format(inc.totalAmount)}`,
          color: 'var(--green)',
        });
      }
    });

    items.sort((a, b) => a.timeMs - b.timeMs);

    return {
      lastDeposit,
      sinceTimeMs,
      depositNumber,
      items,
    };
  }, [docPayload, catalogList]);

  // 3. Riwayat Transaksi Lengkap
  type UnifiedHistoryItem = {
    id: string;
    rawId?: string;
    recordType?: 'purchase' | 'stock' | 'expense' | 'otherIncome' | 'deposit' | 'ownerWithdrawal';
    correctionTarget?: { type: CorrectionType; targetId: string; title: string };
    cancelEntryAction?: { label: string; onTrigger: () => void };
    isSample?: boolean;
    time: string;
    timeMs: number;
    type: 'belanja' | 'cek stok' | 'biaya' | 'jasa' | 'rusak' | 'setoran' | 'prive' | 'koreksi';
    typeLabel: string;
    summary: string;
    nominal: number;
    nominalText: string;
    detailTitle: string;
    detailFormula?: string;
    detailRows: Array<{ label: string; value: string; isNegative?: boolean; isHighlight?: boolean }>;
    detailNote?: string;
  };

  const allHistoryItems = useMemo<UnifiedHistoryItem[]>(() => {
    const list: UnifiedHistoryItem[] = [];

    // Belanja
    (docPayload.purchaseRecords || []).forEach((p) => {
      const prod = catalogList.find((c) => c.id === p.productId);
      const pcs = p.packs * p.unitsPerPack;
      const summary = `${prod?.name || 'Barang'} (${p.packs} ${p.unitsPerPack > 1 ? 'kemasan' : 'pcs'})`;
      list.push({
        id: p.id,
        rawId: p.id,
        recordType: 'purchase',
        correctionTarget: { type: 'PURCHASE', targetId: p.id, title: summary },
        isSample: p.isSample ?? false,
        time: p.occurredAt,
        timeMs: Date.parse(p.occurredAt),
        type: 'belanja',
        typeLabel: 'Belanja',
        summary,
        nominal: p.totalCost,
        nominalText: `-Rp ${new Intl.NumberFormat('id-ID').format(p.totalCost)}`,
        detailTitle: `Rincian Belanja: ${prod?.name || 'Barang'}`,
        detailFormula: 'Total nota = kemasan × harga beli',
        detailRows: [
          { label: 'Barang', value: prod?.name || p.productId },
          { label: 'Jumlah masuk', value: `${p.packs} kemasan (@${p.unitsPerPack} pcs) = ${pcs} pcs` },
          { label: 'Sumber dana', value: p.sourceMoney === 'SETORAN' ? 'Uang setoran toko' : 'Uang pribadi' },
          { label: 'Total nota', value: `Rp ${new Intl.NumberFormat('id-ID').format(p.totalCost)}`, isHighlight: true },
        ],
        detailNote: 'Belanja menambah stok tersedia di toko dan menetapkan modal per pcs terbaru.',
      });
    });

    // Cek Stok & Rusak
    const earliestCheckByProduct = new Map<string, { id: string; timeMs: number }>();
    (docPayload.stockMovements || []).forEach((m) => {
      if (m.type !== 'CHECK_ADJUSTMENT') return;
      const t = Date.parse(m.occurredAt);
      const prev = earliestCheckByProduct.get(m.productId);
      if (!prev || t < prev.timeMs || (t === prev.timeMs && m.id < prev.id)) {
        earliestCheckByProduct.set(m.productId, { id: m.id, timeMs: t });
      }
    });

    (docPayload.stockMovements || []).forEach((m) => {
      const prod = catalogList.find((c) => c.id === m.productId);
      const t = Date.parse(m.occurredAt);
      if (m.type === 'CHECK_ADJUSTMENT') {
        const relatedSale = (docPayload.salesRecords || []).find(
          sale => sale.productId === m.productId && sale.occurredAt === m.occurredAt
        );
        const isInitialCheck = earliestCheckByProduct.get(m.productId)?.id === m.id;
        const isInClosedPeriod = Boolean(findClosedPeriodForDate(docPayload.closedPeriods, m.occurredAt));
        list.push({
          id: m.id,
          rawId: m.id,
          recordType: 'stock',
          correctionTarget: { type: 'STOCK_COUNT', targetId: m.id, title: `${prod?.name || 'Barang'} (sisa ${m.quantity} pcs)` },
          cancelEntryAction: !isInClosedPeriod
            ? {
                label: 'Batalkan Cek Stok',
                onTrigger: () => requestVoidStockCheckMovements([m.id], prod?.name || 'Barang'),
              }
            : undefined,
          isSample: m.isSample ?? false,
          time: m.occurredAt,
          timeMs: t,
          type: 'cek stok',
          typeLabel: !relatedSale && isInitialCheck ? 'Stok Awal' : 'Cek Stok',
          summary: `${prod?.name || 'Barang'}: sisa ${m.quantity} pcs${relatedSale ? ` · terjual ${relatedSale.soldUnits} pcs` : ''}`,
          nominal: relatedSale?.totalSalesValue ?? 0,
          nominalText: relatedSale
            ? `+Rp ${new Intl.NumberFormat('id-ID').format(relatedSale.totalSalesValue)}`
            : isInitialCheck
            ? 'Stok awal'
            : '0 terjual',
          detailTitle: `Rincian Cek Stok: ${prod?.name || 'Barang'}`,
          detailFormula: 'Terjual = stok tersedia sebelum cek − sisa fisik',
          detailRows: [
            { label: 'Barang', value: prod?.name || m.productId },
            { label: 'Sisa fisik', value: `${m.quantity} pcs`, isHighlight: true },
            { label: 'Terjual dihitung', value: relatedSale ? `${relatedSale.soldUnits} pcs` : 'Tidak ada penjualan yang dihitung' },
            ...(relatedSale ? [{ label: 'Penjualan terhitung', value: `Rp ${new Intl.NumberFormat('id-ID').format(relatedSale.totalSalesValue)}` }] : []),
            { label: 'Terjual saat diskon', value: m.discountSoldUnits != null ? `${m.discountSoldUnits} pcs` : 'Tidak ada' },
            { label: 'Catatan', value: m.notes || 'Pemeriksaan sisa fisik berkala' },
          ],
          detailNote: relatedSale
            ? 'Penjualan ditautkan ke pemeriksaan stok ini. Nilainya dihitung dari perubahan stok fisik dan harga jual saat kejadian.'
            : isInitialCheck
            ? 'Pemeriksaan pertama menetapkan stok awal barang di rak.'
            : 'Selisih dari stok catatan sebelumnya tidak menghasilkan penjualan pada pemeriksaan ini.',
        });
      } else if (m.type === 'LOSS_DAMAGE' || m.type === 'LOSS_UNKNOWN') {
        list.push({
          id: m.id,
          rawId: m.id,
          recordType: 'stock',
          isSample: m.isSample ?? false,
          time: m.occurredAt,
          timeMs: t,
          type: 'rusak',
          typeLabel: 'Rusak',
          summary: `${prod?.name || 'Barang'}: ${m.quantity} pcs (${m.notes || 'rusak'})`,
          nominal: 0,
          nominalText: `-${m.quantity} pcs`,
          detailTitle: `Rincian Barang Rusak: ${prod?.name || 'Barang'}`,
          detailFormula: 'Stok tersedia berkurang, tidak dihitung penjualan',
          detailRows: [
            { label: 'Barang', value: prod?.name || m.productId },
            { label: 'Jumlah rusak', value: `${m.quantity} pcs`, isHighlight: true },
            { label: 'Alasan', value: m.notes || 'Rusak/cacat fisik' },
          ],
          detailNote: 'Mengurangi stok barang fisik dan dicatat sebagai Rugi Barang Rusak di Laporan.',
        });
      }
    });

    // Biaya
    (docPayload.expenses || []).forEach((e) => {
      const isInClosedPeriod = Boolean(findClosedPeriodForDate(docPayload.closedPeriods, e.occurredAt));
      list.push({
        id: e.id,
        rawId: e.id,
        recordType: 'expense',
        correctionTarget: { type: 'EXPENSE', targetId: e.id, title: e.description },
        cancelEntryAction: !isInClosedPeriod
          ? {
              label: 'Batalkan Biaya Ini',
              onTrigger: () =>
                requestVoidOperationalEntry(
                  'EXPENSE',
                  e.id,
                  `${e.description} (−Rp ${new Intl.NumberFormat('id-ID').format(e.amount)})`,
                  e.occurredAt
                ),
            }
          : undefined,
        isSample: e.isSample ?? false,
        time: e.occurredAt,
        timeMs: Date.parse(e.occurredAt),
        type: 'biaya',
        typeLabel: 'Biaya',
        summary: e.description,
        nominal: e.amount,
        nominalText: `-Rp ${new Intl.NumberFormat('id-ID').format(e.amount)}`,
        detailTitle: `Rincian Biaya: ${e.description}`,
        detailRows: [
          { label: 'Deskripsi', value: e.description },
          { label: 'Sumber uang', value: e.sourceMoney === 'LACI' ? 'Laci kasir toko' : 'Uang pribadi' },
          { label: 'Nominal biaya', value: `Rp ${new Intl.NumberFormat('id-ID').format(e.amount)}`, isHighlight: true },
        ],
        detailNote: e.sourceMoney === 'LACI' ? 'Biaya dari laci kasir mengurangi kewajiban setoran karyawan.' : 'Biaya pribadi tidak mengurangi setoran kasir.',
      });
    });

    // Jasa / Pemasukan Lain
    (docPayload.otherIncomes || []).forEach((i) => {
      const summary = `${i.name} (${i.quantity}x)`;
      const isInClosedPeriod = Boolean(findClosedPeriodForDate(docPayload.closedPeriods, i.occurredAt));
      list.push({
        id: i.id,
        rawId: i.id,
        recordType: 'otherIncome',
        correctionTarget: { type: 'OTHER_INCOME', targetId: i.id, title: summary },
        cancelEntryAction: !isInClosedPeriod
          ? {
              label: 'Batalkan Pemasukan Ini',
              onTrigger: () =>
                requestVoidOperationalEntry(
                  'OTHER_INCOME',
                  i.id,
                  `${i.name} (+Rp ${new Intl.NumberFormat('id-ID').format(i.totalAmount)})`,
                  i.occurredAt
                ),
            }
          : undefined,
        isSample: i.isSample ?? false,
        time: i.occurredAt,
        timeMs: Date.parse(i.occurredAt),
        type: 'jasa',
        typeLabel: 'Jasa',
        summary,
        nominal: i.totalAmount,
        nominalText: `+Rp ${new Intl.NumberFormat('id-ID').format(i.totalAmount)}`,
        detailTitle: `Rincian Pemasukan: ${i.name}`,
        detailFormula: 'Total = tarif × jumlah kali',
        detailRows: [
          { label: 'Nama jasa / pemasukan', value: i.name },
          { label: 'Tarif satuan', value: `Rp ${new Intl.NumberFormat('id-ID').format(i.nominal)}` },
          { label: 'Jumlah kali', value: `${i.quantity} kali` },
          { label: 'Total pemasukan', value: `Rp ${new Intl.NumberFormat('id-ID').format(i.totalAmount)}`, isHighlight: true },
        ],
        detailNote: 'Menambah Kas Bersih Toko dan Setoran Seharusnya.',
      });
    });

    // Setoran
    (docPayload.deposits || []).forEach((d, idx) => {
      list.push({
        id: d.id,
        rawId: d.id,
        recordType: 'deposit',
        correctionTarget: { type: 'DEPOSIT', targetId: d.id, title: `Setoran ke-${idx + 1}` },
        isSample: d.isSample ?? false,
        time: d.occurredAt,
        timeMs: Date.parse(d.occurredAt),
        type: 'setoran',
        typeLabel: 'Setoran',
        summary: `Setoran ke-${idx + 1} (${d.receivedAmount === d.expectedAmount ? 'Cocok' : d.discrepancy < 0 ? 'Kurang' : 'Lebih'})`,
        nominal: d.receivedAmount,
        nominalText: `Rp ${new Intl.NumberFormat('id-ID').format(d.receivedAmount)}`,
        detailTitle: `Rincian Setoran ke-${idx + 1}`,
        detailFormula: 'Selisih = Diterima − Seharusnya',
        detailRows: [
          { label: 'Setoran seharusnya', value: `Rp ${new Intl.NumberFormat('id-ID').format(d.expectedAmount)}` },
          { label: 'Uang fisik diterima', value: `Rp ${new Intl.NumberFormat('id-ID').format(d.receivedAmount)}`, isHighlight: true },
          { label: 'Selisih penyerahan', value: `Rp ${new Intl.NumberFormat('id-ID').format(d.discrepancy)}`, isNegative: d.discrepancy < 0 },
        ],
        detailNote: 'Penyerahan uang tunai dari kasir ke pemilik toko.',
      });
    });

    // Pengambilan pemilik (prive) adalah aliran uang tersendiri, bukan biaya operasional.
    (docPayload.ownerWithdrawals || []).forEach((withdrawal) => {
      list.push({
        id: withdrawal.id,
        rawId: withdrawal.id,
        recordType: 'ownerWithdrawal',
        correctionTarget: { type: 'OWNER_WITHDRAWAL', targetId: withdrawal.id, title: withdrawal.notes || 'Prive Pemilik' },
        isSample: withdrawal.isSample ?? false,
        time: withdrawal.occurredAt,
        timeMs: Date.parse(withdrawal.occurredAt),
        type: 'prive',
        typeLabel: 'Prive',
        summary: withdrawal.notes || 'Pengambilan uang pemilik',
        nominal: withdrawal.amount,
        nominalText: `-Rp ${new Intl.NumberFormat('id-ID').format(withdrawal.amount)}`,
        detailTitle: 'Rincian Prive Pemilik',
        detailRows: [
          { label: 'Nominal diambil', value: `Rp ${new Intl.NumberFormat('id-ID').format(withdrawal.amount)}`, isHighlight: true },
          { label: 'Catatan', value: withdrawal.notes || 'Tidak ada catatan tambahan' },
        ],
        detailNote: 'Pengambilan pemilik dicatat terpisah dari biaya operasional dan setoran karyawan.',
      });
    });

    // Koreksi tampil sebagai aktivitas tersendiri dan tetap membawa tautan ke event asal.
    (docPayload.corrections || []).forEach((correction) => {
      const typeLabel = correction.targetType === 'PURCHASE' ? 'Belanja'
        : correction.targetType === 'EXPENSE' ? 'Biaya'
        : correction.targetType === 'DEPOSIT' ? 'Setoran'
        : correction.targetType === 'STOCK_COUNT' ? 'Cek stok'
        : correction.targetType === 'OTHER_INCOME' ? 'Pemasukan lain'
        : 'Pengambilan pemilik';
      const previousValue = correctionHistoryValue(correction.previousValueJson, correction.targetType);
      const newValue = correctionHistoryValue(correction.newValueJson, correction.targetType);
      list.push({
        id: correction.id,
        time: correction.occurredAt,
        timeMs: Date.parse(correction.occurredAt),
        type: 'koreksi',
        typeLabel: 'Koreksi',
        summary: `${typeLabel} · catatan sumber ${correction.sourceSeq ? `#${correction.sourceSeq}` : 'lama'}`,
        nominal: 0,
        nominalText: 'Koreksi',
        detailTitle: `Koreksi ${typeLabel}`,
        detailFormula: 'Perubahan dicatat sebagai event baru; catatan asal tetap ada.',
        detailRows: [
          { label: 'Jenis catatan', value: typeLabel },
          { label: 'Catatan asal', value: correction.sourceSeq ? `Catatan sumber #${correction.sourceSeq}` : 'Referensi sumber belum tersedia pada koreksi lama' },
          ...(correction.relatedSourceEventIds || []).map((id, index) => {
            const relatedEvent = ledgerEvents.find(event => event.id === id);
            return {
              label: index === 0 ? 'Catatan penjualan terkait' : `Catatan terkait ${index + 1}`,
              value: relatedEvent ? `Event #${relatedEvent.seq}` : 'Nomor event tidak tersedia',
            };
          }),
          { label: correction.targetType === 'OTHER_INCOME' ? 'Nominal per satuan sebelumnya' : 'Nilai sebelumnya', value: previousValue },
          { label: correction.targetType === 'OTHER_INCOME' ? 'Nominal per satuan koreksi' : 'Nilai koreksi', value: newValue, isHighlight: true },
          { label: 'Alasan', value: correction.reason },
        ],
        detailNote: 'Snapshot periode yang sudah ditutup tidak diubah. Koreksi baru tetap tertaut pada event catatan asal.',
      });
    });

    return list;
  }, [docPayload, catalogList, ledgerEvents]);

  const filteredSortedHistory = useMemo(() => {
    let res = [...allHistoryItems];
    if (riwayatFilter !== 'semua') {
      res = res.filter((item) => item.type === riwayatFilter);
    }
    const searchTerm = riwayatSearch.trim().toLocaleLowerCase('id-ID');
    if (searchTerm) {
      res = res.filter((item) => {
        const searchable = [
          item.id, item.type, item.typeLabel, item.summary, item.nominalText,
          item.detailTitle, item.detailNote,
          ...item.detailRows.flatMap((row) => [row.label, row.value]),
        ].filter(Boolean).join(' ').toLocaleLowerCase('id-ID');
        return searchable.includes(searchTerm);
      });
    }
    if (riwayatSort === 'terbaru') {
      res.sort((a, b) => b.timeMs - a.timeMs);
    } else if (riwayatSort === 'terlama') {
      res.sort((a, b) => a.timeMs - b.timeMs);
    } else if (riwayatSort === 'nominal') {
      res.sort((a, b) => b.nominal - a.nominal);
    }
    return res;
  }, [allHistoryItems, riwayatFilter, riwayatSort, riwayatSearch]);

  // Nav mapping
  const dockActiveTab: PrimaryDockTab | null = useMemo(() => {
    if (currentScreen === 'beranda') return 'beranda';
    if (currentScreen === 'stok') return 'stok';
    if (currentScreen === 'laporan') return 'laporan';
    if (['lainnya', 'biaya', 'riwayat', 'barang', 'pengaturan'].includes(currentScreen)) {
      return 'lainnya';
    }
    return null;
  }, [currentScreen]);

  const isCategoryCollapsed = (scopeKey: string, catName: string) => {
    if (Object.prototype.hasOwnProperty.call(collapsedCategories, scopeKey)) {
      return Boolean(collapsedCategories[scopeKey]);
    }
    return catName !== 'Makanan';
  };

  const toggleCategoryAccordion = (scopeKey: string, catName = 'Makanan') => {
    setCollapsedCategories((prev) => {
      const current = Object.prototype.hasOwnProperty.call(prev, scopeKey)
        ? Boolean(prev[scopeKey])
        : catName !== 'Makanan';
      return {
        ...prev,
        [scopeKey]: !current,
      };
    });
  };

  const getFilteredByIntelBucket = (items: ProductItem[]) => {
    if (!stockIntelBucket) return items;
    if (stockIntelBucket === 'RESTOCKED') {
      const rank = new Map<string, number>();
      stockIntelligence.recentRestocked.forEach((r, idx) => rank.set(r.productId, idx));
      return items
        .filter((p) => stockIntelligence.restockedProductIds.has(p.id))
        .sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999));
    }
    if (stockIntelBucket === 'LATEST_STOCK') {
      return items
        .filter((p) => (activeStoreSummary.stockByProduct.get(p.id)?.availableUnits ?? 0) > 0)
        .sort((a, b) => {
          const avA = activeStoreSummary.stockByProduct.get(a.id)?.availableUnits ?? 0;
          const avB = activeStoreSummary.stockByProduct.get(b.id)?.availableUnits ?? 0;
          return avB - avA || a.name.localeCompare(b.name, 'id-ID');
        });
    }
    if (stockIntelBucket === 'UNSOLD') {
      return items.filter((p) => stockIntelligence.unsoldProductIds.has(p.id));
    }
    const leastRank = new Map<string, number>();
    stockIntelligence.leastSoldItems.forEach((l, idx) => leastRank.set(l.productId, idx));
    return items
      .filter((p) => stockIntelligence.leastSoldProductIds.has(p.id))
      .sort((a, b) => (leastRank.get(a.id) ?? 999) - (leastRank.get(b.id) ?? 999));
  };

  const renderUnifiedCatalogSection = (source: 'stok' | 'barang') => {
    const activeCat = source === 'stok' ? stokCategory : barangCategory;
    const setActiveCat = source === 'stok' ? setStokCategory : setBarangCategory;
    const activeSearch = source === 'stok' ? stokSearch : katalogSearch;
    const setActiveSearch = source === 'stok' ? setStokSearch : setKatalogSearch;

    const totalPotentialSales = activeCatalogList.reduce((acc, prod) => {
      const avail = activeStoreSummary.stockByProduct.get(prod.id)?.availableUnits ?? 0;
      return acc + avail * prod.sellingPricePerUnit;
    }, 0);
    const stockedItemCount = activeCatalogList.filter(
      (prod) => (activeStoreSummary.stockByProduct.get(prod.id)?.availableUnits ?? 0) > 0
    ).length;
    const emptyItemCount = activeCatalogList.length - stockedItemCount;

    const isViewingArchive = katalogStockFilter === 'NONAKTIF';
    const baseCatalogPool = isViewingArchive ? inactiveCatalogList : getFilteredByIntelBucket(activeCatalogList);

    const filteredProducts = baseCatalogPool
      .filter((prod) => {
        const avail = activeStoreSummary.stockByProduct.get(prod.id)?.availableUnits ?? 0;
        const matchCat = activeCat === 'Semua' || prod.category === activeCat;
        const q = activeSearch.trim().toLowerCase();
        const matchQuery = !q || prod.name.toLowerCase().includes(q) || prod.category.toLowerCase().includes(q);
        const matchStock =
          katalogStockFilter === 'SEMUA' || katalogStockFilter === 'NONAKTIF'
            ? true
            : katalogStockFilter === 'TERSEDIA'
            ? avail > 0
            : avail <= 0;
        return matchCat && matchQuery && matchStock;
      })
      .sort((a, b) => {
        if (katalogSort === 'alphabetical') return a.name.localeCompare(b.name, 'id-ID');
        if (katalogSort === 'stock-desc') {
          const avA = activeStoreSummary.stockByProduct.get(a.id)?.availableUnits ?? 0;
          const avB = activeStoreSummary.stockByProduct.get(b.id)?.availableUnits ?? 0;
          return avB - avA || a.name.localeCompare(b.name, 'id-ID');
        }
        return 0;
      });

    const totalPages = Math.max(1, Math.ceil(filteredProducts.length / ITEMS_PER_PAGE));
    const safePage = Math.min(katalogPage, totalPages);
    const pageStart = (safePage - 1) * ITEMS_PER_PAGE;
    const pagedProducts = filteredProducts.slice(pageStart, pageStart + ITEMS_PER_PAGE);

    const activeFilterCount =
      (katalogStockFilter !== 'SEMUA' ? 1 : 0) +
      (activeCat !== 'Semua' ? 1 : 0) +
      (katalogSort !== 'default' ? 1 : 0) +
      (stockIntelBucket && !isViewingArchive ? 1 : 0);

    // Group paginated products by category for collapsible accordions
    const groupedByCategory = new Map<string, ProductItem[]>();
    pagedProducts.forEach((prod) => {
      const list = groupedByCategory.get(prod.category) ?? [];
      list.push(prod);
      groupedByCategory.set(prod.category, list);
    });

    return (
      <div className="screen-reveal">
        {/* Ringkasan Katalog 1 Baris 3 Kolom */}
        <div className="katalog-summary-strip">
          <div className="katalog-summary-cell">
            <span className="katalog-summary-label">Produk</span>
            <strong className="katalog-summary-val tabular-nums">{activeCatalogList.length} jenis</strong>
          </div>
          <div className="katalog-summary-cell">
            <span className="katalog-summary-label">Tersedia</span>
            <strong className="katalog-summary-val tabular-nums">
              {stockedItemCount} <span style={{ fontWeight: 500, color: 'var(--muted)', fontSize: '12px' }}>({emptyItemCount} habis)</span>
            </strong>
          </div>
          <div className="katalog-summary-cell">
            <span className="katalog-summary-label">Potensi Jual</span>
            <strong className="katalog-summary-val tabular-nums" style={{ color: 'var(--green)' }}>
              Rp {new Intl.NumberFormat('id-ID').format(totalPotentialSales)}
            </strong>
          </div>
        </div>

        {/* Compact GoPay/DANA Toolbar: ExpandableSearch + Badge Filter + Multi-Select */}
        <div className="native-utility-toolbar">
          <ExpandableSearch
            value={activeSearch}
            onChange={(val) => {
              setActiveSearch(val);
              setKatalogPage(1);
            }}
            placeholder="Cari produk di katalog..."
            ariaLabel="Cari produk di katalog"
          />
          <button
            type="button"
            className={`utility-filter-btn ${activeFilterCount > 0 ? 'active' : ''}`}
            aria-pressed={showKatalogFilterSheet || activeFilterCount > 0}
            onClick={() => setShowKatalogFilterSheet(true)}
            aria-label={`Buka filter katalog (${activeFilterCount} aktif)`}
          >
            <SolarFilterIcon size={15} active={activeFilterCount > 0} />
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span className="utility-filter-badge tabular-nums">{activeFilterCount}</span>
            )}
          </button>
          <button
            type="button"
            className={`utility-filter-btn ${katalogMultiSelect ? 'active' : ''}`}
            aria-pressed={katalogMultiSelect}
            onClick={() => {
              setKatalogMultiSelect((prev) => !prev);
              setSelectedKatalogIds(new Set());
            }}
            style={{ marginLeft: 'auto' }}
          >
            {katalogMultiSelect ? <CheckSquare size={15} /> : <Square size={15} />}
            <span>{katalogMultiSelect ? 'Selesai' : 'Pilih'}</span>
          </button>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="stock-empty-state">
            <Package size={36} strokeWidth={1.6} style={{ opacity: 0.65 }} />
            <div style={{ fontSize: '13.5px', fontWeight: 850, color: 'var(--ink)' }}>
              {isViewingArchive ? 'Belum Ada Produk Nonaktif' : 'Produk Tidak Ditemukan'}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--muted)', maxWidth: '240px', lineHeight: 1.4 }}>
              {isViewingArchive
                ? 'Produk yang Anda nonaktifkan akan tersimpan aman di sini dan bisa diaktifkan kembali kapan saja.'
                : 'Tidak ada produk yang cocok dengan filter atau pencarian saat ini.'}
            </div>
            <button
              type="button"
              className="btn btn-paper"
              onClick={() => {
                setActiveSearch('');
                setActiveCat('Semua');
                setKatalogStockFilter('SEMUA');
                setKatalogSort('default');
                setStockIntelBucket(null);
                setKatalogPage(1);
              }}
              style={{ minHeight: '44px', fontSize: '12px', fontWeight: 800, padding: '4px 14px', marginTop: '4px' }}
            >
              {isViewingArchive ? 'Kembali ke Produk Aktif' : 'Reset Filter'}
            </button>
          </div>
        ) : (() => {
          const renderCatalogCard = (prod: ProductItem) => {
            const stockPool = activeStoreSummary.stockByProduct.get(prod.id);
            const avail = stockPool?.availableUnits ?? 0;
            const hasBaseline = hasRecordedStock(prod.id);
            const unitClean = formatCatalogUnitDisplay(prod.unit, prod.packSize);
            const isSelected = selectedKatalogIds.has(prod.id);
            const isRestockedItem = stockIntelligence.restockedProductIds.has(prod.id);
            const isInactive = prod.active === false;

            const toggleRowSelect = () => {
              setSelectedKatalogIds((prev) => {
                const next = new Set(prev);
                if (next.has(prod.id)) next.delete(prod.id);
                else next.add(prod.id);
                return next;
              });
            };

            return (
              <SwipeableItemCard
                key={prod.id}
                onSwipeRight={
                  !isInactive
                    ? () => quickCheckProductWithUndo(prod.id, prod.name, avail)
                    : undefined
                }
                rightLabel="Sudah Dicek ✓"
                onQuickEdit={() => openEditProductModal(prod)}
                onQuickDelete={() =>
                  isInactive
                    ? requestReactivateProducts([prod.id], prod.name)
                    : requestRemoveProducts([prod.id], prod.name)
                }
                deleteLabel={isInactive ? 'Aktifkan' : 'Hapus'}
                onHold={() => {
                  setKatalogMultiSelect(true);
                  setSelectedKatalogIds((prev) => new Set(prev).add(prod.id));
                  showToast(`Mode pilih aktif (${prod.name})`);
                }}
              >
                <article className={`katalog-card ${isInactive ? 'is-archived' : ''}`}>
                  {katalogMultiSelect && (
                    <TriStateCheckbox
                      checked={isSelected}
                      ariaLabel={`Pilih ${prod.name}`}
                      onChange={toggleRowSelect}
                    />
                  )}
                  <button
                    type="button"
                    className="katalog-row-main-btn"
                    onClick={() => {
                      if (katalogMultiSelect) {
                        toggleRowSelect();
                      } else {
                        setSelectedCatalogProductDetail(prod);
                      }
                    }}
                  >
                    <div className="katalog-card-identity">
                      <div className="product-medallion product-thumb-image" aria-hidden="true">
                        <ProductSemanticIcon name={prod.name} category={prod.category} size={18} />
                      </div>
                      <div className="stock-card-meta">
                        <div className="stock-card-title-row">
                          <strong className="stock-product-name">{prod.name}</strong>
                          {isInactive && (
                            <span className="katalog-inactive-badge">Nonaktif</span>
                          )}
                          {!isInactive && isRestockedItem && (
                            <span className="intel-restok-badge">+Restok</span>
                          )}
                          {prod.isSample && (
                            <span className="tag-chip-contoh" style={{ fontSize: '12px', fontWeight: 700, padding: '1px 6px', borderRadius: '6px', flexShrink: 0 }}>
                              Contoh
                            </span>
                          )}
                        </div>
                        <div className="stock-product-specs">
                          <span>{prod.category}</span>
                          <span style={{ opacity: 0.4 }}>·</span>
                          <span>{unitClean}</span>
                        </div>
                      </div>
                    </div>

                    <div className="katalog-row-right">
                      <span className={`katalog-stock-badge tabular-nums ${!hasBaseline ? 'unrecorded' : avail > 0 ? 'ready' : 'empty'}`}>
                        {!hasBaseline ? 'Belum ada stok' : avail > 0 ? `${avail} pcs` : 'Habis'}
                      </span>
                      <span className="katalog-row-rp tabular-nums">
                        Rp {new Intl.NumberFormat('id-ID').format(prod.sellingPricePerUnit)}
                      </span>
                    </div>
                  </button>
                </article>
              </SwipeableItemCard>
            );
          };

          if (filteredProducts.length > 36) {
            return (
              <VirtualizedCardStack
                items={filteredProducts}
                getKey={(prod) => prod.id}
                estimateSize={78}
                gap={8}
                className="katalog-card-list"
                renderItem={renderCatalogCard}
              />
            );
          }

          return (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {Array.from(groupedByCategory.entries()).map(([catName, catItems]) => {
                  const accordionKey = `katalog-${catName}`;
                  const isCollapsed = isCategoryCollapsed(accordionKey, catName);
                  return (
                    <div key={catName} className="category-accordion-group">
                      <button
                        type="button"
                        className="category-accordion-header"
                        aria-expanded={!isCollapsed}
                        onClick={() => toggleCategoryAccordion(accordionKey, catName)}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                          <CategoryBadge25D category={catName} size={22} />
                          <span>{catName}</span>
                        </span>
                        <span className="category-accordion-meta tabular-nums">
                          <span>{catItems.length} item</span>
                          {isCollapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                        </span>
                      </button>

                      {!isCollapsed && (
                        <div className="katalog-card-list">
                          {catItems.map(renderCatalogCard)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Clean Pagination Bar */}
              {filteredProducts.length > ITEMS_PER_PAGE && (
                <div className="pagination-bar" role="navigation" aria-label="Halaman katalog">
                  <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 700 }}>
                    {pageStart + 1}–{Math.min(pageStart + ITEMS_PER_PAGE, filteredProducts.length)} dari {filteredProducts.length} barang
                  </span>
                  <div className="pagination-pages">
                    {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => (
                      <button
                        key={pageNum}
                        type="button"
                        className={`pagination-page-btn ${safePage === pageNum ? 'active' : ''}`}
                        onClick={() => setKatalogPage(pageNum)}
                        aria-current={safePage === pageNum ? 'page' : undefined}
                      >
                        {pageNum}
                      </button>
                    ))}
                    {safePage < totalPages && (
                      <button
                        type="button"
                        className="btn btn-paper"
                        onClick={() => setKatalogPage((p) => Math.min(totalPages, p + 1))}
                        style={{ minHeight: '44px', padding: '0 14px', fontSize: '12px', fontWeight: 800 }}
                      >
                        Muat Berikutnya
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
          );
        })()}

      </div>
    );
  };

  return (
    <>
      <Toaster position="top-center" richColors closeButton toastOptions={{ duration: 3200 }} />
      <div className="shell" data-theme={theme}>
      {!ownerSessionChecked || !ownerAuthenticated ? (
        <div role="dialog" aria-modal="true" aria-labelledby="owner-auth-title" style={{
          position: 'fixed', inset: 0, zIndex: 20000, display: 'grid', placeItems: 'center',
          padding: '16px', background: 'rgba(15, 23, 42, 0.78)'
        }}>
          <form onSubmit={handleOwnerLogin} style={{
            width: '100%', maxWidth: '380px', boxSizing: 'border-box', padding: '24px',
            border: '1px solid var(--border-hairline)', borderRadius: '20px',
            background: 'var(--paper)', color: 'var(--ink)', boxShadow: 'var(--shadow-lg)'
          }}>
            <div style={{ width: '48px', height: '48px', borderRadius: '14px', background: 'var(--soft-active-bg)', color: 'var(--cta-accent)', display: 'grid', placeItems: 'center', marginBottom: '18px' }}>
              <KeyRound size={23} />
            </div>
            <h1 id="owner-auth-title" style={{ margin: '0 0 8px', fontSize: '20px', fontWeight: 700, color: 'var(--ink)' }}>Akses Pemilik TOKO SAKALA</h1>
            {!ownerSessionChecked ? (
              <p style={{ margin: 0, color: 'var(--muted)', fontSize: '13px' }}>Memeriksa sesi keamanan...</p>
            ) : (
              <>
                <p style={{ margin: '0 0 18px', color: 'var(--muted)', fontSize: '13px', lineHeight: 1.5 }}>Masukkan kunci pemilik untuk membuka data toko. Kunci tidak disimpan di perangkat.</p>
                {ownerAuthPreviewMode && (
                  <p style={{ margin: '-8px 0 14px', color: 'var(--muted)', fontSize: '12px', lineHeight: 1.45 }}>
                    Mode pratinjau aktif: masukkan kunci apa saja untuk masuk.
                  </p>
                )}
                <label htmlFor="owner-api-key" style={{ display: 'block', marginBottom: '7px', fontSize: '12px', fontWeight: 700, color: 'var(--ink)' }}>Kunci akses pemilik</label>
                <input id="owner-api-key" type="password" autoComplete="current-password" value={ownerKeyInput}
                  onChange={e => setOwnerKeyInput(e.target.value)} required
                  style={{ width: '100%', minHeight: '48px', boxSizing: 'border-box', border: '1px solid var(--border-hairline)', borderRadius: '14px', padding: '0 14px', fontSize: '15px', background: 'var(--surface-inset)', color: 'var(--ink)' }}
                  placeholder="Masukkan kunci akses" />
                {ownerAuthError && <p role="alert" style={{ color: 'var(--red)', fontSize: '12px', margin: '10px 0 0' }}>{ownerAuthError}</p>}
                <button type="submit" disabled={ownerAuthBusy || !ownerKeyInput.trim()} style={{
                  width: '100%', minHeight: '48px', marginTop: '16px', border: 'none', borderRadius: '14px',
                  background: 'var(--cta-accent)', color: 'var(--cta-fg)', fontWeight: 600, fontSize: '14px',
                  boxShadow: '0 4px 12px rgba(4, 120, 87, 0.24)', opacity: ownerAuthBusy ? 0.7 : 1
                }}>{ownerAuthBusy ? 'Memverifikasi...' : 'Masuk ke TOKO SAKALA'}</button>
              </>
            )}
          </form>
        </div>
      ) : (
        <>
      {/* Accessibility skip link */}
      <a href="#main" className="skip">Lewati ke konten utama</a>

      {/* Desktop Navigation Rail (>= 760px) */}
      <aside className="desktop-rail" aria-label="Navigasi Desktop">
        <div className="rail-brand">
          <div className="rail-brand-icon">T</div>
          <div className="rail-brand-text">
            <strong>TOKO SAKALA</strong>
            <span>TOKO MODE</span>
          </div>
        </div>

        <nav className="rail-nav">
          <button
            type="button"
            className={`rail-nav-btn ${currentScreen === 'beranda' ? 'active' : ''}`}
            aria-current={currentScreen === 'beranda' ? 'page' : undefined}
            onClick={() => navigateToScreen('beranda')}
          >
            <Home size={18} />
            <span>Beranda</span>
          </button>
          <button
            type="button"
            className={`rail-nav-btn ${currentScreen === 'catat' ? 'active' : ''}`}
            aria-current={currentScreen === 'catat' ? 'page' : undefined}
            onClick={() => navigateToScreen('catat')}
          >
            <Plus size={18} />
            <span>Catat</span>
          </button>
          <button
            type="button"
            className={`rail-nav-btn ${currentScreen === 'stok' ? 'active' : ''}`}
            aria-current={currentScreen === 'stok' ? 'page' : undefined}
            onClick={() => navigateToScreen('stok')}
          >
            <Boxes size={18} />
            <span>Stok &amp; Katalog</span>
          </button>
          <button
            type="button"
            className={`rail-nav-btn ${currentScreen === 'setoran' ? 'active' : ''}`}
            aria-current={currentScreen === 'setoran' ? 'page' : undefined}
            onClick={() => navigateToScreen('setoran')}
          >
            <Wallet size={18} />
            <span>Setoran Karyawan</span>
          </button>
          <button
            type="button"
            className={`rail-nav-btn ${currentScreen === 'biaya' ? 'active' : ''}`}
            aria-current={currentScreen === 'biaya' ? 'page' : undefined}
            onClick={() => navigateToScreen('biaya')}
          >
            <Receipt size={18} />
            <span>Biaya Toko</span>
          </button>
          <button
            type="button"
            className={`rail-nav-btn ${currentScreen === 'laporan' ? 'active' : ''}`}
            aria-current={currentScreen === 'laporan' ? 'page' : undefined}
            onClick={() => navigateToScreen('laporan')}
          >
            <BarChart3 size={18} />
            <span>Laporan</span>
          </button>
          <button
            type="button"
            className={`rail-nav-btn ${currentScreen === 'riwayat' ? 'active' : ''}`}
            aria-current={currentScreen === 'riwayat' ? 'page' : undefined}
            onClick={() => navigateToScreen('riwayat')}
          >
            <History size={18} />
            <span>Riwayat</span>
          </button>
          <button
            type="button"
            className={`rail-nav-btn ${currentScreen === 'lainnya' ? 'active' : ''}`}
            aria-current={currentScreen === 'lainnya' ? 'page' : undefined}
            onClick={() => navigateToScreen('lainnya')}
          >
            <LayoutGrid size={18} />
            <span>Kelola</span>
          </button>
        </nav>

        <div className="rail-footer">
          <strong>Status data</strong>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
            <span style={{
              display: 'inline-block',
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: !syncStatus.isOnline || syncStatus.lastError
                ? 'var(--red)'
                : syncStatus.isSyncing
                ? 'var(--cta-accent)'
                : serverDataLoaded
                ? 'var(--green)'
                : 'var(--amber)'
            }} />
            <span style={{ fontSize: '12px', fontWeight: 600 }}>
              {!syncStatus.isOnline
                ? 'Koneksi terputus'
                : syncStatus.lastError
                ? 'Perlu coba lagi'
                : syncStatus.isSyncing
                ? 'Menyimpan perubahan...'
                : serverDataLoaded ? 'Data siap digunakan' : 'Memuat data...'}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content Viewport */}
      <main id="main" className="main-content">
        {/* Top Greeting Bar (Beranda) */}
        {currentScreen === 'beranda' && (() => {
          const hour = new Date().getHours();
          const greetingTime = hour < 11 ? 'Selamat pagi,' : hour < 15 ? 'Selamat siang,' : hour < 18 ? 'Selamat sore,' : 'Selamat malam,';
          return (
            <header className="home-greeting-bar">
              <div className="home-greeting-left">
                <button
                  type="button"
                  className="home-greeting-avatar"
                  aria-label="Profil Toko"
                  onClick={() => navigateToScreen('pengaturan')}
                >
                  TS
                </button>
                <div className="home-greeting-copy">
                  <span className="home-greeting-sub">{greetingTime}</span>
                  <h1 className="home-greeting-name">Toko Sakala</h1>
                </div>
              </div>
              <button
                type="button"
                className="home-bell-btn"
                aria-label="Pengingat dan status kas"
                onClick={() => {
                  setBellRingKey((k) => k + 1);
                  setShowNotificationsSheet(true);
                }}
              >
                <AnimatedBell hasAlert={storeSummary.remainingDeposit > 0} ringKey={bellRingKey} size={20} />
              </button>
            </header>
          );
        })()}

        {/* Header for non-beranda screens (Back button strictly on sub-screens, never on primary tabs) */}
        {currentScreen !== 'beranda' && (() => {
          const isPrimaryTab = ['stok', 'laporan', 'lainnya'].includes(currentScreen);
          const isSecondaryTool = ['biaya', 'riwayat', 'barang', 'pengaturan'].includes(currentScreen);
          return (
            <div className="screen-header-row" style={{ marginTop: '14px' }}>
              <div className="screen-header-left">
                {!isPrimaryTab && (
                  <button
                    type="button"
                    className="back-button"
                    onClick={() => navigateToScreen(isSecondaryTool ? 'lainnya' : 'beranda')}
                    aria-label={isSecondaryTool ? 'Kembali ke Kelola Toko' : 'Kembali ke Beranda'}
                  >
                    <ArrowLeft size={18} />
                  </button>
                )}
                <h1 className="screen-header-title">
                  {currentScreen === 'catat' && 'Catat Belanja'}
                  {currentScreen === 'stok' && (stokTab === 'CEK' ? 'Stok & Cek Rak' : `Katalog (${catalogList.length})`)}
                  {currentScreen === 'setoran' && 'Setoran Karyawan'}
                  {currentScreen === 'biaya' && 'Biaya & Pemasukan'}
                  {currentScreen === 'laporan' && 'Laporan'}
                  {currentScreen === 'riwayat' && 'Riwayat Catatan'}
                  {currentScreen === 'barang' && `Katalog Produk (${catalogList.length})`}
                  {currentScreen === 'asisten' && 'Asisten Pencatatan'}
                  {currentScreen === 'pengaturan' && 'Pengaturan'}
                  {currentScreen === 'lainnya' && 'Kelola'}
                </h1>
              </div>

              {currentScreen === 'stok' && (
                <div className="stok-header-pills">
                  <button
                    type="button"
                    className="stok-pill-primary"
                    onClick={openAddProductModal}
                    aria-label="Tambah produk baru"
                  >
                    <Plus size={14} strokeWidth={2.5} />
                    <span>Produk</span>
                  </button>
                  <button
                    type="button"
                    className="stok-pill-danger"
                    onClick={() => {
                      if (catalogList.length === 0) {
                        showToast('Tambahkan barang dulu lewat tombol + Produk.');
                        return;
                      }
                      const currentAvail = storeSummary.stockByProduct.get(damageProductId)?.availableUnits ?? 0;
                      const firstAvailableProd = catalogList.find(
                        p => (storeSummary.stockByProduct.get(p.id)?.availableUnits ?? 0) > 0
                      );
                      if (currentAvail <= 0 && firstAvailableProd) {
                        setDamageProductId(firstAvailableProd.id);
                      }
                      setDamageQty(1);
                      setShowDamageModal(true);
                    }}
                    aria-label="Catat barang rusak"
                  >
                    <AlertCircle size={15} />
                    <span>Rusak</span>
                  </button>
                </div>
              )}

              {currentScreen === 'laporan' && (
                <button
                  type="button"
                  className="btn btn-paper"
                  onClick={() => window.print()}
                  style={{
                    minHeight: '44px',
                    fontSize: '12px',
                    padding: '6px 12px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontWeight: 800,
                    flexShrink: 0,
                  }}
                  title="Cetak atau simpan laporan sebagai PDF"
                >
                  <Printer size={14} />
                  <span>Cetak / PDF</span>
                </button>
              )}

              {currentScreen === 'barang' && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={openAddProductModal}
                  style={{
                    width: 'auto',
                    minHeight: '44px',
                    fontSize: '12px',
                    padding: '6px 12px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    fontWeight: 850,
                    flexShrink: 0,
                    whiteSpace: 'nowrap',
                  }}
                >
                  <Plus size={14} />
                  <span>Produk Baru</span>
                </button>
              )}
              {currentScreen === 'lainnya' && (
                <button
                  type="button"
                  className="kelola-sync-btn"
                  aria-label="Perbarui data toko"
                  onClick={handleManualRefresh}
                  disabled={syncStatus.isSyncing}
                >
                  <RefreshCw size={18} className={syncStatus.isSyncing ? 'is-spinning' : ''} aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })()}

        {/* ======================================================== */}
        {/* SCREEN 1: BERANDA (LUXURY BENTO)                         */}
        {/* ======================================================== */}
        {currentScreen === 'beranda' && (() => {
          const recordedCount = catalogList.filter(p => hasRecordedStock(p.id)).length;
          const totalCount = catalogList.length;
          const needsReview = storeSummary.certainty !== 'PASTI';
          const hasOutstandingHandover = storeSummary.remainingDeposit > 0;
          const statusPillText = needsReview
            ? 'Perlu Dicek • Sisa belum lengkap'
            : hasOutstandingHandover
            ? 'Menunggu Setoran'
            : 'Semua Cocok';

          const rangeStartMs = Date.parse(ringkasanRange.start);
          const rangeEndMs = Date.parse(ringkasanRange.end);
          const rangePurchasesTotal = (docPayload.purchaseRecords || []).reduce((acc, p) => {
            const t = Date.parse(p.occurredAt);
            return t >= rangeStartMs && t <= rangeEndMs ? acc + p.totalCost : acc;
          }, 0);
          const rangeSoldUnits = (docPayload.salesRecords || []).reduce((acc, s) => {
            const t = Date.parse(s.occurredAt);
            return t >= rangeStartMs && t <= rangeEndMs ? acc + s.soldUnits : acc;
          }, 0);
          const totalExpenseAndPurchase = ringkasanData.expensesTotal + rangePurchasesTotal;
          const anchorDateObj = parseLocalDateKey(ringkasanAnchorDate) ?? new Date();

          return (
            <div>
              {/* Compact Periode Strip & Tanggal */}
              <div className="home-period-bar">
                <h2 className="sr-only">Ringkasan Toko</h2>
                <LeafTabs
                  variant="time-filter"
                  layoutId="beranda-time-leaf"
                  ariaLabel="Pilih periode ringkasan"
                  value={ringkasanPeriod}
                  onChange={setRingkasanPeriod}
                  options={[
                    { id: 'HARI', label: 'Hari' },
                    { id: 'MINGGU', label: 'Minggu' },
                    { id: 'BULAN', label: 'Bulan' },
                    { id: 'TAHUN', label: 'Tahun' },
                  ]}
                />
                <button
                  type="button"
                  className="home-date-pill"
                  onClick={() => setShowRingkasanDatePicker(true)}
                  aria-label={`Pilih tanggal ringkasan (${new Intl.DateTimeFormat('id-ID', {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  }).format(anchorDateObj)})`}
                >
                  <SolarCalendarIcon size={14} color="var(--brand-tint-text)" />
                  <span>
                    {new Intl.DateTimeFormat('id-ID', {
                      day: 'numeric',
                      month: 'short',
                    }).format(anchorDateObj)}
                  </span>
                </button>
              </div>

              {catalogList.length === 0 && (
                <Suspense fallback={null}>
                  <OnboardingEmptyCard
                    onAddFirstProduct={openAddProductModal}
                    onLoadSampleData={handleLoadSampleData}
                    isBusy={syncStatus.isSyncing}
                    canMutate={serverDataLoaded && syncStatus.isOnline}
                  />
                </Suspense>
              )}

              {/* Hero Bento Card */}
              <section
                className={`home-priority-panel ${needsReview ? 'is-review' : hasOutstandingHandover ? 'is-pending' : 'is-clear'}`}
                aria-labelledby="home-priority-title"
              >
                <div className="home-priority-top" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                  <div id="home-priority-title" className="home-hero-label home-priority-label" style={{ marginBottom: 0 }}>
                    {needsReview ? 'Perkiraan sisa setoran' : 'Sisa setoran perlu diterima'}
                  </div>
                  <button
                    type="button"
                    className="home-hero-eye-btn"
                    aria-pressed={privacyHidden}
                    aria-label={privacyHidden ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
                    onClick={() => setPrivacyHidden((p) => !p)}
                  >
                    <AnimatedEye hidden={privacyHidden} size={18} />
                  </button>
                </div>

                <div className="home-hero-amount home-priority-amount" style={{ marginTop: '6px', marginBottom: '12px' }}>
                  {!privacyHidden && needsReview ? <span style={{ marginRight: '4px', opacity: 0.85 }}>≈</span> : null}
                  <MoneyDisplay
                    amount={storeSummary.remainingDeposit}
                    size="hero"
                    privacyHidden={privacyHidden}
                  />
                  <div className="home-hero-caption">
                    {privacyHidden
                      ? 'Mode privasi aktif'
                      : needsReview
                      ? 'Ada cek stok atau harga yang perlu dilengkapi'
                      : hasOutstandingHandover
                      ? 'Siap diserahkan ke pemilik toko'
                      : storeSummary.totalDeposits > 0
                      ? 'Semua kewajiban setoran sudah diterima'
                      : 'Belum ada kewajiban setoran baru'}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginBottom: '14px', position: 'relative', zIndex: 1 }}>
                  <span className="home-hero-pill home-priority-status">
                    {needsReview ? (
                      <AlertCircle size={13} strokeWidth={2.2} aria-hidden="true" />
                    ) : hasOutstandingHandover ? (
                      <Clock size={13} strokeWidth={2.2} aria-hidden="true" />
                    ) : (
                      <CheckCircle2 size={13} strokeWidth={2.2} aria-hidden="true" />
                    )}
                    <span>{statusPillText}</span>
                  </span>
                  <button
                    type="button"
                    className="home-hero-cta"
                    onClick={() => navigateToScreen(needsReview ? 'stok' : 'setoran')}
                  >
                    <span>{needsReview ? 'Periksa Data' : hasOutstandingHandover ? 'Proses Setoran' : 'Lihat Setoran'}</span>
                    <ArrowRight size={14} />
                  </button>
                </div>

                <div className="home-hero-footer-grid">
                  <button
                    type="button"
                    className="home-hero-footer-item"
                    style={{ textAlign: 'left', background: 'transparent' }}
                    onClick={() => setDetailModal({
                      title: 'Kas Bersih Toko',
                      formula: 'Omzet bersih − pengeluaran + pemasukan lain',
                      rows: [
                        { label: 'Omzet bersih', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.untungKotor.min)}` },
                        { label: 'Pengeluaran', value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesTotal)}`, isNegative: true },
                        { label: 'Pemasukan lain', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.otherIncomeTotal)}` },
                        { label: 'Kas bersih toko', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.untungBersih.min)}`, isHighlight: true },
                      ],
                      note: 'Belum dipotong modal beli barang.',
                    })}
                  >
                    <span className="home-hero-footer-badge" aria-hidden="true">
                      <ArrowDownLeft size={16} strokeWidth={2.3} />
                    </span>
                    <span className="home-hero-footer-copy">
                      <span className="home-priority-meta-label">Kas Bersih</span>
                      <strong className="home-priority-meta-val tabular-nums">
                        <MoneyDisplay
                          amount={ringkasanData.untungBersih.min}
                          size="sm"
                          privacyHidden={privacyHidden}
                        />
                      </strong>
                    </span>
                  </button>

                  <button
                    type="button"
                    className="home-hero-footer-item"
                    style={{ textAlign: 'left', background: 'transparent' }}
                    onClick={() => navigateToScreen('setoran')}
                  >
                    <span className="home-hero-footer-badge" aria-hidden="true">
                      <ArrowUpRight size={16} strokeWidth={2.3} />
                    </span>
                    <span className="home-hero-footer-copy">
                      <span className="home-priority-meta-label">Sudah Disetor</span>
                      <strong className="home-priority-meta-val tabular-nums">
                        <MoneyDisplay
                          amount={storeSummary.totalDeposits}
                          size="sm"
                          privacyHidden={privacyHidden}
                        />
                      </strong>
                    </span>
                  </button>
                </div>
              </section>

              {/* Stadium-Pill Operational Action Bar under Hero */}
              <div className="home-quick-actions-row">
                <button
                  type="button"
                  className="home-quick-pill-featured"
                  onClick={() => {
                    setStokTab('CEK');
                    navigateToScreen('stok');
                  }}
                >
                  <ClipboardCheck size={16} strokeWidth={2.2} aria-hidden="true" />
                  <span>Cek Stok</span>
                </button>

                <button
                  type="button"
                  className="home-quick-pill-surface"
                  onClick={() => navigateToScreen('setoran')}
                >
                  <Wallet size={16} strokeWidth={2.1} aria-hidden="true" />
                  <span>Setoran</span>
                </button>

                <button
                  type="button"
                  className="home-quick-pill-surface"
                  onClick={() => {
                    setCatatSheetMode('BIAYA');
                    setShowCatatSheet(true);
                  }}
                >
                  <Receipt size={16} strokeWidth={2.1} aria-hidden="true" />
                  <span>Biaya</span>
                </button>
              </div>

              {/* Chip ringan jika belum isi stok awal */}
              {recordedCount < totalCount && (
                <div style={{ marginBottom: '14px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setStokTab('CEK');
                      navigateToScreen('stok');
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      minHeight: '44px',
                      padding: '6px 14px',
                      borderRadius: '14px',
                      background: 'var(--amber-pale)',
                      border: '1px solid rgba(180, 83, 9, 0.22)',
                      fontSize: '12px',
                      fontWeight: 600,
                      color: 'var(--amber)',
                    }}
                  >
                    <Package size={15} />
                    <span>Belum isi stok awal ({recordedCount}/{totalCount} barang)</span>
                    <ChevronRight size={14} />
                  </button>
                </div>
              )}

              {/* Section Header ("Hari ini") */}
              <div className="home-today-header">
                <h2 className="home-today-title">
                  {ringkasanPeriod === 'HARI' ? 'Hari ini' : ringkasanPeriod === 'MINGGU' ? 'Minggu ini' : ringkasanPeriod === 'BULAN' ? 'Bulan ini' : 'Tahun ini'}
                </h2>
                <span className="home-today-date tabular-nums">
                  {(() => {
                    if (ringkasanPeriod === 'HARI') return 'Total harian';
                    if (ringkasanPeriod === 'TAHUN') return `Tahun ${anchorDateObj.getFullYear()}`;
                    if (ringkasanPeriod === 'BULAN') {
                      return new Intl.DateTimeFormat('id-ID', {
                        month: 'long',
                        year: 'numeric',
                      }).format(anchorDateObj);
                    }
                    const weekStart = new Date(rangeStartMs);
                    const weekEnd = new Date(rangeEndMs);
                    const sameMonth =
                      weekStart.getFullYear() === weekEnd.getFullYear() &&
                      weekStart.getMonth() === weekEnd.getMonth();
                    if (sameMonth) {
                      const monthLabel = new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(weekEnd);
                      return `${weekStart.getDate()}–${weekEnd.getDate()} ${monthLabel}`;
                    }
                    const startLabel = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(weekStart);
                    const endLabel = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(weekEnd);
                    return `${startLabel} – ${endLabel}`;
                  })()}
                </span>
              </div>

              {/* Grid 2x2 Kartu Pastel Bento */}
              <div className="pastel-bento-grid">
                <button
                  type="button"
                  className="pastel-bento-card tone-1"
                  onClick={() => setDetailModal({
                    title: 'Omzet Bersih',
                    formula: 'Σ (terjual × harga jual) − Diskon',
                    rows: [
                      { label: 'Penjualan', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.grossSales.min)}` },
                      { label: 'Diskon', value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.discountTotal.max)}`, isNegative: true },
                      { label: 'Omzet bersih', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.untungKotor.min)}`, isHighlight: true },
                    ],
                    note: 'Total penjualan setelah diskon, sebelum dipotong biaya dan modal beli.',
                  })}
                >
                  <span className="pastel-bento-icon-pill is-indigo">
                    <TrendingUp size={17} strokeWidth={2.1} />
                  </span>
                  <span className="pastel-bento-label">Omzet Bersih</span>
                  <div className="pastel-bento-value">
                    <MoneyDisplay amount={ringkasanData.untungKotor.min} size="lg" privacyHidden={privacyHidden} />
                  </div>
                  <span className="pastel-bento-sub">Penjualan − diskon</span>
                </button>

                <button
                  type="button"
                  className="pastel-bento-card tone-2"
                  onClick={() => setDetailModal({
                    title: 'Belanja & Biaya',
                    formula: 'Total belanja stok + pengeluaran operasional periode ini',
                    rows: [
                      { label: 'Belanja barang', value: `Rp ${new Intl.NumberFormat('id-ID').format(rangePurchasesTotal)}` },
                      { label: 'Biaya operasional', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesTotal)}` },
                      { label: 'Total belanja & biaya', value: `Rp ${new Intl.NumberFormat('id-ID').format(totalExpenseAndPurchase)}`, isHighlight: true },
                    ],
                    note: 'Akumulasi catatan pembelian restok dan biaya operasional toko.',
                  })}
                >
                  <span className="pastel-bento-icon-pill is-rose">
                    <ShoppingBag size={17} strokeWidth={2.1} />
                  </span>
                  <span className="pastel-bento-label">Belanja &amp; Biaya</span>
                  <div className="pastel-bento-value">
                    <MoneyDisplay amount={totalExpenseAndPurchase} size="lg" privacyHidden={privacyHidden} />
                  </div>
                  <span className="pastel-bento-sub">Stok &amp; operasional</span>
                </button>

                <button
                  type="button"
                  className="pastel-bento-card tone-3"
                  onClick={() => setDetailModal({
                    title: 'Nilai Stok Toko',
                    formula: 'Σ (sisa stok per barang × harga jual satuan)',
                    rows: [
                      { label: 'Total fisik tersedia', value: `${new Intl.NumberFormat('id-ID').format(storeSummary.totalAvailableUnits)} pcs` },
                      { label: 'Nilai modal diketahui', value: `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.knownInventoryValue)}` },
                      { label: 'Potensi jual jika habis terjual', value: `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.totalRetailInventoryValue)}`, isHighlight: true },
                    ],
                    note: 'Otomatis diperbarui setiap kali Anda belanja restok, tambah barang baru, atau cek sisa stok.',
                  })}
                >
                  <span className="pastel-bento-icon-pill is-amber">
                    <Boxes size={17} strokeWidth={2.1} />
                  </span>
                  <span className="pastel-bento-label">Nilai Stok Toko</span>
                  <div className="pastel-bento-value">
                    <MoneyDisplay amount={storeSummary.totalRetailInventoryValue} size="lg" privacyHidden={privacyHidden} />
                  </div>
                  <span className="pastel-bento-sub tabular-nums">
                    {new Intl.NumberFormat('id-ID').format(storeSummary.totalAvailableUnits)} pcs · Potensi jual
                  </span>
                </button>

                <button
                  type="button"
                  className="pastel-bento-card tone-4"
                  onClick={() => {
                    setStokTab('CEK');
                    navigateToScreen('stok');
                  }}
                >
                  <span className="pastel-bento-icon-pill is-emerald">
                    <Package size={17} strokeWidth={2.1} />
                  </span>
                  <span className="pastel-bento-label">Item Terjual</span>
                  <strong className="pastel-bento-value pastel-bento-count tabular-nums">
                    {new Intl.NumberFormat('id-ID').format(rangeSoldUnits)} pcs
                  </strong>
                  <span className="pastel-bento-sub">Cek fisik terjual</span>
                </button>
              </div>

              {/* Aktivitas Terbaru (Single Card with Dividers + Swipe/Multi-Select Void) */}
              <div className="home-activity-head">
                <div className="home-activity-title-group">
                  <h3 className="home-activity-title">Aktivitas Terbaru</h3>
                  <span className="home-activity-count-pill tabular-nums">{allHistoryItems.length}</span>
                </div>
                <div className="home-activity-head-actions">
                  {allHistoryItems.some((it) => Boolean(it.rawId && it.recordType)) && (
                    <button
                      type="button"
                      className={`home-activity-select-btn ${homeActivityMultiSelect ? 'active' : ''}`}
                      aria-pressed={homeActivityMultiSelect}
                      onClick={() => {
                        setHomeActivityMultiSelect((prev) => !prev);
                        setSelectedHomeHistoryIds(new Set());
                      }}
                    >
                      {homeActivityMultiSelect ? 'Selesai' : 'Pilih'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="home-activity-link"
                    onClick={() => navigateToScreen('riwayat')}
                    aria-label={`Lihat semua aktivitas (${allHistoryItems.length})`}
                  >
                    <span>Semua</span>
                    <ChevronRight size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="home-activity-card bento-card">
                {allHistoryItems.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '24px 16px', color: 'var(--muted)' }}>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink)' }}>Belum ada aktivitas kasir</div>
                    <div style={{ fontSize: '12px', marginTop: '4px' }}>Aktivitas belanja, stok, dan setoran akan tampil di sini.</div>
                  </div>
                ) : (
                  allHistoryItems.slice(0, 3).map((item) => {
                    const voidTarget: HistoryCancellationTarget | null =
                      item.rawId && item.recordType
                        ? { id: item.rawId, recordType: item.recordType }
                        : null;
                    const isChecked = selectedHomeHistoryIds.has(item.id);
                    const toggleHomeItem = () => {
                      if (!voidTarget) return;
                      setSelectedHomeHistoryIds((prev) => {
                        const next = new Set(prev);
                        if (next.has(item.id)) next.delete(item.id);
                        else next.add(item.id);
                        return next;
                      });
                    };

                    return (
                      <SwipeableItemCard
                        key={item.id}
                        disabled={!voidTarget || !serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                        onDirectSwipeLeft={
                          voidTarget
                            ? () => requestVoidHistoryTargets([voidTarget], item.summary, true)
                            : undefined
                        }
                        leftHintLabel="Hapus"
                        onHold={
                          voidTarget
                            ? () => {
                                setHomeActivityMultiSelect(true);
                                setSelectedHomeHistoryIds((prev) => new Set(prev).add(item.id));
                              }
                            : undefined
                        }
                      >
                        <button
                          type="button"
                          className="home-activity-row"
                          onClick={() => {
                            if (homeActivityMultiSelect && voidTarget) {
                              toggleHomeItem();
                              return;
                            }
                            setDetailModal({
                              title: item.detailTitle,
                              formula: item.detailFormula || '',
                              rows: item.detailRows,
                              note: item.detailNote,
                              correctionTarget: item.correctionTarget,
                              cancelEntryAction: voidTarget
                                ? {
                                    label: 'Hapus Riwayat Catatan',
                                    onTrigger: () => requestVoidHistoryTargets([voidTarget], item.summary),
                                  }
                                : item.cancelEntryAction,
                            });
                          }}
                        >
                          <div className="home-activity-row-left">
                            {homeActivityMultiSelect && voidTarget && (
                              <span
                                className={`history-checkbox-pill ${isChecked ? 'checked' : ''}`}
                                aria-hidden="true"
                              >
                                {isChecked ? <CheckSquare size={18} /> : <Square size={18} />}
                              </span>
                            )}
                            <span className={`home-activity-dot ${
                              item.type === 'cek stok' || item.type === 'jasa' || item.type === 'setoran'
                                ? 'in'
                                : item.type === 'biaya' || item.type === 'rusak'
                                ? 'out'
                                : 'neutral'
                            }`}>
                              {item.type === 'belanja' && <ShoppingBag size={16} />}
                              {item.type === 'cek stok' && <Boxes size={16} />}
                              {item.type === 'setoran' && <Wallet size={16} />}
                              {item.type === 'jasa' && <Coins size={16} />}
                              {item.type === 'biaya' && <Receipt size={16} />}
                              {item.type === 'rusak' && <AlertCircle size={16} />}
                              {item.type !== 'belanja' && item.type !== 'cek stok' && item.type !== 'setoran' && item.type !== 'jasa' && item.type !== 'biaya' && item.type !== 'rusak' && <History size={16} />}
                            </span>
                            <span className="home-activity-info">
                              <span className="home-activity-name">{item.summary}</span>
                              <span className="home-activity-meta">
                                {item.typeLabel}{item.isSample ? ' · Contoh' : ''} · {formatRelativeTime(item.time)}
                              </span>
                            </span>
                          </div>
                          {(() => {
                            const isMutedStatus =
                              !item.nominalText.startsWith('+') &&
                              !item.nominalText.startsWith('-') &&
                              !item.nominalText.includes('Rp');
                            return (
                              <strong
                                className={`home-activity-amount tabular-nums${isMutedStatus ? ' is-muted' : ''}`}
                                style={
                                  item.nominalText.startsWith('+')
                                    ? { color: 'var(--green)' }
                                    : item.nominalText.startsWith('-')
                                    ? { color: 'var(--red)' }
                                    : undefined
                                }
                              >
                                {privacyHidden && item.nominalText.includes('Rp') ? 'Rp ••••••' : item.nominalText}
                              </strong>
                            );
                          })()}
                        </button>
                      </SwipeableItemCard>
                    );
                  })
                )}
              </div>
            </div>
          );
        })()}

        {/* ======================================================== */}
        {/* SCREEN 2: CATAT BELANJA                                  */}
        {/* ======================================================== */}
        {/* ======================================================== */}
        {/* SCREEN 2: CATAT BELANJA (INLINE CARD FORM + KERANJANG)   */}
        {/* ======================================================== */}
        {currentScreen === 'catat' && (
          <div style={{ paddingBottom: purchaseCart.length > 0 ? '96px' : '24px' }}>

            {activeCatalogList.length === 0 ? (
              <Suspense fallback={null}>
                <OnboardingEmptyCard
                  onAddFirstProduct={openAddProductModal}
                  onLoadSampleData={handleLoadSampleData}
                  isBusy={syncStatus.isSyncing}
                  canMutate={serverDataLoaded && syncStatus.isOnline}
                />
              </Suspense>
            ) : (
              <>
            {/* Temporal Headline Bar (WIB Date/Time + LIVE/Riwayat) */}
            <TemporalHeadlineBar
              selectedAsOfIso={catatAsOfIso}
              onChangeAsOfIso={handleCatatTemporalChange}
              contextLabel="Tanggal Nota Belanja"
              liveNowIso={liveClockIso}
            />

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px' }}>
              <h2 style={{ fontSize: '16px', fontWeight: 900, margin: 0 }}>Pilih barang ({activeCatalogList.length})</h2>
              <button
                type="button"
                className="btn btn-paper"
                onClick={openAddProductModal}
                style={{ minHeight: '44px', fontSize: '12px', padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                <Plus size={14} />
                <span>Produk Baru</span>
              </button>
            </div>

            {/* Compact Utility Bar: ExpandableSearch + Badge Filter + Multi-select */}
            {(() => {
              const catatFilterCount =
                (catatCategory !== 'Semua' ? 1 : 0) +
                (catatSort !== 'default' ? 1 : 0);

              return (
                <div className="native-utility-toolbar">
                  <ExpandableSearch
                    value={catatSearch}
                    onChange={setCatatSearch}
                    placeholder="Cari barang belanja..."
                    ariaLabel="Cari barang belanja"
                  />
                  <button
                    type="button"
                    className={`utility-filter-btn ${catatFilterCount > 0 ? 'active' : ''}`}
                    aria-pressed={showCatatFilterSheet || catatFilterCount > 0}
                    onClick={() => setShowCatatFilterSheet(true)}
                    aria-label={`Buka filter belanja (${catatFilterCount} aktif)`}
                  >
                    <SlidersHorizontal size={15} />
                    <span>Filter</span>
                    {catatFilterCount > 0 && (
                      <span className="utility-filter-badge tabular-nums">{catatFilterCount}</span>
                    )}
                  </button>
                  {purchaseCart.length > 0 && (
                    <button
                      type="button"
                      className={`utility-filter-btn ${catatMultiSelect ? 'active' : ''}`}
                      aria-pressed={catatMultiSelect}
                      onClick={() => {
                        setCatatMultiSelect((prev) => !prev);
                        setSelectedCartIds(new Set());
                      }}
                      style={{ marginLeft: 'auto' }}
                    >
                      {catatMultiSelect ? <CheckSquare size={15} /> : <Square size={15} />}
                      <span>{catatMultiSelect ? 'Selesai' : 'Pilih'}</span>
                    </button>
                  )}
                </div>
              );
            })()}

            {/* Product Selection List with Inline Card Expansion & Structured Pack Calculator */}
            <div className="product-select-list" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {activeCatalogList
                .filter((p) => {
                  const matchCat = catatCategory === 'Semua' || p.category === catatCategory;
                  const matchQuery = p.name.toLowerCase().includes(catatSearch.toLowerCase());
                  return matchCat && matchQuery;
                })
                .sort((a, b) => {
                  if (catatSort === 'alphabetical') return a.name.localeCompare(b.name, 'id-ID');
                  return 0;
                })
                .map((item) => {
                  const isOpened = openedCardId === item.id;
                  const cartItem = purchaseCart.find((c) => c.productId === item.id);
                  const isKemasan = isOpened
                    ? cardDraftUnit !== 'pcs' && cardDraftPackType.toLowerCase() !== 'pcs'
                    : true;
                  const packUnitName = isOpened
                    ? cardDraftPackType
                    : (cartItem?.packTypeLabel || extractPackUnitLabel(item.unit) || 'Dus');
                  const effectiveUnitsPerPack = isOpened
                    ? (isKemasan ? Math.max(1, cardDraftUnitsPerPack) : 1)
                    : (cartItem?.unitsPerPack ?? Math.max(1, item.packSize));
                  const unitClean = formatCatalogUnitDisplay(item.unit, item.packSize);
                  const totalCost = parseRupiahInput(cardDraftCostStr);
                  const previewCalc = calculatePurchasePreview({
                    packs: Math.max(1, cardDraftQty),
                    unitsPerPack: effectiveUnitsPerPack,
                    costPerPack: Math.max(0, Math.round(totalCost / Math.max(1, cardDraftQty))),
                    sellingPricePerUnit: item.sellingPricePerUnit,
                  });
                  const piecesToAdd = previewCalc?.totalUnits ?? (isKemasan ? cardDraftQty * effectiveUnitsPerPack : cardDraftQty);
                  const oldModalPerPcs = getProductAverageUnitCost(item.id, docPayload, catalogList);
                  const packageModal = item.costPerPack ?? (oldModalPerPcs !== null ? oldModalPerPcs * item.packSize : null);
                  const newModalPerPcs = piecesToAdd > 0 && totalCost > 0 ? Math.round(totalCost / piecesToAdd) : oldModalPerPcs;
                  const isModalNaik = oldModalPerPcs !== null && totalCost > 0 && newModalPerPcs !== null && newModalPerPcs > oldModalPerPcs;
                  const modalDiff = isModalNaik && newModalPerPcs !== null && oldModalPerPcs !== null ? newModalPerPcs - oldModalPerPcs : 0;
                  const cardRetail = calculateCartRetailSummary([
                    { totalUnits: piecesToAdd, totalCost, sellingPricePerUnit: item.sellingPricePerUnit },
                  ]);
                  const grossPotential = cardRetail.totalRetailValue;
                  const netPotential = totalCost > 0 ? cardRetail.estimatedGrossMargin : null;
                  const isCartSelected = selectedCartIds.has(item.id);

                  if (!isOpened) {
                    return (
                      <SwipeableItemCard
                        key={item.id}
                        onQuickEdit={() => handleOpenProductCard(item)}
                        onDirectSwipeLeft={cartItem ? () => quickRemoveCartItemWithUndo(item.id, item.name) : undefined}
                        leftHintLabel="Hapus"
                        onHold={() => {
                          if (cartItem) {
                            setCatatMultiSelect(true);
                            setSelectedCartIds((prev) => new Set(prev).add(item.id));
                            showToast(`Mode pilih keranjang aktif (${item.name})`);
                          } else {
                            handleOpenProductCard(item);
                          }
                        }}
                      >
                        <div
                          id={`prod-card-${item.id}`}
                          className="product-select-card"
                          onClick={() => handleOpenProductCard(item)}
                          onKeyDown={handleRoleButtonKeyDown}
                          role="button"
                          tabIndex={0}
                          style={{
                            minHeight: '64px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '10px 14px',
                            border: cartItem ? '1px solid var(--soft-active-border)' : '1px solid var(--border-hairline)',
                            borderRadius: '14px',
                            background: cartItem ? 'var(--soft-active-bg)' : 'var(--paper)',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
                            {catatMultiSelect && cartItem && (
                              <input
                                type="checkbox"
                                className="bulk-select-checkbox"
                                checked={isCartSelected}
                                aria-label={`Pilih ${item.name} di keranjang`}
                                onClick={(e) => e.stopPropagation()}
                                onChange={() => {
                                  setSelectedCartIds((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(item.id)) next.delete(item.id);
                                    else next.add(item.id);
                                    return next;
                                  });
                                }}
                              />
                            )}
                            <div className="product-thumb-image product-medallion" style={{ width: '38px', height: '38px' }} aria-hidden="true">
                              <ProductSemanticIcon name={item.name} category={item.category} size={18} />
                            </div>
                            <div className="product-info-text" style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <strong className="product-info-name" style={{ fontSize: '14px' }}>{item.name}</strong>
                                {item.isSample && (
                                  <span className="tag-chip-contoh" style={{ fontSize: '12px', fontWeight: 700, padding: '1px 6px', borderRadius: '6px', border: '1px solid var(--border-hairline)' }}>
                                    Contoh
                                  </span>
                                )}
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '12px', color: 'var(--muted)' }}>
                                  {unitClean} · {packageModal === null ? 'Modal belum diketahui' : `Modal kemasan Rp${new Intl.NumberFormat('id-ID').format(packageModal)}`}
                                </span>
                                {cartItem && (
                                  <span className="tag-chip-stok tabular-nums" style={{ fontSize: '12px', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', border: '1px solid var(--border-hairline)' }}>
                                    ×{cartItem.qty} {cartItem.unit === 'pcs' ? 'Pcs' : (cartItem.packTypeLabel || packUnitName)} · +{cartItem.unit === 'pcs' ? cartItem.qty : cartItem.qty * (cartItem.unitsPerPack ?? item.packSize)} pcs · Rp{new Intl.NumberFormat('id-ID').format(cartItem.totalCost)}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                            {cartItem && (
                              <button
                                type="button"
                                aria-label={`Hapus ${item.name} dari keranjang`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  requestRemoveCartItems([item.id], item.name);
                                }}
                                style={{
                                  width: '44px',
                                  height: '44px',
                                  display: 'grid',
                                  placeItems: 'center',
                                  background: 'transparent',
                                  border: 'none',
                                  color: 'var(--red)',
                                  cursor: 'pointer',
                                  padding: 0,
                                }}
                              >
                                <InteractiveDeleteIcon size={17} />
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Ubah ${item.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenProductCard(item);
                              }}
                              style={{
                                width: '44px',
                                height: '44px',
                                display: 'grid',
                                placeItems: 'center',
                                background: 'transparent',
                                border: 'none',
                                color: 'var(--ink)',
                                cursor: 'pointer',
                                padding: 0,
                              }}
                            >
                              <Pencil size={18} />
                            </button>
                          </div>
                        </div>
                      </SwipeableItemCard>
                    );
                  }

                  // KEADAAN TERBUKA
                  return (
                    <div
                      id={`prod-card-${item.id}`}
                      key={item.id}
                      data-opened="true"
                      style={{
                        border: '1px solid var(--soft-active-border)',
                        borderRadius: '16px',
                        background: 'var(--paper)',
                        padding: '14px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '12px',
                        boxShadow: 'var(--shadow)',
                      }}
                    >
                      {/* Header Kartu Terbuka */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <div className="product-medallion" style={{ width: '38px', height: '38px' }} aria-hidden="true">
                            <ProductSemanticIcon name={item.name} category={item.category} size={18} />
                          </div>
                          <div>
                            <strong style={{ fontSize: '14px', display: 'block' }}>{item.name}</strong>
                            <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)' }}>
                              Jual: Rp{new Intl.NumberFormat('id-ID').format(item.sellingPricePerUnit)}/pcs
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setOpenedCardId(null)}
                          aria-label="Tutup kartu"
                          style={{
                            width: '44px',
                            height: '44px',
                            display: 'grid',
                            placeItems: 'center',
                            background: 'transparent',
                            border: 'none',
                            fontSize: '16px',
                            fontWeight: 900,
                            cursor: 'pointer',
                          }}
                        >
                          ✕
                        </button>
                      </div>

                      {/* 1. Kemasan & Isi per Kemasan (Vaul Picker: Dus, Pack, Toples, Renceng, Ball, Karton, Lusin, Pcs) */}
                      <div className="pack-calc-grid">
                        <div>
                          <label style={{ fontSize: '12px', fontWeight: 800, display: 'block', marginBottom: '4px' }}>
                            Jenis Kemasan
                          </label>
                          <button
                            type="button"
                            className="pack-type-select-btn"
                            onClick={() => setShowPackPickerSheet(true)}
                            aria-label={`Pilih jenis kemasan (saat ini ${cardDraftPackType})`}
                          >
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                              <DuotonePackIcon packType={cardDraftPackType} size={17} />
                              <span>{cardDraftPackType}</span>
                            </span>
                            <ChevronDown size={16} />
                          </button>
                        </div>

                        <div>
                          <label htmlFor={`isi-kemasan-${item.id}`} style={{ fontSize: '12px', fontWeight: 800, display: 'block', marginBottom: '4px' }}>
                            Isi / {cardDraftPackType} (pcs)
                          </label>
                          <input
                            id={`isi-kemasan-${item.id}`}
                            type="text"
                            inputMode="numeric"
                            className="field-input tabular-nums"
                            disabled={cardDraftUnit === 'pcs' || cardDraftPackType.toLowerCase() === 'pcs'}
                            value={cardDraftUnit === 'pcs' || cardDraftPackType.toLowerCase() === 'pcs' ? 1 : cardDraftUnitsPerPack === 0 ? '' : cardDraftUnitsPerPack}
                            onChange={(e) => {
                              const clean = e.target.value.replace(/\D/g, '');
                              setCardDraftUnitsPerPack(clean === '' ? 0 : Number(clean));
                            }}
                            onBlur={() => {
                              if (cardDraftUnitsPerPack < 1) setCardDraftUnitsPerPack(1);
                            }}
                            style={{ width: '100%', minHeight: '44px', textAlign: 'center', fontWeight: 850 }}
                          />
                        </div>
                      </div>

                      {/* 2. Jumlah Kemasan / Satuan + Kalkulasi Otomatis packs × unitsPerPack = total Pcs */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                        <div>
                          <label style={{ fontSize: '12px', fontWeight: 800, display: 'block' }}>
                            Jumlah ({cardDraftPackType})
                          </label>
                          <span className="tabular-nums" style={{ fontSize: '12px', fontWeight: 750, color: 'var(--green)' }}>
                            {Math.max(1, cardDraftQty)} × {effectiveUnitsPerPack} = {piecesToAdd} pcs
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <HoldRepeatStepperButton
                            onStep={() => handleCardQtyStep(-1, item)}
                            ariaLabel="Kurangi jumlah"
                          >
                            −
                          </HoldRepeatStepperButton>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={cardDraftQty === 0 ? '' : cardDraftQty}
                            onChange={(e) => {
                              const clean = e.target.value.replace(/\D/g, '');
                              if (clean === '') {
                                setCardDraftQty(0);
                              } else {
                                handleCardQtyChange(Number(clean), item);
                              }
                            }}
                            onBlur={() => {
                              if (cardDraftQty < 1) handleCardQtyChange(1, item);
                            }}
                            style={{
                              width: '72px',
                              height: '44px',
                              border: 'none',
                              borderRadius: '10px',
                              textAlign: 'center',
                              fontSize: '15px',
                              fontWeight: 700,
                              background: 'var(--surface-inset)',
                              color: 'var(--ink)',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          />
                          <HoldRepeatStepperButton
                            onStep={() => handleCardQtyStep(1, item)}
                            ariaLabel="Tambah jumlah"
                          >
                            +
                          </HoldRepeatStepperButton>
                        </div>
                      </div>
                      {cardValidationError === 'Isi jumlah' && (
                        <span style={{ color: 'var(--red)', fontSize: '12px', fontWeight: 700, marginTop: '-6px' }}>
                          Isi jumlah
                        </span>
                      )}

                      {/* Switch cepat Kemasan vs Eceran Pcs */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <label style={{ fontSize: '12px', fontWeight: 700 }}>Mode Hitung</label>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            className={`filter-chip ${cardDraftUnit === 'kemasan' ? 'active' : ''}`}
                            aria-pressed={cardDraftUnit === 'kemasan'}
                            onClick={() => handleCardUnitChange('kemasan', item)}
                            style={{ minHeight: '40px', minWidth: '44px', padding: '4px 12px' }}
                          >
                            Kemasan ({cardDraftPackType})
                          </button>
                          <button
                            type="button"
                            className={`filter-chip ${cardDraftUnit === 'pcs' ? 'active' : ''}`}
                            aria-pressed={cardDraftUnit === 'pcs'}
                            onClick={() => handleCardUnitChange('pcs', item)}
                            style={{ minHeight: '40px', minWidth: '44px', padding: '4px 12px' }}
                          >
                            Pcs
                          </button>
                        </div>
                      </div>

                      {/* 3. Baris Total nota: label "Total nota", input rupiah */}
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                          <label style={{ fontSize: '12px', fontWeight: 700 }}>Total nota</label>
                          <span style={{ fontSize: '12px', color: 'var(--muted)' }}>Awalan Rp</span>
                        </div>
                        <CurrencyInput
                          value={cardDraftCostStr.replace(/\D/g, '')}
                          prefix="Rp "
                          placeholder="Contoh: Rp 240.000"
                          ariaLabel="Total nota"
                          className="field-input tabular-nums"
                          onValueChange={(raw) => {
                            setCardDraftCostStr(raw ? formatRupiahInput(raw) : '');
                            setCardValidationError(null);
                          }}
                        />
                        {cardValidationError === 'Isi total nota' && (
                          <span style={{ color: 'var(--red)', fontSize: '12px', fontWeight: 700, display: 'block', marginTop: '4px' }}>
                            Isi total nota
                          </span>
                        )}
                      </div>

                      {/* 4. Baris Sumber uang */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <label style={{ fontSize: '12px', fontWeight: 700 }}>Sumber uang</label>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            className={`filter-chip ${cardDraftSourceMoney === 'SETORAN' ? 'active' : ''}`}
                            aria-pressed={cardDraftSourceMoney === 'SETORAN'}
                            onClick={() => setCardDraftSourceMoney('SETORAN')}
                            style={{ minHeight: '40px', padding: '4px 12px', fontSize: '12px' }}
                          >
                            Uang toko
                          </button>
                          <button
                            type="button"
                            className={`filter-chip ${cardDraftSourceMoney === 'PRIBADI' ? 'active' : ''}`}
                            aria-pressed={cardDraftSourceMoney === 'PRIBADI'}
                            onClick={() => setCardDraftSourceMoney('PRIBADI')}
                            style={{ minHeight: '40px', padding: '4px 12px', fontSize: '12px' }}
                          >
                            Uang pribadi
                          </button>
                        </div>
                      </div>

                      {/* 5. Baris Hasil */}
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        background: 'var(--surface-subtle)',
                        border: '1px solid var(--border-hairline)',
                        padding: '10px 12px',
                        borderRadius: '12px',
                        fontSize: '13px',
                      }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0, flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <strong style={{ color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
                              +{piecesToAdd} pcs · {newModalPerPcs === null ? 'modal belum diketahui' : `modal nota Rp${new Intl.NumberFormat('id-ID').format(newModalPerPcs)}/pcs`}
                            </strong>
                            {isModalNaik && (
                              <span style={{
                                background: 'var(--red-pale)',
                                color: 'var(--red)',
                                fontSize: '12px',
                                fontWeight: 700,
                                padding: '2px 8px',
                                borderRadius: '999px',
                              }}>
                                Naik Rp{new Intl.NumberFormat('id-ID').format(modalDiff)}/pcs
                              </span>
                            )}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', fontSize: '12px' }}>
                            <span style={{ color: 'var(--muted)' }}>Jika terjual semua:</span>
                            <strong style={{ color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
                              Rp{new Intl.NumberFormat('id-ID').format(grossPotential)}
                            </strong>
                            {netPotential !== null && (
                              <span style={{
                                color: netPotential >= 0 ? 'var(--green)' : 'var(--red)',
                                fontWeight: 850,
                                fontVariantNumeric: 'tabular-nums',
                              }}>
                                ({netPotential >= 0 ? '+' : ''}Rp{new Intl.NumberFormat('id-ID').format(netPotential)})
                              </span>
                            )}
                          </div>
                        </div>
                        <InfoButton
                          size={15}
                          onClick={() => setDetailModal({
                            title: `Rincian Belanja: ${item.name}`,
                            formula: 'Modal per pcs = Total nota ÷ pcs masuk',
                            rows: [
                              { label: 'Jumlah masuk', value: `${cardDraftQty} ${isKemasan ? `${packUnitName} (@${effectiveUnitsPerPack} pcs)` : 'pcs'} (+${piecesToAdd} pcs)` },
                              { label: 'Total nota', value: `Rp ${new Intl.NumberFormat('id-ID').format(totalCost)}`, isHighlight: true },
                              { label: 'Modal dari nota per pcs', value: newModalPerPcs === null ? 'Belum diketahui' : `Rp ${new Intl.NumberFormat('id-ID').format(newModalPerPcs)}/pcs` },
                              { label: 'Jika habis terjual', value: `Rp ${new Intl.NumberFormat('id-ID').format(grossPotential)}` },
                              { label: 'Selisih jual − nota', value: netPotential !== null ? `Rp ${new Intl.NumberFormat('id-ID').format(netPotential)}` : 'Belum diketahui', isHighlight: true },
                            ],
                            note: 'Modal nota per pcs dihitung dari total nota dibagi unit masuk. Mesin keuangan menghitung hasil persediaan setelah transaksi tersimpan; catatan pembelian lama tidak ditimpa.',
                          })}
                          label="Rincian belanja barang"
                        />
                      </div>

                      {/* 6. Tombol Aksi: Tambah ke keranjang ATAU Ubah + Hapus */}
                      {cartItem ? (
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '2px' }}>
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => handleAddOrUpdateCart(item)}
                            style={{ height: '48px', fontWeight: 900 }}
                          >
                            Ubah
                          </button>
                          <button
                            type="button"
                            className="btn btn-paper"
                            onClick={() => requestRemoveCartItems([item.id], item.name)}
                            style={{ height: '48px', fontWeight: 900, color: 'var(--red)', borderColor: 'var(--red)' }}
                          >
                            Hapus
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => handleAddOrUpdateCart(item)}
                          style={{ height: '48px', width: '100%', fontWeight: 900, marginTop: '2px' }}
                        >
                          Tambah ke keranjang
                        </button>
                      )}
                    </div>
                  );
                })}
            </div>

              </>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* SCREEN 3: KATALOG & CEK SISA STOK TERPADU                */}
        {/* ======================================================== */}
        {currentScreen === 'stok' && (
          <div>
            {activeCatalogList.length === 0 ? (
              inactiveCatalogList.length > 0 ? (
                <div className="katalog-archive-notice">
                  <Package size={34} strokeWidth={1.6} color="var(--blue)" />
                  <div style={{ fontSize: '14px', fontWeight: 900, color: 'var(--ink)' }}>
                    Semua Produk Sedang Nonaktif
                  </div>
                  <p style={{ fontSize: '12.5px', color: 'var(--muted)', margin: 0, maxWidth: '290px', lineHeight: 1.45 }}>
                    Terdapat {inactiveCatalogList.length} produk di arsip nonaktif. Aktifkan kembali dari Katalog atau tambahkan produk baru.
                  </p>
                  <div className="katalog-archive-actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        setKatalogStockFilter('NONAKTIF');
                        navigateToScreen('barang');
                      }}
                      style={{ minHeight: '44px', fontSize: '12.5px', fontWeight: 850 }}
                    >
                      Lihat {inactiveCatalogList.length} Produk Nonaktif
                    </button>
                    <button
                      type="button"
                      className="btn btn-paper"
                      onClick={openAddProductModal}
                      style={{ minHeight: '44px', fontSize: '12.5px', fontWeight: 800 }}
                    >
                      + Tambah Produk Baru
                    </button>
                  </div>
                </div>
              ) : (
                <Suspense fallback={null}>
                  <OnboardingEmptyCard
                    onAddFirstProduct={openAddProductModal}
                    onLoadSampleData={handleLoadSampleData}
                    isBusy={syncStatus.isSyncing}
                    canMutate={serverDataLoaded && syncStatus.isOnline}
                  />
                </Suspense>
              )
            ) : (
              <>
            {/* Temporal Headline Bar (WIB Date/Time + LIVE/Riwayat) */}
            <TemporalHeadlineBar
              selectedAsOfIso={selectedAsOfIso}
              onChangeAsOfIso={setSelectedAsOfIso}
              contextLabel="Posisi Stok & Harga"
              liveNowIso={liveClockIso}
            />

            {/* Compact 3-Column Pastel Stok Bento Summary Strip */}
            <div className="stok-bento-summary-strip" role="region" aria-label="Ringkasan stok toko">
              <button
                type="button"
                className={`stok-bento-stat-card tone-stok ${stockIntelBucket === 'LATEST_STOCK' ? 'active' : ''}`}
                aria-pressed={stockIntelBucket === 'LATEST_STOCK'}
                onClick={() => {
                  setStockIntelBucket((prev) => (prev === 'LATEST_STOCK' ? null : 'LATEST_STOCK'));
                  setStokPage(1);
                  setKatalogPage(1);
                }}
              >
                <span className="stok-bento-stat-label">Total Stok</span>
                <strong className="stok-bento-stat-val tabular-nums">
                  {new Intl.NumberFormat('id-ID').format(activeStoreSummary.totalAvailableUnits)} pcs
                </strong>
              </button>
              <button
                type="button"
                className="stok-bento-stat-card tone-potensi"
                onClick={() => {
                  setStokTab('KATALOG');
                  setStockIntelBucket(null);
                }}
              >
                <span className="stok-bento-stat-label">Potensi Jual</span>
                <strong className="stok-bento-stat-val tabular-nums" style={{ color: 'var(--green)' }}>
                  <MoneyDisplay amount={activeStoreSummary.totalRetailInventoryValue} size="sm" privacyHidden={privacyHidden} />
                </strong>
              </button>
              <button
                type="button"
                className={`stok-bento-stat-card tone-rak ${stockIntelBucket === 'UNSOLD' ? 'active' : ''}`}
                aria-pressed={stockIntelBucket === 'UNSOLD'}
                onClick={() => {
                  setStockIntelBucket((prev) => (prev === 'UNSOLD' ? null : 'UNSOLD'));
                  setStokPage(1);
                  setKatalogPage(1);
                }}
              >
                <span className="stok-bento-stat-label">Belum Terjual</span>
                <strong className="stok-bento-stat-val tabular-nums">
                  {stockIntelligence.unsoldItems.length} barang
                </strong>
              </button>
            </div>

            {/* Segmented Switch Hub: WAJIB URUTAN Katalog PERTAMA, Cek Sisa Stok KEDUA */}
            {(() => {
              const needCheckTotal = activeCatalogList.filter((item) => {
                const avail = activeStoreSummary.stockByProduct.get(item.id)?.availableUnits ?? 0;
                const filled = stockCounts[item.id] !== null && stockCounts[item.id] !== undefined;
                return hasRecordedStock(item.id) && avail > 0 && !filled && !checkedTodayIds.has(item.id);
              }).length;

              return (
                <div style={{ marginBottom: '12px' }}>
                  <LeafTabs
                    variant="segmented"
                    layoutId="stok-hub-leaf"
                    ariaLabel="Menu Katalog dan Cek Stok"
                    value={stokTab}
                    onChange={setStokTab}
                    options={[
                      {
                        id: 'KATALOG',
                        label: `Katalog (${activeCatalogList.length})`,
                        icon: <Package size={15} />,
                      },
                      {
                        id: 'CEK',
                        label: 'Cek Sisa Stok',
                        icon: <Boxes size={15} />,
                        badge: needCheckTotal > 0 ? needCheckTotal : undefined,
                      },
                    ]}
                  />
                </div>
              );
            })()}

            <div style={{ touchAction: 'pan-y' }} {...guardedTabSwipeProps}>
            {stokTab === 'KATALOG' ? (
              renderUnifiedCatalogSection('stok')
            ) : (
              <>
            {/* Compact Toolbar: ExpandableSearch + Badge Filter + Multi-Select */}
            {(() => {
              const stokFilterCount =
                (stokStatusFilter !== 'SEMUA' ? 1 : 0) +
                (stokCategory !== 'Semua' ? 1 : 0) +
                (stokSort !== 'default' ? 1 : 0) +
                (stockIntelBucket ? 1 : 0);

              return (
                <div className="native-utility-toolbar">
                  <ExpandableSearch
                    value={stokSearch}
                    onChange={(val) => {
                      setStokSearch(val);
                      setStokPage(1);
                    }}
                    placeholder="Cari barang cek stok..."
                    ariaLabel="Cari barang stok"
                  />
                  <button
                    type="button"
                    className={`utility-filter-btn ${stokFilterCount > 0 ? 'active' : ''}`}
                    aria-pressed={showStokFilterSheet || stokFilterCount > 0}
                    onClick={() => setShowStokFilterSheet(true)}
                    aria-label={`Buka filter stok (${stokFilterCount} aktif)`}
                  >
                    <SolarFilterIcon size={15} active={stokFilterCount > 0} />
                    <span>Filter</span>
                    {stokFilterCount > 0 && (
                      <span className="utility-filter-badge tabular-nums">{stokFilterCount}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    className={`utility-filter-btn ${stokMultiSelect ? 'active' : ''}`}
                    aria-pressed={stokMultiSelect}
                    onClick={() => {
                      setStokMultiSelect((prev) => !prev);
                      setSelectedStokIds(new Set());
                    }}
                    style={{ marginLeft: 'auto' }}
                  >
                    {stokMultiSelect ? <CheckSquare size={15} /> : <Square size={15} />}
                    <span>{stokMultiSelect ? 'Selesai' : 'Pilih'}</span>
                  </button>
                </div>
              );
            })()}

            {/* Stock Check Compact 1-Row Progress Header + Cek Tersimpan Sheet Trigger */}
            {(() => {
              const checkedCount = Object.values(stockCounts).filter(v => v !== null && v !== undefined).length;
              const totalCount = activeCatalogList.length;
              const pct = totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;
              const untouchedStockedItems = activeCatalogList.filter((item) => {
                const avail = activeStoreSummary.stockByProduct.get(item.id)?.availableUnits ?? 0;
                const val = stockCounts[item.id];
                return hasRecordedStock(item.id) && avail > 0 && (val === null || val === undefined);
              });

              const lastDepositTimeMs = Math.max(
                0,
                ...(docPayload.deposits || []).map((d) => Date.parse(d.occurredAt) || 0)
              );
              const cycleCheckMovements = (docPayload.stockMovements || [])
                .filter((m) => m.type === 'CHECK_ADJUSTMENT' && Date.parse(m.occurredAt) > lastDepositTimeMs)
                .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));

              return (
                <div className="audit-status-strip is-compact">
                  <div className="audit-compact-top">
                    <div className="audit-compact-progress-wrap">
                      <span
                        style={{
                          width: '7px',
                          height: '7px',
                          borderRadius: '50%',
                          flexShrink: 0,
                          background: pct === 100 ? 'var(--green)' : 'var(--cta-accent)',
                        }}
                      />
                      <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink)', whiteSpace: 'nowrap' }}>
                        Pemeriksaan Sisa
                      </span>
                      <span className="tabular-nums" style={{ fontSize: '12px', fontWeight: 700, color: 'var(--muted)', whiteSpace: 'nowrap' }}>
                        {checkedCount}/{totalCount} ({pct}%)
                      </span>
                    </div>

                    <div className="audit-compact-actions">
                      {untouchedStockedItems.length > 0 && (
                        <button
                          type="button"
                          className="audit-compact-btn primary"
                          onClick={() => {
                            setStockCounts((prev) => {
                              const next = { ...prev };
                              untouchedStockedItems.forEach((item) => {
                                next[item.id] = activeStoreSummary.stockByProduct.get(item.id)?.availableUnits ?? 0;
                              });
                              return next;
                            });
                            showToast(`${untouchedStockedItems.length} barang berstok ditandai pas (0 terjual).`);
                          }}
                        >
                          <Check size={13} strokeWidth={2.5} />
                          <span>Semua Pas ({untouchedStockedItems.length})</span>
                        </button>
                      )}
                      {checkedCount > 0 && (
                        <button
                          type="button"
                          className="audit-compact-btn"
                          onClick={() => setStockCounts({})}
                        >
                          Reset
                        </button>
                      )}
                      <button
                        type="button"
                        className="audit-compact-btn"
                        onClick={() => setShowSavedChecksSheet(true)}
                        aria-label={`Lihat cek tersimpan (${cycleCheckMovements.length})`}
                      >
                        <History size={13} />
                        <span className="tabular-nums">Cek tersimpan ({cycleCheckMovements.length})</span>
                      </button>
                    </div>
                  </div>
                  <TideProgress
                    value={checkedCount}
                    max={totalCount}
                    ariaLabel={`Kemajuan pemeriksaan ${pct}%`}
                  />
                </div>
              );
            })()}

            {/* Stock List with Collapsible Category Accordions, Pagination, Swipe & Streamlined 2-Row Card */}
            {(() => {
              const filteredCatalog = getFilteredByIntelBucket(activeCatalogList)
                .filter((item) => {
                  const matchCat = stokCategory === 'Semua' || item.category === stokCategory;
                  const q = stokSearch.trim().toLowerCase();
                  const matchSearch = !q || item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q);
                  const avail = activeStoreSummary.stockByProduct.get(item.id)?.availableUnits ?? 0;
                  const isFilled = stockCounts[item.id] !== null && stockCounts[item.id] !== undefined;
                  const hasStock = hasRecordedStock(item.id);
                  const matchStatus =
                    stokStatusFilter === 'SEMUA'
                      ? true
                      : stokStatusFilter === 'PERLU_DICEK'
                      ? hasStock && avail > 0 && !isFilled && !checkedTodayIds.has(item.id)
                      : stokStatusFilter === 'STOK_KOSONG'
                      ? !hasStock || avail <= 0
                      : isFilled || checkedTodayIds.has(item.id);
                  return matchCat && matchSearch && matchStatus;
                })
                .sort((a, b) => {
                  if (stokSort === 'alphabetical') return a.name.localeCompare(b.name, 'id-ID');
                  if (stokSort === 'stock-desc') {
                    const avA = activeStoreSummary.stockByProduct.get(a.id)?.availableUnits ?? 0;
                    const avB = activeStoreSummary.stockByProduct.get(b.id)?.availableUnits ?? 0;
                    return avB - avA || a.name.localeCompare(b.name, 'id-ID');
                  }
                  return 0;
                });

              if (filteredCatalog.length === 0) {
                return (
                  <div className="stock-empty-state">
                    <Search size={42} strokeWidth={1.6} style={{ opacity: 0.65, color: 'var(--brand-tint-text)' }} />
                    <div style={{ fontSize: '13.5px', fontWeight: 850, color: 'var(--ink)' }}>Barang Tidak Ditemukan</div>
                    <div style={{ fontSize: '12px', color: 'var(--muted)', maxWidth: '240px', lineHeight: 1.4 }}>
                      Tidak ada barang yang cocok dengan kata kunci atau filter terpilih.
                    </div>
                    <button
                      type="button"
                      className="btn btn-paper"
                      onClick={() => {
                        setStokSearch('');
                        setStokCategory('Semua');
                        setStokStatusFilter('SEMUA');
                        setStokSort('default');
                        setStockIntelBucket(null);
                        setStokPage(1);
                      }}
                      style={{ minHeight: '44px', fontSize: '12px', fontWeight: 800, padding: '4px 14px', marginTop: '4px' }}
                    >
                      Reset Filter Pencarian
                    </button>
                  </div>
                );
              }

              const totalStokPages = Math.max(1, Math.ceil(filteredCatalog.length / ITEMS_PER_PAGE));
              const safeStokPage = Math.min(stokPage, totalStokPages);
              const stokPageStart = (safeStokPage - 1) * ITEMS_PER_PAGE;
              const pagedStokCatalog = filteredCatalog.slice(stokPageStart, stokPageStart + ITEMS_PER_PAGE);

              const groupedStokByCategory = new Map<string, ProductItem[]>();
              pagedStokCatalog.forEach((it) => {
                const list = groupedStokByCategory.get(it.category) ?? [];
                list.push(it);
                groupedStokByCategory.set(it.category, list);
              });

              const markSingleItemChecked = (prod: ProductItem) => {
                const avail = activeStoreSummary.stockByProduct.get(prod.id)?.availableUnits ?? 0;
                const alreadyChecked = checkedTodayIds.has(prod.id);
                if (alreadyChecked) {
                  setCheckedTodayIds((prev) => {
                    const next = new Set(prev);
                    next.delete(prod.id);
                    return next;
                  });
                  setStockCounts((prev) => {
                    const next = { ...prev };
                    delete next[prod.id];
                    return next;
                  });
                  showToast(`${prod.name} dikembalikan ke status belum dicek.`);
                } else {
                  setCheckedTodayIds((prev) => {
                    const next = new Set(prev);
                    next.add(prod.id);
                    return next;
                  });
                  setStockCounts((prev) => ({
                    ...prev,
                    [prod.id]: prev[prod.id] ?? avail,
                  }));
                  showToast(`${prod.name} ditandai sudah dicek ✓`);
                }
              };

              const renderStockCheckCard = (item: ProductItem) => {
                const currentAvailable = activeStoreSummary.stockByProduct.get(item.id)?.availableUnits ?? 0;
                const count = stockCounts[item.id];
                const isFilled = count !== null && count !== undefined;
                let previewSold = 0;
                let previewRevenue = 0;

                if (isFilled) {
                  const numCount = Number(count);
                  if (numCount < currentAvailable) {
                    previewSold = currentAvailable - numCount;
                    previewRevenue = previewSold * item.sellingPricePerUnit;
                  }
                }

                const hasStock = hasRecordedStock(item.id);
                const isStokAwal = !hasStock;
                const isCheckedToday = checkedTodayIds.has(item.id);
                const physicalVal = isFilled ? Number(count) : (isStokAwal ? 0 : currentAvailable);
                const extraUnits = !isStokAwal && isFilled && physicalVal > currentAvailable
                  ? physicalVal - currentAvailable
                  : 0;
                const isExactMatch = !isStokAwal && isFilled && physicalVal === currentAvailable;
                const packLabel = extractPackUnitLabel(item.unit);
                const isRestockedItem = stockIntelligence.restockedProductIds.has(item.id);
                const isSelected = selectedStokIds.has(item.id);

                return (
                  <SwipeableItemCard
                    key={item.id}
                    onSwipeRight={() => quickCheckProductWithUndo(item.id, item.name, currentAvailable)}
                    rightLabel="Sudah Dicek ✓"
                    onQuickEdit={() => openEditProductModal(item)}
                    onQuickDelete={() => requestRemoveProducts([item.id], item.name)}
                    deleteLabel="Hapus"
                    onHold={() => {
                      setStokMultiSelect(true);
                      setSelectedStokIds((prev) => new Set(prev).add(item.id));
                      showToast(`Mode pilih aktif (${item.name})`);
                    }}
                  >
                    <div className={`stock-check-card ${extraUnits > 0 ? 'has-excess' : isExactMatch ? 'is-pas' : ''}`}>
                      {/* ROW 1: Icon + Product Name + Inline Sisa & Harga + StrokeChecklist */}
                      <div className="stock-card-row1">
                        {stokMultiSelect && (
                          <TriStateCheckbox
                            checked={isSelected}
                            ariaLabel={`Pilih ${item.name}`}
                            onChange={() => {
                              setSelectedStokIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(item.id)) next.delete(item.id);
                                else next.add(item.id);
                                return next;
                              });
                            }}
                          />
                        )}
                        <button
                          type="button"
                          className="stock-card-head-btn"
                          onClick={() => setSelectedCatalogProductDetail(item)}
                        >
                          <div className="product-medallion product-thumb-image" aria-hidden="true">
                            <ProductSemanticIcon name={item.name} category={item.category} size={18} />
                          </div>
                          <div className="stock-card-meta">
                            <div className="stock-card-title-row">
                              <span className="stock-product-name">{item.name}</span>
                              {isRestockedItem && (
                                <span className="intel-restok-badge">+Restok</span>
                              )}
                            </div>
                            <span className="stock-card-inline-sub">
                              {isStokAwal ? 'Belum ada stok (0 pcs)' : `Sisa ${currentAvailable} pcs`} · Rp {new Intl.NumberFormat('id-ID').format(item.sellingPricePerUnit)}/pcs
                            </span>
                          </div>
                        </button>

                        <StrokeChecklist
                          checked={isCheckedToday}
                          label="Dicek ✓"
                          checkedLabel="Sudah Dicek ✓"
                          onClick={() => markSingleItemChecked(item)}
                        />
                      </div>

                      {/* ROW 2: OdometerStepper + 3 Quick Chips (Pas, Habis, +Restok) */}
                      <div className="stock-card-row2">
                        <OdometerStepper
                          value={isFilled ? count : (isStokAwal ? null : currentAvailable)}
                          placeholder={isStokAwal ? '0' : String(currentAvailable)}
                          min={0}
                          pasValue={isStokAwal ? undefined : currentAvailable}
                          enableQuickPopover
                          ariaLabel={`Sisa fisik ${item.name}`}
                          decrementAriaLabel={`Kurangi ${item.name}`}
                          incrementAriaLabel={`Tambah ${item.name}`}
                          onStepByButton={(delta) => {
                            setStockCounts((prev) => ({
                              ...prev,
                              [item.id]: Math.max(0, (prev[item.id] ?? (isStokAwal ? 0 : currentAvailable)) + delta),
                            }));
                          }}
                          onChange={(nextVal) => {
                            setStockCounts((prev) => ({ ...prev, [item.id]: nextVal }));
                          }}
                        />

                        <div className="stock-card-quick-row">
                          {!isStokAwal && currentAvailable > 0 ? (
                            <>
                              <button
                                type="button"
                                className={`stock-quick-chip ${isExactMatch ? 'active-pas' : ''}`}
                                aria-label={`Pas (${currentAvailable} pcs)`}
                                onClick={() => {
                                  setStockCounts(prev => ({ ...prev, [item.id]: currentAvailable }));
                                }}
                              >
                                <Check size={12} strokeWidth={2.8} />
                                <span>Pas</span>
                              </button>
                              <button
                                type="button"
                                className={`stock-quick-chip ${isFilled && Number(count) === 0 ? 'active-zero' : ''}`}
                                onClick={() => {
                                  setStockCounts(prev => ({ ...prev, [item.id]: 0 }));
                                }}
                              >
                                Habis
                              </button>
                              <button
                                type="button"
                                className="stock-quick-chip restok"
                                onClick={() => openQuickRestokModal(item, extraUnits > 0 ? extraUnits : undefined)}
                              >
                                <Plus size={12} strokeWidth={2.8} />
                                <span>Restok</span>
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className={`stock-quick-chip ${isFilled && Number(count) === 0 ? 'active-pas' : ''}`}
                                onClick={() => setStockCounts(prev => ({ ...prev, [item.id]: 0 }))}
                              >
                                Isi 0
                              </button>
                              {item.packSize > 1 && (
                                <button
                                  type="button"
                                  className="stock-quick-chip"
                                  aria-label={`Tambah 1 ${packLabel} (${item.packSize} pcs)`}
                                  onClick={() => setStockCounts(prev => ({
                                    ...prev,
                                    [item.id]: (prev[item.id] ?? 0) + item.packSize,
                                  }))}
                                >
                                  +1 {packLabel}
                                </button>
                              )}
                              <button
                                type="button"
                                className="stock-quick-chip restok"
                                onClick={() => openQuickRestokModal(item)}
                              >
                                <Plus size={12} strokeWidth={2.8} />
                                <span>Restok</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Live Causal Meta when sold preview is active */}
                      {!isStokAwal && isFilled && previewSold > 0 && (
                        <div className="stock-card-live-meta tabular-nums">
                          <span style={{ color: 'var(--red)', fontWeight: 700 }}>
                            Terjual {previewSold} pcs
                          </span>
                          <span style={{ color: 'var(--green)', fontWeight: 700 }}>
                            +Rp {new Intl.NumberFormat('id-ID').format(previewRevenue)}
                          </span>
                        </div>
                      )}

                      {/* Causal Restok Bridge when user steps '+' above currentAvailable */}
                      {extraUnits > 0 && (
                        <div className="stock-excess-bridge">
                          <div className="stock-excess-copy">
                            <strong>Ada tambahan +{extraUnits} pcs?</strong>
                            <span>Catat sebagai restok agar stok bertambah sah &amp; modal ikut terhitung.</span>
                          </div>
                          <div className="stock-excess-actions">
                            <button
                              type="button"
                              className="btn btn-primary"
                              onClick={() => openQuickRestokModal(item, extraUnits)}
                              style={{ minHeight: '44px', flex: 1, fontSize: '12.5px', fontWeight: 900 }}
                            >
                              + Catat Restok (+{extraUnits} pcs)
                            </button>
                            <button
                              type="button"
                              className="btn btn-paper"
                              onClick={() => setStockCounts(prev => ({ ...prev, [item.id]: currentAvailable }))}
                              style={{ minHeight: '44px', padding: '0 12px', fontSize: '12px', fontWeight: 800 }}
                            >
                              Pas ({currentAvailable})
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Input Terjual saat diskon dengan Perforated Ticket Dash */}
                      {(() => {
                        if (!item.discountDay || !item.discountPerUnit) return null;
                        const prodChecks = (docPayload.stockMovements || [])
                          .filter(m => m.productId === item.id && m.type === 'CHECK_ADJUSTMENT')
                          .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
                        const prevCheckTime = prodChecks[0]?.occurredAt || (docPayload.purchaseRecords || []).filter(pr => pr.productId === item.id)[0]?.occurredAt || new Date(Date.now() - 86400000).toISOString();
                        const crossedDiscountDay = hasDayInInterval(prevCheckTime, new Date().toISOString(), item.discountDay);

                        if (!crossedDiscountDay) return null;

                        return (
                          <div className="perforated-ticket-row">
                            <span style={{ fontSize: '12px', color: 'var(--ink)', fontWeight: 600 }}>
                              Terjual saat diskon Hari {item.discountDay} <span style={{ color: 'var(--muted)', fontSize: '12px' }}>(−Rp {new Intl.NumberFormat('id-ID').format(item.discountPerUnit)}/pcs)</span>
                            </span>
                            <input
                              type="number"
                              min="0"
                              step="1"
                              inputMode="numeric"
                              className="stepper-input"
                              style={{ width: '72px', height: '44px', textAlign: 'center', fontSize: '14px', borderRadius: '10px', border: 'none', background: 'var(--surface-inset)' }}
                              placeholder="0"
                              aria-label={`Terjual saat diskon ${item.name}`}
                              value={discountCounts[item.id] !== undefined && discountCounts[item.id] !== null ? discountCounts[item.id]! : ''}
                              onChange={(e) => {
                                const val = e.target.value.trim();
                                if (val === '') {
                                  setDiscountCounts(prev => ({ ...prev, [item.id]: null }));
                                } else if (/^\d+$/.test(val)) {
                                  setDiscountCounts(prev => ({ ...prev, [item.id]: Number(val) }));
                                }
                              }}
                            />
                          </div>
                        );
                      })()}
                    </div>
                  </SwipeableItemCard>
                );
              };

              if (filteredCatalog.length > 36) {
                return (
                  <VirtualizedCardStack
                    items={filteredCatalog}
                    getKey={(item) => item.id}
                    estimateSize={132}
                    gap={10}
                    className="stock-check-list"
                    renderItem={renderStockCheckCard}
                  />
                );
              }

              return (
                <>
                  <div className="stock-check-list" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {Array.from(groupedStokByCategory.entries()).map(([catName, catItems]) => {
                      const accKey = `stok-${catName}`;
                      const isCollapsed = isCategoryCollapsed(accKey, catName);
                      return (
                        <div key={catName} className="category-accordion-group">
                          <button
                            type="button"
                            className="category-accordion-header"
                            aria-expanded={!isCollapsed}
                            onClick={() => toggleCategoryAccordion(accKey, catName)}
                          >
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                              <CategoryBadge25D category={catName} size={22} />
                              <span>{catName}</span>
                            </span>
                            <span className="category-accordion-meta tabular-nums">
                              <span>{catItems.length} item</span>
                              {isCollapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                            </span>
                          </button>

                          {!isCollapsed && (
                            <div className="stock-check-grid">
                              {catItems.map(renderStockCheckCard)}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Clean Pagination Bar */}
                  {filteredCatalog.length > ITEMS_PER_PAGE && (
                    <div className="pagination-bar" role="navigation" aria-label="Halaman cek sisa stok">
                      <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 700 }}>
                        {stokPageStart + 1}–{Math.min(stokPageStart + ITEMS_PER_PAGE, filteredCatalog.length)} dari {filteredCatalog.length} barang
                      </span>
                      <div className="pagination-pages">
                        {Array.from({ length: totalStokPages }, (_, idx) => idx + 1).map((pageNum) => (
                          <button
                            key={pageNum}
                            type="button"
                            className={`pagination-page-btn ${safeStokPage === pageNum ? 'active' : ''}`}
                            onClick={() => setStokPage(pageNum)}
                            aria-current={safeStokPage === pageNum ? 'page' : undefined}
                          >
                            {pageNum}
                          </button>
                        ))}
                        {safeStokPage < totalStokPages && (
                          <button
                            type="button"
                            className="btn btn-paper"
                            onClick={() => setStokPage((p) => Math.min(totalStokPages, p + 1))}
                            style={{ minHeight: '44px', padding: '0 14px', fontSize: '12px', fontWeight: 800 }}
                          >
                            Muat Berikutnya
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </>
              );
            })()}


            {/* Compact Subtle Corner Translucent FAB above Bottom Dock (Swipe Right to Dock, Hold for Sheet) */}
            {!stokMultiSelect && (() => {
              const checkedEntries = Object.entries(stockCounts).filter(([, value]) => value !== null && value !== undefined);
              const checkedCount = checkedEntries.length;
              const totalCount = activeCatalogList.length;
              const hasSalesComputableItem = checkedEntries.some(([productId]) => hasRecordedStock(productId));
              const stockActionLabel = hasSalesComputableItem ? 'Simpan & Hitung Penjualan' : 'Simpan Stok Awal';

              if (fabDocked) {
                return (
                  <button
                    type="button"
                    className="stock-corner-fab-docked native-touch-surface"
                    onClick={() => setFabDocked(false)}
                    aria-label={`Buka tombol ${stockActionLabel} (${checkedCount} diisi)`}
                  >
                    <ChevronLeft size={14} strokeWidth={2.5} />
                    <span className="stock-corner-fab-count tabular-nums">{checkedCount}</span>
                  </button>
                );
              }

              return (
                <button
                  type="button"
                  className={`stock-corner-fab native-touch-surface ${fabGestures.isPressed ? 'is-pressing' : ''} ${fabGestures.isHolding ? 'is-holding' : ''}`}
                  disabled={!serverDataLoaded || !syncStatus.isOnline || checkedCount === 0}
                  onClick={handleSaveStockCheck}
                  aria-label={`${stockActionLabel}. ${checkedCount} dari ${totalCount} item telah diisi.`}
                  {...fabGestures.gestureProps}
                >
                  <span className="stock-corner-fab-count">{checkedCount}</span>
                  <span>{stockActionLabel}</span>
                  <ArrowRight size={15} strokeWidth={2.5} />
                </button>
              );
            })()}
              </>
            )}
            </div>
              </>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* SCREEN 4: SETORAN KARYAWAN (FOCUSED JAGO / GOPAY UX)     */}
        {/* ======================================================== */}
        {currentScreen === 'setoran' && (() => {
          const isCashCounted = receivedAmountInput !== null;
          const actualReceived = receivedAmountInput ?? 0;
          const discrepancy = actualReceived - expectedAmount;

          let statusTag = 'MENUNGGU SETORAN';
          let statusColor = 'var(--muted)';
          let statusBg = 'var(--canvas)';

          if (isCashCounted) {
            if (storeSummary.certainty !== 'PASTI') {
              statusTag = 'PERLU DIPERIKSA';
              statusColor = 'var(--blue)';
              statusBg = 'var(--blue-pale)';
            } else if (actualReceived === expectedAmount) {
              statusTag = 'COCOK';
              statusColor = 'var(--green)';
              statusBg = 'var(--green-pale)';
            } else if (actualReceived > expectedAmount) {
              statusTag = 'BELUM COCOK';
              statusColor = 'var(--blue)';
              statusBg = 'var(--blue-pale)';
            } else {
              statusTag = 'BELUM COCOK';
              statusColor = 'var(--red)';
              statusBg = 'var(--red-pale)';
            }
          }

          const reconciliationDescription = !isCashCounted
            ? 'Isi jumlah uang diterima pemilik.'
            : storeSummary.certainty !== 'PASTI'
            ? 'Selisih belum pasti. Cek data stok dan catatan terkait.'
            : actualReceived === expectedAmount
            ? 'Uang diterima cocok dengan target setoran.'
            : actualReceived < expectedAmount
            ? `Uang diterima kurang Rp ${new Intl.NumberFormat('id-ID').format(expectedAmount - actualReceived)}.`
            : `Uang diterima lebih Rp ${new Intl.NumberFormat('id-ID').format(actualReceived - expectedAmount)}.`;

          const sortedDeposits = [...(docPayload.deposits || [])].sort(
            (a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)
          );
          const activeDepositCycle =
            depositCycles.find((c) => c.isCurrent) ?? depositCycles[depositCycles.length - 1] ?? null;

          return (
            <div>
              {/* Stock-Check Readiness Strip (persistent from Neon ledger) */}
              {depositReadiness.needsStockCheck ? (
                <div
                  role="region"
                  aria-label="Pengingat cek sisa stok sebelum setoran"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    flexWrap: 'wrap',
                    padding: '12px 14px',
                    borderRadius: '14px',
                    background: 'var(--amber-pale)',
                    border: '1px solid rgba(180, 83, 9, 0.25)',
                    marginBottom: '12px',
                  }}
                >
                  <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ink)' }}>
                      Cek sisa stok dulu ({depositReadiness.checkedProductsCount}/{depositReadiness.stockedProductsCount} barang dicek)
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--ink)', opacity: 0.85, marginTop: '2px', lineHeight: 1.35 }}>
                      {expectedAmount === 0
                        ? 'Sisa stok siklus ini belum dihitung sehingga target setoran masih Rp 0.'
                        : `Masih ada ${depositReadiness.uncheckedProductsCount} barang berstok yang belum dicek di siklus ini.`}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-paper"
                    onClick={() => {
                      setStokTab('CEK');
                      navigateToScreen('stok');
                    }}
                    style={{
                      minHeight: '44px',
                      padding: '8px 14px',
                      fontSize: '12px',
                      fontWeight: 700,
                      borderColor: 'var(--border-hairline)',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                    }}
                  >
                    Cek Sisa Stok →
                  </button>
                </div>
              ) : depositReadiness.stockedProductsCount > 0 ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '8px 12px',
                    borderRadius: '12px',
                    background: 'var(--green-pale)',
                    border: '1px solid var(--green)',
                    fontSize: '12px',
                    fontWeight: 800,
                    color: 'var(--green)',
                    marginBottom: '12px',
                  }}
                >
                  <CheckCircle2 size={15} />
                  <span>
                    Stok siklus ini sudah dicek ({depositReadiness.checkedProductsCount}/{depositReadiness.stockedProductsCount} barang)
                  </span>
                </div>
              ) : null}

              {/* Warning Callout only if data has accounting uncertainty */}
              {isCashCounted && storeSummary.certainty !== 'PASTI' && (
                <div className="warning-callout" style={{ marginBottom: '12px' }}>
                  <div className="warning-callout-icon">!</div>
                  <div style={{ fontSize: '12px', lineHeight: 1.4 }}>
                    Perhatian: {storeSummary.reviewReason || 'Angka penjualan belum final'}. Cek modal atau sisa stok terlebih dahulu.
                  </div>
                </div>
              )}

              {/* SINGLE MASTER SETTLEMENT SLIP (BANK JAGO / GOPAY CLEAN UX) */}
              <div className="master-settlement-slip">
                {/* Header bar: Clean Docket Title & Integrated Calendar Trigger */}
                <div className="slip-header-bar">
                  <div className="slip-docket-title">
                    <span className="slip-docket-dot" />
                    <span>Catatan Setoran ke-{(docPayload.deposits?.length || 0) + 1}</span>
                  </div>

                  <button
                    type="button"
                    className="slip-date-trigger"
                    onClick={() => {
                      setCustomDateInput(toLocalDateKey(depositDateIso));
                      setShowDateModal(true);
                    }}
                    title="Ubah Tanggal Setoran"
                  >
                    <Calendar size={13} color="var(--blue)" />
                    <span>{depositDate}</span>
                    {selectedDateTab !== 'HARI_INI' && <span className="slip-date-badge-modified">Kustom</span>}
                    <ChevronDown size={14} style={{ opacity: 0.55 }} />
                  </button>
                </div>

                {/* Supporting reference: calculated sales remain separate from cash handover */}
                <div className="slip-sales-reference">
                  <span>Penjualan kotor terhitung</span>
                  <strong className="tabular-nums">
                    {storeSummary.grossSales.min !== storeSummary.grossSales.max ? '≈ ' : ''}
                    Rp {new Intl.NumberFormat('id-ID').format(storeSummary.grossSales.min)}
                    {storeSummary.grossSales.min !== storeSummary.grossSales.max
                      ? ` – Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.grossSales.max)}`
                      : ''}
                  </strong>
                  <small>Dari cek sisa stok, sebelum diskon</small>
                </div>

                {/* Consolidated Causal Breakdown + Inline Biaya & Pemasukan Controls */}
                <Suspense fallback={<div className="bento-card" style={{ minHeight: '140px' }} aria-hidden="true" />}>
                  <SetoranCausalPanel
                    activeCycle={activeDepositCycle}
                    storeSummary={storeSummary}
                    docPayload={docPayload}
                    catalog={catalogList}
                    canMutate={serverDataLoaded && syncStatus.isOnline}
                    isSyncing={syncStatus.isSyncing}
                    onOpenCekStok={() => {
                      setStokTab('CEK');
                      navigateToScreen('stok');
                    }}
                    onOpenBiayaScreen={(tab) => {
                      setBiayaTab(tab);
                      navigateToScreen('biaya');
                    }}
                    onQuickSaveExpense={saveExpenseRecord}
                    onQuickSaveIncome={saveOtherIncomeRecord}
                    onRequestCancelRecord={requestVoidOperationalEntry}
                  />
                </Suspense>

                {/* Focused Digital Pocket Card: Deep Sapphire–Jade Header + Contained Nominal Input + Quick Fill Chips */}
                <div className="setoran-focus-stack">
                  <div className="setoran-pocket-card">
                    <button
                      type="button"
                      className="setoran-target-row chromatic-pocket-card"
                      style={{ width: '100%', textAlign: 'left' }}
                      aria-label="Lihat rincian Uang siap setoran"
                      onClick={() => {
                        const breakdown = catalogList.map(item => {
                          const sold = storeSummary.stockByProduct.get(item.id)?.unitsSold || 0;
                          return {
                            name: item.name,
                            calculation: `${sold} pcs × Rp ${new Intl.NumberFormat('id-ID').format(item.sellingPricePerUnit)}`,
                            total: `Rp ${new Intl.NumberFormat('id-ID').format(sold * item.sellingPricePerUnit)}`,
                          };
                        }).filter(i => !i.total.includes('Rp 0'));

                        setDetailModal({
                          title: 'Uang Siap Setoran',
                          formula: 'Kewajiban setoran kumulatif − nilai seharusnya pada setoran sebelumnya',
                          rows: [
                            { label: 'Penjualan sebelum diskon', value: `+Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.grossSales.min)}` },
                            { label: 'Potongan diskon (batas atas)', value: `-Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.discountTotal.max)}`, isNegative: true },
                            { label: 'Omzet bersih (setelah diskon)', value: `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.untungKotor.min)}` },
                            { label: 'Pemasukan lain', value: `+Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.otherIncomeTotal)}` },
                            { label: 'Pengeluaran dari laci', value: `-Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.expensesLaci)}`, isNegative: true },
                            { label: 'Kewajiban setoran kumulatif', value: `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.cumulativeExpectedDeposit)}` },
                            { label: 'Uang siap setoran sebelumnya', value: `-Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.previousExpectedTotal)}`, isNegative: true },
                            { label: 'Kewajiban baru periode berjalan', value: `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.runningExpectedDeposit)}` },
                            ...(storeSummary.hasNewDepositDue || storeSummary.previousExpectedTotal === 0
                              ? [{ label: 'Uang siap setoran saat ini', value: `Rp ${new Intl.NumberFormat('id-ID').format(expectedAmount)}`, isHighlight: true }]
                              : [{ label: 'Acuan setoran terakhir (tidak ada kewajiban baru)', value: `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.lastDepositExpectedAmount)}`, isHighlight: true }]),
                          ],
                          note: 'Setoran berjalan dihitung dari kewajiban kumulatif dikurangi nilai seharusnya pada setoran sebelumnya.',
                          showItemsLink: breakdown.length > 0,
                          itemsBreakdown: breakdown,
                        });
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="slip-metric-label">
                          <span>Uang siap setoran</span>
                        </div>
                        {storeSummary.expensesLaci > 0 && (
                          <p className="setoran-pocket-sub">
                            {expectedAmount === 0
                              ? `Terpotong biaya laci Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.expensesLaci)}`
                              : `Sudah potong biaya laci Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.expensesLaci)}`}
                          </p>
                        )}
                        {!storeSummary.hasNewDepositDue && storeSummary.previousExpectedTotal > 0 && (
                          <p className="setoran-pocket-sub">
                            Tidak ada kewajiban baru. Nilai terakhir sebagai acuan.
                          </p>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                        <div className="slip-target-amount tabular-nums">
                          <OdometerCounter prefix="Rp " value={expectedAmount} />
                        </div>
                        <ChevronRight size={16} style={{ opacity: 0.55 }} aria-hidden="true" />
                      </div>
                    </button>

                    {/* Full-width Uang Diterima Pemilik Card (zero overflowing blue focus outline; Hold copies nominal) */}
                    <div
                      className={`setoran-nominal-card native-touch-surface ${setoranNominalHoldGestures.isPressed ? 'is-pressing' : ''} ${setoranNominalHoldGestures.isHolding ? 'is-holding' : ''}`}
                      {...guardedSetoranHoldProps}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <label htmlFor="dep-received-amount" className="slip-metric-label" style={{ marginBottom: 0 }}>
                          <span>Uang diterima pemilik</span>
                        </label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          {isCashCounted && (
                            <span
                              className={`setoran-diff-pill ${
                                discrepancy === 0 ? 'pas' : discrepancy < 0 ? 'kurang' : 'lebih'
                              }`}
                            >
                              {discrepancy === 0 ? 'Pas' : discrepancy < 0 ? 'Kurang' : 'Lebih'}
                            </span>
                          )}
                          {receivedAmountInput !== null && receivedAmountInput > 0 && (
                            <button
                              type="button"
                              onClick={() => setReceivedAmountInput(null)}
                              style={{
                                minHeight: '44px',
                                padding: '0 12px',
                                borderRadius: '10px',
                                fontSize: '12px',
                                fontWeight: 750,
                                color: 'var(--muted)',
                                background: 'var(--surface-subtle)',
                              }}
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="slip-inline-input-box">
                        <span className="slip-inline-prefix">Rp</span>
                        <CurrencyInput
                          id="dep-received-amount"
                          prefix=""
                          className="slip-inline-input tabular-nums"
                          placeholder="0"
                          value={receivedAmountInput ?? ''}
                          onValueChange={(raw) => {
                            setReceivedAmountInput(raw === '' ? null : Number(raw));
                          }}
                          onFocus={(e) => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                        />
                      </div>

                      {/* Quick Amount Chips: Tap to fill, Hold to Reset Rp 0 */}
                      <div className="quick-amount-strip" role="group" aria-label="Pilih nominal cepat">
                        <HoldableQuickChip
                          active={receivedAmountInput === expectedAmount}
                          onSelect={() => setReceivedAmountInput(expectedAmount)}
                          onHoldReset={() => {
                            setReceivedAmountInput(0);
                            showToast('Nominal setoran direset ke Rp 0');
                          }}
                        >
                          Pas Total
                        </HoldableQuickChip>
                        <HoldableQuickChip
                          onSelect={() => setReceivedAmountInput((prev) => (prev ?? 0) + 50_000)}
                          onHoldReset={() => {
                            setReceivedAmountInput(0);
                            showToast('Nominal setoran direset ke Rp 0');
                          }}
                        >
                          +Rp 50.000
                        </HoldableQuickChip>
                        <HoldableQuickChip
                          onSelect={() => setReceivedAmountInput((prev) => (prev ?? 0) + 100_000)}
                          onHoldReset={() => {
                            setReceivedAmountInput(0);
                            showToast('Nominal setoran direset ke Rp 0');
                          }}
                        >
                          +Rp 100.000
                        </HoldableQuickChip>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Clean 2-tool Utility Deck: Catatan (Vaul Sheet) & Ambil Prive */}
                <div className="slip-utility-deck">
                  <button
                    type="button"
                    className={`slip-utility-btn ${showDepositNoteInput || depositNote ? 'active' : ''}`}
                    aria-pressed={showDepositNoteInput || Boolean(depositNote)}
                    onClick={() => setShowDepositNoteInput(true)}
                  >
                    <Pencil size={13} color={(showDepositNoteInput || depositNote) ? 'var(--cta-accent)' : 'var(--ink)'} />
                    <span>{depositNote ? 'Ubah Catatan' : 'Catatan'}</span>
                    {depositNote ? <span className="slip-utility-dot" /> : null}
                  </button>

                  <button
                    type="button"
                    className="slip-utility-btn"
                    onClick={() => setShowWithdrawModal(true)}
                  >
                    <Wallet size={13} color="var(--ink)" />
                    <span>Ambil Prive</span>
                    <ArrowUpRight size={13} style={{ opacity: 0.6 }} />
                  </button>
                </div>

                {/* Reconciliation status follows the locked business states */}
                <div className={`slip-reconcile-card ${!isCashCounted ? 'neutral' : storeSummary.certainty !== 'PASTI' ? 'review' : actualReceived === expectedAmount ? 'match' : actualReceived > expectedAmount ? 'over' : 'short'}`}>
                  <div className="slip-reconcile-content">
                    <span className="slip-status-label" style={{ color: statusColor, background: statusBg }}>
                      {statusTag}
                    </span>
                    <span className="slip-reconcile-description">{reconciliationDescription}</span>
                  </div>

                  {isCashCounted && (
                    <InfoButton
                      size={11}
                      onClick={() => setDetailModal({
                        title: 'Selisih Setoran',
                        formula: 'Uang diterima − Uang siap setoran',
                        rows: [
                          { label: 'Uang diterima', value: `Rp ${new Intl.NumberFormat('id-ID').format(actualReceived)}` },
                          { label: 'Uang siap setoran', value: `-Rp ${new Intl.NumberFormat('id-ID').format(expectedAmount)}`, isNegative: true },
                          {
                            label: 'Selisih penyerahan',
                            value: `${discrepancy < 0 ? 'Kurang' : discrepancy > 0 ? 'Lebih' : 'Cocok'} Rp ${new Intl.NumberFormat('id-ID').format(Math.abs(discrepancy))}`,
                            isHighlight: true,
                            isNegative: discrepancy < 0,
                          },
                        ],
                        note: 'Selisih disimpan apa adanya dan tidak mengubah catatan penjualan barang.',
                      })}
                      label="Rincian Selisih"
                    />
                  )}
                </div>
              </div>

              {/* STICKY PRIMARY SETTLEMENT SLIDER */}
              <div className="setoran-sticky-confirm">
                <SwipeToConfirm
                  label="Geser untuk Simpan Setoran"
                  busyLabel="Menyimpan Setoran..."
                  isBusy={syncStatus.isSyncing}
                  disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                  onConfirm={handleSaveDeposit}
                />
              </div>

              {/* Compact Chronological History of Deposits */}
              {sortedDeposits.length > 0 && (
                <section aria-label="Riwayat setoran terakhir" style={{ marginBottom: '20px' }}>
                  <div className="section-label-luxury" style={{ marginBottom: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <span>Riwayat Setoran Terakhir</span>
                    <button
                      type="button"
                      onClick={() => {
                        setRiwayatFilter('setoran');
                        navigateToScreen('riwayat');
                      }}
                      style={{ fontSize: '12px', fontWeight: 800, color: 'var(--blue)' }}
                    >
                      Lihat Semua →
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {sortedDeposits.slice(0, 3).map((dep, idx) => (
                      <SwipeableItemCard
                        key={dep.id}
                        editLabel="Detail"
                        onQuickEdit={() =>
                          setDetailModal({
                            title: `Rincian Setoran #${sortedDeposits.length - idx}`,
                            formula: 'Selisih = Diterima − Seharusnya',
                            rows: [
                              { label: 'Setoran seharusnya', value: `Rp ${new Intl.NumberFormat('id-ID').format(dep.expectedAmount)}` },
                              { label: 'Uang fisik diterima', value: `Rp ${new Intl.NumberFormat('id-ID').format(dep.receivedAmount)}`, isHighlight: true },
                              { label: 'Selisih penyerahan', value: `Rp ${new Intl.NumberFormat('id-ID').format(dep.discrepancy)}`, isNegative: dep.discrepancy < 0 },
                            ],
                            note: dep.notes || 'Penyerahan uang tunai dari kasir ke pemilik toko.',
                            correctionTarget: {
                              type: 'DEPOSIT',
                              targetId: dep.id,
                              title: `Setoran #${sortedDeposits.length - idx}`,
                            },
                          })
                        }
                        deleteLabel="Koreksi"
                        onQuickDelete={() =>
                          openDirectCorrection({
                            type: 'DEPOSIT',
                            targetId: dep.id,
                            title: `Setoran #${sortedDeposits.length - idx}`,
                          })
                        }
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '10px',
                            padding: '10px 12px',
                            borderRadius: '12px',
                            background: 'var(--surface-elevated)',
                            border: '1px solid var(--border-hairline)',
                          }}
                        >
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <strong style={{ fontSize: '12.5px', display: 'block' }}>
                              Setoran #{sortedDeposits.length - idx}
                            </strong>
                            <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)' }}>
                              {new Intl.DateTimeFormat('id-ID', {
                                day: 'numeric',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              }).format(new Date(dep.occurredAt))}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                            <div style={{ textAlign: 'right' }}>
                              <strong className="tabular-nums" style={{ fontSize: '13.5px', display: 'block' }}>
                                <MoneyDisplay amount={dep.receivedAmount} size="sm" privacyHidden={privacyHidden} />
                              </strong>
                              <span
                                className="tabular-nums"
                                style={{
                                  fontSize: '12px',
                                  fontWeight: 700,
                                  color: dep.discrepancy === 0 ? 'var(--green)' : dep.discrepancy < 0 ? 'var(--red)' : 'var(--blue)',
                                }}
                              >
                                {dep.discrepancy === 0
                                  ? 'Pas'
                                  : dep.discrepancy < 0
                                  ? `Kurang Rp ${new Intl.NumberFormat('id-ID').format(Math.abs(dep.discrepancy))}`
                                  : `Lebih Rp ${new Intl.NumberFormat('id-ID').format(dep.discrepancy)}`}
                              </span>
                            </div>
                            <button
                              type="button"
                              className="btn btn-paper"
                              aria-label={`Buka struk Setoran #${sortedDeposits.length - idx}`}
                              style={{ minHeight: '44px', padding: '0 10px', fontSize: '12px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveReceiptData({
                                  depositNumber: sortedDeposits.length - idx,
                                  occurredAt: dep.occurredAt,
                                  expectedAmount: dep.expectedAmount,
                                  receivedAmount: dep.receivedAmount,
                                  discrepancy: dep.discrepancy,
                                  notes: dep.notes,
                                });
                                setShowReceiptSheet(true);
                              }}
                            >
                              <Printer size={13} aria-hidden="true" />
                              <span>Struk</span>
                            </button>
                          </div>
                        </div>
                      </SwipeableItemCard>
                    ))}
                  </div>
                </section>
              )}
            </div>
          );
        })()}

        {/* ======================================================== */}
        {/* SECONDARY SCREEN: BIAYA & PEMASUKAN                      */}
        {/* ======================================================== */}
        {currentScreen === 'biaya' && (() => {
          const draftExpenseNominal = parseRupiahInput(expenseAmountStr);
          const draftIncomeNominal = parseRupiahInput(otherIncomeNominalStr);
          const draftIncomeTotal = draftIncomeNominal * Math.max(1, otherIncomeQty);

          let simulatedExpected = expectedAmount;
          let isSimulating = false;
          if (biayaTab === 'PENGELUARAN' && draftExpenseNominal > 0) {
            isSimulating = true;
            simulatedExpected = runStoreFinancialEngine(
              {
                ...docPayload,
                expenses: [
                  {
                    id: 'sim-exp',
                    occurredAt: new Date().toISOString(),
                    description: expenseName || 'Simulasi biaya',
                    amount: draftExpenseNominal,
                    sourceMoney: expenseSourceMoney,
                  },
                  ...(docPayload.expenses || []),
                ],
              },
              catalogList
            ).expectedDeposit;
          } else if (biayaTab === 'PEMASUKAN' && draftIncomeTotal > 0) {
            isSimulating = true;
            simulatedExpected = runStoreFinancialEngine(
              {
                ...docPayload,
                otherIncomes: [
                  {
                    id: 'sim-inc',
                    occurredAt: new Date().toISOString(),
                    name: otherIncomeName || 'Simulasi jasa',
                    nominal: draftIncomeNominal,
                    quantity: Math.max(1, otherIncomeQty),
                    totalAmount: draftIncomeTotal,
                  },
                  ...(docPayload.otherIncomes || []),
                ],
              },
              catalogList
            ).expectedDeposit;
          }

          const sortedExpenses = [...(docPayload.expenses || [])].sort(
            (a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)
          );
          const sortedOtherIncomes = [...(docPayload.otherIncomes || [])].sort(
            (a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)
          );

          return (
            <div className="screen-reveal" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Live Causal Bridge Banner linking Biaya & Pemasukan directly to Setoran */}
              <div className="biaya-causal-banner" role="region" aria-label="Dampak langsung ke setoran karyawan">
                <div className="biaya-causal-metrics">
                  <div className="biaya-causal-metric">
                    <span className="biaya-causal-kicker">Uang Siap Setoran</span>
                    <strong className="biaya-causal-val tabular-nums">
                      Rp {new Intl.NumberFormat('id-ID').format(expectedAmount)}
                    </strong>
                    {isSimulating && (
                      <span className="biaya-causal-sim tabular-nums">
                        Simulasi input: Rp {new Intl.NumberFormat('id-ID').format(simulatedExpected)}
                      </span>
                    )}
                  </div>
                  <div className="biaya-causal-metric">
                    <span className="biaya-causal-kicker">Kas Bersih Toko</span>
                    <strong className="biaya-causal-val tabular-nums">
                      {(storeSummary.untungBersih?.min ?? 0) < 0 ? '−' : ''}Rp {new Intl.NumberFormat('id-ID').format(Math.abs(storeSummary.untungBersih?.min ?? 0))}
                    </strong>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-paper biaya-causal-jump"
                  onClick={() => navigateToScreen('setoran')}
                >
                  Buka Setoran →
                </button>
              </div>

              {/* Segmented Switch: Biaya vs Pemasukan Lain */}
              <div className="segmented-tabs-bar" style={{ marginBottom: 0 }}>
                <button
                  type="button"
                  className={`segmented-tab-btn ${biayaTab === 'PENGELUARAN' ? 'active' : ''}`}
                  aria-pressed={biayaTab === 'PENGELUARAN'}
                  onClick={() => setBiayaTab('PENGELUARAN')}
                >
                  <ReceiptText size={14} />
                  <span>Biaya Operasional</span>
                </button>
                <button
                  type="button"
                  className={`segmented-tab-btn ${biayaTab === 'PEMASUKAN' ? 'active' : ''}`}
                  aria-pressed={biayaTab === 'PEMASUKAN'}
                  onClick={() => setBiayaTab('PEMASUKAN')}
                >
                  <Plus size={14} />
                  <span>Pemasukan Lain</span>
                </button>
              </div>

              {biayaTab === 'PENGELUARAN' ? (
                <>
                  {/* Summary Ledger Strip */}
                  <div className="biaya-hero-summary" style={{ marginBottom: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--muted)' }}>
                        Total Biaya Tercatat
                      </span>
                      <strong style={{ fontSize: '18px', fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'var(--ink)' }}>
                        Rp {new Intl.NumberFormat('id-ID').format(storeSummary.expensesTotal)}
                      </strong>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12px', color: 'var(--muted)', paddingTop: '8px', borderTop: '1px dashed var(--border-soft)' }}>
                      <span>Laci: <strong style={{ color: 'var(--ink)' }}>Rp {new Intl.NumberFormat('id-ID').format(storeSummary.expensesLaci)}</strong></span>
                      <span aria-hidden="true">·</span>
                      <span>Pribadi: <strong style={{ color: 'var(--ink)' }}>Rp {new Intl.NumberFormat('id-ID').format(storeSummary.expensesTotal - storeSummary.expensesLaci)}</strong></span>
                    </div>
                  </div>

                  {/* Entry Form */}
                  <div className="form-card" style={{ padding: '16px' }}>
                    <div className="field-group" style={{ marginBottom: '12px' }}>
                      <label htmlFor="b-name" className="field-label" style={{ fontWeight: 800 }}>Nama Pengeluaran</label>
                      <input
                        id="b-name"
                        type="text"
                        className="field-input"
                        placeholder="Contoh: Listrik, gas, kantong kresek"
                        value={expenseName}
                        onChange={(e) => setExpenseName(e.target.value)}
                        onFocus={(e) => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                      />
                    </div>

                    <div className="field-group" style={{ marginBottom: '14px' }}>
                      <label htmlFor="b-cost" className="field-label" style={{ fontWeight: 800 }}>Nominal (Rp)</label>
                      <CurrencyInput
                        id="b-cost"
                        value={expenseAmountStr.replace(/\D/g, '')}
                        placeholder="Rp 0"
                        className="field-input tabular-nums"
                        onValueChange={(raw) => setExpenseAmountStr(raw ? formatRupiahInput(raw) : '')}
                        onFocus={(e) => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                      />
                    </div>

                    <div style={{ marginBottom: '14px' }}>
                      <label className="field-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 800 }}>
                        Sumber Dana
                      </label>
                      <div className="biaya-source-grid">
                        <button
                          type="button"
                          className={`biaya-source-btn ${expenseSourceMoney === 'LACI' ? 'active' : ''}`}
                          aria-pressed={expenseSourceMoney === 'LACI'}
                          onClick={() => setExpenseSourceMoney('LACI')}
                        >
                          <span className="biaya-source-title">
                            <span>Uang Laci Kasir</span>
                            {expenseSourceMoney === 'LACI' && <CheckCircle2 size={14} color="var(--cta-accent)" />}
                          </span>
                          <span className="biaya-source-sub">Potong target setoran</span>
                        </button>
                        <button
                          type="button"
                          className={`biaya-source-btn ${expenseSourceMoney === 'PRIBADI' ? 'active' : ''}`}
                          aria-pressed={expenseSourceMoney === 'PRIBADI'}
                          onClick={() => setExpenseSourceMoney('PRIBADI')}
                        >
                          <span className="biaya-source-title">
                            <span>Uang Pribadi / Lain</span>
                            {expenseSourceMoney === 'PRIBADI' && <CheckCircle2 size={14} color="var(--cta-accent)" />}
                          </span>
                          <span className="biaya-source-sub">Tanpa potong setoran</span>
                        </button>
                      </div>
                    </div>

                    {draftExpenseNominal > 0 && (
                      <div className={`setoran-preview-banner ${expenseSourceMoney === 'LACI' ? 'impact' : 'neutral'}`} style={{ marginBottom: '14px' }}>
                        <span>
                          {expenseSourceMoney === 'LACI'
                            ? 'Target setoran akan menjadi:'
                            : 'Target setoran tetap (uang pribadi):'}
                        </span>
                        <strong className="tabular-nums">
                          Rp {new Intl.NumberFormat('id-ID').format(simulatedExpected)}
                        </strong>
                      </div>
                    )}

                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={handleSaveExpense}
                      disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                      style={{ minHeight: '46px', width: '100%', fontSize: '13px', fontWeight: 900, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                    >
                      <InteractiveSaveIcon size={17} active={syncStatus.isSyncing} />
                      <span>{syncStatus.isSyncing ? 'Menyimpan...' : 'Simpan Biaya'}</span>
                    </button>

                    {sortedExpenses.length > 0 && (
                      <div style={{ marginTop: '16px', borderTop: '1px solid var(--border-hairline)', paddingTop: '12px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 850, color: 'var(--muted)', display: 'block', marginBottom: '8px' }}>
                          Biaya Tercatat ({sortedExpenses.length})
                        </span>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {sortedExpenses.map((exp) => {
                            const isClosed = Boolean(findClosedPeriodForDate(docPayload.closedPeriods, exp.occurredAt));
                            const dateStr = new Intl.DateTimeFormat('id-ID', {
                              day: 'numeric',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            }).format(new Date(exp.occurredAt));
                            return (
                              <div key={exp.id} className="recorded-entry-row">
                                <div className="recorded-entry-meta">
                                  <strong>{exp.description}</strong>
                                  <span className="recorded-entry-sub tabular-nums">
                                    {exp.sourceMoney === 'LACI' ? 'Uang Laci' : 'Uang Pribadi'} · {dateStr} · −Rp {new Intl.NumberFormat('id-ID').format(exp.amount)}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  className="recorded-entry-cancel-btn"
                                  disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing || isClosed}
                                  title={isClosed ? 'Terkunci di periode yang ditutup' : 'Batalkan catatan biaya'}
                                  onClick={() =>
                                    requestVoidOperationalEntry(
                                      'EXPENSE',
                                      exp.id,
                                      `${exp.description} (−Rp ${new Intl.NumberFormat('id-ID').format(exp.amount)})`,
                                      exp.occurredAt
                                    )
                                  }
                                >
                                  <Trash2 size={13} />
                                  <span>{isClosed ? 'Terkunci' : 'Batalkan'}</span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  {/* Section Pemasukan Lain */}
                  <div className="biaya-hero-summary">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--muted)' }}>
                        Akumulasi Pemasukan Lain
                      </span>
                      <strong style={{ fontSize: '18px', fontWeight: 900, color: 'var(--green)', fontVariantNumeric: 'tabular-nums' }}>
                        +Rp {new Intl.NumberFormat('id-ID').format(storeSummary.otherIncomeTotal)}
                      </strong>
                    </div>
                    <p style={{ margin: 0, fontSize: '12px', color: 'var(--muted)', lineHeight: 1.4 }}>
                      Jasa seduh mie, titipan barang, atau komisi sampingan yang menambah Kas Bersih Toko dan Setoran Kasir.
                    </p>
                  </div>

                  {/* Inline 1-Step Entry Form */}
                  <div className="form-card" style={{ padding: '16px' }}>
                    <div style={{ marginBottom: '12px' }}>
                      <span className="field-label" style={{ display: 'block', marginBottom: '6px', fontWeight: 800 }}>
                        Pilih Cepat
                      </span>
                      <div className="quick-chips-row">
                        {['Jasa seduh mie', 'Titip jual', 'Komisi'].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            className={`quick-chip-btn ${otherIncomeName === preset ? 'active' : ''}`}
                            aria-pressed={otherIncomeName === preset}
                            onClick={() => setOtherIncomeName(preset)}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="field-group" style={{ marginBottom: '12px' }}>
                      <label className="field-label" htmlFor="inc-name" style={{ fontWeight: 800 }}>Nama Pemasukan</label>
                      <input
                        id="inc-name"
                        type="text"
                        className="field-input"
                        placeholder="Contoh: Jasa seduh mie"
                        value={otherIncomeName}
                        onChange={(e) => setOtherIncomeName(e.target.value)}
                        onFocus={(e) => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                      />
                    </div>

                    <div className="form-row-pair" style={{ marginBottom: '12px' }}>
                      <div className="field-group">
                        <label className="field-label" htmlFor="inc-nominal" style={{ fontWeight: 800 }}>Nominal (Rp / kali)</label>
                        <CurrencyInput
                          id="inc-nominal"
                          value={otherIncomeNominalStr.replace(/\D/g, '')}
                          placeholder="Rp 0"
                          className="field-input tabular-nums"
                          onValueChange={(raw) => setOtherIncomeNominalStr(raw ? formatRupiahInput(raw) : '')}
                          onFocus={(e) => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                        />
                      </div>

                      <div className="field-group">
                        <label className="field-label" htmlFor="inc-qty" style={{ fontWeight: 800 }}>Jumlah kali</label>
                        <input
                          id="inc-qty"
                          type="number"
                          min="1"
                          step="1"
                          inputMode="numeric"
                          className="field-input"
                          value={otherIncomeQty}
                          onChange={(e) => setOtherIncomeQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                          onFocus={(e) => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                        />
                      </div>
                    </div>

                    {draftIncomeTotal > 0 && (
                      <div className="setoran-preview-banner positive" style={{ marginBottom: '14px' }}>
                        <span>
                          Total pemasukan (+Rp {new Intl.NumberFormat('id-ID').format(draftIncomeTotal)}) · Target setoran:
                        </span>
                        <strong className="tabular-nums">
                          Rp {new Intl.NumberFormat('id-ID').format(simulatedExpected)}
                        </strong>
                      </div>
                    )}

                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={handleSaveOtherIncome}
                      disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                      style={{ minHeight: '46px', width: '100%', fontSize: '13px', fontWeight: 900, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                    >
                      <InteractiveSaveIcon size={17} active={syncStatus.isSyncing} />
                      <span>{syncStatus.isSyncing ? 'Menyimpan...' : 'Simpan Pemasukan'}</span>
                    </button>

                    {sortedOtherIncomes.length > 0 && (
                      <div style={{ marginTop: '16px', borderTop: '1px solid var(--border-hairline)', paddingTop: '12px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 850, color: 'var(--muted)', display: 'block', marginBottom: '8px' }}>
                          Pemasukan Tercatat ({sortedOtherIncomes.length})
                        </span>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {sortedOtherIncomes.map((inc) => {
                            const isClosed = Boolean(findClosedPeriodForDate(docPayload.closedPeriods, inc.occurredAt));
                            const dateStr = new Intl.DateTimeFormat('id-ID', {
                              day: 'numeric',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            }).format(new Date(inc.occurredAt));
                            return (
                              <div key={inc.id} className="recorded-entry-row">
                                <div className="recorded-entry-meta">
                                  <strong>{inc.name} ({inc.quantity} kali)</strong>
                                  <span className="recorded-entry-sub tabular-nums">
                                    {dateStr} · +Rp {new Intl.NumberFormat('id-ID').format(inc.totalAmount)}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  className="recorded-entry-cancel-btn"
                                  disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing || isClosed}
                                  title={isClosed ? 'Terkunci di periode yang ditutup' : 'Batalkan catatan pemasukan'}
                                  onClick={() =>
                                    requestVoidOperationalEntry(
                                      'OTHER_INCOME',
                                      inc.id,
                                      `${inc.name} (+Rp ${new Intl.NumberFormat('id-ID').format(inc.totalAmount)})`,
                                      inc.occurredAt
                                    )
                                  }
                                >
                                  <Trash2 size={13} />
                                  <span>{isClosed ? 'Terkunci' : 'Batalkan'}</span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })()}

        {/* ======================================================== */}
        {/* SECONDARY SCREEN: LAPORAN KEUANGAN SEJATI                */}
        {/* ======================================================== */}
        {currentScreen === 'laporan' && (() => {
          return (
            <div className="screen-reveal" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Sub-tab Laporan: Ringkasan vs Tutup & Koreksi */}
              <div className="segmented-tabs-bar" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: 0 }}>
                <button
                  type="button"
                  className={`segmented-tab-btn ${laporanTab === 'RINGKASAN' ? 'active' : ''}`}
                  aria-pressed={laporanTab === 'RINGKASAN'}
                  onClick={() => setLaporanTab('RINGKASAN')}
                >
                  Ringkasan
                </button>
                <button
                  type="button"
                  className={`segmented-tab-btn ${laporanTab === 'KELOLA' ? 'active' : ''}`}
                  aria-pressed={laporanTab === 'KELOLA'}
                  onClick={() => setLaporanTab('KELOLA')}
                >
                  Tutup &amp; Koreksi
                </button>
              </div>

              {laporanTab === 'RINGKASAN' ? (
                <>
              {/* Kapsul Periode Analisis & Tab Hari / Minggu / Bulan / Tahun */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div className="laporan-period-capsule" role="group" aria-label="Navigasi periode laporan">
                  <button
                    type="button"
                    className="laporan-period-arrow"
                    aria-label="Periode sebelumnya"
                    onClick={() => setRingkasanAnchorDate(computeSteppedAnchorDate(-1))}
                  >
                    <ChevronLeft size={18} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="laporan-period-center-btn"
                    onClick={() => setShowRingkasanDatePicker(true)}
                    aria-label="Pilih tanggal acuan ringkasan"
                  >
                    <Calendar size={15} color="var(--brand-tint-text)" aria-hidden="true" />
                    <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {laporanPeriodCapsuleLabel}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="laporan-period-arrow"
                    aria-label="Periode berikutnya"
                    disabled={!canStepForwardAnchorDate}
                    onClick={() => setRingkasanAnchorDate(computeSteppedAnchorDate(1))}
                  >
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </div>

                <div className="segmented-tabs-bar" style={{ gridTemplateColumns: 'repeat(4, 1fr)', marginBottom: 0 }}>
                  {(['HARI', 'MINGGU', 'BULAN', 'TAHUN'] as const).map((p) => {
                    const label = p === 'HARI' ? 'Hari' : p === 'MINGGU' ? 'Minggu' : p === 'BULAN' ? 'Bulan' : 'Tahun';
                    return (
                      <button
                        key={p}
                        type="button"
                        className={`segmented-tab-btn ${ringkasanPeriod === p ? 'active' : ''}`}
                        aria-pressed={ringkasanPeriod === p}
                        onClick={() => setRingkasanPeriod(p)}
                        style={{ padding: '6px 4px', fontSize: '12px', minHeight: '44px' }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <Suspense fallback={<div className="reports-chart-card bento-card" style={{ minHeight: '220px' }} aria-hidden="true" />}>
                <ReportsChartCard
                  docPayload={docPayload}
                  catalog={catalogList}
                  anchorDateKey={ringkasanAnchorDate}
                  privacyHidden={privacyHidden}
                />
              </Suspense>

              <div className="laporan-laba-head">
                <h2 className="laporan-laba-title">Laba rugi</h2>
                <button
                  type="button"
                  className="laporan-bagikan-btn"
                  onClick={handleShareReport}
                >
                  <Share2 size={15} aria-hidden="true" />
                  <span>Bagikan</span>
                </button>
              </div>

              {/* HERO DECK: 2 Executive Anchor Cards */}
              <div className="laporan-hero-deck" style={{ marginBottom: 0 }}>
                {/* Hero 1: Kas Bersih Toko */}
                <div
                  className="laporan-hero-card bento-card"
                  onKeyDown={handleRoleButtonKeyDown}
                  role="button"
                  tabIndex={0}
                  onClick={() => setDetailModal({
                    title: 'Kas Bersih Toko',
                    formula: 'Omzet bersih − biaya operasional + pemasukan lain',
                    rows: [
                      { label: 'Omzet bersih', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.untungKotor.min)}` },
                      { label: 'Biaya toko', value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesTotal)}`, isNegative: true },
                      { label: 'Pemasukan lain', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.otherIncomeTotal)}` },
                      { label: 'Kas bersih toko', value: ringkasanData.untungBersih ? `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.untungBersih.min)}` : 'Belum dapat dihitung', isHighlight: true },
                    ],
                    note: 'Belum dipotong modal beli barang. Untuk laba setelah modal, lihat baris Laba Setelah Modal.',
                  })}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="laporan-hero-top">
                    <span className="laporan-hero-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <TrendingUp size={13} color="var(--green)" />
                      <span>Kas Bersih Toko</span>
                    </span>
                    <span className={`laporan-hero-badge ${laporanAsOfEngine.certainty === 'PASTI' ? 'success' : 'warning'}`}>
                      {laporanAsOfEngine.certainty === 'PASTI' ? 'Pasti' : 'Perlu diperiksa'}
                    </span>
                  </div>
                  <div className={`laporan-hero-val ${ringkasanData.untungBersih.min >= 0 ? 'green' : ''}`}>
                    {ringkasanData.untungBersih ? (
                      <>
                        {!privacyHidden && ringkasanData.untungBersih.min !== ringkasanData.untungBersih.max ? '≈ ' : ''}
                        <MoneyDisplay amount={ringkasanData.untungBersih.min} size="lg" privacyHidden={privacyHidden} />
                      </>
                    ) : (
                      'Belum pasti'
                    )}
                  </div>
                  <div className="laporan-hero-meta">
                    <span>
                      Omzet: <strong><MoneyDisplay amount={ringkasanData.untungKotor.min} size="sm" privacyHidden={privacyHidden} /></strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Biaya: <strong><MoneyDisplay amount={-ringkasanData.expensesTotal} size="sm" privacyHidden={privacyHidden} /></strong>
                    </span>
                  </div>
                </div>

                {/* Hero 2: Uang di Tangan */}
                <div
                  className="laporan-hero-card bento-card"
                  onKeyDown={handleRoleButtonKeyDown}
                  role="button"
                  tabIndex={0}
                  onClick={() => setDetailModal({
                    title: 'Uang di Tangan',
                    formula: 'Setoran diterima − Belanja dari setoran − Pengambilan pribadi',
                    rows: [
                      { label: 'Setoran diterima', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.depositsTotal)}` },
                      { label: 'Belanja dari setoran', value: `-Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.purchasesFromSetoran)}`, isNegative: true },
                      { label: 'Pengambilan pribadi', value: `-Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.ownerWithdrawalsTotal)}`, isNegative: true },
                      { label: 'Uang di tangan', value: laporanAsOfEngine.isCashInHandCalculable ? `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.cashInHand)}` : 'Belum bisa dihitung', isHighlight: true },
                    ],
                    note: laporanAsOfEngine.isCashInHandCalculable ? undefined : 'Belum ada setoran kas yang diterima dari karyawan.',
                  })}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="laporan-hero-top">
                    <span className="laporan-hero-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <Wallet size={13} color="var(--blue)" />
                      <span>Uang Kas di Tangan</span>
                    </span>
                    <span className="laporan-hero-badge">
                      {ringkasanData.depositDiscrepancy === 0 ? 'Cocok' : ringkasanData.depositDiscrepancy < 0 ? 'Kurang' : 'Lebih'}
                    </span>
                  </div>
                  <div className="laporan-hero-val">
                    {laporanAsOfEngine.isCashInHandCalculable ? (
                      <MoneyDisplay amount={laporanAsOfEngine.cashInHand} size="lg" privacyHidden={privacyHidden} />
                    ) : (
                      'Belum dihitung'
                    )}
                  </div>
                  <div className="laporan-hero-meta">
                    <span>
                      Setoran: <strong><MoneyDisplay amount={ringkasanData.depositsTotal} size="sm" privacyHidden={privacyHidden} /></strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Selisih: <strong>{ringkasanData.depositDiscrepancy === 0 ? (privacyHidden ? 'Rp ••••••' : 'Rp 0') : <MoneyDisplay amount={Math.abs(ringkasanData.depositDiscrepancy)} size="sm" privacyHidden={privacyHidden} />}</strong>
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="laporan-guide-chip"
                onClick={() => setDetailModal({
                  title: 'Cara Baca Angka Laporan',
                  formula: 'Pemisahan omzet, laba setelah modal, dan fisik uang kas',
                  rows: [
                    { label: 'Omzet bersih', value: 'Penjualan riil − diskon' },
                    { label: 'Kas bersih toko', value: 'Omzet − biaya + pemasukan lain' },
                    { label: 'Laba setelah modal', value: 'Kas bersih − modal barang terjual' },
                    { label: 'Uang siap setor', value: 'Omzet − biaya laci + pemasukan lain' },
                    { label: 'Uang di tangan', value: 'Setoran diterima − belanja kas − prive' },
                  ],
                  note: 'Belanja barang tidak memotong setoran karyawan; modal barang terjual dihitung terpisah pada Laba Setelah Modal.',
                })}
              >
                <Info size={14} color="var(--brand-tint-text)" aria-hidden="true" />
                <span>Cara baca angka laporan</span>
                <ArrowRight size={13} color="var(--muted)" aria-hidden="true" />
              </button>

              {/* SLAB 1: Penjualan & Kas Bersih */}
              <div className="laporan-group-slab">
                <div className="laporan-group-head">
                  <h3 className="laporan-group-title">1. Penjualan &amp; Kas Bersih</h3>
                  <span className="laporan-group-tag">Omzet &amp; Biaya</span>
                </div>

                {/* Penjualan */}
                <button
                  type="button"
                  className="laporan-row-btn"
                  onClick={() => {
                    const breakdown = catalogList.map(item => {
                      const prodStock = laporanAsOfEngine.stockByProduct.get(item.id);
                      const sold = prodStock?.unitsSold || 0;
                      const checkCount = prodStock?.checkCount || 0;
                      const hasStock = hasRecordedStock(item.id);

                      let calculation = 'Belum dicek';
                      let total = 'Belum dicek';

                      if (!hasStock || checkCount === 0) {
                        calculation = 'Belum dicek';
                        total = 'Belum dicek';
                      } else if (checkCount === 1 && sold === 0) {
                        calculation = 'Stok awal, belum ada pembanding';
                        total = 'Stok awal';
                      } else {
                        calculation = `terjual ${sold} pcs × Rp ${new Intl.NumberFormat('id-ID').format(item.sellingPricePerUnit)}`;
                        total = `Rp ${new Intl.NumberFormat('id-ID').format(sold * item.sellingPricePerUnit)}`;
                      }

                      return {
                        name: item.name,
                        calculation,
                        total,
                      };
                    });

                    setDetailModal({
                      title: 'Penjualan',
                      formula: 'Σ (terjual × harga jual)',
                      rows: [
                        { label: 'Penjualan terhitung', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.grossSales.min)}`, isHighlight: true },
                      ],
                      note: 'Dihitung dari selisih cek sisa fisik barang.',
                      showItemsLink: breakdown.length > 0,
                      itemsBreakdown: breakdown,
                    });
                  }}
                >
                  <span className="laporan-row-name">Penjualan Kotor</span>
                  <div className="laporan-row-value-group">
                    <span className="laporan-row-num">
                      {ringkasanData.grossSales.min !== ringkasanData.grossSales.max ? '≈ ' : ''}
                      Rp {new Intl.NumberFormat('id-ID').format(ringkasanData.grossSales.min)}
                    </span>
                    <span className="laporan-row-info-hint" aria-hidden="true"><Info size={12} strokeWidth={2.5} /></span>
                  </div>
                </button>

                {/* Diskon */}
                {ringkasanData.discountTotal.max > 0 && (
                  <button
                    type="button"
                    className="laporan-row-btn"
                    onClick={() => setDetailModal({
                      title: 'Diskon Hari Tertentu',
                      formula: 'Σ (pcs terjual saat diskon × potongan)',
                      rows: [
                        {
                          label: 'Total potongan diskon',
                          value: ringkasanData.discountTotal.min !== ringkasanData.discountTotal.max
                            ? `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.discountTotal.min)} – Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.discountTotal.max)}`
                            : `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.discountTotal.min)}`,
                          isHighlight: true,
                        },
                      ],
                      note: laporanAsOfEngine.hasDiscountReview
                        ? 'Kolom terjual saat diskon belum diisi pada saat cek sisa; diskon dihitung sebagai kisaran dengan status Perlu diperiksa.'
                        : 'Potongan harga khusus hari promosi toko.',
                    })}
                  >
                    <span className="laporan-row-name">Diskon Promosi</span>
                    <div className="laporan-row-value-group">
                      <span className="laporan-row-num red">
                        -Rp {new Intl.NumberFormat('id-ID').format(ringkasanData.discountTotal.min)}
                      </span>
                      <span className="laporan-row-info-hint" aria-hidden="true"><Info size={12} strokeWidth={2.5} /></span>
                    </div>
                  </button>
                )}

                {/* Omzet Bersih */}
                <button
                  type="button"
                  className="laporan-row-btn"
                  onClick={() => setDetailModal({
                    title: 'Omzet Bersih',
                    formula: 'Σ (terjual × harga jual) − Diskon',
                    rows: [
                      { label: 'Penjualan', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.grossSales.min)}` },
                      { label: 'Diskon', value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.discountTotal.max)}`, isNegative: true },
                      { label: 'Omzet bersih', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.untungKotor.min)}`, isHighlight: true },
                    ],
                  })}
                >
                  <span className="laporan-row-name bold">Omzet Bersih</span>
                  <div className="laporan-row-value-group">
                    <span className={`laporan-row-num ${ringkasanData.untungKotor.min >= 0 ? 'green' : 'red'}`}>
                      {ringkasanData.untungKotor.min !== ringkasanData.untungKotor.max ? '≈ ' : ''}
                      Rp {new Intl.NumberFormat('id-ID').format(ringkasanData.untungKotor.min)}
                    </span>
                    <span className="laporan-row-info-hint" aria-hidden="true"><Info size={12} strokeWidth={2.5} /></span>
                  </div>
                </button>

                {/* Biaya Toko */}
                <button
                  type="button"
                  className="laporan-row-btn"
                  onClick={() => setDetailModal({
                    title: 'Biaya Toko',
                    formula: 'Total biaya operasional toko',
                    rows: [
                      { label: 'Biaya dari laci kasir', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesLaciTotal)}` },
                      { label: 'Biaya lain / pribadi', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesTotal - ringkasanData.expensesLaciTotal)}` },
                      { label: 'Total biaya toko', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesTotal)}`, isHighlight: true },
                    ],
                  })}
                >
                  <span className="laporan-row-name">Biaya Operasional</span>
                  <div className="laporan-row-value-group">
                    <span className="laporan-row-num muted">
                      -Rp {new Intl.NumberFormat('id-ID').format(ringkasanData.expensesTotal)}
                    </span>
                    <span className="laporan-row-info-hint" aria-hidden="true"><Info size={12} strokeWidth={2.5} /></span>
                  </div>
                </button>

                {/* Pemasukan Lain */}
                {ringkasanData.otherIncomeTotal > 0 && (
                  <button
                    type="button"
                    className="laporan-row-btn"
                    onClick={() => setDetailModal({
                      title: 'Pemasukan Lain',
                      formula: 'Σ (nominal × jumlah kali)',
                      rows: (docPayload.otherIncomes || []).map(inc => ({
                        label: `${inc.name} (${inc.quantity}x)`,
                        value: `+Rp ${new Intl.NumberFormat('id-ID').format(inc.totalAmount)}`,
                      })),
                      note: 'Pemasukan tambahan seperti jasa seduh mie, titipan, dll yang masuk ke kas toko.',
                    })}
                  >
                    <span className="laporan-row-name">Pemasukan Sampingan</span>
                    <div className="laporan-row-value-group">
                      <span className="laporan-row-num green">
                        +Rp {new Intl.NumberFormat('id-ID').format(ringkasanData.otherIncomeTotal)}
                      </span>
                      <span className="laporan-row-info-hint" aria-hidden="true"><Info size={12} strokeWidth={2.5} /></span>
                    </div>
                  </button>
                )}

                {/* Kas Bersih Toko Row */}
                <button
                  type="button"
                  className="laporan-row-btn highlight-row"
                  onClick={() => setDetailModal({
                    title: 'Kas Bersih Toko',
                    formula: 'Omzet bersih − biaya operasional + pemasukan lain',
                    rows: [
                      { label: 'Omzet bersih', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.untungKotor.min)}` },
                      { label: 'Biaya toko', value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesTotal)}`, isNegative: true },
                      { label: 'Pemasukan lain', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.otherIncomeTotal)}` },
                      { label: 'Kas bersih toko', value: ringkasanData.untungBersih ? `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.untungBersih.min)}` : 'Belum dapat dihitung', isHighlight: true },
                    ],
                    note: 'Belum dipotong modal beli barang.',
                  })}
                >
                  <span className="laporan-row-name bold" style={{ fontSize: '13px' }}>Kas Bersih Toko</span>
                  <div className="laporan-row-value-group">
                    <strong className={`laporan-row-num ${ringkasanData.untungBersih ? (ringkasanData.untungBersih.min >= 0 ? 'green' : 'red') : 'muted'}`} style={{ fontSize: '13.5px' }}>
                      {ringkasanData.untungBersih ? (
                        <>
                          {ringkasanData.untungBersih.min !== ringkasanData.untungBersih.max ? '≈ ' : ''}
                          Rp {new Intl.NumberFormat('id-ID').format(ringkasanData.untungBersih.min)}
                        </>
                      ) : (
                        'Belum pasti'
                      )}
                    </strong>
                    <span className="laporan-row-info-hint" aria-hidden="true"><Info size={12} strokeWidth={2.5} /></span>
                  </div>
                </button>

                {/* Laba Setelah Modal */}
                <button
                  type="button"
                  className="laporan-row-btn"
                  onClick={() => setDetailModal({
                    title: 'Laba Setelah Modal (Kumulatif)',
                    formula: 'Kas bersih kumulatif sampai tanggal acuan − modal barang terjual kumulatif',
                    rows: [
                      { label: 'Kas bersih toko', value: ringkasanData.untungBersih ? `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.untungBersih.min)}` : 'Belum dapat dihitung' },
                      { label: 'Modal barang terjual', value: `-Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.cogsKnown)}`, isNegative: true },
                      { label: 'Laba setelah modal', value: laporanAsOfEngine.labaSetelahModal ? `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.labaSetelahModal.min)}` : 'Belum dapat dihitung', isHighlight: true },
                    ],
                    note: 'Angka ini menunjukkan posisi kumulatif sampai akhir tanggal acuan, bukan laba selama rentang Hari/Minggu/Bulan/Tahun yang dipilih. Kas Bersih Toko pada kartu periode mengikuti rentang yang dipilih.',
                  })}
                >
                  <span className="laporan-row-name">Laba Setelah Modal (Kumulatif)</span>
                  <div className="laporan-row-value-group">
                    <span className="laporan-row-num">
                      {laporanAsOfEngine.labaSetelahModal ? `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.labaSetelahModal.min)}` : 'Belum dapat dihitung'}
                    </span>
                    <span className="laporan-row-info-hint" aria-hidden="true"><Info size={12} strokeWidth={2.5} /></span>
                  </div>
                </button>

                {/* Rugi Barang Rusak */}
                <button
                  type="button"
                  className="laporan-row-btn"
                  onClick={() => setDetailModal({
                    title: 'Rugi Barang Rusak',
                    formula: 'Jumlah barang rusak × modal beli per pcs',
                    rows: [
                      { label: 'Nilai modal rugi barang rusak', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.damageLossTotal)}`, isHighlight: true },
                    ],
                    note: 'Mengurangi stok fisik toko dan laba akhir setelah modal di Laporan. Tidak memotong tagihan uang setoran kasir dari penjualan barang yang laku.',
                  })}
                >
                  <span className="laporan-row-name">Rugi Barang Rusak</span>
                  <div className="laporan-row-value-group">
                    <span className={`laporan-row-num ${laporanAsOfEngine.damageLossTotal > 0 ? 'red' : 'muted'}`}>
                      Rp {new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.damageLossTotal)}
                    </span>
                    <span className="laporan-row-info-hint" aria-hidden="true"><Info size={12} strokeWidth={2.5} /></span>
                  </div>
                </button>

                {/* Laba Akhir (Setelah Modal & Barang Rusak) */}
                <button
                  type="button"
                  className="laporan-row-btn"
                  onClick={() => setDetailModal({
                    title: 'Laba Akhir (Setelah Modal & Rusak)',
                    formula: 'Laba setelah modal − nilai modal barang rusak',
                    rows: [
                      {
                        label: 'Laba setelah modal',
                        value: laporanAsOfEngine.labaSetelahModal
                          ? `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.labaSetelahModal.min)}`
                          : 'Belum dapat dihitung',
                      },
                      {
                        label: 'Rugi barang rusak (modal)',
                        value: `-Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.damageLossTotal)}`,
                        isNegative: true,
                      },
                      {
                        label: 'Laba akhir (setelah modal & rusak)',
                        value: laporanAsOfEngine.labaSetelahModalDanRusak
                          ? `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.labaSetelahModalDanRusak.min)}`
                          : 'Belum dapat dihitung',
                        isHighlight: true,
                      },
                    ],
                    note: 'Menunjukkan hasil bersih pemilik setelah memperhitungkan modal barang terjual dan rugi modal barang rusak.',
                  })}
                >
                  <span className="laporan-row-name bold">Laba Akhir (Setelah Modal &amp; Rusak)</span>
                  <div className="laporan-row-value-group">
                    <strong className={`laporan-row-num ${laporanAsOfEngine.labaSetelahModalDanRusak ? (laporanAsOfEngine.labaSetelahModalDanRusak.min >= 0 ? 'green' : 'red') : 'muted'}`}>
                      {laporanAsOfEngine.labaSetelahModalDanRusak ? `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.labaSetelahModalDanRusak.min)}` : 'Belum dapat dihitung'}
                    </strong>
                    <span className="laporan-row-info-hint" aria-hidden="true"><Info size={12} strokeWidth={2.5} /></span>
                  </div>
                </button>
              </div>

              {/* SLAB 2: Kasir & Setoran */}
              <div className="laporan-group-slab">
                <div className="laporan-group-head">
                  <h3 className="laporan-group-title">2. Rekonsiliasi Kasir &amp; Setoran</h3>
                  <span className="laporan-group-tag">Arus Kas</span>
                </div>

                {/* Setoran Seharusnya */}
                <button
                  type="button"
                  className="laporan-row-btn"
                  onClick={() => setDetailModal({
                    title: 'Setoran Seharusnya',
                    formula: 'Kewajiban setoran kumulatif − setoran seharusnya sebelumnya',
                    rows: [
                      { label: 'Penjualan sebelum diskon', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.grossSales.min)}` },
                      { label: 'Potongan diskon (batas atas)', value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.discountTotal.max)}`, isNegative: true },
                      { label: 'Omzet bersih (setelah diskon)', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.untungKotor.min)}` },
                      { label: 'Pemasukan lain', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.otherIncomeTotal)}` },
                      { label: 'Pengeluaran uang laci', value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesLaciTotal)}`, isNegative: true },
                      { label: 'Kewajiban setoran kumulatif', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.cumulativeExpectedDeposit)}` },
                      { label: 'Setoran seharusnya sebelumnya', value: `-Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.previousExpectedTotal)}`, isNegative: true },
                      { label: 'Kewajiban baru periode berjalan', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.runningExpectedDeposit)}` },
                      ...(laporanAsOfEngine.hasNewDepositDue || laporanAsOfEngine.previousExpectedTotal === 0
                        ? [{ label: 'Setoran seharusnya saat ini', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expectedDeposit)}`, isHighlight: true }]
                        : [{ label: 'Acuan setoran terakhir (tidak ada kewajiban baru)', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.lastDepositExpectedAmount)}`, isHighlight: true }]),
                    ],
                    note: 'Setoran periode berjalan adalah kewajiban kumulatif setelah dikurangi nilai seharusnya pada setoran sebelumnya.',
                  })}
                >
                  <span className="laporan-row-name">Setoran Seharusnya</span>
                  <div className="laporan-row-value-group">
                    <span className="laporan-row-num">
                      Rp {new Intl.NumberFormat('id-ID').format(ringkasanData.expectedDeposit)}
                    </span>
                    <span className="laporan-row-info-hint" aria-hidden="true"><Info size={12} strokeWidth={2.5} /></span>
                  </div>
                </button>

                {/* Setoran Diterima */}
                <button
                  type="button"
                  className="laporan-row-btn"
                  onClick={() => setDetailModal({
                    title: 'Setoran Diterima',
                    formula: 'Total uang setoran yang telah diserahkan',
                    rows: [
                      { label: 'Setoran diterima', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.depositsTotal)}`, isHighlight: true },
                      { label: 'Sisa belum disetor', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.remainingDeposit)}` },
                    ],
                  })}
                >
                  <span className="laporan-row-name">Setoran Diterima</span>
                  <div className="laporan-row-value-group">
                    <span className="laporan-row-num">
                      Rp {new Intl.NumberFormat('id-ID').format(ringkasanData.depositsTotal)}
                    </span>
                    <span className="laporan-row-info-hint" aria-hidden="true"><Info size={12} strokeWidth={2.5} /></span>
                  </div>
                </button>

                {/* Selisih */}
                <button
                  type="button"
                  className="laporan-row-btn"
                  onClick={() => setDetailModal({
                    title: 'Selisih Setoran',
                    formula: 'Diterima − Seharusnya',
                    rows: [
                      { label: 'Setoran diterima', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.depositsTotal)}` },
                      { label: 'Setoran seharusnya', value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expectedDeposit)}`, isNegative: true },
                      {
                        label: 'Selisih',
                        value: `${ringkasanData.depositDiscrepancy < 0 ? 'Kurang' : ringkasanData.depositDiscrepancy > 0 ? 'Lebih' : 'Cocok'} Rp ${new Intl.NumberFormat('id-ID').format(Math.abs(ringkasanData.depositDiscrepancy))}`,
                        isHighlight: true,
                        isNegative: ringkasanData.depositDiscrepancy < 0,
                      },
                    ],
                  })}
                >
                  <span className="laporan-row-name">Selisih Kasir</span>
                  <div className="laporan-row-value-group">
                    <span className={`laporan-row-num ${ringkasanData.depositDiscrepancy < 0 ? 'red' : ringkasanData.depositDiscrepancy > 0 ? 'blue' : 'green'}`}>
                      {ringkasanData.depositDiscrepancy < 0
                        ? `Kurang Rp ${new Intl.NumberFormat('id-ID').format(Math.abs(ringkasanData.depositDiscrepancy))}`
                        : ringkasanData.depositDiscrepancy > 0
                        ? `Lebih Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.depositDiscrepancy)}`
                        : 'Rp 0 (Cocok)'}
                    </span>
                    <span className="laporan-row-info-hint" aria-hidden="true"><Info size={12} strokeWidth={2.5} /></span>
                  </div>
                </button>

                {/* Uang di Tangan Row */}
                <button
                  type="button"
                  className="laporan-row-btn highlight-row"
                  onClick={() => setDetailModal({
                    title: 'Uang di Tangan',
                    formula: 'Setoran diterima − Belanja dari setoran − Pengambilan pribadi',
                    rows: [
                      { label: 'Setoran diterima', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.depositsTotal)}` },
                      { label: 'Belanja dari setoran', value: `-Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.purchasesFromSetoran)}`, isNegative: true },
                      { label: 'Pengambilan pribadi', value: `-Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.ownerWithdrawalsTotal)}`, isNegative: true },
                      { label: 'Uang di tangan', value: laporanAsOfEngine.isCashInHandCalculable ? `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.cashInHand)}` : 'Belum bisa dihitung', isHighlight: true },
                    ],
                    note: laporanAsOfEngine.isCashInHandCalculable ? undefined : 'Belum ada setoran kas yang diterima dari karyawan.',
                  })}
                >
                  <span className="laporan-row-name bold" style={{ fontSize: '13px' }}>Uang di Tangan Pemilik</span>
                  <div className="laporan-row-value-group">
                    <strong className="laporan-row-num" style={{ fontSize: '13.5px' }}>
                      {laporanAsOfEngine.isCashInHandCalculable ? `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.cashInHand)}` : 'Belum dihitung'}
                    </strong>
                    <span className="laporan-row-info-hint" aria-hidden="true"><Info size={12} strokeWidth={2.5} /></span>
                  </div>
                </button>
              </div>

              {/* SLAB 3: Persediaan & Modal Belanja */}
              <div className="laporan-group-slab">
                <div className="laporan-group-head">
                  <h3 className="laporan-group-title">3. Persediaan &amp; Modal Belanja</h3>
                  <span className="laporan-group-tag">Stok &amp; Belanja</span>
                </div>

                <button
                  type="button"
                  className="laporan-row-btn"
                  onClick={() => setDetailModal({
                    title: 'Total Fisik Tersedia',
                    formula: 'Akumulasi sisa stok seluruh barang toko',
                    rows: [
                      { label: 'Total stok barang', value: `${laporanAsOfEngine.totalAvailableUnits} pcs`, isHighlight: true },
                    ],
                  })}
                >
                  <span className="laporan-row-name">Total Fisik Tersedia</span>
                  <div className="laporan-row-value-group">
                    <span className="laporan-row-num">{laporanAsOfEngine.totalAvailableUnits} pcs</span>
                    <span className="laporan-row-info-hint" aria-hidden="true"><Info size={12} strokeWidth={2.5} /></span>
                  </div>
                </button>

                <button
                  type="button"
                  className="laporan-row-btn"
                  onClick={() => setDetailModal({
                    title: 'Modal Persediaan Barang',
                    formula: 'Σ stok tersedia × modal rata-rata per barang',
                    rows: [
                      { label: 'Nilai modal persediaan', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.knownInventoryValue)}`, isHighlight: true },
                    ],
                  })}
                >
                  <span className="laporan-row-name">Nilai Modal Persediaan</span>
                  <div className="laporan-row-value-group">
                    <span className="laporan-row-num">Rp {new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.knownInventoryValue)}</span>
                    <span className="laporan-row-info-hint" aria-hidden="true"><Info size={12} strokeWidth={2.5} /></span>
                  </div>
                </button>

                <button
                  type="button"
                  className="laporan-row-btn highlight-row"
                  onClick={() => setDetailModal({
                    title: 'Nilai Jual Stok di Toko',
                    formula: 'Σ (sisa stok per barang × harga jual satuan)',
                    rows: [
                      { label: 'Total fisik tersedia', value: `${laporanAsOfEngine.totalAvailableUnits} pcs` },
                      { label: 'Nilai modal diketahui', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.knownInventoryValue)}` },
                      { label: 'Nilai jual jika habis terjual', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.totalRetailInventoryValue)}`, isHighlight: true },
                    ],
                    note: 'Nilai jual stok otomatis menyesuaikan setiap kali Anda belanja restok atau menambah barang baru.',
                  })}
                >
                  <span className="laporan-row-name bold">Nilai Jual Stok di Toko</span>
                  <div className="laporan-row-value-group">
                    <span className="laporan-row-num green">Rp {new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.totalRetailInventoryValue)}</span>
                    <span className="laporan-row-info-hint" aria-hidden="true"><Info size={12} strokeWidth={2.5} /></span>
                  </div>
                </button>

                <button
                  type="button"
                  className="laporan-row-btn"
                  onClick={() => setDetailModal({
                    title: 'Belanja dari Kas Toko',
                    formula: 'Σ Belanja dengan sumber dana uang setoran toko',
                    rows: [
                      { label: 'Total belanja kas toko', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.purchasesFromSetoran)}`, isHighlight: true },
                    ],
                  })}
                >
                  <span className="laporan-row-name">Belanja dari Kas Toko</span>
                  <div className="laporan-row-value-group">
                    <span className="laporan-row-num muted">
                      -Rp {new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.purchasesFromSetoran)}
                    </span>
                    <span className="laporan-row-info-hint" aria-hidden="true"><Info size={12} strokeWidth={2.5} /></span>
                  </div>
                </button>

                <button
                  type="button"
                  className="laporan-row-btn highlight-row"
                  onClick={() => setDetailModal({
                    title: 'Sisa Dana Belanja',
                    formula: 'Kas bersih toko − Belanja bersumber kas toko',
                    rows: [
                      { label: 'Kas bersih toko', value: ringkasanData.untungBersih ? `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.untungBersih.min)}` : 'Belum dapat dihitung' },
                      { label: 'Belanja dari kas toko', value: `-Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.purchasesFromSetoran)}`, isNegative: true },
                      { label: 'Sisa dana', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.sisaDanaBelanjaUntung)}`, isHighlight: true, isNegative: laporanAsOfEngine.sisaDanaBelanjaUntung < 0 },
                    ],
                    note: laporanAsOfEngine.sisaDanaBelanjaUntung < 0 ? 'Belanja melebihi kas masuk yang tersedia.' : undefined,
                  })}
                >
                  <span className="laporan-row-name bold">Sisa Kapasitas Belanja</span>
                  <div className="laporan-row-value-group">
                    <span className={`laporan-row-num ${laporanAsOfEngine.sisaDanaBelanjaUntung < 0 ? 'red' : ''}`}>
                      Rp {new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.sisaDanaBelanjaUntung)}
                    </span>
                    <span className="laporan-row-info-hint" aria-hidden="true"><Info size={12} strokeWidth={2.5} /></span>
                  </div>
                </button>

                <button
                  type="button"
                  className="laporan-row-btn"
                  onClick={() => setDetailModal({
                    title: 'Belanja dari Uang Pribadi',
                    formula: 'Total belanja − Belanja dari uang toko',
                    rows: [
                      { label: 'Belanja uang pribadi', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.totalPurchases - laporanAsOfEngine.purchasesFromSetoran)}`, isHighlight: true },
                    ],
                    note: 'Belanja yang ditalangi uang pribadi pemilik toko.',
                  })}
                >
                  <span className="laporan-row-name" style={{ color: 'var(--muted)' }}>Belanja Uang Pribadi (Info)</span>
                  <div className="laporan-row-value-group">
                    <span className="laporan-row-num muted">
                      Rp {new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.totalPurchases - laporanAsOfEngine.purchasesFromSetoran)}
                    </span>
                    <span className="laporan-row-info-hint" aria-hidden="true"><Info size={12} strokeWidth={2.5} /></span>
                  </div>
                </button>
              </div>
                </>
              ) : (
                <Suspense fallback={<div className="bento-card" style={{ minHeight: '160px' }} aria-hidden="true" />}>
                  <PeriodManagementPanel
                    payload={docPayload}
                    ledgerEvents={ledgerEvents}
                    catalog={catalogList}
                    serverDataLoaded={serverDataLoaded}
                    onSave={executeSaveTransaction}
                  />
                </Suspense>
              )}
            </div>
          );
        })()}

        {/* ======================================================== */}
        {/* SECONDARY SCREEN: RIWAYAT CATATAN LENGKAP                */}
        {/* ======================================================== */}
        {currentScreen === 'riwayat' && (() => {
          const paginatedItems = filteredSortedHistory.slice(0, riwayatPageSize);
          const hasMore = filteredSortedHistory.length > riwayatPageSize;

          return (
            <div className="screen-reveal">
              <div className="riwayat-cycle-switch" role="group" aria-label="Tampilan riwayat">
                <button
                  type="button"
                  className={`riwayat-view-btn ${riwayatViewMode === 'siklus' ? 'active' : ''}`}
                  aria-pressed={riwayatViewMode === 'siklus'}
                  onClick={() => setRiwayatViewMode('siklus')}
                >
                  Per Siklus
                </button>
                <button
                  type="button"
                  className={`riwayat-view-btn ${riwayatViewMode === 'kartu' ? 'active' : ''}`}
                  aria-pressed={riwayatViewMode === 'kartu'}
                  onClick={() => setRiwayatViewMode('kartu')}
                >
                  Kartu
                </button>
                <button
                  type="button"
                  className={`riwayat-view-btn ${riwayatViewMode === 'tabel' ? 'active' : ''}`}
                  aria-pressed={riwayatViewMode === 'tabel'}
                  onClick={() => setRiwayatViewMode('tabel')}
                >
                  Tabel
                </button>
              </div>

              {riwayatViewMode === 'siklus' ? (
                <Suspense fallback={<div className="bento-card" style={{ minHeight: '160px' }} aria-hidden="true" />}>
                  <DepositCyclesView
                    cycles={depositCycles}
                    onStartPurchase={() => navigateToScreen('catat')}
                    onGoToSetoran={() => navigateToScreen('setoran')}
                  />
                </Suspense>
              ) : (
              <>
              {(() => {
                const riwayatFilterCount =
                  (riwayatFilter !== 'semua' ? 1 : 0) +
                  (riwayatSort !== 'terbaru' ? 1 : 0);

                return (
                  <div className="native-utility-toolbar">
                    <ExpandableSearch
                      value={riwayatSearch}
                      onChange={(val) => {
                        setRiwayatSearch(val);
                        setRiwayatPageSize(20);
                      }}
                      placeholder="Cari produk, catatan, atau nominal..."
                      ariaLabel="Cari semua jenis riwayat transaksi"
                    />
                    <button
                      type="button"
                      className={`utility-filter-btn ${riwayatFilterCount > 0 ? 'active' : ''}`}
                      aria-pressed={showRiwayatFilterSheet || riwayatFilterCount > 0}
                      onClick={() => setShowRiwayatFilterSheet(true)}
                      aria-label={`Buka filter riwayat (${riwayatFilterCount} aktif)`}
                    >
                      <SlidersHorizontal size={15} />
                      <span>Filter</span>
                      {riwayatFilterCount > 0 && (
                        <span className="utility-filter-badge tabular-nums">{riwayatFilterCount}</span>
                      )}
                    </button>
                    <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      {filteredSortedHistory.length} catatan
                    </span>
                    {riwayatViewMode === 'kartu' && filteredSortedHistory.some((it) => Boolean(it.rawId && it.recordType)) && (
                      <button
                        type="button"
                        className={`home-activity-select-btn ${riwayatMultiSelect ? 'active' : ''}`}
                        aria-pressed={riwayatMultiSelect}
                        style={{ marginLeft: 'auto' }}
                        onClick={() => {
                          setRiwayatMultiSelect((prev) => !prev);
                          setSelectedRiwayatIds(new Set());
                        }}
                      >
                        {riwayatMultiSelect ? 'Selesai' : 'Pilih'}
                      </button>
                    )}
                  </div>
                );
              })()}

              {/* Content: Kartu vs Tabel */}
              {filteredSortedHistory.length === 0 ? (
                <div className="form-card" style={{ textAlign: 'center', padding: '32px 16px' }}>
                  <History size={28} color="var(--muted)" style={{ margin: '0 auto 8px', opacity: 0.5 }} />
                  <p style={{ fontSize: '14px', fontWeight: 800, margin: '0 0 4px 0' }}>Belum ada catatan</p>
                  <p style={{ fontSize: '12px', color: 'var(--muted)', margin: 0 }}>
                    Tidak ada catatan yang cocok dengan filter atau pencarian ini.
                  </p>
                </div>
              ) : riwayatViewMode === 'kartu' ? (
                <div className="home-activity-card riwayat-unified-list">
                  {paginatedItems.map((item) => {
                    const voidTarget: HistoryCancellationTarget | null =
                      item.rawId && item.recordType
                        ? { id: item.rawId, recordType: item.recordType }
                        : null;
                    const isChecked = selectedRiwayatIds.has(item.id);
                    const toggleRiwayatItem = () => {
                      if (!voidTarget) return;
                      setSelectedRiwayatIds((prev) => {
                        const next = new Set(prev);
                        if (next.has(item.id)) next.delete(item.id);
                        else next.add(item.id);
                        return next;
                      });
                    };

                    return (
                      <SwipeableItemCard
                        key={item.id}
                        disabled={!voidTarget || !serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                        onDirectSwipeLeft={
                          voidTarget
                            ? () => requestVoidHistoryTargets([voidTarget], item.summary, true)
                            : undefined
                        }
                        leftHintLabel="Hapus"
                        onHold={
                          voidTarget
                            ? () => {
                                setRiwayatMultiSelect(true);
                                setSelectedRiwayatIds((prev) => new Set(prev).add(item.id));
                              }
                            : undefined
                        }
                      >
                        <div
                          className="ledger-row-luxury"
                          onClick={() => {
                            if (riwayatMultiSelect && voidTarget) {
                              toggleRiwayatItem();
                              return;
                            }
                            setDetailModal({
                              title: item.detailTitle,
                              formula: item.detailFormula || '',
                              rows: item.detailRows,
                              note: item.detailNote,
                              correctionTarget: item.correctionTarget,
                              cancelEntryAction: voidTarget
                                ? {
                                    label: 'Hapus Riwayat Catatan',
                                    onTrigger: () => requestVoidHistoryTargets([voidTarget], item.summary),
                                  }
                                : item.cancelEntryAction,
                            });
                          }}
                          onKeyDown={handleRoleButtonKeyDown}
                          role="button"
                          tabIndex={0}
                          style={{
                            background: 'var(--paper)',
                            border: '1px solid var(--border-hairline)',
                            borderRadius: '14px',
                            padding: '12px 14px',
                            cursor: 'pointer',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '10px',
                          }}
                        >
                          {riwayatMultiSelect && voidTarget && (
                            <span
                              className={`history-checkbox-pill ${isChecked ? 'checked' : ''}`}
                              aria-hidden="true"
                            >
                              {isChecked ? <CheckSquare size={18} /> : <Square size={18} />}
                            </span>
                          )}
                          <div style={{ flex: 1, minWidth: 0, marginRight: '10px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px', flexWrap: 'wrap' }}>
                              <span
                                className={
                                  item.type === 'belanja' ? 'tag-chip-belanja' :
                                  item.type === 'cek stok' ? 'tag-chip-stok' :
                                  item.type === 'setoran' ? 'tag-chip-setoran' :
                                  item.type === 'jasa' ? 'tag-chip-jasa' :
                                  item.type === 'koreksi' ? 'tag-chip-koreksi' :
                                  item.type === 'prive' ? 'tag-chip-prive' :
                                  item.type === 'rusak' ? 'tag-chip-rusak' : 'tag-chip-neutral'
                                }
                                style={{
                                  fontSize: '12px',
                                  fontWeight: 700,
                                  padding: '2px 8px',
                                  borderRadius: '8px',
                                }}
                              >
                                {item.typeLabel}
                              </span>
                              {item.isSample && (
                                <span className="tag-chip-contoh" style={{
                                  fontSize: '12px',
                                  fontWeight: 700,
                                  padding: '2px 7px',
                                  borderRadius: '6px',
                                  border: '1px solid var(--border-hairline)',
                                }}>
                                  Contoh
                                </span>
                              )}
                              <span style={{ fontSize: '12px', color: 'var(--muted)' }}>
                                {new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(item.time))}
                              </span>
                            </div>
                            <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--ink)', lineHeight: 1.35 }}>
                              {item.summary}
                            </div>
                          </div>
                          <div style={{ textAlign: 'right', flexShrink: 0 }}>
                            {(() => {
                              const isMutedStatus =
                                !item.nominalText.startsWith('+') &&
                                !item.nominalText.startsWith('-') &&
                                !item.nominalText.includes('Rp');
                              return (
                                <span
                                  style={{
                                    fontSize: isMutedStatus ? '12px' : '14px',
                                    fontWeight: isMutedStatus ? 600 : 700,
                                    fontVariantNumeric: 'tabular-nums',
                                    color: item.nominalText.startsWith('+')
                                      ? 'var(--green)'
                                      : item.nominalText.startsWith('-')
                                      ? 'var(--red)'
                                      : isMutedStatus
                                      ? 'var(--muted)'
                                      : 'var(--ink)',
                                  }}
                                >
                                  {privacyHidden && item.nominalText.includes('Rp') ? 'Rp ••••••' : item.nominalText}
                                </span>
                              );
                            })()}
                            <span style={{ fontSize: '12px', color: 'var(--muted)', display: 'block', marginTop: '2px' }}>Rincian →</span>
                          </div>
                        </div>
                      </SwipeableItemCard>
                    );
                  })}

                  {hasMore && (
                    <button
                      type="button"
                      className="btn btn-paper"
                      onClick={() => setRiwayatPageSize((prev) => prev + 20)}
                      style={{ width: '100%', height: '44px', fontWeight: 700, marginTop: '8px' }}
                    >
                      Muat 20 lagi ({filteredSortedHistory.length - riwayatPageSize} tersisa)
                    </button>
                  )}
                </div>
              ) : (
                <div>
                  <div className="riwayat-table-wrap">
                    <table className="riwayat-table">
                      <colgroup>
                        <col className="riwayat-table-col-time" />
                        <col className="riwayat-table-col-type" />
                        <col />
                        <col className="riwayat-table-col-nominal" />
                      </colgroup>
                      <thead>
                        <tr style={{ position: 'sticky', top: 0, background: 'var(--paper)', borderBottom: '1px solid var(--border-hairline)', zIndex: 2 }}>
                          <th style={{ textAlign: 'left', fontWeight: 700 }}>Waktu</th>
                          <th style={{ textAlign: 'left', fontWeight: 700 }}>Jenis</th>
                          <th style={{ textAlign: 'left', fontWeight: 700 }}>Ringkas</th>
                          <th style={{ textAlign: 'right', fontWeight: 700 }}>Nominal</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paginatedItems.map((item) => {
                          const timeDate = new Date(item.time);
                          const dateStr = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(timeDate);
                          const clockStr = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(timeDate);
                          return (
                            <tr
                              key={item.id}
                              onClick={() => setDetailModal({
                                title: item.detailTitle,
                                formula: item.detailFormula || '',
                                rows: item.detailRows,
                                note: item.detailNote,
                                correctionTarget: item.correctionTarget,
                                cancelEntryAction: item.cancelEntryAction,
                              })}
                              style={{ borderBottom: '1px solid var(--border-hairline)', cursor: 'pointer' }}
                            >
                              <td style={{ color: 'var(--muted)', fontSize: '12px', lineHeight: 1.25 }}>
                                <span style={{ display: 'block', fontWeight: 600 }}>{dateStr}</span>
                                <span>{clockStr}</span>
                              </td>
                              <td>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '3px' }}>
                                  <span
                                    className={
                                      item.type === 'belanja' ? 'tag-chip-belanja' :
                                      item.type === 'cek stok' ? 'tag-chip-stok' :
                                      item.type === 'setoran' ? 'tag-chip-setoran' :
                                      item.type === 'jasa' ? 'tag-chip-jasa' :
                                      item.type === 'koreksi' ? 'tag-chip-koreksi' :
                                      item.type === 'prive' ? 'tag-chip-prive' :
                                      item.type === 'rusak' ? 'tag-chip-rusak' : 'tag-chip-neutral'
                                    }
                                    style={{
                                      fontSize: '12px',
                                      fontWeight: 700,
                                      padding: '2px 7px',
                                      borderRadius: '6px',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {item.typeLabel}
                                  </span>
                                  {item.isSample && (
                                    <span className="tag-chip-contoh" style={{
                                      fontSize: '12px',
                                      fontWeight: 700,
                                      padding: '1px 6px',
                                      borderRadius: '6px',
                                      border: '1px solid var(--border-hairline)',
                                    }}>
                                      Contoh
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {item.summary}
                              </td>
                              <td style={{
                                textAlign: 'right',
                                fontWeight: 850,
                                fontVariantNumeric: 'tabular-nums',
                                whiteSpace: 'nowrap',
                                color: item.nominalText.startsWith('+') ? 'var(--green)' : item.nominalText.startsWith('-') ? 'var(--red)' : 'var(--ink)',
                              }}>
                                {privacyHidden && item.nominalText.includes('Rp') ? 'Rp ••••••' : item.nominalText}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {hasMore && (
                    <button
                      type="button"
                      className="btn btn-paper"
                      onClick={() => setRiwayatPageSize((prev) => prev + 20)}
                      style={{ width: '100%', height: '44px', fontWeight: 800, marginTop: '8px' }}
                    >
                      Muat 20 lagi ({filteredSortedHistory.length - riwayatPageSize} tersisa)
                    </button>
                  )}
                </div>
              )}
              </>
              )}
            </div>
          );
        })()}

        {/* ======================================================== */}
        {/* SECONDARY SCREEN: LAINNYA & PENGATURAN                   */}
        {/* ======================================================== */}
        {currentScreen === 'lainnya' && (
          <div className="screen-reveal" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="kelola-profile-card bento-card">
              <div className="kelola-profile-left">
                <div className="home-greeting-avatar" aria-hidden="true">TS</div>
                <div className="kelola-profile-copy">
                  <strong className="kelola-profile-title">Toko Sakala</strong>
                  <span className="kelola-profile-sub">
                    {catalogList.length} produk · {syncStatus.isOnline ? 'Online' : 'Offline'}
                    {sampleStats.count > 0 ? ` · ${sampleStats.count} contoh aktif` : ''}
                  </span>
                </div>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                <span className={`settings-status-dot ${syncStatus.isOnline ? 'ok' : 'idle'}`} />
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--muted)' }}>
                  Operasional
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <button
                type="button"
                className="menu-inset-row bento-card kelola-bento-nav-row"
                onClick={() => {
                  setStokTab('KATALOG');
                  navigateToScreen('stok');
                }}
              >
                <div className="kelola-icon-plate tone-3"><Boxes size={19} /></div>
                <div className="menu-inset-text">
                  <span className="menu-inset-title">Menu, Kemasan &amp; HPP</span>
                  <span className="menu-inset-meta">{catalogList.length} produk · harga jual, modal kemasan &amp; margin</span>
                </div>
                <ChevronRight size={18} className="menu-inset-chevron" />
              </button>

              <button
                type="button"
                className="menu-inset-row bento-card kelola-bento-nav-row"
                onClick={() => navigateToScreen('setoran')}
              >
                <div className="kelola-icon-plate tone-1"><Wallet size={19} /></div>
                <div className="menu-inset-text">
                  <span className="menu-inset-title">Setoran &amp; Tutup Kas</span>
                  <span className="menu-inset-meta">Rekonsiliasi laci &amp; serah terima kasir</span>
                </div>
                <ChevronRight size={18} className="menu-inset-chevron" />
              </button>

              <button
                type="button"
                className="menu-inset-row bento-card kelola-bento-nav-row"
                onClick={() => navigateToScreen('biaya')}
              >
                <div className="kelola-icon-plate tone-2"><Receipt size={19} /></div>
                <div className="menu-inset-text">
                  <span className="menu-inset-title">Biaya Rutin &amp; Pemasukan</span>
                  <span className="menu-inset-meta">Listrik, gas, perlengkapan &amp; jasa seduh</span>
                </div>
                <ChevronRight size={18} className="menu-inset-chevron" />
              </button>

              <button
                type="button"
                className="menu-inset-row bento-card kelola-bento-nav-row"
                onClick={() => {
                  if (catalogList.length === 0) {
                    showToast('Tambahkan barang dulu lewat katalog produk.');
                    return;
                  }
                  const currentAvail = storeSummary.stockByProduct.get(damageProductId)?.availableUnits ?? 0;
                  const firstAvailableProd = catalogList.find(
                    p => (storeSummary.stockByProduct.get(p.id)?.availableUnits ?? 0) > 0
                  );
                  if (currentAvail <= 0 && firstAvailableProd) {
                    setDamageProductId(firstAvailableProd.id);
                  }
                  setDamageQty(1);
                  setShowDamageModal(true);
                }}
              >
                <div className="kelola-icon-plate tone-2"><AlertCircle size={19} /></div>
                <div className="menu-inset-text">
                  <span className="menu-inset-title">Catat Barang Rusak</span>
                  <span className="menu-inset-meta">Kedaluwarsa, pecah &amp; susut modal</span>
                </div>
                <ChevronRight size={18} className="menu-inset-chevron" />
              </button>

              <button
                type="button"
                className="menu-inset-row bento-card kelola-bento-nav-row"
                onClick={() => navigateToScreen('riwayat')}
              >
                <div className="kelola-icon-plate tone-4"><History size={19} /></div>
                <div className="menu-inset-text">
                  <span className="menu-inset-title">Koreksi &amp; Audit Ledger</span>
                  <span className="menu-inset-meta">Arsip belanja, stok, setoran &amp; koreksi</span>
                </div>
                <ChevronRight size={18} className="menu-inset-chevron" />
              </button>

              <button
                type="button"
                className="menu-inset-row bento-card kelola-bento-nav-row"
                onClick={() => navigateToScreen('pengaturan')}
              >
                <div className="kelola-icon-plate tone-1"><SlidersHorizontal size={19} /></div>
                <div className="menu-inset-text">
                  <span className="menu-inset-title">Pengaturan</span>
                  <span className="menu-inset-meta">Tema Luxury Bento, keamanan akses &amp; data contoh</span>
                </div>
                <ChevronRight size={18} className="menu-inset-chevron" />
              </button>
            </div>

            <div>
              <div className="settings-section-label">
                <span>Tampilan</span>
                <span style={{ fontSize: '12px', fontWeight: 700, textTransform: 'none', letterSpacing: 0 }}>
                  4 Tema Luxury Bento
                </span>
              </div>
              <Suspense fallback={null}>
                <ThemeSelectorPanel activeTheme={theme} onSelectTheme={setTheme} />
              </Suspense>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* SECONDARY SCREEN: KATALOG PRODUK (TERPADU)               */}
        {/* ======================================================== */}
        {currentScreen === 'barang' && (
          <div className="screen-reveal">
            {activeCatalogList.length === 0 && katalogStockFilter !== 'NONAKTIF' ? (
              inactiveCatalogList.length > 0 ? (
                <div className="katalog-archive-notice">
                  <Package size={34} strokeWidth={1.6} color="var(--blue)" />
                  <div style={{ fontSize: '14px', fontWeight: 900, color: 'var(--ink)' }}>
                    Semua Produk Sedang Nonaktif
                  </div>
                  <p style={{ fontSize: '12.5px', color: 'var(--muted)', margin: 0, maxWidth: '290px', lineHeight: 1.45 }}>
                    Terdapat {inactiveCatalogList.length} produk di arsip nonaktif. Aktifkan kembali atau hapus permanen dari arsip.
                  </p>
                  <div className="katalog-archive-actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => setKatalogStockFilter('NONAKTIF')}
                      style={{ minHeight: '44px', fontSize: '12.5px', fontWeight: 850 }}
                    >
                      Kelola {inactiveCatalogList.length} Produk Nonaktif
                    </button>
                    <button
                      type="button"
                      className="btn btn-paper"
                      onClick={openAddProductModal}
                      style={{ minHeight: '44px', fontSize: '12.5px', fontWeight: 800 }}
                    >
                      + Tambah Produk Baru
                    </button>
                  </div>
                </div>
              ) : (
                <Suspense fallback={null}>
                  <OnboardingEmptyCard
                    onAddFirstProduct={openAddProductModal}
                    onLoadSampleData={handleLoadSampleData}
                    isBusy={syncStatus.isSyncing}
                    canMutate={serverDataLoaded && syncStatus.isOnline}
                  />
                </Suspense>
              )
            ) : (
              <>
                <TemporalHeadlineBar
                  selectedAsOfIso={selectedAsOfIso}
                  onChangeAsOfIso={setSelectedAsOfIso}
                  contextLabel="Posisi Katalog & Harga"
                  liveNowIso={liveClockIso}
                />
                <LiveStockIntelligenceStrip
                  snapshot={stockIntelligence}
                  activeBucket={stockIntelBucket}
                  onSelectBucket={(bucket) => {
                    setStockIntelBucket(bucket);
                    setKatalogPage(1);
                  }}
                />
                {renderUnifiedCatalogSection('barang')}
              </>
            )}
          </div>
        )}

        {currentScreen === 'pengaturan' && (
          <div className="screen-reveal" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {/* SEKSI 1: TAMPILAN & APLIKASI */}
            <div>
              <div className="settings-section-label">
                <span>Tampilan &amp; Aplikasi</span>
              </div>
              <div className="menu-inset-group" style={{ marginBottom: 0 }}>
                <div style={{ padding: '14px 16px' }}>
                  <div style={{ marginBottom: '10px' }}>
                    <span className="menu-inset-title" style={{ display: 'block' }}>Tema Luxury Bento</span>
                    <span className="menu-inset-meta">Pilih 4 suasana warna toko secara langsung</span>
                  </div>
                  <Suspense fallback={null}>
                    <ThemeSelectorPanel activeTheme={theme} onSelectTheme={setTheme} />
                  </Suspense>
                </div>

                <div className="settings-row-item" style={{ flexWrap: 'wrap', gap: '10px' }}>
                  <div className="menu-inset-text" style={{ minWidth: '180px' }}>
                    <span className="menu-inset-title">Aplikasi Layar Utama (PWA)</span>
                    <span className="menu-inset-meta">Buka penuh seperti aplikasi native tanpa bar browser</span>
                  </div>
                  <PWAInstallButton />
                </div>
              </div>
            </div>

            {/* SEKSI 2: STATUS DATA TOKO */}
            <div>
              <div className="settings-section-label"><span>Status Data</span><span style={{ fontSize: '12px', fontWeight: 700, textTransform: 'none', letterSpacing: 0 }}>{syncStatus.isOnline ? 'Online' : 'Offline'}</span></div>
              <div className="menu-inset-group" style={{ marginBottom: 0 }}>
                <div className="settings-row-item">
                  <div className="menu-inset-icon emerald"><Database size={18} /></div>
                  <div className="menu-inset-text">
                    <span className="menu-inset-title">Data toko</span>
                    <span className="menu-inset-meta">
                      {!syncStatus.isOnline
                        ? 'Koneksi terputus · transaksi belum dapat disimpan'
                        : serverDataLoaded
                        ? 'Siap digunakan · data toko berhasil dimuat'
                        : syncStatus.isSyncing
                        ? 'Menghubungkan dan memuat data...'
                        : syncStatus.lastError
                        ? 'Data belum dapat dimuat · coba lagi'
                        : 'Menunggu koneksi data'}
                    </span>
                  </div>
                </div>
                <div style={{ padding: '12px 16px', fontSize: '12px', lineHeight: 1.5, color: 'var(--muted)' }}>
                  {serverDataLoaded
                    ? 'Semua perubahan disimpan online dan langsung terverifikasi.'
                    : 'Memerlukan koneksi internet untuk mencatat transaksi.'}
                </div>
              </div>
            </div>

            {/* SEKSI 3: STATUS SIMPAN TERAKHIR */}
            <section aria-labelledby="transaction-diagnostic-title">
              <div className="settings-section-label">
                <span id="transaction-diagnostic-title">Status Simpan Terakhir</span>
                <span style={{ fontSize: '12px', fontWeight: 700, textTransform: 'none', letterSpacing: 0 }}>
                  {lastTransactionDiagnostic ? 'Terakhir diperbarui' : 'Belum ada data'}
                </span>
              </div>
              <div className="menu-inset-group" style={{ marginBottom: 0, padding: '12px 16px' }}>
                {lastTransactionDiagnostic ? (
                  <div style={{ display: 'grid', gap: '7px', fontSize: '12px' }}>
                    <strong>
                      {lastTransactionDiagnostic.outcome === 'SAVED' || lastTransactionDiagnostic.outcome === 'RECOVERY_COMMITTED'
                        ? 'Tersimpan dan terverifikasi'
                        : lastTransactionDiagnostic.outcome === 'IN_PROGRESS'
                        ? 'Sedang diperiksa'
                        : lastTransactionDiagnostic.outcome === 'BLOCKED'
                        ? 'Tidak dikirim'
                        : lastTransactionDiagnostic.outcome === 'CONFLICT'
                        ? 'Perlu memuat data terbaru'
                        : lastTransactionDiagnostic.outcome === 'NOT_SAVED' || lastTransactionDiagnostic.outcome === 'RECOVERY_NOT_COMMITTED'
                        ? 'Belum tersimpan'
                        : 'Perlu pemeriksaan'}
                    </strong>
                    <span style={{ color: 'var(--muted)' }}>{lastTransactionDiagnostic.stage}</span>
                    <span>{lastTransactionDiagnostic.summary}</span>
                    <details className="diag-details">
                      <summary>Lihat detail sambungan</summary>
                      <div className="diag-details-grid">
                        <div><span style={{ color: 'var(--muted)', display: 'block' }}>Waktu proses</span><strong>{lastTransactionDiagnostic.durationMs} ms</strong></div>
                        <div><span style={{ color: 'var(--muted)', display: 'block' }}>Jumlah catatan</span><strong>{lastTransactionDiagnostic.eventCount}</strong></div>
                        <div><span style={{ color: 'var(--muted)', display: 'block' }}>Catatan sebelumnya</span><strong>{lastTransactionDiagnostic.expectedLastSeq ?? 'Kosong'}</strong></div>
                        <div><span style={{ color: 'var(--muted)', display: 'block' }}>Catatan server</span><strong>{lastTransactionDiagnostic.observedLastSeq ?? 'Kosong'}</strong></div>
                        <div><span style={{ color: 'var(--muted)', display: 'block' }}>Status server</span><strong>{lastTransactionDiagnostic.httpStatus ?? 'Kosong'}</strong></div>
                        <div><span style={{ color: 'var(--muted)', display: 'block' }}>Kode gangguan</span><strong>{lastTransactionDiagnostic.errorCode ?? 'Kosong'}</strong></div>
                      </div>
                    </details>
                    <span style={{ color: 'var(--muted)' }}>
                      Hanya menyimpan status koneksi sesi ini, tanpa data transaksi atau kata sandi.
                    </span>
                  </div>
                ) : (
                  <p style={{ fontSize: '12px', color: 'var(--muted)', margin: 0 }}>
                    Belum ada simpan transaksi pada sesi ini.
                  </p>
                )}
              </div>
            </section>

            {/* SEKSI 4: KEAMANAN AKSES */}
            <div>
              <div className="settings-section-label"><span>Keamanan Akses</span></div>
              <div className="menu-inset-group" style={{ marginBottom: 0 }}>
                <div className="settings-row-item">
                  <div className="menu-inset-icon dark"><ShieldCheck size={18} /></div>
                  <div className="menu-inset-text">
                    <span className="menu-inset-title">Sesi pemilik aktif</span>
                    <span className="menu-inset-meta">Sesi berakhir otomatis setelah masa berlaku keamanan habis</span>
                  </div>
                  <button type="button" className="btn btn-paper" onClick={handleOwnerLogout}
                    disabled={!syncStatus.isOnline}
                    style={{ minHeight: '44px', fontSize: '12px', padding: '6px 12px', color: 'var(--red)', borderColor: 'rgba(190, 18, 60, 0.35)' }}>
                    Keluar
                  </button>
                </div>
              </div>
            </div>

            {/* SEKSI 4: DATA CONTOH & PRIVASI */}
            <div>
              <div className="settings-section-label">
                <span>Data Contoh Simulasi</span>
              </div>
              <div className="menu-inset-group" style={{ marginBottom: 0 }}>
                <div className="settings-row-item">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
                    <div className="menu-inset-icon dark">
                      <Package size={18} />
                    </div>
                    <div className="menu-inset-text">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span className={`settings-status-dot ${sampleStats.count > 0 ? 'warn' : 'idle'}`} />
                        <span className="menu-inset-title">Simulasi Toko 1 Minggu</span>
                      </div>
                      <span className="menu-inset-meta">
                        {sampleStats.count > 0
                          ? `${sampleStats.count} rekaman (${sampleStats.products} barang · ${sampleStats.transactions} transaksi)`
                          : 'Belum dimuat · aman dicoba kapan saja'}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="settings-action-strip">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleLoadSampleData}
                    disabled={!serverDataLoaded || !syncStatus.isOnline}
                    style={{ flex: 1, minHeight: '44px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                  >
                    <Database size={15} />
                    <span>Muat data contoh</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-paper"
                    onClick={() => setShowDeleteSampleModal(true)}
                    disabled={sampleStats.count === 0 || !serverDataLoaded || !syncStatus.isOnline}
                    style={{
                      flex: 1,
                      minHeight: '44px',
                      fontSize: '12px',
                      color: sampleStats.count > 0 ? 'var(--red)' : 'var(--muted)',
                      borderColor: sampleStats.count > 0 ? 'rgba(190, 18, 60, 0.35)' : 'var(--line)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px'
                    }}
                  >
                    <Undo2 size={15} />
                    <span>Hapus semua contoh</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="pro-hint-bar" style={{ justifyContent: 'center', padding: '2px 8px 4px' }}>
              <ShieldCheck size={14} color="var(--cta-accent)" />
              <span>Sesi pemilik terlindungi · Data toko tersimpan terpusat</span>
            </div>


          </div>
        )}
      </main>

      {/* Sheet: Pilih Tanggal Setoran */}
      <ResponsiveSheet
        open={showDateModal}
        onOpenChange={setShowDateModal}
        title="Pilih Tanggal Setoran"
        description="Pilih tanggal laporan serah-terima uang fisik kasir."
        snapPoints={[0.62, 0.90]}
      >
        <div className="date-preset-grid">
          <button
            type="button"
            className={`date-preset-card ${selectedDateTab === 'HARI_INI' ? 'active' : ''}`}
            onClick={() => {
              setSelectedDateTab('HARI_INI');
              const today = new Intl.DateTimeFormat('id-ID', {
                weekday: 'long',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              }).format(new Date());
              setDepositDate(today);
              setDepositDateIso(new Date().toISOString());
              setShowDateModal(false);
              showToast(`Tanggal diatur: ${today}`);
            }}
          >
            <div className="date-preset-title">
              <span>Hari ini</span>
              {selectedDateTab === 'HARI_INI' && <Check size={14} strokeWidth={3} color="var(--ink)" />}
            </div>
            <div className="date-preset-desc">
              {new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date())}
            </div>
          </button>

          <button
            type="button"
            className={`date-preset-card ${selectedDateTab === 'KEMARIN' ? 'active' : ''}`}
            onClick={() => {
              setSelectedDateTab('KEMARIN');
              const d = new Date();
              d.setDate(d.getDate() - 1);
              const yesterday = new Intl.DateTimeFormat('id-ID', {
                weekday: 'long',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              }).format(d);
              setDepositDate(yesterday);
              setDepositDateIso(d.toISOString());
              setShowDateModal(false);
              showToast(`Tanggal diatur: ${yesterday}`);
            }}
          >
            <div className="date-preset-title">
              <span>Kemarin</span>
              {selectedDateTab === 'KEMARIN' && <Check size={14} strokeWidth={3} color="var(--ink)" />}
            </div>
            <div className="date-preset-desc">
              {(() => {
                const d = new Date();
                d.setDate(d.getDate() - 1);
                return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
              })()}
            </div>
          </button>
        </div>

        <div style={{ marginBottom: '16px', background: 'var(--surface-subtle)', padding: '10px 12px', borderRadius: '12px', border: '1px solid var(--line)' }}>
          <label htmlFor="custom-date" className="field-label" style={{ marginBottom: '6px', display: 'block', fontSize: '12px', fontWeight: 700 }}>
            Atau pilih tanggal kalender kustom:
          </label>
          <input
            id="custom-date"
            type="date"
            max={toLocalDateKey()}
            className="field-input"
            value={customDateInput}
            onChange={(e) => setCustomDateInput(e.target.value)}
            style={{ width: '100%', boxSizing: 'border-box', height: '40px', borderRadius: '8px' }}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              const parsed = customDateInput ? parseLocalDateKey(customDateInput) : null;
              const iso = customDateInput ? localDateKeyToIso(customDateInput) : null;
              if (parsed && iso) {
                const isToday = customDateInput === toLocalDateKey();
                setSelectedDateTab(isToday ? 'HARI_INI' : customDateInput === yesterdayLocalDateKey() ? 'KEMARIN' : 'PILIH_TANGGAL');
                const formatted = new Intl.DateTimeFormat('id-ID', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                }).format(parsed);
                setDepositDate(formatted);
                setDepositDateIso(iso);
              }
              setShowDateModal(false);
            }}
            style={{ minHeight: '44px', fontWeight: 850 }}
          >
            Terapkan
          </button>
          <button
            type="button"
            className="btn btn-paper"
            onClick={() => setShowDateModal(false)}
            style={{ minHeight: '44px' }}
          >
            Batal
          </button>
        </div>
      </ResponsiveSheet>

      {/* Bento Live Intelligence Quick-Peek Bottom Sheet (Hold on Bento Card) */}
      {(() => {
        const peekTitle =
          bentoPeekBucket === 'RESTOCKED'
            ? 'Baru Dibelanja / Restok'
            : bentoPeekBucket === 'LATEST_STOCK'
            ? 'Stok Terbaru Tersedia'
            : bentoPeekBucket === 'UNSOLD'
            ? 'Barang Tidak Terjual (0 Terjual)'
            : 'Terjual Paling Sedikit';

        const peekRows: Array<{ id: string; name: string; sub: string; right: string }> =
          bentoPeekBucket === 'RESTOCKED'
            ? stockIntelligence.recentRestocked.map((r) => ({
                id: r.productId,
                name: r.name,
                sub: `${r.category} · Stok kini ${r.currentAvailableUnits} pcs`,
                right: `+${new Intl.NumberFormat('id-ID').format(r.unitsAdded)} pcs`,
              }))
            : bentoPeekBucket === 'LATEST_STOCK'
            ? stockIntelligence.latestStock.map((i) => ({
                id: i.productId,
                name: i.name,
                sub: `${i.category} · Jual Rp ${new Intl.NumberFormat('id-ID').format(i.sellingPricePerUnit)}/pcs`,
                right: `${new Intl.NumberFormat('id-ID').format(i.availableUnits)} pcs`,
              }))
            : bentoPeekBucket === 'UNSOLD'
            ? stockIntelligence.unsoldItems.map((i) => ({
                id: i.productId,
                name: i.name,
                sub: `${i.category} · 0 terjual`,
                right: `${new Intl.NumberFormat('id-ID').format(i.availableUnits)} pcs`,
              }))
            : bentoPeekBucket === 'LEAST_SOLD'
            ? stockIntelligence.leastSoldItems.map((i) => ({
                id: i.productId,
                name: i.name,
                sub: `${i.category} · Sisa ${new Intl.NumberFormat('id-ID').format(i.availableUnits)} pcs`,
                right: `${new Intl.NumberFormat('id-ID').format(i.unitsSold)} terjual`,
              }))
            : [];

        return (
          <ResponsiveSheet
            open={Boolean(bentoPeekBucket)}
            onOpenChange={(open) => {
              if (!open) setBentoPeekBucket(null);
            }}
            title={peekTitle}
            description={`Intip cepat ${peekRows.length} barang tanpa mengubah filter layar utama.`}
            footer={
              bentoPeekBucket ? (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-paper"
                    onClick={() => setBentoPeekBucket(null)}
                    style={{ minHeight: '44px' }}
                  >
                    Tutup
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setStockIntelBucket(bentoPeekBucket);
                      setStokPage(1);
                      setKatalogPage(1);
                      setBentoPeekBucket(null);
                    }}
                    style={{ minHeight: '44px' }}
                  >
                    Filter di Layar
                  </button>
                </div>
              ) : undefined
            }
          >
            <div className="bento-peek-list">
              {peekRows.length === 0 ? (
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted)', padding: '12px 0' }}>
                  Belum ada barang dalam kategori ini pada waktu terpilih.
                </p>
              ) : (
                peekRows.map((row) => (
                  <div key={row.id} className="bento-peek-row">
                    <div className="bento-peek-meta">
                      <span className="bento-peek-name">{row.name}</span>
                      <span className="bento-peek-sub">{row.sub}</span>
                    </div>
                    <strong className="tabular-nums" style={{ fontSize: '12.5px', flexShrink: 0 }}>
                      {row.right}
                    </strong>
                  </div>
                ))
              )}
            </div>
          </ResponsiveSheet>
        );
      })()}

      {/* FAB Hold Mini Action Sheet */}
      {(() => {
        const filledEntries = Object.entries(stockCounts).filter(([, value]) => value !== null && value !== undefined);
        const hasSalesComputableItem = filledEntries.some(([productId]) => hasRecordedStock(productId));
        const primarySaveLabel = hasSalesComputableItem ? 'Simpan & Hitung Penjualan' : 'Simpan Stok Awal';

        return (
          <ResponsiveSheet
            open={showFabActionSheet}
            onOpenChange={setShowFabActionSheet}
            title="Aksi Cek Sisa Stok"
            description={`${filledEntries.length} dari ${activeCatalogList.length} barang terisi di draft pemeriksaan saat ini.`}
          >
            <div className="fab-action-sheet-list">
              <button
                type="button"
                className="btn btn-primary"
                disabled={!serverDataLoaded || !syncStatus.isOnline || filledEntries.length === 0}
                onClick={() => {
                  setShowFabActionSheet(false);
                  handleSaveStockCheck();
                }}
                style={{ minHeight: '46px' }}
              >
                {primarySaveLabel} ({filledEntries.length})
              </button>
              <button
                type="button"
                className="btn btn-paper"
                disabled={filledEntries.length === 0}
                onClick={() => {
                  setCheckedTodayIds((prev) => {
                    const next = new Set(prev);
                    filledEntries.forEach(([pid]) => next.add(pid));
                    return next;
                  });
                  setShowFabActionSheet(false);
                  showToast(`Draft ${filledEntries.length} barang disimpan sebagai Sudah Dicek ✓`);
                }}
                style={{ minHeight: '44px' }}
              >
                Simpan Saja (Draft Lokal)
              </button>
              <button
                type="button"
                className="btn btn-paper"
                onClick={() => {
                  setStockCounts({});
                  setDiscountCounts({});
                  setCheckedTodayIds(new Set());
                  setShowFabActionSheet(false);
                  showToast('Draft cek stok direset.');
                }}
                style={{ minHeight: '44px', color: 'var(--red)' }}
              >
                Reset Draft
              </button>
            </div>
          </ResponsiveSheet>
        );
      })()}

      {/* Sheet: Pilih Tanggal Nota Belanja */}
      <ResponsiveSheet
        open={showPurchaseDateModal}
        onOpenChange={setShowPurchaseDateModal}
        title="Pilih Tanggal Belanja"
        description="Pilih tanggal nota belanja agar masuk ke siklus dan hari yang tepat."
        snapPoints={[0.62, 0.90]}
      >
        <div className="date-preset-grid">
          <button
            type="button"
            className={`date-preset-card ${purchaseDateTab === 'HARI_INI' ? 'active' : ''}`}
            onClick={() => {
              const key = toLocalDateKey();
              setPurchaseDateTab('HARI_INI');
              setPurchaseDateKey(key);
              setShowPurchaseDateModal(false);
              showToast('Tanggal nota diatur: Hari ini');
            }}
          >
            <div className="date-preset-title">
              <span>Hari ini</span>
              {purchaseDateTab === 'HARI_INI' && <Check size={14} strokeWidth={3} color="var(--ink)" />}
            </div>
            <div className="date-preset-desc">
              {new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date())}
            </div>
          </button>

          <button
            type="button"
            className={`date-preset-card ${purchaseDateTab === 'KEMARIN' ? 'active' : ''}`}
            onClick={() => {
              const key = yesterdayLocalDateKey();
              setPurchaseDateTab('KEMARIN');
              setPurchaseDateKey(key);
              setShowPurchaseDateModal(false);
              showToast('Tanggal nota diatur: Kemarin');
            }}
          >
            <div className="date-preset-title">
              <span>Kemarin</span>
              {purchaseDateTab === 'KEMARIN' && <Check size={14} strokeWidth={3} color="var(--ink)" />}
            </div>
            <div className="date-preset-desc">
              {(() => {
                const d = new Date();
                d.setDate(d.getDate() - 1);
                return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
              })()}
            </div>
          </button>
        </div>

        <div style={{ marginBottom: '16px', background: 'var(--surface-subtle)', padding: '10px 12px', borderRadius: '12px', border: '1px solid var(--line)' }}>
          <label htmlFor="custom-purchase-date" className="field-label" style={{ marginBottom: '6px', display: 'block', fontSize: '12px', fontWeight: 800 }}>
            Atau pilih tanggal kalender kustom:
          </label>
          <input
            id="custom-purchase-date"
            type="date"
            max={toLocalDateKey()}
            className="field-input"
            value={customPurchaseDateInput}
            onChange={(e) => setCustomPurchaseDateInput(e.target.value)}
            style={{ width: '100%', boxSizing: 'border-box', height: '42px', borderRadius: '8px' }}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              const parsed = customPurchaseDateInput ? parseLocalDateKey(customPurchaseDateInput) : null;
              if (parsed) {
                const todayKey = toLocalDateKey();
                const yestKey = yesterdayLocalDateKey();
                setPurchaseDateTab(
                  customPurchaseDateInput === todayKey
                    ? 'HARI_INI'
                    : customPurchaseDateInput === yestKey
                      ? 'KEMARIN'
                      : 'PILIH_TANGGAL'
                );
                setPurchaseDateKey(customPurchaseDateInput);
              }
              setShowPurchaseDateModal(false);
            }}
            style={{ minHeight: '44px', fontWeight: 850 }}
          >
            Terapkan
          </button>
          <button
            type="button"
            className="btn btn-paper"
            onClick={() => setShowPurchaseDateModal(false)}
            style={{ minHeight: '44px' }}
          >
            Batal
          </button>
        </div>
      </ResponsiveSheet>

      {/* Sheet: Ubah Nominal Diterima */}
      <ResponsiveSheet
        open={showAmountModal}
        onOpenChange={setShowAmountModal}
        title="Ubah Uang Diterima"
        snapPoints={[0.58, 0.88]}
      >
        <div style={{ marginBottom: '14px' }}>
          <label htmlFor="custom-amount" className="field-label" style={{ marginBottom: '4px', display: 'block' }}>
            Nominal Uang Fisik dari Karyawan (Rp)
          </label>
          <input
            id="custom-amount"
            type="number"
            min="0"
            step="1000"
            className="field-input tabular-nums"
            value={customAmountInput}
            onChange={(e) => setCustomAmountInput(e.target.value)}
            style={{ width: '100%', boxSizing: 'border-box', fontSize: '16px', fontWeight: 700 }}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px', marginBottom: '16px' }}>
          <button
            type="button"
            className="btn btn-paper"
            onClick={() => setCustomAmountInput(String((Number(customAmountInput) || 0) + 10000))}
            style={{ minHeight: '44px', fontSize: '12px', padding: '4px 6px' }}
          >
            +10.000
          </button>
          <button
            type="button"
            className="btn btn-paper"
            onClick={() => setCustomAmountInput(String((Number(customAmountInput) || 0) + 50000))}
            style={{ minHeight: '44px', fontSize: '12px', padding: '4px 6px' }}
          >
            +50.000
          </button>
          <button
            type="button"
            className="btn btn-paper"
            onClick={() => setCustomAmountInput(String(expectedAmount))}
            style={{ minHeight: '44px', fontSize: '12px', padding: '4px 6px' }}
          >
            Setel Pas
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              const val = Number(customAmountInput);
              if (!isNaN(val) && val >= 0) {
                setReceivedAmountInput(val);
                showToast(`Uang diterima diubah menjadi Rp ${new Intl.NumberFormat('id-ID').format(val)}`);
              }
              setShowAmountModal(false);
            }}
            style={{ minHeight: '44px' }}
          >
            Simpan Nominal
          </button>
          <button
            type="button"
            className="btn btn-paper"
            onClick={() => setShowAmountModal(false)}
            style={{ minHeight: '44px' }}
          >
            Batal
          </button>
        </div>
      </ResponsiveSheet>

      {/* Sheet: Penjelasan Selisih Setoran */}
      <ResponsiveSheet
        open={showDiscrepancyModal}
        onOpenChange={setShowDiscrepancyModal}
        title="Penjelasan Selisih Setoran"
        snapPoints={[0.58, 0.88]}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' }}>
          <div className="summary-box-row">
            <span>Uang Seharusnya Diserahkan:</span>
            <strong className="tabular-nums">Rp {new Intl.NumberFormat('id-ID').format(expectedAmount)}</strong>
          </div>
          <div className="summary-box-row">
            <span>Uang Fisik yang Diterima:</span>
            <strong className="tabular-nums">Rp {new Intl.NumberFormat('id-ID').format(receivedAmount)}</strong>
          </div>
          <div className="summary-box-row" style={{ paddingTop: '8px', borderTop: '1px dashed var(--line)' }}>
            <span style={{ fontWeight: 800 }}>Status Selisih:</span>
            <strong className="tabular-nums" style={{ color: receivedAmount < expectedAmount ? 'var(--red)' : receivedAmount > expectedAmount ? 'var(--blue)' : 'var(--green)', fontSize: '14px' }}>
              {receivedAmount < expectedAmount
                ? `Kurang Rp ${new Intl.NumberFormat('id-ID').format(expectedAmount - receivedAmount)}`
                : receivedAmount > expectedAmount
                ? `Lebih Rp ${new Intl.NumberFormat('id-ID').format(receivedAmount - expectedAmount)}`
                : 'Rp 0 (Pas)'}
            </strong>
          </div>
        </div>

        <div style={{ padding: '10px 12px', background: 'var(--amber-pale)', borderRadius: '10px', border: '1px solid rgba(180, 83, 9, 0.35)', fontSize: '12px', color: 'var(--ink)', marginBottom: '16px' }}>
          <strong>Langkah Pemeriksaan Pemilik:</strong>
          <p style={{ marginTop: '4px' }}>
            Jika ada selisih kurang, tanyakan kepada karyawan apakah terdapat nota belanja darurat, uang kembalian pelanggan di laci kasir, atau transaksi piutang. Catat alasan tersebut di kolom <em>Keterangan</em> sebelum menekan Simpan.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowDiscrepancyModal(false)}
          style={{ minHeight: '44px', width: '100%' }}
        >
          Mengerti & Kembali
        </button>
      </ResponsiveSheet>

      {/* Sheet: Tambah / Ubah Produk di Master Katalog (5-Step Natural Flow) */}
      <ResponsiveSheet
        open={showAddProductModal}
        onOpenChange={setShowAddProductModal}
        title={editingProductId ? 'Ubah Produk' : 'Tambah Produk Baru'}
        snapPoints={[0.88, 0.96]}
      >
        {(() => {
          const packSizeNum = Math.max(1, Number(newProdPackSize) || 1);
          const packLabel = newProdPreset === 'Eceran (1 pcs)' ? 'pcs' : extractPackUnitLabel(newProdUnit || newProdPreset);
          const totalUnits = Math.max(0, newProdPurchasePacks) * packSizeNum;
          const sellNum = parseRupiahInput(newProdSellingPrice);
          const costNum = !newProdIsCostUnknown && parseRupiahInput(newProdCostPerPack) > 0
            ? parseRupiahInput(newProdCostPerPack)
            : null;
          const newModalPerPcs = costNum !== null ? Math.round(costNum / packSizeNum) : null;
          const unitProfit = sellNum > 0 && newModalPerPcs !== null ? sellNum - newModalPerPcs : null;
          const packPresets = [
            { label: 'Dus', unit: 'Dus', defaultSize: 24 },
            { label: 'Pack', unit: 'Pack', defaultSize: 12 },
            { label: 'Toples', unit: 'Toples', defaultSize: 20 },
            { label: 'Renceng', unit: 'Renceng', defaultSize: 10 },
            { label: 'Ball', unit: 'Ball', defaultSize: 10 },
            { label: 'Karton', unit: 'Karton', defaultSize: 40 },
            { label: 'Eceran (1 pcs)', unit: 'Pcs', defaultSize: 1 },
          ];

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* LANGKAH 1: Nama Produk */}
              <div>
                <label htmlFor="np-name" className="new-prod-step-label">
                  <span><span className="new-prod-step-badge">1</span>Nama Produk *</span>
                </label>
                <input
                  id="np-name"
                  type="text"
                  className="field-input"
                  placeholder="Contoh: Mie Suksess"
                  value={newProdName}
                  onChange={(e) => setNewProdName(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />
              </div>

              {/* LANGKAH 2: Kategori & Ikon */}
              <div>
                <div className="new-prod-step-label">
                  <span><span className="new-prod-step-badge">2</span>Kategori &amp; Ikon</span>
                </div>
                <div className="category-grid-25d" style={{ marginBottom: '8px' }}>
                  {PRODUCT_CATEGORIES.map(cat => (
                    <button
                      key={cat}
                      type="button"
                      className={`category-chip-25d ${newProdCategory === cat ? 'active' : ''}`}
                      aria-pressed={newProdCategory === cat}
                      onClick={() => {
                        setNewProdCategory(cat);
                        if (!editingProductId) {
                          if (cat === 'Makanan') setNewProdIcon('🍜');
                          else if (cat === 'Minuman') setNewProdIcon('💧');
                          else if (cat === 'Snack') setNewProdIcon('🍿');
                          else if (cat === 'Seduhan') setNewProdIcon('🧋');
                          else if (cat === 'Rokok') setNewProdIcon('🚬');
                          else setNewProdIcon('📦');
                        }
                      }}
                    >
                      <CategoryBadge25D category={cat} size={24} />
                      <span>{cat}</span>
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', borderRadius: '14px', background: 'var(--surface-subtle)', border: '1px solid var(--border-hairline)' }}>
                  <div className="product-medallion" style={{ width: '40px', height: '40px', borderRadius: '12px' }}>
                    <ProductSemanticIcon name={newProdName || newProdCategory} category={newProdCategory} size={20} />
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--muted)', lineHeight: 1.4 }}>
                    Ikon produk dipilih otomatis mengikuti nama &amp; kategori <strong style={{ color: 'var(--ink)' }}>{newProdCategory}</strong>.
                  </div>
                </div>
              </div>

              {/* LANGKAH 3: Klasifikasi Kemasan */}
              <div>
                <div className="new-prod-step-label">
                  <span><span className="new-prod-step-badge">3</span>Klasifikasi Kemasan</span>
                </div>
                <div className="pack-chip-grid">
                  {packPresets.map((pre) => {
                    const active = newProdPreset === pre.label;
                    return (
                      <button
                        key={pre.label}
                        type="button"
                        className={`pack-chip-pill ${active ? 'active' : ''}`}
                        aria-pressed={active}
                        onClick={() => {
                          setNewProdPreset(pre.label);
                          setNewProdUnit(pre.unit);
                          if (pre.label === 'Eceran (1 pcs)') {
                            setNewProdPackSize(1);
                          } else if (newProdPackSize === 1 || packPresets.some(p => p.defaultSize === newProdPackSize)) {
                            setNewProdPackSize(pre.defaultSize);
                          }
                        }}
                      >
                        <DuotonePackIcon packType={pre.unit} size={15} active={active} />
                        <span>{pre.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* LANGKAH 4: 2-Col Presisi (Jumlah Kemasan & Isi per Kemasan) */}
              <div>
                <div className="new-prod-step-label">
                  <span>
                    <span className="new-prod-step-badge">4</span>
                    {editingProductId ? 'Kemasan & Isi Satuan' : 'Jumlah Masuk & Isi Kemasan'}
                  </span>
                </div>
                <div className="form-row-pair">
                  {!editingProductId ? (
                    <div className="field-group">
                      <label htmlFor="np-packs" className="field-label" style={{ fontSize: '12px' }}>
                        Jumlah Kemasan Dibeli
                      </label>
                      <OdometerStepper
                        id="np-packs"
                        value={newProdPurchasePacks}
                        min={0}
                        allowEmpty={false}
                        ariaLabel="Jumlah kemasan dibeli"
                        decrementAriaLabel="Kurangi jumlah kemasan"
                        incrementAriaLabel="Tambah jumlah kemasan"
                        onChange={(v) => setNewProdPurchasePacks(v ?? 0)}
                      />
                    </div>
                  ) : (
                    <div className="field-group">
                      <label htmlFor="np-unit" className="field-label" style={{ fontSize: '12px' }}>
                        Nama Kemasan
                      </label>
                      <input
                        id="np-unit"
                        type="text"
                        className="field-input"
                        placeholder="Contoh: Dus, Renceng"
                        value={newProdUnit}
                        onChange={(e) => setNewProdUnit(e.target.value)}
                      />
                    </div>
                  )}

                  <div className="field-group">
                    <label htmlFor="np-packsize" className="field-label" style={{ fontSize: '12px' }}>
                      Isi per Kemasan (pcs)
                    </label>
                    <OdometerStepper
                      id="np-packsize"
                      value={newProdPackSize}
                      min={1}
                      allowEmpty={false}
                      ariaLabel="Isi per kemasan (pcs)"
                      decrementAriaLabel="Kurangi isi per kemasan"
                      incrementAriaLabel="Tambah isi per kemasan"
                      onChange={(v) => setNewProdPackSize(Math.max(1, v ?? 1))}
                    />
                  </div>
                </div>
              </div>

              {/* LANGKAH 5: Harga Jual, Modal & Pratinjau Emerald Tint */}
              <div>
                <div className="new-prod-step-label">
                  <span><span className="new-prod-step-badge">5</span>Harga Jual, Modal &amp; Ringkasan</span>
                </div>

                <div className="form-row-pair" style={{ marginBottom: '10px' }}>
                  <div className="field-group">
                    <label htmlFor="np-sell" className="field-label" style={{ fontSize: '12px' }}>
                      Harga Jual (Rp/pcs) *
                    </label>
                    <CurrencyInput
                      id="np-sell"
                      value={newProdSellingPrice.replace(/\D/g, '')}
                      placeholder="Rp 3.500"
                      className="field-input tabular-nums"
                      onValueChange={(raw) => setNewProdSellingPrice(raw)}
                      onFocus={(e) => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                    />
                  </div>

                  <div className="field-group">
                    <label htmlFor="np-cost" className="field-label" style={{ fontSize: '12px' }}>
                      Modal/{packLabel} (Rp)
                    </label>
                    <CurrencyInput
                      id="np-cost"
                      disabled={newProdIsCostUnknown}
                      value={!newProdIsCostUnknown ? newProdCostPerPack.replace(/\D/g, '') : ''}
                      placeholder={newProdIsCostUnknown ? 'Belum diketahui' : 'Rp 96.000'}
                      prefix={newProdIsCostUnknown ? '' : 'Rp '}
                      className="field-input tabular-nums"
                      onValueChange={(raw) => setNewProdCostPerPack(raw)}
                      onFocus={(e) => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                    />
                  </div>
                </div>

                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', minHeight: '44px', fontSize: '12px', color: 'var(--muted)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={newProdIsCostUnknown}
                    onChange={(e) => setNewProdIsCostUnknown(e.target.checked)}
                  />
                  <span>Modal belum diketahui</span>
                </label>

                <div className="new-prod-emerald-preview">
                  <div className="new-prod-emerald-headline">
                    {!editingProductId
                      ? `${newProdPurchasePacks} ${packLabel} × ${packSizeNum} pcs = ${totalUnits} pcs Total Stok Masuk`
                      : `1 ${packLabel} = ${packSizeNum} pcs`}
                  </div>
                  <div className="new-prod-emerald-row">
                    <span style={{ color: 'var(--muted)' }}>Modal per pcs</span>
                    <strong style={{ color: newModalPerPcs === null ? 'var(--muted)' : 'var(--ink)' }}>
                      {newModalPerPcs === null
                        ? 'Modal belum diketahui'
                        : `Rp ${new Intl.NumberFormat('id-ID').format(newModalPerPcs)}/pcs`}
                    </strong>
                  </div>
                  <div className="new-prod-emerald-row">
                    <span style={{ color: 'var(--muted)' }}>Estimasi untung</span>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      {unitProfit !== null ? (
                        <>
                          <strong style={{ color: unitProfit >= 0 ? 'var(--green)' : 'var(--red)' }}>
                            {unitProfit > 0 ? '+' : unitProfit < 0 ? '-' : ''}Rp {new Intl.NumberFormat('id-ID').format(Math.abs(unitProfit))}/pcs
                          </strong>
                          <InfoButton
                            size={12}
                            onClick={() => setDetailModal({
                              title: 'Estimasi Untung per Pcs',
                              formula: 'Harga jual per pcs − Modal beli per pcs',
                              rows: [
                                { label: 'Harga jual satuan', value: `+Rp ${new Intl.NumberFormat('id-ID').format(sellNum)}` },
                                { label: `Modal beli per pcs (${costNum !== null ? `Rp ${new Intl.NumberFormat('id-ID').format(costNum)} / ${packSizeNum}` : 'Belum diketahui'})`, value: `-Rp ${new Intl.NumberFormat('id-ID').format(newModalPerPcs || 0)}`, isNegative: true },
                                { label: 'Untung per pcs', value: `Rp ${new Intl.NumberFormat('id-ID').format(unitProfit)}`, isHighlight: true },
                              ],
                              note: 'Modal per pcs didapat dari harga kemasan dibagi isi per kemasan.',
                            })}
                            label="Rincian untung produk baru"
                          />
                        </>
                      ) : (
                        <span style={{ color: 'var(--muted)' }}>
                          {sellNum > 0 ? 'Modal belum diisi' : 'Masukkan harga jual'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Diskon Opsional */}
              <div style={{ padding: '10px 12px', background: 'var(--paper)', borderRadius: '12px', border: '1px solid var(--border-hairline)' }}>
                <label htmlFor="np-discount-day" style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '6px' }}>
                  Diskon Hari Tertentu (Opsional)
                </label>
                <div className="form-row-pair">
                  <div className="field-group">
                    <select
                      id="np-discount-day"
                      className="field-input"
                      value={newProdDiscountDay ?? ''}
                      onChange={(e) => {
                        const val = e.target.value as '' | 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Minggu';
                        setNewProdDiscountDay(val || null);
                        if (!val) setNewProdDiscountPerUnit('');
                      }}
                    >
                      <option value="">Tidak ada diskon</option>
                      {(['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'] as const).map((day) => (
                        <option key={day} value={day}>Setiap {day}</option>
                      ))}
                    </select>
                  </div>
                  <div className="field-group">
                    <input
                      id="np-discount-amount"
                      type="text"
                      inputMode="numeric"
                      disabled={!newProdDiscountDay}
                      className="field-input"
                      placeholder={newProdDiscountDay ? 'Potongan Rp/pcs' : 'Pilih hari dulu'}
                      value={newProdDiscountPerUnit ? formatRupiahInput(newProdDiscountPerUnit) : ''}
                      onChange={(e) => setNewProdDiscountPerUnit(e.target.value)}
                      aria-label="Potongan diskon per pcs"
                      style={{ opacity: newProdDiscountDay ? 1 : 0.65 }}
                    />
                  </div>
                </div>
                {newProdDiscountDay && parseRupiahInput(newProdDiscountPerUnit) > 0 && sellNum > 0 && (
                  <div style={{ marginTop: '6px', fontSize: '12px', color: 'var(--green)', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                    Harga promo hari {newProdDiscountDay}: Rp {new Intl.NumberFormat('id-ID').format(Math.max(0, sellNum - parseRupiahInput(newProdDiscountPerUnit)))}/pcs
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {editingProductId ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => handleSaveProduct('stay')}
                    disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                    style={{ minHeight: '48px', width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                  >
                    <InteractiveSaveIcon size={17} active={syncStatus.isSyncing} />
                    <span>{syncStatus.isSyncing ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => handleSaveProduct('stay')}
                      disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                      style={{ minHeight: '48px', width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                    >
                      <InteractiveSaveIcon size={17} active={syncStatus.isSyncing} />
                      <span>
                        {syncStatus.isSyncing
                          ? 'Menyimpan...'
                          : totalUnits > 0
                          ? `Simpan Produk (+${totalUnits} pcs)`
                          : 'Simpan Produk Baru'}
                      </span>
                    </button>
                    {totalUnits === 0 && (
                      <button
                        type="button"
                        className="btn btn-paper"
                        onClick={() => handleSaveProduct('catat')}
                        disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                        style={{ minHeight: '44px', fontSize: '12px', fontWeight: 700 }}
                      >
                        Simpan &amp; Langsung Belanja →
                      </button>
                    )}
                  </>
                )}
                <button
                  type="button"
                  className="btn btn-paper"
                  onClick={() => setShowAddProductModal(false)}
                  style={{ minHeight: '44px' }}
                >
                  Batal
                </button>
              </div>
            </div>
          );
        })()}

            {editingProductId && (() => {
              const editingProd = catalogList.find((p) => p.id === editingProductId);
              if (!editingProd) return null;
              const isProdActive = editingProd.active !== false;
              const impact = getProductRemovalImpact(docPayload, editingProd.id);

              return (
                <div className="katalog-danger-zone">
                  <div className="katalog-danger-head">
                    <span className="katalog-danger-title">Status &amp; Penghapusan Produk</span>
                    <span className={`katalog-danger-status ${isProdActive ? 'active' : 'archived'}`}>
                      {isProdActive ? 'Aktif di Katalog' : 'Nonaktif (Arsip)'}
                    </span>
                  </div>
                  <p className="katalog-danger-note">
                    {impact.hasClosedPeriodHistory
                      ? 'Produk ini memiliki transaksi pada periode yang sudah ditutup sehingga riwayatnya dikunci. Gunakan Nonaktifkan Sementara untuk menyembunyikannya dari daftar jualan.'
                      : impact.totalLinkedCount === 0
                      ? 'Produk belum punya transaksi belanja atau cek stok. Aman untuk dinonaktifkan sementara atau dihapus permanen.'
                      : `Terkait ${impact.purchaseCount} belanja, ${impact.movementCount} cek stok, dan ${impact.saleCount} penjualan di periode berjalan. Menghapus produk ikut membersihkan catatan terkait dan menghitung ulang setoran.`}
                  </p>
                  <div className="katalog-danger-actions">
                    <button
                      type="button"
                      className="btn btn-paper"
                      disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                      onClick={() =>
                        isProdActive
                          ? requestArchiveProducts([editingProd.id], editingProd.name)
                          : requestReactivateProducts([editingProd.id], editingProd.name)
                      }
                      style={{ minHeight: '44px', fontSize: '12px', fontWeight: 800 }}
                    >
                      {isProdActive ? 'Nonaktifkan Sementara' : 'Aktifkan Kembali'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-paper katalog-danger-remove-btn"
                      disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing || impact.hasClosedPeriodHistory}
                      onClick={() => requestRemoveProducts([editingProd.id], editingProd.name)}
                      style={{ minHeight: '44px', fontSize: '12px', fontWeight: 850 }}
                    >
                      <Trash2 size={14} />
                      <span>{impact.hasClosedPeriodHistory ? 'Terkunci Periode' : 'Hapus Produk'}</span>
                    </button>
                  </div>
                </div>
              );
            })()}
      </ResponsiveSheet>

      {/* Sheet: Quick Restok langsung dari Cek Stok / Katalog */}
      {(() => {
        const restokProd = catalogList.find((p) => p.id === quickRestokProductId) ?? null;
        const currentAvail = restokProd ? (storeSummary.stockByProduct.get(restokProd.id)?.availableUnits ?? 0) : 0;
        const isKemasan = Boolean(restokProd && quickRestokUnit !== 'pcs' && restokProd.packSize > 1);
        const packLabel = restokProd ? extractPackUnitLabel(restokProd.unit) : 'pcs';
        const piecesToAdd = restokProd ? quickRestokQty * (isKemasan ? restokProd.packSize : 1) : 0;
        const newTotalStock = currentAvail + piecesToAdd;
        const newTotalBreakdown = restokProd ? formatPhysicalBreakdown(newTotalStock, restokProd.packSize, restokProd.unit) : null;
        const parsedCost = quickRestokCostUnknown ? 0 : parseRupiahInput(quickRestokCostStr);
        const newUnitCost = !quickRestokCostUnknown && piecesToAdd > 0 && parsedCost > 0
          ? Math.round(parsedCost / piecesToAdd)
          : null;

        const updateQuickCostDefault = (nextQty: number, nextUnit: 'kemasan' | 'pcs') => {
          if (!restokProd) return;
          const avgCost = getProductAverageUnitCost(restokProd.id, docPayload, catalogList);
          const packCost = restokProd.costPerPack ?? (avgCost !== null ? avgCost * restokProd.packSize : null);
          if (packCost !== null && packCost > 0) {
            const nextCost = nextUnit !== 'pcs' && restokProd.packSize > 1
              ? nextQty * packCost
              : Math.round((nextQty * packCost) / restokProd.packSize);
            setQuickRestokCostStr(String(nextCost));
          }
        };

        return (
          <ResponsiveSheet
            open={Boolean(showQuickRestokModal && restokProd)}
            onOpenChange={(open) => {
              setShowQuickRestokModal(open);
              if (!open) setQuickRestokProductId(null);
            }}
            title={restokProd ? `Catat Restok: ${restokProd.name}` : 'Catat Restok'}
            description={restokProd ? `${formatCatalogUnitDisplay(restokProd.unit, restokProd.packSize)} · Jual Rp ${new Intl.NumberFormat('id-ID').format(restokProd.sellingPricePerUnit)}/pcs` : undefined}
            snapPoints={[0.82, 0.96]}
          >
            {restokProd && (
              <>

              {/* Real Stock Transition Preview */}
              <div className="restok-transition-box">
                <div>
                  <span className="restok-transition-label">Stok Tercatat</span>
                  <strong className="tabular-nums">{currentAvail} pcs</strong>
                </div>
                <div className="restok-transition-delta tabular-nums">
                  +{piecesToAdd} pcs →
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span className="restok-transition-label">Stok Baru</span>
                  <strong className="tabular-nums" style={{ color: 'var(--green)' }}>
                    {newTotalStock} pcs{newTotalBreakdown ? ` (${newTotalBreakdown})` : ''}
                  </strong>
                </div>
              </div>

              {/* Satuan & Jumlah */}
              {restokProd.packSize > 1 && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <span className="field-label" style={{ margin: 0 }}>Satuan Beli</span>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      className={`filter-chip ${quickRestokUnit === 'kemasan' ? 'active' : ''}`}
                      aria-pressed={quickRestokUnit === 'kemasan'}
                      onClick={() => {
                        setQuickRestokUnit('kemasan');
                        updateQuickCostDefault(quickRestokQty, 'kemasan');
                      }}
                      style={{ minHeight: '44px', padding: '4px 12px', fontSize: '12px' }}
                    >
                      {packLabel} ({restokProd.packSize} pcs)
                    </button>
                    <button
                      type="button"
                      className={`filter-chip ${quickRestokUnit === 'pcs' ? 'active' : ''}`}
                      aria-pressed={quickRestokUnit === 'pcs'}
                      onClick={() => {
                        setQuickRestokUnit('pcs');
                        updateQuickCostDefault(quickRestokQty, 'pcs');
                      }}
                      style={{ minHeight: '44px', padding: '4px 12px', fontSize: '12px' }}
                    >
                      Pcs
                    </button>
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '12px' }}>
                <label htmlFor="qr-qty" className="field-label" style={{ margin: 0 }}>
                  Jumlah Restok ({isKemasan ? packLabel : 'pcs'})
                </label>
                <OdometerStepper
                  id="qr-qty"
                  value={quickRestokQty}
                  min={1}
                  allowEmpty={false}
                  ariaLabel={`Jumlah Restok (${isKemasan ? packLabel : 'pcs'})`}
                  decrementAriaLabel="Kurangi jumlah restok"
                  incrementAriaLabel="Tambah jumlah restok"
                  onChange={(v) => {
                    const next = Math.max(1, v ?? 1);
                    setQuickRestokQty(next);
                    updateQuickCostDefault(next, quickRestokUnit);
                  }}
                />
              </div>

              {/* Total Nota & Modal Unknown Toggle */}
              <div style={{ marginBottom: '12px', padding: '10px 12px', background: 'var(--paper)', borderRadius: '10px', border: '1.5px solid var(--border-hairline)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                  <label htmlFor="qr-cost" style={{ fontSize: '12px', fontWeight: 850, color: 'var(--ink)' }}>
                    Total Nota Beli (Rp)
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', fontWeight: 600, color: 'var(--muted)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={quickRestokCostUnknown}
                      onChange={(e) => setQuickRestokCostUnknown(e.target.checked)}
                    />
                    <span>Modal belum diketahui</span>
                  </label>
                </div>
                {!quickRestokCostUnknown ? (
                  <>
                    <CurrencyInput
                      id="qr-cost"
                      value={quickRestokCostStr.replace(/\D/g, '')}
                      placeholder="Contoh: Rp 96.000"
                      className="field-input tabular-nums"
                      onValueChange={(raw) => setQuickRestokCostStr(raw)}
                      onFocus={(e) => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                    />
                    {newUnitCost !== null && (
                      <div style={{ marginTop: '6px', fontSize: '12px', color: 'var(--muted)', fontWeight: 600 }}>
                        Modal beli batch ini: <strong style={{ color: 'var(--ink)' }}>Rp {new Intl.NumberFormat('id-ID').format(newUnitCost)}/pcs</strong>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="tag-chip-contoh" style={{ padding: '8px 10px', borderRadius: '8px', fontSize: '12px', lineHeight: 1.4 }}>
                    Stok tetap bertambah +{piecesToAdd} pcs, modalnya tetap dicatat belum diketahui tanpa memotong kas.
                  </div>
                )}
              </div>

              {/* Sumber Uang */}
              {!quickRestokCostUnknown && (
                <div style={{ marginBottom: '14px' }}>
                  <div className="field-label" style={{ marginBottom: '6px' }}>Uang Belanja Dari</div>
                  <div className="biaya-source-grid" style={{ marginBottom: 0 }}>
                    <button
                      type="button"
                      className={`biaya-source-btn ${quickRestokSourceMoney === 'SETORAN' ? 'active' : ''}`}
                      aria-pressed={quickRestokSourceMoney === 'SETORAN'}
                      onClick={() => setQuickRestokSourceMoney('SETORAN')}
                    >
                      <span className="biaya-source-title">Uang Laci / Setoran</span>
                      <span className="biaya-source-sub">Putar dari kas toko</span>
                    </button>
                    <button
                      type="button"
                      className={`biaya-source-btn ${quickRestokSourceMoney === 'PRIBADI' ? 'active' : ''}`}
                      aria-pressed={quickRestokSourceMoney === 'PRIBADI'}
                      onClick={() => setQuickRestokSourceMoney('PRIBADI')}
                    >
                      <span className="biaya-source-title">Uang Pribadi</span>
                      <span className="biaya-source-sub">Talangan / modal pribadi</span>
                    </button>
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleSaveQuickRestok}
                  disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                  style={{ minHeight: '46px', width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                >
                  <InteractiveSaveIcon size={17} active={syncStatus.isSyncing} />
                  <span>{syncStatus.isSyncing ? 'Menyimpan...' : `Simpan Restok (+${piecesToAdd} pcs) →`}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-paper"
                  onClick={() => {
                    setShowQuickRestokModal(false);
                    openCatatForProduct(restokProd);
                  }}
                  style={{ minHeight: '44px', fontSize: '12px', fontWeight: 750 }}
                >
                  Atau gabung di keranjang Catat Belanja
                </button>
              </div>
              </>
            )}
          </ResponsiveSheet>
        );
      })()}

      {/* Sheet: Rincian Hitungan Kas Toko & Setoran */}
      <ResponsiveSheet
        open={showCalculationWhyModal}
        onOpenChange={setShowCalculationWhyModal}
        title="Rincian Hitungan Kas Toko"
        description="Perhitungan transparan kas yang seharusnya ada di laci kasir dan siap disetorkan karyawan."
        snapPoints={[0.65, 0.92]}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
          <div className="summary-box-row">
            <span>1. Penjualan dari selisih cek stok:</span>
            <strong className="tabular-nums" style={{ color: 'var(--green)' }}>
              +Rp {new Intl.NumberFormat('id-ID').format(storeSummary.grossSales.min)}
            </strong>
          </div>
          <div className="summary-box-row">
            <span>2. Biaya operasional toko (uang laci):</span>
            <strong className="tabular-nums" style={{ color: 'var(--red)' }}>
              -Rp {new Intl.NumberFormat('id-ID').format(storeSummary.expensesLaci)}
            </strong>
          </div>
          <div className="summary-box-row">
            <span>3. Belanja barang (diputar dari setoran):</span>
            <span style={{ fontSize: '12px', color: 'var(--muted)' }}>
              Tidak memotong setoran karyawan
            </span>
          </div>
          <div className="summary-box-row" style={{ paddingTop: '8px', borderTop: '1px solid var(--border-hairline)' }}>
            <span style={{ fontWeight: 900 }}>Uang Kas Siap Setor Saat Ini:</span>
            <strong className="tabular-nums" style={{ fontSize: '15px', color: 'var(--blue)' }}>
              = Rp {new Intl.NumberFormat('id-ID').format(storeSummary.expectedDeposit)}
            </strong>
          </div>
        </div>

        <div style={{ padding: '10px 12px', background: 'var(--paper)', borderRadius: '10px', border: '1px solid var(--border-hairline)', fontSize: '12px', color: 'var(--ink)', marginBottom: '16px' }}>
          <strong>Prinsip:</strong>
          <p style={{ marginTop: '2px', color: 'var(--muted)' }}>
            Jika karyawan menyerahkan nominal yang berbeda dengan angka di atas, selisihnya akan dicatat secara jujur sebagai Kurang atau Lebih tanpa mengubah catatan penjualan riil.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowCalculationWhyModal(false)}
          style={{ minHeight: '44px', width: '100%' }}
        >
          Tutup Rincian
        </button>
      </ResponsiveSheet>

      {/* Sheet: Hasil transaksi disimpan */}
      <ResponsiveSheet
        open={Boolean(saveResultModal?.isOpen)}
        onOpenChange={(open) => {
          if (!open) setSaveResultModal(null);
        }}
        title={saveResultModal?.title || 'Hasil Disimpan'}
        description={saveResultModal?.notes}
        snapPoints={[0.60, 0.90]}
      >
        {saveResultModal && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
              {saveResultModal.itemsChecked !== undefined && (
                <div className="summary-box-row">
                  <span>Barang diperiksa:</span>
                  <strong className="tabular-nums">{saveResultModal.itemsChecked} item</strong>
                </div>
              )}
              {saveResultModal.unitsSold !== undefined && (
                <div className="summary-box-row">
                  <span>Total terjual:</span>
                  <strong className="tabular-nums" style={{ color: 'var(--green)' }}>{saveResultModal.unitsSold} pcs</strong>
                </div>
              )}
              {saveResultModal.salesRevenue !== undefined && (
                <div className="summary-box-row">
                  <span>Nilai penjualan terhitung:</span>
                  <strong className="tabular-nums">Rp {new Intl.NumberFormat('id-ID').format(saveResultModal.salesRevenue)}</strong>
                </div>
              )}
              {saveResultModal.cogsKnown !== undefined && saveResultModal.cogsKnown > 0 && (
                <div className="summary-box-row">
                  <span>Modal barang terjual:</span>
                  <strong className="tabular-nums" style={{ color: 'var(--muted)' }}>Rp {new Intl.NumberFormat('id-ID').format(saveResultModal.cogsKnown)}</strong>
                </div>
              )}
              {saveResultModal.grossProfit !== undefined && saveResultModal.grossProfit !== null && saveResultModal.grossProfit > 0 && (
                <div className="summary-box-row" style={{ paddingTop: '6px', borderTop: '1px dashed var(--line)' }}>
                  <span style={{ fontWeight: 800 }}>Estimasi laba kotor:</span>
                  <strong className="tabular-nums" style={{ color: 'var(--green)', fontSize: '14px' }}>
                    +Rp {new Intl.NumberFormat('id-ID').format(saveResultModal.grossProfit)}
                  </strong>
                </div>
              )}
              {saveResultModal.certainty && (
                <div className="summary-box-row">
                  <span>Tingkat kepastian:</span>
                  <span
                    className={saveResultModal.certainty === 'PASTI' ? 'tag-chip-stok' : 'tag-chip-contoh'}
                    style={{
                      fontSize: '12px',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '8px',
                    }}
                  >
                    {saveResultModal.certainty === 'PASTI' ? '✓ Pasti' : 'Perlu Diperiksa'}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setSaveResultModal(null)}
              style={{ minHeight: '44px', width: '100%' }}
            >
              Selesai
            </button>
          </>
        )}
      </ResponsiveSheet>

      {/* Sheet: Rincian Angka Keuangan */}
      <ResponsiveSheet
        open={Boolean(detailModal)}
        onOpenChange={(open) => {
          if (!open) setDetailModal(null);
        }}
        title={detailModal?.title || 'Rincian Angka'}
        snapPoints={[0.68, 0.94]}
      >
        {detailModal && (
          <>

            <div style={{ padding: '10px 12px', background: 'var(--surface-subtle)', borderRadius: '10px', border: '1px solid var(--border-hairline)', marginBottom: '12px', fontSize: '12px', color: 'var(--muted)' }}>
              <strong style={{ color: 'var(--ink)' }}>Rumus: </strong>
              <span>{detailModal.formula}</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '14px' }}>
              {detailModal.rows.map((row, idx) => (
                <div
                  key={idx}
                  className="summary-box-row"
                  style={{
                    paddingTop: row.isHighlight ? '8px' : '4px',
                    borderTop: row.isHighlight ? '1px solid var(--border-hairline)' : 'none',
                    fontWeight: row.isHighlight ? 700 : 500,
                  }}
                >
                  <span>{row.label}</span>
                  <strong style={{ color: row.isNegative ? 'var(--red)' : row.isHighlight ? 'var(--ink)' : undefined }}>
                    {row.value}
                  </strong>
                </div>
              ))}
            </div>

            {detailModal.note && (
              <p style={{ fontSize: '12px', color: 'var(--muted)', margin: '0 0 12px 0', lineHeight: 1.45 }}>
                {detailModal.note}
              </p>
            )}

            {detailModal.showItemsLink && detailModal.itemsBreakdown && detailModal.itemsBreakdown.length > 0 && (
              <button
                type="button"
                className="btn btn-paper"
                style={{ width: '100%', minHeight: '44px', fontSize: '12px', marginBottom: '10px' }}
                onClick={() => {
                  setShowItemsBreakdownModal(detailModal.itemsBreakdown || []);
                }}
              >
                Lihat rincian barang ({detailModal.itemsBreakdown.length} item) →
              </button>
            )}

            {detailModal.correctionTarget && (
              <button
                type="button"
                className="btn btn-paper"
                onClick={() => openDirectCorrection(detailModal.correctionTarget!)}
                disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                style={{ width: '100%', minHeight: '44px', marginBottom: '8px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              >
                <Pencil size={15} />
                <span>Koreksi Nilai Catatan</span>
              </button>
            )}

            {detailModal.cancelEntryAction && (
              <button
                type="button"
                className="btn btn-paper katalog-danger-remove-btn"
                onClick={() => detailModal.cancelEntryAction?.onTrigger()}
                disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                style={{ width: '100%', minHeight: '44px', marginBottom: '8px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontWeight: 700 }}
              >
                <Trash2 size={15} />
                <span>{detailModal.cancelEntryAction.label}</span>
              </button>
            )}

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setDetailModal(null)}
              style={{ minHeight: '44px', width: '100%' }}
            >
              Tutup
            </button>
          </>
        )}
      </ResponsiveSheet>

      {/* Sheet: Rincian Penjualan per Barang */}
      <ResponsiveSheet
        open={Boolean(showItemsBreakdownModal)}
        onOpenChange={(open) => {
          if (!open) setShowItemsBreakdownModal(null);
        }}
        title="Rincian Penjualan Barang"
        zIndex={12040}
        snapPoints={[0.70, 0.94]}
      >
        {showItemsBreakdownModal && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
              {showItemsBreakdownModal.map((item, idx) => (
                <div key={idx} className="summary-box-row" style={{ alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '12px' }}>{item.name}</div>
                    <div style={{ fontSize: '12px', color: 'var(--muted)' }}>{item.calculation}</div>
                  </div>
                  <strong style={{ fontSize: '12px', fontVariantNumeric: 'tabular-nums' }}>{item.total}</strong>
                </div>
              ))}
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowItemsBreakdownModal(null)}
              style={{ minHeight: '44px', width: '100%' }}
            >
              Kembali
            </button>
          </>
        )}
      </ResponsiveSheet>

      {/* Sheet: Cek & Ubah Harga Jual saat Modal Naik */}
      {(() => {
        const oldModalPerPcs = getProductAverageUnitCost(selectedProduct.id, docPayload, catalogList);
        const isKemasan = purchaseUnit !== 'pcs';
        const piecesToAdd = isKemasan ? purchaseQty * selectedProduct.packSize : purchaseQty;
        const defaultCostPerPack = selectedProduct.costPerPack ?? (oldModalPerPcs ? oldModalPerPcs * selectedProduct.packSize : 0);
        const defaultTotal = defaultCostPerPack > 0
          ? (isKemasan ? purchaseQty * defaultCostPerPack : Math.round((purchaseQty * defaultCostPerPack) / selectedProduct.packSize))
          : 0;
        const totalCost = customPurchaseCost !== '' ? parseRupiahInput(customPurchaseCost) : defaultTotal;
        const newModalPerPcs = piecesToAdd > 0 ? Math.round(totalCost / piecesToAdd) : 0;
        const newSellPrice = Math.max(0, parseRupiahInput(newSellingPriceInput));
        const currentMargin = selectedProduct.sellingPricePerUnit - newModalPerPcs;
        const newMargin = newSellPrice - newModalPerPcs;

        return (
          <ResponsiveSheet
            open={showPriceCheckModal}
            onOpenChange={setShowPriceCheckModal}
            title={`Cek Harga Jual: ${selectedProduct.name}`}
            zIndex={12040}
            snapPoints={[0.72, 0.94]}
          >

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '14px', background: 'var(--surface-subtle)', border: '1px solid var(--line)', padding: '10px 12px', borderRadius: '8px' }}>
                <div className="summary-box-row">
                  <span>Modal lama:</span>
                  <strong style={{ color: 'var(--muted)' }}>
                    Rp {new Intl.NumberFormat('id-ID').format(oldModalPerPcs ?? 0)} / pcs
                  </strong>
                </div>
                <div className="summary-box-row">
                  <span>Modal baru belanja:</span>
                  <strong style={{ color: 'var(--amber)' }}>
                    Rp {new Intl.NumberFormat('id-ID').format(newModalPerPcs)} / pcs
                  </strong>
                </div>
                <div className="summary-box-row">
                  <span>Harga jual saat ini:</span>
                  <strong>Rp {new Intl.NumberFormat('id-ID').format(selectedProduct.sellingPricePerUnit)} / pcs</strong>
                </div>
                <div className="summary-box-row" style={{ paddingTop: '6px', borderTop: '1px dashed var(--line)' }}>
                  <span>Selisih jual dan modal saat ini:</span>
                  <strong style={{ color: currentMargin >= 0 ? 'var(--green)' : 'var(--red)' }}>
                    Rp {new Intl.NumberFormat('id-ID').format(currentMargin)} / pcs
                  </strong>
                </div>
              </div>

              <div className="field-group" style={{ marginBottom: '14px' }}>
                <label className="field-label" htmlFor="new-sell-price">
                  Perbarui Harga Jual (Rp / pcs)
                </label>
                <input
                  id="new-sell-price"
                  type="text"
                  inputMode="numeric"
                  className="field-input"
                  placeholder={`Contoh: ${selectedProduct.sellingPricePerUnit}`}
                  value={newSellingPriceInput ? formatRupiahInput(newSellingPriceInput) : ''}
                  onChange={(e) => setNewSellingPriceInput(e.target.value)}
                  onFocus={(e) => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                />
                {newSellPrice > 0 && (
                  <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '4px' }}>
                    Selisih baru: <strong style={{ color: newMargin >= 0 ? 'var(--green)' : 'var(--red)' }}>Rp {new Intl.NumberFormat('id-ID').format(newMargin)} / pcs</strong>
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => handleUpdateSellingPrice(newSellPrice)}
                  disabled={newSellPrice <= 0 || !serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                  style={{ minHeight: '44px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                >
                  <InteractiveSaveIcon size={16} active={syncStatus.isSyncing} />
                  <span>{syncStatus.isSyncing ? 'Menyimpan...' : 'Simpan Harga'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-paper"
                  onClick={() => setShowPriceCheckModal(false)}
                  style={{ minHeight: '44px' }}
                >
                  Tutup
                </button>
              </div>
          </ResponsiveSheet>
        );
      })()}

      {/* Sheet: Catat Ambil Uang Pribadi */}
      <ResponsiveSheet
        open={showWithdrawModal}
        onOpenChange={setShowWithdrawModal}
        title="Ambil Uang Toko (Pribadi)"
        snapPoints={[0.84, 0.96]}
      >

            <div className="prive-intro-banner">
              <div className="prive-intro-title">
                <Wallet size={15} color="var(--amber)" />
                <span>Pengambilan Pribadi (Prive)</span>
              </div>
              <p className="prive-intro-desc">
                Dicatat terpisah dari modal dan operasional toko agar laba harian tetap akurat.
              </p>
            </div>

            {/* Quick Amount Chips */}
            <div style={{ marginBottom: '6px', fontSize: '12px', fontWeight: 700, color: 'var(--muted)' }}>
              Pilih / Tambah Nominal Cepat
            </div>
            <div className="quick-amount-grid">
              {[50000, 100000, 200000, 500000].map(amt => (
                <button
                  key={amt}
                  type="button"
                  className="quick-amount-chip"
                  onClick={() => {
                    const curr = parseRupiahInput(withdrawAmountStr) || 0;
                    const nextVal = curr + amt;
                    setWithdrawAmountStr(formatRupiahInput(String(nextVal)));
                  }}
                >
                  +{amt >= 1000000 ? `${amt / 1000000}jt` : `${amt / 1000}rb`}
                </button>
              ))}
            </div>

            <div className="field-group" style={{ marginBottom: '14px' }}>
              <label className="field-label" htmlFor="with-amount" style={{ fontSize: '12px', fontWeight: 700 }}>
                Nominal Ambil Uang (Rp)
              </label>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <CurrencyInput
                  id="with-amount"
                  value={withdrawAmountStr.replace(/\D/g, '')}
                  placeholder="Rp 0"
                  className="field-input tabular-nums"
                  onValueChange={(raw) => setWithdrawAmountStr(raw ? formatRupiahInput(raw) : '')}
                  onFocus={(e) => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                />
                {withdrawAmountStr && (
                  <button
                    type="button"
                    aria-label="Hapus nominal"
                    onClick={() => setWithdrawAmountStr('')}
                    style={{ position: 'absolute', right: '4px', width: '40px', height: '40px', borderRadius: '10px', background: 'transparent', border: 'none', cursor: 'pointer', display: 'grid', placeItems: 'center', fontSize: '13px', fontWeight: 700, color: 'var(--muted)' }}
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* Quick Reason Chips */}
            <div style={{ marginBottom: '6px', fontSize: '12px', fontWeight: 700, color: 'var(--muted)' }}>
              Keperluan Cepat
            </div>
            <div className="quick-chips-row" style={{ marginBottom: '10px' }}>
              {['Rumah Tangga', 'Gaji Pemilik', 'Keperluan Darurat', 'Belanja Pribadi'].map(reason => (
                <button
                  key={reason}
                  type="button"
                  className={`quick-chip-btn ${withdrawNote === reason ? 'active' : ''}`}
                  aria-pressed={withdrawNote === reason}
                  onClick={() => setWithdrawNote(reason)}
                >
                  {reason}
                </button>
              ))}
            </div>

            <div className="field-group" style={{ marginBottom: '18px' }}>
              <label className="field-label" htmlFor="with-note" style={{ fontSize: '12px', fontWeight: 700 }}>
                Catatan / Keterangan Tambahan
              </label>
              <input
                id="with-note"
                type="text"
                className="field-input"
                placeholder="Contoh: Belanja dapur bulanan"
                value={withdrawNote}
                onChange={(e) => setWithdrawNote(e.target.value)}
                onFocus={(e) => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                style={{ height: '42px', borderRadius: '12px', fontSize: '12.5px' }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleSaveWithdrawal}
                disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                style={{ minHeight: '48px', width: '100%', fontSize: '13.5px', fontWeight: 900, borderRadius: '14px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                <InteractiveSaveIcon size={17} active={syncStatus.isSyncing} />
                <span>{syncStatus.isSyncing ? 'Menyimpan...' : 'Simpan Pengambilan Uang'}</span>
              </button>
              <button
                type="button"
                className="btn btn-paper"
                onClick={() => setShowWithdrawModal(false)}
                style={{ minHeight: '42px', fontSize: '12px', borderRadius: '12px' }}
              >
                Batal
              </button>
            </div>
      </ResponsiveSheet>

      {/* Sheet: Koreksi Nilai Catatan Langsung dari Riwayat */}
      {(() => {
        const record = directCorrectionTarget
          ? findTargetRecord(docPayload, directCorrectionTarget.type, directCorrectionTarget.targetId)
          : undefined;
        const fieldName = directCorrectionTarget ? getCorrectionFieldName(directCorrectionTarget.type) : 'amount';
        const currentValue = record?.[fieldName];
        const sourceEvent = directCorrectionTarget
          ? findActiveCorrectionSourceEvent(ledgerEvents, directCorrectionTarget.type, directCorrectionTarget.targetId)
          : undefined;
        const occurredAtIso = typeof record?.occurredAt === 'string' ? record.occurredAt : '';
        const closedPeriod = occurredAtIso ? findClosedPeriodForDate(docPayload.closedPeriods, occurredAtIso) : null;

        return (
          <ResponsiveSheet
            open={Boolean(directCorrectionTarget)}
            onOpenChange={(open) => {
              if (!open) setDirectCorrectionTarget(null);
            }}
            title={directCorrectionTarget ? `Koreksi ${getCorrectionTypeLabel(directCorrectionTarget.type)}` : 'Koreksi Catatan'}
            zIndex={12040}
            snapPoints={[0.84, 0.96]}
          >
            {directCorrectionTarget && (
              <>

              <div style={{ padding: '10px 12px', background: 'var(--surface-subtle)', border: '1px solid var(--line)', borderRadius: '10px', marginBottom: '12px', display: 'grid', gap: '6px', fontSize: '12px' }}>
                <div className="summary-box-row">
                  <span>Catatan:</span>
                  <strong>{directCorrectionTarget.title}</strong>
                </div>
                <div className="summary-box-row">
                  <span>Nilai saat ini:</span>
                  <strong className="tabular-nums">
                    {formatCorrectionFieldValue(directCorrectionTarget.type, currentValue)}
                  </strong>
                </div>
                <div className="summary-box-row">
                  <span>Periode:</span>
                  <strong>
                    {closedPeriod
                      ? `${new Date(closedPeriod.periodStart).toLocaleDateString('id-ID')} - ${new Date(closedPeriod.periodEnd).toLocaleDateString('id-ID')} (Tertutup)`
                      : 'Periode Berjalan'}
                  </strong>
                </div>
                <div className="summary-box-row">
                  <span>Tautan asal:</span>
                  <strong>{sourceEvent ? `Catatan sumber #${sourceEvent.seq}` : 'Referensi sumber belum tersedia'}</strong>
                </div>
              </div>

              <form onSubmit={handleSaveDirectCorrection} style={{ display: 'grid', gap: '12px' }}>
                <div className="field-group">
                  <label className="field-label" htmlFor="dc-val">
                    {getCorrectionValueLabel(directCorrectionTarget.type)}
                  </label>
                  <input
                    id="dc-val"
                    type="number"
                    min={directCorrectionTarget.type === 'STOCK_COUNT' || directCorrectionTarget.type === 'DEPOSIT' ? '0' : '1'}
                    step="1"
                    inputMode="numeric"
                    className="field-input"
                    value={directCorrectionValue}
                    onChange={(e) => {
                      setDirectCorrectionValue(e.target.value);
                      setDirectCorrectionError(null);
                    }}
                    onFocus={(e) => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                    required
                  />
                </div>

                <div>
                  <span className="field-label" style={{ display: 'block', marginBottom: '6px' }}>Alasan Cepat</span>
                  <div className="quick-chips-row">
                    {['Salah ketik angka', 'Sesuaikan nota fisik', 'Ubah jumlah barang'].map((quickReason) => (
                      <button
                        key={quickReason}
                        type="button"
                        className={`quick-chip-btn ${directCorrectionReason === quickReason ? 'active' : ''}`}
                        aria-pressed={directCorrectionReason === quickReason}
                        onClick={() => {
                          setDirectCorrectionReason(quickReason);
                          setDirectCorrectionError(null);
                        }}
                      >
                        {quickReason}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field-group">
                  <label className="field-label" htmlFor="dc-reason">Alasan perubahan</label>
                  <textarea
                    id="dc-reason"
                    rows={2}
                    className="field-input"
                    placeholder="Tulis alasan singkat perubahan..."
                    value={directCorrectionReason}
                    onChange={(e) => {
                      setDirectCorrectionReason(e.target.value);
                      setDirectCorrectionError(null);
                    }}
                    onFocus={(e) => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                    required
                    style={{ height: 'auto', paddingTop: '8px', paddingBottom: '8px' }}
                  />
                </div>

                {(directCorrectionError || !sourceEvent) && (
                  <div style={{ padding: '8px 10px', borderRadius: '8px', background: 'var(--red-pale)', color: 'var(--red)', border: '1px solid var(--red)', fontSize: '12px', fontWeight: 700 }}>
                    {directCorrectionError || 'Referensi catatan sumber belum ditemukan. Muat ulang data toko terlebih dahulu.'}
                  </div>
                )}

                <div style={{ display: 'grid', gap: '8px' }}>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing || !sourceEvent}
                    style={{ minHeight: '44px', width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                  >
                    <InteractiveSaveIcon size={16} active={syncStatus.isSyncing} />
                    <span>{syncStatus.isSyncing ? 'Menyimpan...' : 'Simpan Koreksi'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-paper"
                    onClick={() => setDirectCorrectionTarget(null)}
                    style={{ minHeight: '42px', width: '100%' }}
                  >
                    Batal
                  </button>
                </div>
              </form>
              </>
            )}
          </ResponsiveSheet>
        );
      })()}

      {/* Sheet: Catat Barang Rusak */}
      <ResponsiveSheet
        open={showDamageModal}
        onOpenChange={setShowDamageModal}
        title="Catat Barang Rusak"
        description="Pengurangan stok karena rusak"
        snapPoints={[0.86, 0.96]}
      >

            <p style={{ fontSize: '12px', color: 'var(--muted)', margin: '0 0 14px 0', lineHeight: 1.45 }}>
              Mengurangi catatan stok barang yang rusak tanpa dihitung sebagai penjualan.
            </p>

            {/* Product Selector */}
            {(() => {
              const selProd = catalogList.find(p => p.id === damageProductId) || catalogList[0];
              const avail = selProd ? (storeSummary.stockByProduct.get(selProd.id)?.availableUnits ?? 0) : 0;
              const effectiveQty = avail > 0 ? Math.min(Math.max(1, damageQty), avail) : 0;
              const unitCost = selProd
                ? (storeSummary.stockByProduct.get(selProd.id)?.latestUnitCost
                  ?? (selProd.costPerPack !== null && selProd.packSize > 0
                    ? Math.floor(selProd.costPerPack / selProd.packSize)
                    : null))
                : null;
              const estLoss = avail > 0 && unitCost !== null ? effectiveQty * unitCost : null;
              const nextAvail = Math.max(0, avail - effectiveQty);
              const hasAnyAvailableStock = catalogList.some(
                p => (storeSummary.stockByProduct.get(p.id)?.availableUnits ?? 0) > 0
              );

              return (
                <>
                  <div className="field-group" style={{ marginBottom: '12px' }}>
                    <label className="field-label" htmlFor="dmg-prod" style={{ fontSize: '12px', fontWeight: 700 }}>
                      Pilih Barang yang Rusak
                    </label>
                    <SearchableCombobox
                      id="dmg-prod"
                      value={selProd?.id || ''}
                      onChange={(val) => {
                        setDamageProductId(val);
                        setDamageQty(1);
                      }}
                      options={catalogList.map((p) => {
                        const prodAvail = storeSummary.stockByProduct.get(p.id)?.availableUnits ?? 0;
                        return {
                          value: p.id,
                          label: p.name,
                          meta: `${p.category || 'Toko'} · ${prodAvail <= 0 ? 'Habis (0 pcs)' : `${prodAvail} pcs`}`,
                        };
                      })}
                      placeholder="Pilih produk"
                      sheetTitle="Pilih Barang Rusak"
                      sheetDescription="Pilih barang yang mengalami kerusakan fisik."
                      searchPlaceholder="Cari nama barang..."
                      ariaLabel="Pilih Barang yang Rusak"
                    />
                  </div>

                  {avail <= 0 && (
                    <div
                      role="alert"
                      style={{
                        marginBottom: '12px',
                        padding: '10px 12px',
                        borderRadius: '12px',
                        border: '1px solid rgba(180, 83, 9, 0.35)',
                        background: 'var(--amber-pale)',
                        fontSize: '12px',
                        fontWeight: 600,
                        color: 'var(--ink)',
                      }}
                    >
                      {hasAnyAvailableStock
                        ? 'Stok barang ini 0 pcs. Pilih barang lain yang masih memiliki stok.'
                        : 'Belum ada stok tersedia di toko. Catat belanja atau stok awal terlebih dahulu.'}
                    </div>
                  )}

                  {/* Live Specimen Preview & Stock Transition Meter */}
                  <div className="damage-specimen-box" style={{ marginBottom: '14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                        <div className="product-medallion" style={{ width: '40px', height: '40px', borderRadius: '11px' }}>
                          <ProductSemanticIcon name={selProd?.name || ''} category={selProd?.category} size={20} />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '14px', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--ink)' }}>
                            {selProd?.name}
                          </div>
                          <div style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 500 }}>
                            {selProd?.category || 'Toko'} {unitCost !== null && `· Modal Rp ${new Intl.NumberFormat('id-ID').format(unitCost)}/pcs`}
                          </div>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <div style={{ fontSize: '12px', fontWeight: 600, color: estLoss !== null ? 'var(--red)' : 'var(--muted)' }}>
                          Estimasi Rugi
                        </div>
                        <div style={{ fontSize: '14px', fontWeight: 700, color: estLoss !== null ? 'var(--red)' : 'var(--muted)', fontVariantNumeric: 'tabular-nums' }}>
                          {estLoss !== null ? `-Rp ${new Intl.NumberFormat('id-ID').format(estLoss)}` : 'Modal belum diketahui'}
                        </div>
                      </div>
                    </div>

                    {/* Stock Transition Flow */}
                    <div className="damage-transition-bar">
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <span style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 600 }}>Tercatat</span>
                        <strong style={{ fontSize: '13px', color: 'var(--ink)' }}>{avail} pcs</strong>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', color: avail > 0 ? 'var(--red)' : 'var(--muted)', fontWeight: 700, fontSize: '12px' }}>
                        <span>-{effectiveQty} rusak</span>
                        <ArrowRight size={12} style={{ marginLeft: '4px' }} />
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', textAlign: 'right' }}>
                        <span style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 600 }}>Sisa Baru</span>
                        <strong style={{ fontSize: '13px', color: nextAvail === 0 ? 'var(--red)' : 'var(--ink)' }}>
                          {nextAvail} pcs
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* Quantity Input with Tactile Steppers & Quick Chips */}
                  <div className="field-group" style={{ marginBottom: '14px' }}>
                    <label className="field-label" htmlFor="dmg-qty" style={{ fontSize: '12px', fontWeight: 700 }}>
                      Jumlah Barang Rusak (pcs)
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div className="stepper-capsule stepper-control" style={{ width: '136px', flexShrink: 0, height: '44px', opacity: avail <= 0 ? 0.5 : 1 }}>
                        <button
                          type="button"
                          className="stepper-capsule-btn minus stepper-btn"
                          disabled={avail <= 0 || effectiveQty <= 1}
                          onClick={() => setDamageQty(Math.max(1, effectiveQty - 1))}
                          aria-label="Kurangi jumlah rusak"
                          style={{ height: '44px', width: '40px' }}
                        >
                          −
                        </button>
                        <input
                          id="dmg-qty"
                          type="number"
                          min="1"
                          max={Math.max(1, avail)}
                          disabled={avail <= 0}
                          className="stepper-capsule-input stepper-input"
                          value={avail <= 0 ? 0 : effectiveQty}
                          onChange={(e) => {
                            const parsed = parseInt(e.target.value, 10) || 1;
                            setDamageQty(Math.min(Math.max(1, parsed), Math.max(1, avail)));
                          }}
                          onFocus={(e) => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                          style={{ height: '44px' }}
                        />
                        <button
                          type="button"
                          className="stepper-capsule-btn plus stepper-btn"
                          disabled={avail <= 0 || effectiveQty >= avail}
                          onClick={() => setDamageQty(Math.min(avail, effectiveQty + 1))}
                          aria-label="Tambah jumlah rusak"
                          style={{ height: '44px', width: '40px' }}
                        >
                          +
                        </button>
                      </div>

                      <div style={{ display: 'flex', gap: '6px', flex: 1 }}>
                        {[1, 5, 10].map(addVal => (
                          <button
                            key={addVal}
                            type="button"
                            disabled={avail <= 0 || effectiveQty >= avail}
                            onClick={() => setDamageQty(Math.min(avail, effectiveQty + addVal))}
                            style={{
                              height: '44px',
                              flex: 1,
                              borderRadius: '12px',
                              border: '1px solid var(--border-hairline)',
                              background: 'var(--surface-subtle)',
                              fontSize: '12px',
                              fontWeight: 700,
                              cursor: avail <= 0 || effectiveQty >= avail ? 'not-allowed' : 'pointer',
                              opacity: avail <= 0 || effectiveQty >= avail ? 0.5 : 1,
                              whiteSpace: 'nowrap',
                              color: 'var(--ink)'
                            }}
                          >
                            +{addVal}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Visual Reasons Selector (3 Segmented Pro Merchant Cards) */}
                  <div style={{ marginBottom: '16px' }}>
                    <label className="field-label" style={{ display: 'block', marginBottom: '8px', fontSize: '12px', fontWeight: 700 }}>
                      Kategori Alasan Kerusakan
                    </label>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      {([
                        {
                          key: 'rusak',
                          label: 'Pecah / Rusak',
                          caption: 'Jebol fisik',
                          icon: <PackageX size={18} />,
                        },
                        {
                          key: 'cacat',
                          label: 'Cacat Pabrik',
                          caption: 'Bocor / expired',
                          icon: <AlertCircle size={18} />,
                        },
                        {
                          key: 'dimakan tikus',
                          label: 'Dimakan Hama',
                          caption: 'Gigitan tikus',
                          icon: <Bug size={18} />,
                        },
                      ] as const).map((r) => {
                        const isSel = damageReason === r.key;
                        return (
                          <button
                            key={r.key}
                            type="button"
                            className={`damage-reason-button ${isSel ? 'active' : ''}`}
                            onClick={() => setDamageReason(r.key)}
                          >
                            <div style={{ color: isSel ? 'var(--red)' : 'var(--ink)' }}>{r.icon}</div>
                            <div style={{ fontSize: '12px', fontWeight: 700, lineHeight: 1.2, color: isSel ? 'var(--red)' : 'var(--ink)' }}>
                              {r.label}
                            </div>
                            <div style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 500 }}>
                              {r.caption}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Perforated Tear Line */}
                  <div className="damage-perforated-tear" />

                  <p style={{ fontSize: '12px', color: 'var(--muted)', margin: '0 0 10px 0', lineHeight: 1.4 }}>
                    Mengurangi stok fisik &amp; dihitung sebagai rugi modal di Laporan (tidak memotong tagihan setoran kasir).
                  </p>

                  {/* Actions CTA */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        if (effectiveQty !== damageQty) setDamageQty(effectiveQty);
                        handleSaveDamagedProduct();
                      }}
                      disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing || avail <= 0}
                      style={{
                        minHeight: '48px',
                        width: '100%',
                        fontWeight: 900,
                        fontSize: '14px',
                        borderRadius: '14px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                      }}
                    >
                      <InteractiveSaveIcon size={18} active={syncStatus.isSyncing} />
                      <span>{syncStatus.isSyncing ? 'Menyimpan...' : 'Simpan Penyesuaian Rusak'}</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-paper"
                      onClick={() => setShowDamageModal(false)}
                      style={{ minHeight: '40px', fontSize: '12px', fontWeight: 750, borderRadius: '12px' }}
                    >
                      Batal & Kembali
                    </button>
                  </div>
                </>
              );
            })()}
      </ResponsiveSheet>

      {/* Sheet: Pilih Tanggal Acuan Ringkasan */}
      <ResponsiveSheet
        open={showRingkasanDatePicker}
        onOpenChange={setShowRingkasanDatePicker}
        title="Pilih Tanggal Acuan"
        snapPoints={[0.56, 0.86]}
      >
        <div className="field-group" style={{ marginBottom: '14px' }}>
          <label className="field-label" htmlFor="ringkasan-date-input">Tanggal Acuan</label>
          <input
            id="ringkasan-date-input"
            type="date"
            max={toLocalDateKey()}
            className="field-input"
            value={ringkasanAnchorDate}
            onChange={(e) => {
              if (e.target.value) setRingkasanAnchorDate(e.target.value);
            }}
          />
        </div>

        <div style={{ display: 'flex', gap: '6px', marginBottom: '16px' }}>
          <button
            type="button"
            className="filter-chip"
            onClick={() => setRingkasanAnchorDate(toLocalDateKey())}
            style={{ fontSize: '12px', padding: '6px 12px', minHeight: '44px' }}
          >
            Hari Ini
          </button>
          <button
            type="button"
            className="filter-chip"
            onClick={() => setRingkasanAnchorDate(yesterdayLocalDateKey())}
            style={{ fontSize: '12px', padding: '6px 12px', minHeight: '44px' }}
          >
            Kemarin
          </button>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowRingkasanDatePicker(false)}
          style={{ minHeight: '44px', width: '100%' }}
        >
          Terapkan
        </button>
      </ResponsiveSheet>

      {/* Sheet: Konfirmasi Hapus Semua Data Contoh */}
      <ResponsiveSheet
        open={showDeleteSampleModal}
        onOpenChange={setShowDeleteSampleModal}
        title="Hapus Semua Data Contoh?"
        description="Tindakan ini hanya akan menghapus rekaman data contoh. Seluruh data asli toko Anda tetap aman dan tidak akan terhapus."
        snapPoints={[0.50, 0.80]}
      >
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '4px' }}>
          <button
            type="button"
            className="btn btn-paper"
            onClick={() => setShowDeleteSampleModal(false)}
            style={{ minHeight: '44px' }}
          >
            Batal
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleConfirmDeleteSample}
            disabled={syncStatus.isSyncing}
            style={{ minHeight: '44px', background: 'var(--red)', borderColor: 'var(--red)', color: '#ffffff' }}
          >
            {syncStatus.isSyncing ? 'Menghapus...' : 'Ya, Hapus Contoh'}
          </button>
        </div>
      </ResponsiveSheet>

      {/* Cart Bottom Sheet Modal (Vaul ResponsiveSheet with Swipe-to-Delete + Confirmation) */}
      <ResponsiveSheet
        open={showCartSheet}
        onOpenChange={setShowCartSheet}
        title={`Keranjang Belanja (${purchaseCart.length})`}
        description="Periksa kembali item, kemasan, dan total nota sebelum disimpan ke stok."
        footer={
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ color: 'var(--muted)', fontSize: '12px', fontWeight: 700 }}>Tanggal nota belanja</span>
              <button
                type="button"
                onClick={() => {
                  setShowCartSheet(false);
                  setCustomPurchaseDateInput(purchaseDateKey || toLocalDateKey());
                  setShowPurchaseDateModal(true);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: '4px',
                  minHeight: '36px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: '12px',
                  fontWeight: 850,
                  color: 'var(--ink)',
                  cursor: 'pointer',
                }}
              >
                <Calendar size={13} color="var(--blue)" />
                <span>{purchaseDateShortLabel}</span>
                <span style={{ color: 'var(--blue)', fontWeight: 900 }}>· Ubah</span>
              </button>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '13.5px', fontWeight: 800 }}>Total nota ({cartSummary.totalUnits} pcs)</span>
              <span style={{ fontSize: '15.5px', fontWeight: 900, fontVariantNumeric: 'tabular-nums' }}>
                Rp{new Intl.NumberFormat('id-ID').format(cartTotalCost)}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', fontSize: '12.5px', fontVariantNumeric: 'tabular-nums' }}>
              <span style={{ color: 'var(--muted)', fontWeight: 750 }}>Jika terjual semua</span>
              <strong style={{ color: 'var(--green)', fontWeight: 900 }}>
                Rp{new Intl.NumberFormat('id-ID').format(cartSummary.totalRetailValue)} ({cartSummary.estimatedGrossMargin >= 0 ? '+' : ''}Rp{new Intl.NumberFormat('id-ID').format(cartSummary.estimatedGrossMargin)})
              </strong>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              {purchaseCart.length > 1 && (
                <button
                  type="button"
                  className="btn btn-paper"
                  onClick={() => {
                    setShowCartSheet(false);
                    requestRemoveCartItems(purchaseCart.map((c) => c.productId));
                  }}
                  style={{ height: '48px', padding: '0 14px', fontSize: '13px', fontWeight: 850, color: 'var(--red)', borderColor: 'var(--red)', flexShrink: 0 }}
                >
                  Hapus Semua
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleSaveAllCartPurchases}
                disabled={!serverDataLoaded || !syncStatus.isOnline}
                style={{ flex: 1, height: '48px', fontSize: '14px', fontWeight: 800, background: 'var(--cta-accent)', color: 'var(--cta-fg)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                <InteractiveSaveIcon size={17} active={syncStatus.isSyncing} />
                <span>Simpan semua</span>
              </button>
            </div>
          </div>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {purchaseCart.map((c) => {
            const prod = catalogList.find((p) => p.id === c.productId);
            const packUnit = c.packTypeLabel || (prod ? extractPackUnitLabel(prod.unit) : 'kemasan');
            const totalUnits = c.unit === 'pcs' ? c.qty : c.qty * (c.unitsPerPack ?? prod?.packSize ?? 1);
            const itemRetail = totalUnits * (prod?.sellingPricePerUnit ?? 0);
            return (
              <SwipeableItemCard
                key={c.productId}
                onQuickEdit={() => {
                  setShowCartSheet(false);
                  if (prod) handleOpenProductCard(prod);
                }}
                onQuickDelete={() => requestRemoveCartItems([c.productId], prod?.name)}
                deleteLabel="Hapus"
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    border: '1px solid var(--border-hairline)',
                    borderRadius: '12px',
                    background: 'var(--surface-elevated)',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0, marginRight: '8px' }}>
                    <strong style={{ fontSize: '13px', display: 'block' }}>{prod?.name || c.productId}</strong>
                    <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)' }}>
                      ×{c.qty} {c.unit === 'pcs' ? 'Pcs' : packUnit} (+{totalUnits} pcs) · {c.sourceMoney === 'SETORAN' ? 'Uang toko' : 'Uang pribadi'}
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '3px', fontSize: '12.5px', fontVariantNumeric: 'tabular-nums' }}>
                      <strong style={{ color: 'var(--ink)' }}>Nota Rp{new Intl.NumberFormat('id-ID').format(c.totalCost)}</strong>
                      <span style={{ color: 'var(--green)', fontWeight: 800 }}>Jual Rp{new Intl.NumberFormat('id-ID').format(itemRetail)}</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      className="btn btn-paper"
                      onClick={() => {
                        setShowCartSheet(false);
                        if (prod) handleOpenProductCard(prod);
                      }}
                      style={{ minHeight: '44px', padding: '4px 10px', fontSize: '12px', fontWeight: 800 }}
                    >
                      Ubah
                    </button>
                    <button
                      type="button"
                      className="btn btn-paper"
                      onClick={() => requestRemoveCartItems([c.productId], prod?.name)}
                      aria-label={`Hapus ${prod?.name || c.productId} dari keranjang`}
                      style={{ minHeight: '44px', padding: '4px 10px', fontSize: '12px', fontWeight: 800, color: 'var(--red)', borderColor: 'var(--red)' }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </SwipeableItemCard>
            );
          })}
        </div>
      </ResponsiveSheet>

      {/* Vaul Filter Bottom Sheets (deferred until first open) */}
      <Suspense fallback={null}>
        {mountedLazySheets.katalogFilter && (
          <FilterBottomSheet
            open={showKatalogFilterSheet}
            onOpenChange={setShowKatalogFilterSheet}
            title="Filter Katalog Produk"
            statusTitle="Ketersediaan Stok"
            statusOptions={[
              { key: 'SEMUA', label: 'Semua' },
              { key: 'TERSEDIA', label: 'Ada Stok' },
              { key: 'HABIS', label: 'Habis / Kosong' },
              ...(inactiveCatalogList.length > 0 || katalogStockFilter === 'NONAKTIF'
                ? [{ key: 'NONAKTIF', label: `Nonaktif (${inactiveCatalogList.length})` }]
                : []),
            ]}
            selectedStatus={katalogStockFilter}
            onSelectStatus={(k) => {
              setKatalogStockFilter(k as 'SEMUA' | 'TERSEDIA' | 'HABIS' | 'NONAKTIF');
              setKatalogPage(1);
            }}
            categoryOptions={['Semua', ...PRODUCT_CATEGORIES]}
            selectedCategory={currentScreen === 'barang' ? barangCategory : stokCategory}
            onSelectCategory={(cat) => {
              if (currentScreen === 'barang') setBarangCategory(cat);
              else setStokCategory(cat);
              setKatalogPage(1);
            }}
            sortOptions={[
              { key: 'default', label: 'Urutan Asli' },
              { key: 'alphabetical', label: 'Nama A–Z' },
              { key: 'stock-desc', label: 'Stok Terbanyak' },
            ]}
            selectedSort={katalogSort}
            onSelectSort={(s) => {
              setKatalogSort(s as 'default' | 'alphabetical' | 'stock-desc');
              setKatalogPage(1);
            }}
            onReset={() => {
              if (currentScreen === 'barang') setBarangCategory('Semua');
              else setStokCategory('Semua');
              setKatalogStockFilter('SEMUA');
              setKatalogSort('default');
              setStockIntelBucket(null);
              setKatalogPage(1);
            }}
          />
        )}

        {mountedLazySheets.stokFilter && (
          <FilterBottomSheet
            open={showStokFilterSheet}
            onOpenChange={setShowStokFilterSheet}
            title="Filter Cek Sisa Stok"
            statusTitle="Status Pemeriksaan"
            statusOptions={[
              { key: 'SEMUA', label: 'Semua' },
              { key: 'PERLU_DICEK', label: 'Perlu Dicek' },
              { key: 'STOK_KOSONG', label: 'Kosong / Awal' },
              { key: 'SUDAH_DICEK', label: 'Sudah Diisi' },
            ]}
            selectedStatus={stokStatusFilter}
            onSelectStatus={(k) => {
              setStokStatusFilter(k as 'SEMUA' | 'PERLU_DICEK' | 'STOK_KOSONG' | 'SUDAH_DICEK');
              setStokPage(1);
            }}
            categoryOptions={['Semua', ...PRODUCT_CATEGORIES]}
            selectedCategory={stokCategory}
            onSelectCategory={(cat) => {
              setStokCategory(cat);
              setStokPage(1);
            }}
            sortOptions={[
              { key: 'default', label: 'Urutan Asli' },
              { key: 'alphabetical', label: 'Nama A–Z' },
              { key: 'stock-desc', label: 'Stok Terbanyak' },
            ]}
            selectedSort={stokSort}
            onSelectSort={(s) => {
              setStokSort(s as 'default' | 'alphabetical' | 'stock-desc');
              setStokPage(1);
            }}
            onReset={() => {
              setStokCategory('Semua');
              setStokStatusFilter('SEMUA');
              setStokSort('default');
              setStockIntelBucket(null);
              setStokPage(1);
            }}
          />
        )}

        {mountedLazySheets.catatFilter && (
          <FilterBottomSheet
            open={showCatatFilterSheet}
            onOpenChange={setShowCatatFilterSheet}
            title="Filter Catat Belanja"
            categoryOptions={['Semua', ...PRODUCT_CATEGORIES]}
            selectedCategory={catatCategory}
            onSelectCategory={setCatatCategory}
            sortOptions={[
              { key: 'default', label: 'Urutan Katalog' },
              { key: 'alphabetical', label: 'Nama A–Z' },
            ]}
            selectedSort={catatSort}
            onSelectSort={(s) => setCatatSort(s as 'default' | 'alphabetical')}
            onReset={() => {
              setCatatCategory('Semua');
              setCatatSort('default');
            }}
          />
        )}

        {mountedLazySheets.riwayatFilter && (
          <FilterBottomSheet
            open={showRiwayatFilterSheet}
            onOpenChange={setShowRiwayatFilterSheet}
            title="Filter Riwayat Catatan"
            statusTitle="Jenis Transaksi"
            statusOptions={RIWAYAT_FILTER_ORDER.map((f) => ({
              key: f,
              label:
                f === 'semua'
                  ? 'Semua'
                  : f === 'belanja'
                  ? 'Belanja'
                  : f === 'cek stok'
                  ? 'Cek Stok'
                  : f === 'biaya'
                  ? 'Biaya'
                  : f === 'jasa'
                  ? 'Jasa'
                  : f === 'rusak'
                  ? 'Rusak'
                  : f === 'setoran'
                  ? 'Setoran'
                  : f === 'prive'
                  ? 'Prive'
                  : 'Koreksi',
            }))}
            selectedStatus={riwayatFilter}
            onSelectStatus={(k) => {
              setRiwayatFilter(k as typeof riwayatFilter);
              setRiwayatPageSize(20);
            }}
            sortOptions={[
              { key: 'terbaru', label: 'Terbaru' },
              { key: 'terlama', label: 'Terlama' },
              { key: 'nominal', label: 'Nominal Tertinggi' },
            ]}
            selectedSort={riwayatSort}
            onSelectSort={(s) => {
              setRiwayatSort(s as typeof riwayatSort);
              setRiwayatPageSize(20);
            }}
            onReset={() => {
              setRiwayatFilter('semua');
              setRiwayatSort('terbaru');
              setRiwayatPageSize(20);
            }}
          />
        )}

        {mountedLazySheets.timelineFilter && (
          <FilterBottomSheet
            open={showTimelineFilterSheet}
            onOpenChange={setShowTimelineFilterSheet}
            title="Filter Garis Waktu"
            statusTitle="Jenis Aktivitas"
            statusOptions={TIMELINE_FILTER_ORDER.map((f) => ({
              key: f,
              label:
                f === 'semua'
                  ? 'Semua'
                  : f === 'belanja'
                  ? 'Belanja'
                  : f === 'cek stok'
                  ? 'Cek Stok'
                  : f === 'biaya'
                  ? 'Biaya'
                  : f === 'jasa'
                  ? 'Jasa'
                  : 'Rusak',
            }))}
            selectedStatus={timelineFilter}
            onSelectStatus={(k) => setTimelineFilter(k as typeof timelineFilter)}
            zIndex={12040}
            onReset={() => setTimelineFilter('semua')}
          />
        )}

        {/* Vaul Pack Type Picker Sheet for Catat Belanja */}
        {mountedLazySheets.pack && (
          <PackTypePickerSheet
            open={showPackPickerSheet}
            onOpenChange={setShowPackPickerSheet}
            selectedPackType={cardDraftPackType}
            productDefaultLabel={openedCardId ? extractPackUnitLabel(catalogList.find((p) => p.id === openedCardId)?.unit || '') : undefined}
            productDefaultUnitsPerPack={openedCardId ? catalogList.find((p) => p.id === openedCardId)?.packSize : undefined}
            onSelect={(packType, suggestedUnitsPerPack) => {
              setCardDraftPackType(packType);
              const isPcsType = packType.toLowerCase() === 'pcs';
              setCardDraftUnit(isPcsType ? 'pcs' : 'kemasan');
              setCardDraftUnitsPerPack(isPcsType ? 1 : suggestedUnitsPerPack);
            }}
          />
        )}
      </Suspense>

      {/* Confirmation Sheet for Safe Single/Bulk Deletion & Archiving */}
      <ResponsiveSheet
        open={Boolean(confirmActionSheet)}
        onOpenChange={(open) => {
          if (!open) setConfirmActionSheet(null);
        }}
        title={confirmActionSheet?.title || 'Konfirmasi'}
      >
        <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--muted)', lineHeight: 1.5 }}>
          {confirmActionSheet?.message}
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '8px' }}>
          <button
            type="button"
            className="btn btn-paper"
            disabled={syncStatus.isSyncing}
            onClick={() => setConfirmActionSheet(null)}
            style={{ minHeight: '44px' }}
          >
            Batal
          </button>
          {confirmActionSheet?.tone === 'primary' ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={syncStatus.isSyncing}
              onClick={() => confirmActionSheet?.onConfirm()}
              style={{ minHeight: '44px' }}
            >
              {syncStatus.isSyncing ? 'Menyimpan...' : confirmActionSheet?.confirmLabel || 'Lanjutkan'}
            </button>
          ) : (
            <HoldToConfirm
              label={syncStatus.isSyncing ? 'Menyimpan...' : confirmActionSheet?.confirmLabel || 'Lanjutkan'}
              holdingLabel="Tahan..."
              holdDurationMs={600}
              variant="danger"
              disabled={syncStatus.isSyncing}
              onConfirm={() => confirmActionSheet?.onConfirm()}
            />
          )}
        </div>
      </ResponsiveSheet>

      {/* Sheet: Detail & Aksi Produk Katalog */}
      {(() => {
        const detailProd = selectedCatalogProductDetail
          ? catalogList.find((p) => p.id === selectedCatalogProductDetail.id) ?? selectedCatalogProductDetail
          : null;
        const avail = detailProd ? (storeSummary.stockByProduct.get(detailProd.id)?.availableUnits ?? 0) : 0;
        const avgCost = detailProd ? getProductAverageUnitCost(detailProd.id, docPayload, catalogList) : null;
        const breakdown = detailProd ? formatPhysicalBreakdown(avail, detailProd.packSize, detailProd.unit) : null;
        const unitProfit = detailProd && avgCost !== null ? detailProd.sellingPricePerUnit - avgCost : null;
        const retailTotal = detailProd ? avail * detailProd.sellingPricePerUnit : 0;
        const impact = detailProd ? getProductRemovalImpact(docPayload, detailProd.id) : null;
        const isProdActive = detailProd ? detailProd.active !== false : true;
        const count = detailProd ? stockCounts[detailProd.id] : null;
        const isFilled = count !== null && count !== undefined;

        return (
          <ResponsiveSheet
            open={Boolean(detailProd)}
            onOpenChange={(open) => {
              if (!open) setSelectedCatalogProductDetail(null);
            }}
            title={detailProd?.name || 'Detail Produk'}
            description={detailProd ? `${detailProd.category || 'Toko'} · ${formatCatalogUnitDisplay(detailProd.unit, detailProd.packSize)}` : undefined}
            snapPoints={[0.72, 0.92]}
          >
            {detailProd && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div className="katalog-detail-hero">
                  <div className="product-medallion" style={{ width: '44px', height: '44px', borderRadius: '12px' }}>
                    <ProductSemanticIcon name={detailProd.name} category={detailProd.category} size={22} />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--ink)' }}>
                      {detailProd.name}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginTop: '4px' }}>
                      <span className={isProdActive ? 'tag-chip-stok' : 'tag-chip-contoh'} style={{ fontSize: '12px', padding: '2px 8px', borderRadius: '8px', fontWeight: 600 }}>
                        {isProdActive ? 'Aktif' : 'Nonaktif'}
                      </span>
                      <span className="tag-chip-neutral" style={{ fontSize: '12px', padding: '2px 8px', borderRadius: '8px', fontWeight: 600 }}>
                        Draft cek: {isFilled ? `${count} pcs` : 'Belum diisi'}
                      </span>
                      {detailProd.discountDay && detailProd.discountPerUnit ? (
                        <span className="tag-chip-jasa" style={{ fontSize: '12px', padding: '2px 8px', borderRadius: '8px', fontWeight: 600 }}>
                          Promo {detailProd.discountDay} −Rp {new Intl.NumberFormat('id-ID').format(detailProd.discountPerUnit)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="katalog-detail-grid">
                  <div className="katalog-detail-cell">
                    <span style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 600 }}>Stok Nyata</span>
                    <strong className="tabular-nums" style={{ fontSize: '16px', color: avail <= 0 ? 'var(--red)' : 'var(--ink)' }}>
                      {avail} pcs
                    </strong>
                    {breakdown && (
                      <span style={{ fontSize: '12px', color: 'var(--muted)' }}>{breakdown}</span>
                    )}
                  </div>
                  <div className="katalog-detail-cell">
                    <span style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 600 }}>Modal / pcs</span>
                    <strong className="tabular-nums" style={{ fontSize: '16px', color: avgCost !== null ? 'var(--ink)' : 'var(--muted)' }}>
                      {avgCost !== null ? `Rp ${new Intl.NumberFormat('id-ID').format(avgCost)}` : 'Modal belum diketahui'}
                    </strong>
                  </div>
                  <div className="katalog-detail-cell">
                    <span style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 600 }}>Harga Jual</span>
                    <strong className="tabular-nums" style={{ fontSize: '16px', color: 'var(--ink)' }}>
                      Rp {new Intl.NumberFormat('id-ID').format(detailProd.sellingPricePerUnit)}/pcs
                    </strong>
                  </div>
                  <div className="katalog-detail-cell">
                    <span style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 600 }}>Potensi Jual</span>
                    <strong className="tabular-nums" style={{ fontSize: '16px', color: 'var(--green)' }}>
                      Rp {new Intl.NumberFormat('id-ID').format(retailTotal)}
                    </strong>
                    <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)' }}>
                      {unitProfit !== null ? `Untung +Rp ${new Intl.NumberFormat('id-ID').format(unitProfit)}/pcs` : 'Untung menunggu modal'}
                    </span>
                  </div>
                </div>

                <div className="katalog-detail-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      const target = detailProd;
                      setSelectedCatalogProductDetail(null);
                      openQuickRestokModal(target);
                    }}
                    style={{ minHeight: '44px', fontSize: '12px', fontWeight: 700 }}
                  >
                    + Belanja / Restok
                  </button>
                  <button
                    type="button"
                    className="btn btn-paper"
                    onClick={() => {
                      const target = detailProd;
                      setSelectedCatalogProductDetail(null);
                      openCheckStockForProduct(target);
                    }}
                    style={{ minHeight: '44px', fontSize: '12px', fontWeight: 700 }}
                  >
                    Cek Sisa Stok
                  </button>
                  <button
                    type="button"
                    className="btn btn-paper"
                    onClick={() => {
                      const target = detailProd;
                      setSelectedCatalogProductDetail(null);
                      openEditProductModal(target);
                    }}
                    style={{ minHeight: '44px', fontSize: '12px', fontWeight: 700 }}
                  >
                    Ubah Produk
                  </button>
                  {avail > 0 && (
                    <button
                      type="button"
                      className="btn btn-paper"
                      onClick={() => {
                        const target = detailProd;
                        setSelectedCatalogProductDetail(null);
                        setDamageProductId(target.id);
                        setDamageQty(1);
                        setShowDamageModal(true);
                      }}
                      style={{ minHeight: '44px', fontSize: '12px', fontWeight: 700 }}
                    >
                      Catat Barang Rusak
                    </button>
                  )}
                  <button
                    type="button"
                    className={`btn btn-paper ${!isProdActive || impact?.hasClosedPeriodHistory ? '' : 'katalog-danger-remove-btn'}`}
                    disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                    onClick={() => {
                      const target = detailProd;
                      setSelectedCatalogProductDetail(null);
                      if (!isProdActive) {
                        requestReactivateProducts([target.id], target.name);
                      } else if (impact?.hasClosedPeriodHistory) {
                        requestArchiveProducts([target.id], target.name);
                      } else {
                        requestRemoveProducts([target.id], target.name);
                      }
                    }}
                    style={{ minHeight: '44px', fontSize: '12px', fontWeight: 700 }}
                  >
                    {!isProdActive ? 'Aktifkan' : impact?.hasClosedPeriodHistory ? 'Nonaktifkan' : 'Hapus'}
                  </button>
                </div>
              </div>
            )}
          </ResponsiveSheet>
        );
      })()}

      {/* Sheet: Cek Tersimpan Siklus Ini (Vaul Sheet + Swipe Left + Multi-Select Void & Undo) */}
      {(() => {
        const lastDepositTimeMs = Math.max(
          0,
          ...(docPayload.deposits || []).map((d) => Date.parse(d.occurredAt) || 0)
        );
        const cycleCheckMovements = (docPayload.stockMovements || [])
          .filter((m) => m.type === 'CHECK_ADJUSTMENT' && Date.parse(m.occurredAt) > lastDepositTimeMs)
          .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));

        return (
          <ResponsiveSheet
            open={showSavedChecksSheet}
            onOpenChange={(open) => {
              setShowSavedChecksSheet(open);
              if (!open) {
                setSavedChecksMultiSelect(false);
                setSelectedSavedCheckIds(new Set());
              }
            }}
            title="Cek tersimpan siklus ini"
            description={`${cycleCheckMovements.length} catatan cek sisa stok sejak setoran terakhir`}
            snapPoints={[0.72, 0.92]}
          >
            {cycleCheckMovements.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '24px 12px', color: 'var(--muted)' }}>
                <History size={28} style={{ margin: '0 auto 8px', opacity: 0.5 }} />
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ink)' }}>
                  Belum ada cek stok tersimpan di siklus ini
                </div>
                <div style={{ fontSize: '12px', marginTop: '4px' }}>
                  Hasil pemeriksaan sisa stok yang sudah disimpan akan tampil di sini.
                </div>
              </div>
            ) : (
              <div className="saved-checks-list">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '4px' }}>
                  <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 600 }}>
                    Geser kiri untuk hapus atau tekan tahan untuk pilih banyak
                  </span>
                  <button
                    type="button"
                    className={`home-activity-select-btn ${savedChecksMultiSelect ? 'active' : ''}`}
                    aria-pressed={savedChecksMultiSelect}
                    onClick={() => {
                      setSavedChecksMultiSelect((prev) => !prev);
                      setSelectedSavedCheckIds(new Set());
                    }}
                  >
                    {savedChecksMultiSelect ? 'Selesai' : 'Pilih'}
                  </button>
                </div>

                {cycleCheckMovements.map((mov) => {
                  const prod = catalogList.find((p) => p.id === mov.productId);
                  const relatedSale = (docPayload.salesRecords || []).find(
                    (s) => s.productId === mov.productId && s.occurredAt === mov.occurredAt
                  );
                  const isClosed = Boolean(findClosedPeriodForDate(docPayload.closedPeriods, mov.occurredAt));
                  const isChecked = selectedSavedCheckIds.has(mov.id);
                  const voidTarget: HistoryCancellationTarget = { id: mov.id, recordType: 'stock' };
                  const summaryName = prod?.name || 'Produk';

                  return (
                    <SwipeableItemCard
                      key={mov.id}
                      disabled={isClosed || !serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                      onDirectSwipeLeft={
                        !isClosed
                          ? () => requestVoidHistoryTargets([voidTarget], summaryName, true)
                          : undefined
                      }
                      leftHintLabel="Hapus"
                      onHold={
                        !isClosed
                          ? () => {
                              setSavedChecksMultiSelect(true);
                              setSelectedSavedCheckIds((prev) => new Set(prev).add(mov.id));
                            }
                          : undefined
                      }
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px',
                          padding: '12px',
                          borderRadius: '14px',
                          background: 'var(--surface-subtle)',
                          border: '1px solid var(--border-hairline)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                          {savedChecksMultiSelect && !isClosed && (
                            <button
                              type="button"
                              className={`history-checkbox-pill ${isChecked ? 'checked' : ''}`}
                              aria-label={`Pilih cek ${summaryName}`}
                              aria-pressed={isChecked}
                              onClick={() => {
                                setSelectedSavedCheckIds((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(mov.id)) next.delete(mov.id);
                                  else next.add(mov.id);
                                  return next;
                                });
                              }}
                            >
                              {isChecked ? <CheckSquare size={18} /> : <Square size={18} />}
                            </button>
                          )}
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--ink)' }}>
                              {summaryName}
                            </div>
                            <div className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '2px' }}>
                              Sisa {mov.quantity} pcs · {new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(mov.occurredAt))}
                            </div>
                            {relatedSale && (
                              <div className="tabular-nums" style={{ fontSize: '12px', color: 'var(--green)', fontWeight: 700, marginTop: '2px' }}>
                                Terjual {relatedSale.soldUnits} pcs · +Rp {new Intl.NumberFormat('id-ID').format(relatedSale.totalSalesValue)}
                              </div>
                            )}
                          </div>
                        </div>

                        {isClosed ? (
                          <span className="stok-card-locked-badge">Terkunci</span>
                        ) : (
                          <button
                            type="button"
                            className="stock-mini-btn danger"
                            aria-label={`Hapus cek ${summaryName}`}
                            disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                            onClick={() => requestVoidHistoryTargets([voidTarget], summaryName)}
                            style={{ width: '44px', height: '44px', flexShrink: 0 }}
                          >
                            <InteractiveDeleteIcon size={16} />
                          </button>
                        )}
                      </div>
                    </SwipeableItemCard>
                  );
                })}

                {savedChecksMultiSelect && selectedSavedCheckIds.size > 0 && (() => {
                  const openCycleChecks = cycleCheckMovements.filter(
                    (m) => !findClosedPeriodForDate(docPayload.closedPeriods, m.occurredAt)
                  );
                  const targets: HistoryCancellationTarget[] = openCycleChecks
                    .filter((m) => selectedSavedCheckIds.has(m.id))
                    .map((m) => ({ id: m.id, recordType: 'stock' }));
                  if (targets.length === 0) return null;
                  const allSelected = targets.length === openCycleChecks.length && openCycleChecks.length > 0;
                  const isPartial = targets.length > 0 && targets.length < openCycleChecks.length;
                  return (
                    <div className="bulk-select-bar" role="region" aria-label="Aksi hapus cek tersimpan terpilih" style={{ position: 'sticky', bottom: '0', left: 'auto', transform: 'none', width: '100%' }}>
                      <TriStateCheckbox
                        checked={allSelected}
                        indeterminate={isPartial}
                        ariaLabel="Pilih semua cek tersimpan"
                        label={`${targets.length} dipilih`}
                        onChange={() => {
                          if (allSelected) {
                            setSelectedSavedCheckIds(new Set());
                          } else {
                            setSelectedSavedCheckIds(new Set(openCycleChecks.map((m) => m.id)));
                          }
                        }}
                      />
                      <div className="bulk-select-actions">
                        <HoldToConfirm
                          label="Hapus Cek"
                          holdingLabel="Tahan..."
                          holdDurationMs={600}
                          variant="danger"
                          className="bulk-delete-btn"
                          disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                          onConfirm={() => requestVoidHistoryTargets(targets)}
                        />
                        <button
                          type="button"
                          className="bulk-cancel-btn"
                          onClick={() => {
                            setSavedChecksMultiSelect(false);
                            setSelectedSavedCheckIds(new Set());
                          }}
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </ResponsiveSheet>
        );
      })()}

      {/* Sheet: Catatan Penyerahan Kasir (Vaul Sheet) */}
      <ResponsiveSheet
        open={showDepositNoteInput}
        onOpenChange={setShowDepositNoteInput}
        title="Catatan Penyerahan Kasir"
        description="Tambahkan keterangan uang kembalian atau nota darurat untuk setoran ini."
        snapPoints={[0.55, 0.8]}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="quick-chips-row">
            {[
              { label: 'Uang Pas', text: 'Uang fisik pas sesuai buku' },
              { label: 'Nota Darurat', text: 'Ada nota darurat di laci' },
              { label: 'Kembalian Modal', text: 'Sudah dipisah uang modal kembalian' },
              { label: 'Selisih Tercatat', text: 'Selisih sudah dicek ulang dan disetujui' },
            ].map(chip => (
              <button
                key={chip.label}
                type="button"
                className={`quick-chip-btn ${depositNote.includes(chip.text) ? 'active' : ''}`}
                aria-pressed={depositNote.includes(chip.text)}
                onClick={() => {
                  if (depositNote.includes(chip.text)) {
                    setDepositNote(depositNote.replace(chip.text, '').replace(/,\s*,/g, ',').replace(/^,\s*|,\s*$/g, '').trim());
                  } else {
                    setDepositNote(depositNote ? `${depositNote}, ${chip.text}` : chip.text);
                  }
                }}
              >
                + {chip.label}
              </button>
            ))}
          </div>

          <textarea
            id="deposit-notes"
            className="field-textarea"
            rows={3}
            placeholder="Contoh: uang kembalian kasir, ada nota darurat, dll."
            value={depositNote}
            onChange={(e) => setDepositNote(e.target.value)}
            style={{ borderRadius: '12px', border: '1px solid var(--border-hairline)', background: 'var(--surface-inset)', fontSize: '13px', padding: '10px 12px' }}
          />

          <div style={{ display: 'flex', gap: '8px' }}>
            {depositNote.trim() !== '' && (
              <button
                type="button"
                className="btn btn-paper"
                onClick={() => setDepositNote('')}
                style={{ minHeight: '44px', padding: '0 14px' }}
              >
                Hapus Catatan
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowDepositNoteInput(false)}
              style={{ minHeight: '44px', flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
            >
              <InteractiveSaveIcon size={17} />
              <span>Simpan Catatan</span>
            </button>
          </div>
        </div>
      </ResponsiveSheet>

      {/* Periode Berjalan Vaul Bottom Sheet */}
      {(() => {
        const filteredTimelineItems = currentPeriodData.items.filter(
          (it) => timelineFilter === 'semua' || it.type === timelineFilter
        );

        const groupsMap = new Map<string, { dateKey: string; dateTitle: string; items: typeof currentPeriodData.items }>();
        filteredTimelineItems.forEach((it) => {
          const d = new Date(it.time);
          const dateKey = toLocalDateKey(d);
          const dateTitle = new Intl.DateTimeFormat('id-ID', {
            weekday: 'long',
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          }).format(d);

          if (!groupsMap.has(dateKey)) {
            groupsMap.set(dateKey, { dateKey, dateTitle, items: [] });
          }
          groupsMap.get(dateKey)!.items.push(it);
        });

        const dayGroups = Array.from(groupsMap.values());
        const timelineFilterCount = timelineFilter !== 'semua' ? 1 : 0;

        return (
          <ResponsiveSheet
            open={showTimelineSheet}
            onOpenChange={setShowTimelineSheet}
            title={`Periode Berjalan (Setoran ke-${currentPeriodData.depositNumber})`}
            description={`Sejak ${currentPeriodData.lastDeposit ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(currentPeriodData.lastDeposit.occurredAt)) : 'awal buka toko'}`}
            snapPoints={[0.84, 0.96]}
            footer={
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                <div>
                  <strong style={{ fontSize: '13px', display: 'block' }}>Setoran ke-{currentPeriodData.depositNumber}</strong>
                  <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)' }}>
                    {storeSummary.remainingDeposit > 0
                      ? `Sisa disetor: Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.remainingDeposit)}`
                      : 'Setoran lengkap'}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setShowTimelineSheet(false);
                    navigateToScreen('setoran');
                  }}
                  style={{ minHeight: '44px', padding: '0 14px', fontSize: '12px', fontWeight: 700 }}
                >
                  Setor Sekarang →
                </button>
              </div>
            }
          >
            {/* Compact Toolbar: 1 Filter Button + Count */}
            <div className="native-utility-toolbar" style={{ marginBottom: '10px' }}>
              <button
                type="button"
                className={`utility-filter-btn ${timelineFilterCount > 0 ? 'active' : ''}`}
                aria-pressed={showTimelineFilterSheet || timelineFilterCount > 0}
                onClick={() => setShowTimelineFilterSheet(true)}
              >
                <SlidersHorizontal size={15} />
                <span>Filter</span>
                {timelineFilterCount > 0 && (
                  <span className="utility-filter-badge tabular-nums">{timelineFilterCount}</span>
                )}
              </button>
              <span className="tabular-nums" style={{ marginLeft: 'auto', fontSize: '12px', color: 'var(--muted)', fontWeight: 600 }}>
                {filteredTimelineItems.length} aktivitas
              </span>
            </div>

            {/* Timeline Items grouped by day */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {dayGroups.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '24px 0', fontSize: '12px', color: 'var(--muted)' }}>
                  Tidak ada aktivitas pada filter ini di periode berjalan.
                </div>
              ) : (
                dayGroups.map((group, gIdx) => {
                  const isExpanded = expandedDays[group.dateKey] !== undefined ? expandedDays[group.dateKey] : gIdx === dayGroups.length - 1;

                  return (
                    <div key={group.dateKey} style={{ border: '1px solid var(--border-hairline)', borderRadius: '14px', overflow: 'hidden', background: 'var(--paper)' }}>
                      {/* Day Group Accordion Header */}
                      <div
                        onKeyDown={handleRoleButtonKeyDown}
                        role="button"
                        tabIndex={0}
                        onClick={() => setExpandedDays((prev) => ({ ...prev, [group.dateKey]: !isExpanded }))}
                        aria-expanded={isExpanded}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '10px 12px',
                          background: 'var(--paper)',
                          borderBottom: isExpanded ? '1px solid var(--border-hairline)' : 'none',
                          cursor: 'pointer',
                        }}
                      >
                        <strong style={{ fontSize: '12px' }}>{group.dateTitle}</strong>
                        <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 700 }}>
                          {group.items.length} aktivitas {isExpanded ? '▲' : '▼'}
                        </span>
                      </div>

                      {/* Day Items */}
                      {isExpanded && (
                        <div style={{ padding: '8px 12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {group.items.map((item) => (
                            <div
                              key={item.id}
                              style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: '8px',
                                padding: '10px',
                                borderRadius: '12px',
                                background: 'var(--surface-subtle)',
                                border: '1px solid var(--border-hairline)',
                              }}
                            >
                              <span style={{
                                fontSize: '12px',
                                fontWeight: 600,
                                color: 'var(--muted)',
                                marginTop: '2px',
                                minWidth: '42px',
                                fontVariantNumeric: 'tabular-nums',
                              }}>
                                {new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(new Date(item.time))}
                              </span>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <strong style={{ fontSize: '12px' }}>{item.title}</strong>
                                  <span
                                    className={
                                      item.type === 'belanja' ? 'tag-chip-belanja' :
                                      item.type === 'cek stok' ? 'tag-chip-stok' :
                                      item.type === 'jasa' ? 'tag-chip-jasa' :
                                      item.type === 'rusak' ? 'tag-chip-rusak' : 'tag-chip-neutral'
                                    }
                                    style={{
                                      fontSize: '12px',
                                      fontWeight: 700,
                                      padding: '1px 6px',
                                      borderRadius: '6px',
                                    }}
                                  >
                                    {item.type}
                                  </span>
                                </div>
                                <div style={{ fontSize: '12px', color: 'var(--ink)', marginTop: '2px' }}>
                                  {item.desc}
                                </div>
                                {item.impactText && (
                                  <div style={{ fontSize: '12px', color: item.type === 'belanja' ? 'var(--blue)' : item.type === 'rusak' ? 'var(--red)' : 'var(--muted)', fontWeight: 600, marginTop: '2px' }}>
                                    {item.impactText}
                                  </div>
                                )}
                                {item.amountText && (
                                  <div className="tabular-nums" style={{ fontSize: '12px', fontWeight: 700, color: item.amountText.startsWith('+') ? 'var(--green)' : 'var(--red)', marginTop: '2px' }}>
                                    {item.amountText}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </ResponsiveSheet>
        );
      })()}

      {/* Cart Sticky Bar (above floating dock) */}
      {currentScreen === 'catat' && purchaseCart.length > 0 && (
        <div className={`cart-sticky-bar ${isDockHiddenOnScroll ? 'dock-hidden' : ''}`}>
          <div
            className="cart-sticky-main"
            onKeyDown={handleRoleButtonKeyDown}
            role="button"
            tabIndex={0}
            onClick={() => setShowCartSheet(true)}
          >
            <div className="cart-sticky-top">
              <span style={{ fontSize: '12.5px', fontWeight: 800 }}>
                {purchaseCart.length} barang
              </span>
              <span style={{ fontSize: '14px', fontWeight: 900, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
                Rp{new Intl.NumberFormat('id-ID').format(cartTotalCost)}
              </span>
            </div>
            <div className="cart-sticky-sub">
              Jual semua: <strong>Rp{new Intl.NumberFormat('id-ID').format(cartSummary.totalRetailValue)}</strong>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSaveAllCartPurchases}
            disabled={!serverDataLoaded || !syncStatus.isOnline}
            style={{
              height: '44px',
              padding: '0 14px',
              fontSize: '13px',
              fontWeight: 900,
              background: 'var(--cta-accent)',
              color: 'var(--cta-fg)',
              borderRadius: '12px',
              flexShrink: 0,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <InteractiveSaveIcon size={16} active={syncStatus.isSyncing} />
            <span>Simpan semua</span>
          </button>
        </div>
      )}

      {/* Unified Luxury Bento Floating Dock + Contextual Bulk Bar + Bottom Sheets */}
      {(() => {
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
          const selectable = allHistoryItems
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

        return (
          <>
            <FloatingDock
              activeTab={dockActiveTab}
              catatOpen={showCatatSheet}
              multiSelectActive={multiSelectActive}
              selectedCount={selectedCount}
              allSelected={allSelected}
              canCheckAction={canCheckAction}
              canUndoAction={canUndoAction}
              onNavigate={(tab) => navigateToScreen(tab)}
              centerButton={
                <button
                  type="button"
                  className="dock-center-action"
                  onClick={() => {
                    setCatatSheetMode('BELANJA');
                    setShowCatatSheet(true);
                  }}
                  aria-label="Catat"
                >
                  <AnimatedPlus isOpen={showCatatSheet} size={22} />
                  <span className="dock-center-label">Catat</span>
                </button>
              }
              onToggleSelectAll={onToggleSelectAll}
              onBulkCheck={onBulkCheck}
              onBulkUndo={onBulkUndo}
              onBulkDelete={onBulkDelete}
              onCancelMultiSelect={onCancelMultiSelect}
            />

            <Suspense fallback={null}>
              {mountedLazySheets.catat && (
                <CatatBottomSheet
                  open={showCatatSheet}
                  onOpenChange={setShowCatatSheet}
                  initialMode={catatSheetMode}
                  catalog={activeCatalogList}
                  canMutate={serverDataLoaded && syncStatus.isOnline}
                  isSyncing={syncStatus.isSyncing}
                  onSaveQuickPurchase={handleQuickCatatPurchase}
                  onSaveExpense={saveExpenseRecord}
                  onSaveOtherIncome={saveOtherIncomeRecord}
                  onSaveDamage={handleQuickCatatDamage}
                  onSaveOwnerWithdrawal={handleQuickCatatOwnerWithdrawal}
                  onOpenFullShoppingCart={() => navigateToScreen('catat')}
                  onOpenAddProduct={openAddProductModal}
                />
              )}

              {mountedLazySheets.receipt && (
                <DepositReceiptSheet
                  open={showReceiptSheet}
                  onOpenChange={setShowReceiptSheet}
                  receipt={activeReceiptData}
                  onToast={showToast}
                />
              )}
            </Suspense>

            <ResponsiveSheet
              open={showNotificationsSheet}
              onOpenChange={setShowNotificationsSheet}
              title="Pengingat & Status Kas"
              description="Ringkasan pemeriksaan rak dan status setoran kasir saat ini."
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingBottom: '12px' }}>
                <button
                  type="button"
                  onClick={() => {
                    setShowNotificationsSheet(false);
                    setStokTab('CEK');
                    navigateToScreen('stok');
                  }}
                  className="pastel-bento-card tone-4"
                  style={{ flexDirection: 'row', alignItems: 'flex-start', gap: '12px' }}
                >
                  <span className="pastel-bento-icon-pill is-emerald" style={{ flexShrink: 0 }}>
                    <ClipboardCheck size={18} />
                  </span>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: '2px', textAlign: 'left' }}>
                    <strong style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--ink)' }}>
                      Audit Rak Terverifikasi ({catalogList.filter((p) => hasRecordedStock(p.id)).length}/{catalogList.length})
                    </strong>
                    <span style={{ fontSize: '12px', color: 'var(--muted)', lineHeight: 1.4 }}>
                      {catalogList.filter((p) => hasRecordedStock(p.id)).length === catalogList.length
                        ? 'Semua produk aktif memiliki catatan fisik yang sinkron.'
                        : 'Masih ada barang yang perlu diisi atau dicek sisa fisiknya.'}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowNotificationsSheet(false);
                    navigateToScreen('setoran');
                  }}
                  className="pastel-bento-card tone-3"
                  style={{ flexDirection: 'row', alignItems: 'flex-start', gap: '12px' }}
                >
                  <span className="pastel-bento-icon-pill is-amber" style={{ flexShrink: 0 }}>
                    <Wallet size={18} />
                  </span>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: '2px', textAlign: 'left' }}>
                    <strong style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--ink)' }}>
                      {storeSummary.remainingDeposit > 0 ? 'Menunggu Setoran Shift' : 'Semua Kas Cocok'}
                    </strong>
                    <span style={{ fontSize: '12px', color: 'var(--muted)', lineHeight: 1.4 }}>
                      {storeSummary.remainingDeposit > 0
                        ? `Ada sisa setoran Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.remainingDeposit)} yang perlu diterima pemilik.`
                        : 'Seluruh kas siap setoran pada siklus ini sudah diterima.'}
                    </span>
                  </span>
                </button>
              </div>
            </ResponsiveSheet>
          </>
        );
      })()}
        </>
      )}
      </div>
    </>
  );
}
