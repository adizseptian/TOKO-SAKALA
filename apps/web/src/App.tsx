import { lazy, Suspense, useDeferredValue, useState, useMemo, useEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode, type TouchEvent as ReactTouchEvent } from 'react';
import { QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { SakalaToaster, showSakalaToast } from '@/components/ui/SakalaToast';
import './styles.css';
import { useNativeGestures } from '@/hooks/useNativeGestures';
import { useLenisSmoothScroll } from '@/hooks/useLenisSmoothScroll';
import { appQueryClient, TOKO_LEDGER_QUERY_KEY } from '@/lib/queryClient';
import {
  ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Calendar,
  Package, Wallet, ArrowLeft, SlidersHorizontal, Plus,
  Check, ArrowRight,
  Database, ShieldCheck, History,
  CheckCircle2, Undo2,
  FileDown, Printer, Pencil, Coins,
  Boxes,
  CheckSquare, Square,
  AlertCircle, BarChart3, ClipboardCheck, Home, LayoutGrid, Receipt, ReceiptText, RefreshCw, Search, ShoppingBag
} from 'lucide-react';
import { readEvents, appendEventsBatch, toLedgerEvent, checkOwnerSessionStatus, createOwnerSession, endOwnerSession, ApiError, type ApiEvent } from '@/api/client';
import { classifyTransactionRecovery, type PendingTransactionEvent } from '@/api/transactionRecovery';
import { sanitizeTransactionFailure, type TransactionDiagnostic, type TransactionDiagnosticOutcome } from '@/api/transactionDiagnostics';
import { payloadToEvents, eventsToPayload, prepareEventsForAppend, type LedgerEvent } from '@/domain/eventMapper';
import { runForensicAudit, type ForensicAuditReport } from '@/domain/forensic-audit';
import { ResponsiveSheet } from '@/components/ResponsiveSheet';
import { TemporalHeadlineBar } from '@/components/TemporalHeadlineBar';
import { ExpandableSearch } from '@/components/ExpandableSearch';
import { LiveStockIntelligenceStrip } from '@/components/LiveStockIntelligenceStrip';
import { SwipeableItemCard } from '@/components/SwipeableItemCard';
import { OnboardingEmptyCard } from '@/components/OnboardingEmptyCard';
import { MoneyDisplay } from '@/components/ui/MoneyDisplay';
import {
  AnimatedBell,
  AnimatedEye,
  AnimatedPlus,
  KPIStateIcon,
  KineticAlertPulseIcon,
  KineticCashFlowIcon,
  KineticHeroTrendIcon,
  KineticPromoTagIcon,
  KineticStockTrendIcon,
  ProductSemanticIcon,
} from '@/components/ui/animated-icons';
import {
  SakalaCardMark,
  SakalaCardWaves,
} from '@/components/ui/PlatinumCardChrome';
import type { BentoThemeId } from '@/components/ui/ThemeSelectorPanel';
import { FloatingDock, type PrimaryDockTab } from '@/components/ui/FloatingDock';
import { SakalaBrandLogo, SakalaMonogramMark } from '@/components/ui/SakalaBrandLogo';
import type { CatatSheetMode } from '@/components/ui/CatatBottomSheet';
import type { DepositReceiptData } from '@/components/ui/DepositReceiptSheet';
import {
  InteractiveDeleteIcon,
  InteractiveSaveIcon,
  SolarCalendarIcon,
  SolarFilterIcon,
} from '@/components/icons/SolarIcons';

const ThemeSelectorPanel = lazy(() =>
  import('@/components/ui/ThemeSelectorPanel').then((m) => ({ default: m.ThemeSelectorPanel }))
);
const CatatBottomSheet = lazy(() =>
  import('@/components/ui/CatatBottomSheet').then((m) => ({ default: m.CatatBottomSheet }))
);
const DepositReceiptSheet = lazy(() =>
  import('@/components/ui/DepositReceiptSheet').then((m) => ({ default: m.DepositReceiptSheet }))
);
const ReceiptReviewSheet = lazy(() =>
  import('@/components/ui/ReceiptReviewSheet').then((m) => ({ default: m.ReceiptReviewSheet }))
);
const ExportReportSheet = lazy(() =>
  import('@/components/ui/ExportReportSheet').then((m) => ({ default: m.ExportReportSheet }))
);
const SetoranCausalPanel = lazy(() =>
  import('@/components/SetoranCausalPanel').then((m) => ({ default: m.SetoranCausalPanel }))
);
const BiayaScreen = lazy(() =>
  import('@/screens/BiayaScreen').then((m) => ({ default: m.BiayaScreen }))
);
const LaporanScreen = lazy(() =>
  import('@/screens/LaporanScreen').then((m) => ({ default: m.LaporanScreen }))
);
const RiwayatScreen = lazy(() =>
  import('@/screens/RiwayatScreen').then((m) => ({ default: m.RiwayatScreen }))
);
const AppModals = lazy(() =>
  import('@/screens/AppModals').then((m) => ({ default: m.AppModals }))
);
const PWAInstallButton = lazy(() =>
  import('@/components/PWAInstallButton').then((m) => ({ default: m.PWAInstallButton }))
);
import { CategoryBadge25D, DuotonePackIcon } from '@/components/DuotoneIcons';
import type { VirtualizedCardStackProps } from '@/components/micro/VirtualizedCardStack';

const CurrencyInput = lazy(() =>
  import('@/components/micro/CurrencyInput').then((m) => ({ default: m.CurrencyInput }))
);
const VirtualizedCardStack = lazy(() =>
  import('@/components/micro/VirtualizedCardStack').then((m) => ({ default: m.VirtualizedCardStack }))
) as unknown as <T>(props: VirtualizedCardStackProps<T>) => ReactNode;
const SwipeToConfirm = lazy(() =>
  import('@/components/micro/SwipeToConfirm').then((m) => ({ default: m.SwipeToConfirm }))
);
const TideProgress = lazy(() =>
  import('@/components/micro/StrokeChecklist').then((m) => ({ default: m.TideProgress }))
);
const OdometerCounter = lazy(() =>
  import('@/components/micro/OdometerStepper').then((m) => ({ default: m.OdometerCounter }))
);
const OdometerStepper = lazy(() =>
  import('@/components/micro/OdometerStepper').then((m) => ({ default: m.OdometerStepper }))
);

import { LeafTabs } from '@/components/micro/LeafTabs';
import { TriStateCheckbox } from '@/components/micro/TriStateCheckbox';
import { PullToRefreshStage } from '@/components/ui/PullToRefreshStage';
import { ScrollProgressHairline, ScrollReveal } from '@/components/ui/ScrollMotion';
import { prefersReducedMotion, scrollToTopSafe } from '@/utils/motion';
import { buildDepositCycles, buildReceiptDataForDepositCycle, getDepositReadinessStatus } from '@/domain/deposit-cycles';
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
  getCorrectionFieldName,
  getCorrectionTypeLabel,
  type CorrectionType,
} from '@/domain/correction-helpers';
import {
  assertTransactionDateAllowed,
  getLatestClosedPeriodDepositNotice,
} from '@/domain/period-close';
import { calculatePurchasePreview, calculateCartRetailSummary } from '@/engine/v1/purchase-preview';
import { type ProductCategory } from '@/storage/types';
import { toLocalDateKey, yesterdayLocalDateKey, parseLocalDateKey, localDateKeyToIso } from '@/utils/localDate';
import { buildNormalizedUnitString, extractPackUnitLabel, formatCatalogUnitDisplay } from '@/utils/catalogUnits';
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
  runStoreFinancialEngine,
  calculatePeriodSummary,
  getProductAverageUnitCost,
  hasDayInInterval,
  type StoreFinancialSummary,
  type DateRangePeriodSummary,
} from '@/engine/v1/engineBridge';
import {
  createDefaultPayload,
  type TokoSakalaPayload,
  type PurchaseRecord,
  type ExpenseRecord,
  type DepositRecord,
  type OwnerWithdrawalRecord,
  type OtherIncomeRecord,
  type StockMovementRecord,
} from '@/storage';
import {
  formatPhysicalBreakdown,
  formatRupiahInput,
  handleRoleButtonKeyDown,
  InfoButton,
  parseRupiahInput,
  VALID_SCREENS,
  type ProductItem,
  type PurchaseCartItem,
  type RiwayatFilter,
  type Screen,
  type UnifiedHistoryItem,
} from '@/screens/appShared';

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



const INITIAL_CATALOG: ProductItem[] = [
  { id: 'indomie', name: 'Indomie Goreng', category: 'Makanan', unit: 'Dus (40 pcs)', packSize: 40, costPerPack: 96000, sellingPricePerUnit: 3000, icon: '🍜', discountDay: 'Jumat', discountPerUnit: 1000 },
  { id: 'sedap', name: 'Mie Sedap', category: 'Makanan', unit: 'Dus (40 pcs)', packSize: 40, costPerPack: 92000, sellingPricePerUnit: 2800, icon: '🍜' },
  { id: 'aqua', name: 'Aqua 600ml', category: 'Minuman', unit: 'Dus (24 botol)', packSize: 24, costPerPack: 45000, sellingPricePerUnit: 3000, icon: '💧' },
  { id: 'telur', name: 'Telur Ayam Negeri', category: 'Makanan', unit: 'Kg', packSize: 1, costPerPack: 26000, sellingPricePerUnit: 29000, icon: '🥚' },
  { id: 'gula', name: 'Gula Pasir', category: 'Makanan', unit: 'Kg', packSize: 1, costPerPack: 16000, sellingPricePerUnit: 18000, icon: '🍚' },
  { id: 'chocopie', name: 'ChocoPie', category: 'Makanan', unit: 'Pcs', packSize: 1, costPerPack: 2000, sellingPricePerUnit: 2500, icon: '🍪' },
  { id: 'sampoerna', name: 'Rokok Sampoerna', category: 'Rokok', unit: 'Slop (10 bks)', packSize: 10, costPerPack: 310000, sellingPricePerUnit: 34000, icon: '🚬' },
];

export interface AppRootProps {
  initialSessionChecked?: boolean;
  initialAuthenticated?: boolean;
  initialPreviewMode?: boolean;
}

export default function App(props: AppRootProps) {
  return (
    <QueryClientProvider client={appQueryClient}>
      <MotionConfig reducedMotion="user">
        <AppInner {...props} />
      </MotionConfig>
    </QueryClientProvider>
  );
}

function AppInner({
  initialSessionChecked = false,
  initialAuthenticated = false,
  initialPreviewMode = false,
}: AppRootProps) {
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
      scrollToTopSafe();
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
        scrollToTopSafe();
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

  // Time-Travel State (live clock isolated inside TemporalHeadlineBar)
  const [selectedAsOfIso, setSelectedAsOfIso] = useState<string | null>(null);

  // Native Swipe & Hold Auxiliary Sheet/Dock States
  const [bentoPeekBucket, setBentoPeekBucket] = useState<StockIntelligenceBucket | null>(null);
  const [fabDocked, setFabDocked] = useState(false);
  const [showFabActionSheet, setShowFabActionSheet] = useState(false);
  const [showCatatSheet, setShowCatatSheet] = useState(false);
  const [catatSheetMode, setCatatSheetMode] = useState<CatatSheetMode>('BELANJA');
  const [activeReceiptData, setActiveReceiptData] = useState<DepositReceiptData | null>(null);
  const [showReceiptSheet, setShowReceiptSheet] = useState(false);
  const [exportSheetMode, setExportSheetMode] = useState<'laporan' | 'riwayat' | null>(null);
  const [showNotificationsSheet, setShowNotificationsSheet] = useState(false);
  const [showReviewChecklistSheet, setShowReviewChecklistSheet] = useState(false);
  const [bellRingKey, setBellRingKey] = useState(0);

  // Single validated business data payload from schema + TanStack Query 0ms cache
  const queryClient = useQueryClient();
  const [docPayload, setDocPayload] = useState<TokoSakalaPayload>(() => createDefaultPayload());
  const [ledgerEvents, setLedgerEvents] = useState<ApiEvent[]>([]);
  const [serverDataLoaded, setServerDataLoaded] = useState(false);
  const [ownerSessionChecked, setOwnerSessionChecked] = useState(initialSessionChecked);
  const [ownerAuthenticated, setOwnerAuthenticated] = useState(initialAuthenticated);
  const [ownerAuthPreviewMode, setOwnerAuthPreviewMode] = useState(initialPreviewMode);
  const [ownerKeyInput, setOwnerKeyInput] = useState('');
  const [ownerAuthBusy, setOwnerAuthBusy] = useState(false);
  const [ownerAuthError, setOwnerAuthError] = useState<string | null>(null);
  const [lastLoadedSeq, setLastLoadedSeq] = useState(0);
  const docPayloadRef = useRef<TokoSakalaPayload>(docPayload);
  docPayloadRef.current = docPayload;
  const ledgerEventsRef = useRef<ApiEvent[]>(ledgerEvents);
  ledgerEventsRef.current = ledgerEvents;
  const lastLoadedSeqRef = useRef<number>(lastLoadedSeq);
  lastLoadedSeqRef.current = lastLoadedSeq;
  const mainContentRef = useRef<HTMLElement | null>(null);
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

  const catalogById = useMemo(() => {
    return new Map(catalogList.map((p) => [p.id, p]));
  }, [catalogList]);

  const eventsById = useMemo(() => {
    return new Map(ledgerEvents.map((e) => [e.id, e]));
  }, [ledgerEvents]);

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
    return computeStockIntelligenceSnapshot(docPayload, catalogList, selectedAsOfIso ?? new Date().toISOString());
  }, [docPayload, catalogList, selectedAsOfIso]);

  const mappedLedgerEvents = useMemo<LedgerEvent[]>(() => {
    return ledgerEvents.map((ev) => ({
      id: ev.id,
      seq: ev.seq,
      kind: ev.kind as LedgerEvent['kind'],
      occurredAt: ev.occurred_at,
      occurredPrecision: ev.occurred_precision,
      recordedAt: ev.recorded_at,
      payload: ev.payload,
      idempotencyKey: ev.idempotency_key,
      supersedesEventId: ev.supersedes_event_id,
    }));
  }, [ledgerEvents]);

  const forensicReport = useMemo<ForensicAuditReport>(() => {
    return runForensicAudit(docPayload, catalogList, mappedLedgerEvents);
  }, [docPayload, catalogList, mappedLedgerEvents]);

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

  // Screen 2: Catat Belanja State & Keranjang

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
  const deferredCatatSearch = useDeferredValue(catatSearch);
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
  const [editOriginalStockUnits, setEditOriginalStockUnits] = useState<number>(0);
  const [editStockDirty, setEditStockDirty] = useState<boolean>(false);
  const [receiptPackSizeCheck, setReceiptPackSizeCheck] = useState<boolean>(false);
  const [receiptSingleImageDraft, setReceiptSingleImageDraft] = useState<ReceiptImageDraft | null>(null);
  const [receiptSingleSourceMoney, setReceiptSingleSourceMoney] = useState<'SETORAN' | 'PRIBADI' | null>(null);
  const [receiptSingleMeta, setReceiptSingleMeta] = useState<{
    supplierName: string;
    receiptDateKey: string;
    sourceProvider?: ReceiptOcrProvider;
  } | null>(null);
  const [receiptSingleReprocessing, setReceiptSingleReprocessing] = useState<boolean>(false);
  const [showReceiptReviewSheet, setShowReceiptReviewSheet] = useState<boolean>(false);
  const [receiptReviewInitialDraft, setReceiptReviewInitialDraft] = useState<ReceiptReviewDraft | null>(null);
  const [receiptReviewImageDraft, setReceiptReviewImageDraft] = useState<ReceiptImageDraft | null>(null);
  const [barangCategory, setBarangCategory] = useState<string>('Semua');
  const [katalogSearch, setKatalogSearch] = useState<string>('');
  const deferredKatalogSearch = useDeferredValue(katalogSearch);
  const [katalogStockFilter, setKatalogStockFilter] = useState<'SEMUA' | 'TERSEDIA' | 'HABIS' | 'NONAKTIF'>('SEMUA');
  const [showOutOfStockInCek, setShowOutOfStockInCek] = useState<boolean>(false);
  const hasInitializedPostCloseFilterRef = useRef<boolean>(false);

  // Screen 3: Unified Katalog & Stok State (Katalog PERTAMA, Cek Sisa Stok KEDUA)
  const [stokTab, setStokTab] = useState<'CEK' | 'KATALOG'>('KATALOG');
  const [stokStatusFilter, setStokStatusFilter] = useState<'SEMUA' | 'PERLU_DICEK' | 'STOK_KOSONG' | 'SUDAH_DICEK'>('SEMUA');
  const [stockCounts, setStockCounts] = useState<Record<string, number | null>>({});
  const [checkedTodayIds, setCheckedTodayIds] = useState<Set<string>>(new Set());
  const [stokCategory, setStokCategory] = useState<string>('Semua');
  const [stokSearch, setStokSearch] = useState<string>('');
  const deferredStokSearch = useDeferredValue(stokSearch);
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
  const [quickPriceTarget, setQuickPriceTarget] = useState<ProductItem | null>(null);
  const [quickPriceInput, setQuickPriceInput] = useState<string>('');

  // Quick Restok Modal (terhubung langsung dari Cek Sisa Stok & Katalog)
  const [showQuickRestokModal, setShowQuickRestokModal] = useState<boolean>(false);
  const [quickRestokProductId, setQuickRestokProductId] = useState<string | null>(null);
  const [quickRestokQty, setQuickRestokQty] = useState<number>(1);
  const [quickRestokUnit, setQuickRestokUnit] = useState<'kemasan' | 'pcs'>('kemasan');
  const [quickRestokCostStr, setQuickRestokCostStr] = useState<string>('');
  const [quickRestokCostUnknown, setQuickRestokCostUnknown] = useState<boolean>(false);
  const [quickRestokSourceMoney, setQuickRestokSourceMoney] = useState<'SETORAN' | 'PRIBADI'>('SETORAN');

  // Screen 4: Setoran Mitra State — dihitung dinamis dari kas penjualan riil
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

  // Diskon Cek Sisa Stok State: "Terjual saat diskon (pcs)"
  const [discountCounts, setDiscountCounts] = useState<Record<string, number | null>>({});

  // O(1) lookup set untuk mengecek apakah barang sudah punya rekaman pergerakan / pembelian stok
  const recordedProductIds = useMemo(() => {
    const ids = new Set<string>();
    for (const m of docPayload.stockMovements || []) ids.add(m.productId);
    for (const pr of docPayload.purchaseRecords || []) ids.add(pr.productId);
    return ids;
  }, [docPayload.stockMovements, docPayload.purchaseRecords]);

  const hasRecordedStock = (productId: string) => recordedProductIds.has(productId);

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
    actionLink?: { label: string; onTrigger: () => void };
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
  const [riwayatFilter, setRiwayatFilter] = useState<RiwayatFilter>('semua');
  const [riwayatSearch, setRiwayatSearch] = useState<string>('');
  const deferredRiwayatSearch = useDeferredValue(riwayatSearch);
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

  const [mountedLazySheets, setMountedLazySheets] = useState({
    catat: false,
    receipt: false,
    receiptReview: false,
    exportSheet: false,
    pack: false,
    katalogFilter: false,
    stokFilter: false,
    catatFilter: false,
    riwayatFilter: false,
    timelineFilter: false,
    modals: false,
  });

  // Mobile bottom navigation dock remains persistently accessible across primary screens.
  const isDockHiddenOnScroll = false;

  const mergeIncrementalEvents = (base: readonly ApiEvent[], incoming: readonly ApiEvent[]): ApiEvent[] => {
    if (incoming.length === 0) return base as ApiEvent[];
    const bySeq = new Map<number, ApiEvent>();
    for (const event of base) bySeq.set(Number(event.seq), event);
    for (const event of incoming) bySeq.set(Number(event.seq), event);
    return Array.from(bySeq.values()).sort((a, b) => Number(a.seq) - Number(b.seq));
  };

  const fetchAuthoritativeSnapshot = async (): Promise<{ payload: TokoSakalaPayload; lastSeq: number; events: ApiEvent[] }> => {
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
        let sessionOk = initialAuthenticated;
        if (!initialAuthenticated) {
          const sessionStatus = await checkOwnerSessionStatus();
          if (cancelled) return;
          setOwnerAuthPreviewMode(sessionStatus.previewMode);
          sessionOk = sessionStatus.ok;
        }
        if (sessionOk) {
          const snapshot = await fetchAuthoritativeSnapshot();
          if (cancelled) return;
          queryClient.setQueryData(TOKO_LEDGER_QUERY_KEY, snapshot);
          setDocPayload(snapshot.payload);
          setLedgerEvents(snapshot.events);
          setLastLoadedSeq(snapshot.lastSeq);
          if ((snapshot.payload.closedPeriods?.length ?? 0) > 0 && !hasInitializedPostCloseFilterRef.current) {
            hasInitializedPostCloseFilterRef.current = true;
            setKatalogStockFilter('TERSEDIA');
            setShowOutOfStockInCek(false);
          }
          setServerDataLoaded(true);
          setOwnerAuthenticated(true);
          setSyncStatus(s => ({ ...s, isSyncing: false, lastSyncedAt: new Date().toISOString(), lastError: null }));
        } else {
          setOwnerAuthenticated(false);
          setSyncStatus(s => ({ ...s, isSyncing: false, lastError: null }));
        }
      } catch (error) {
        if (!cancelled) {
          if (error instanceof ApiError && error.status === 401) {
            setOwnerAuthenticated(false);
          } else {
            setOwnerAuthenticated(initialAuthenticated);
          }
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
  }, [initialAuthenticated, queryClient]);

  useEffect(() => {
    if (!ownerAuthenticated || !serverDataLoaded) return;
    const prefetchWave1 = () => {
      void import('@/components/ui/CatatBottomSheet');
      void import('@/components/ResponsiveSheetImpl');
      void import('@/screens/AppModals');
      void import('@/screens/LaporanScreen');
      void import('@/screens/RiwayatScreen');
    };
    const prefetchWave2 = () => {
      void import('@/components/ui/ReportsChartCard');
      void import('@/components/PeriodManagementPanel');
      void import('@/components/DepositCyclesView');
      void import('@/screens/BiayaScreen');
      void import('@/components/SetoranCausalPanel');
      void import('@/components/ui/ReceiptReviewSheet');
      void import('@/storage/sampleData');
    };
    if (typeof window !== 'undefined') {
      const idleWin = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      if (typeof idleWin.requestIdleCallback === 'function') {
        const id1 = idleWin.requestIdleCallback(prefetchWave1, { timeout: 1000 });
        const id2 = idleWin.requestIdleCallback(prefetchWave2, { timeout: 2400 });
        return () => {
          idleWin.cancelIdleCallback?.(id1);
          idleWin.cancelIdleCallback?.(id2);
        };
      }
      const timer1 = window.setTimeout(prefetchWave1, 450);
      const timer2 = window.setTimeout(prefetchWave2, 1200);
      return () => {
        window.clearTimeout(timer1);
        window.clearTimeout(timer2);
      };
    }
    return undefined;
  }, [ownerAuthenticated, serverDataLoaded]);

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
      if ((snapshot.payload.closedPeriods?.length ?? 0) > 0 && !hasInitializedPostCloseFilterRef.current) {
        hasInitializedPostCloseFilterRef.current = true;
        setKatalogStockFilter('TERSEDIA');
        setShowOutOfStockInCek(false);
      }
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
      hasInitializedPostCloseFilterRef.current = false;
      setKatalogStockFilter('SEMUA');
      setShowOutOfStockInCek(false);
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
      if ((snapshot.payload.closedPeriods?.length ?? 0) > 0 && !hasInitializedPostCloseFilterRef.current) {
        hasInitializedPostCloseFilterRef.current = true;
        setKatalogStockFilter('TERSEDIA');
        setShowOutOfStockInCek(false);
      }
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
      events: ledgerEventsRef.current,
    });
    setDocPayload(nextPayload);

    try {
      stage = 'Memuat data toko';
      const baseEvents = ledgerEventsRef.current;
      const deltaBefore = await readEvents(activeSeq);
      const remote = mergeIncrementalEvents(baseEvents, deltaBefore);
      const remoteLastSeq = remote.reduce((max, event) => Math.max(max, Number(event.seq)), 0);
      observedSeq = remoteLastSeq;

      stage = 'Membandingkan versi data';
      if (remoteLastSeq !== activeSeq) {
        const latestPayload = eventsToPayload(remote.map(toLedgerEvent));
        docPayloadRef.current = latestPayload;
        ledgerEventsRef.current = remote;
        lastLoadedSeqRef.current = remoteLastSeq;
        queryClient.setQueryData(TOKO_LEDGER_QUERY_KEY, {
          payload: latestPayload,
          lastSeq: remoteLastSeq,
          events: remote,
        });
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
      const deltaAfter = await readEvents(activeSeq);
      const verifiedRemote = mergeIncrementalEvents(remote, deltaAfter);
      const verification = attemptedEvents.length > 0
        ? classifyTransactionRecovery(attemptedEvents, verifiedRemote)
        : 'COMMITTED';
      const verifiedPayload = eventsToPayload(verifiedRemote.map(toLedgerEvent));
      const verifiedLastSeq = verifiedRemote.reduce((max, event) => Math.max(max, Number(event.seq)), 0);
      observedSeq = verifiedLastSeq;
      docPayloadRef.current = verifiedPayload;
      ledgerEventsRef.current = verifiedRemote;
      lastLoadedSeqRef.current = verifiedLastSeq;
      queryClient.setQueryData(TOKO_LEDGER_QUERY_KEY, {
        payload: verifiedPayload,
        lastSeq: verifiedLastSeq,
        events: verifiedRemote,
      });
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
          const deltaLatest = await readEvents(activeSeq);
          const latest = mergeIncrementalEvents(ledgerEventsRef.current, deltaLatest);
          const latestSeq = latest.reduce((max, event) => Math.max(max, Number(event.seq)), 0);
          observedSeq = latestSeq;
          const latestPayload = eventsToPayload(latest.map(toLedgerEvent));
          docPayloadRef.current = latestPayload;
          ledgerEventsRef.current = latest;
          lastLoadedSeqRef.current = latestSeq;
          queryClient.setQueryData(TOKO_LEDGER_QUERY_KEY, {
            payload: latestPayload,
            lastSeq: latestSeq,
            events: latest,
          });
          setDocPayload(latestPayload);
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
          const deltaLatest = await readEvents(activeSeq);
          const latest = mergeIncrementalEvents(ledgerEventsRef.current, deltaLatest);
          const recovery = classifyTransactionRecovery(attemptedEvents, latest);
          const latestPayload = eventsToPayload(latest.map(toLedgerEvent));
          const latestSeq = latest.reduce((max, event) => Math.max(max, Number(event.seq)), 0);
          observedSeq = latestSeq;
          docPayloadRef.current = latestPayload;
          ledgerEventsRef.current = latest;
          lastLoadedSeqRef.current = latestSeq;
          queryClient.setQueryData(TOKO_LEDGER_QUERY_KEY, {
            payload: latestPayload,
            lastSeq: latestSeq,
            events: latest,
          });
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
      const friendlyErrorMessage =
        error instanceof ApiError
          ? error.code === 'TS_CLOSED_PERIOD_MUTATION_BLOCKED'
            ? 'Transaksi masuk dalam periode terkunci. Pilih tanggal periode berjalan atau gunakan Koreksi Catatan di menu Laporan.'
            : error.code === 'TS_CLOSED_PERIOD_OVERLAP'
            ? 'Rentang periode bertumpang-tindih dengan periode terkunci lain.'
            : error.code === 'TS_CLOSED_PERIOD_INVALID_RANGE' || error.code === 'TS_CLOSED_PERIOD_INVALID'
            ? 'Rentang waktu tutup periode belum valid.'
            : error.code === 'TS_CLOSED_PERIOD_IMMUTABLE'
            ? 'Snapshot periode yang sudah ditutup bersifat permanen.'
            : error.code.startsWith('TS_CORRECTION_')
            ? 'Referensi sumber koreksi belum lengkap atau sudah tidak aktif.'
            : error.message
          : error instanceof Error
          ? error.message
          : 'Periksa koneksi lalu coba lagi.';
      showToast(`Gagal menyimpan: ${friendlyErrorMessage}`);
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
    const { seedSampleData } = await import('@/storage/sampleData');
    const nextPayload = seedSampleData(docPayload);
    const ok = await executeSaveTransaction(nextPayload, 'Data contoh');
    if (ok) {
      showToast('Data contoh 1 minggu (25 barang) berhasil dimuat!');
    }
  };

  const handleConfirmDeleteSample = async () => {
    const { removeSampleData } = await import('@/storage/sampleData');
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
          el.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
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
    setNewProdDiscountDay(null);
    setNewProdDiscountPerUnit('');
    setNewProdInitialStock('');
    setEditOriginalStockUnits(0);
    setEditStockDirty(false);
    setReceiptPackSizeCheck(false);
    setReceiptSingleImageDraft(null);
    setReceiptSingleSourceMoney(null);
    setReceiptSingleMeta(null);
  };

  const closeAddProductModal = () => {
    resetProductModalFields();
    setShowAddProductModal(false);
  };

  const openAddProductModal = () => {
    resetProductModalFields();
    setShowAddProductModal(true);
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
      setNewProdCostPerPack(item.modalPerKemasan && item.modalPerKemasan > 0 ? String(item.modalPerKemasan) : '');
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

  const handleSaveReceiptBatch = async (
    result: ReceiptSaveResult,
    draft: ReceiptReviewDraft,
  ): Promise<boolean> => {
    const todayKey = toLocalDateKey();
    const safeDateKey = draft.receiptDateKey && draft.receiptDateKey <= todayKey
      ? draft.receiptDateKey
      : todayKey;
    const referenceIso =
      result.nextPayload.stockMovements[0]?.occurredAt ||
      (safeDateKey === todayKey
        ? new Date().toISOString()
        : new Date(`${safeDateKey}T12:00:00`).toISOString());

    const dateCheck = assertTransactionDateAllowed(docPayload.closedPeriods, referenceIso, 'Nota belanja');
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
    if (sellingPrice <= 0) {
      showToast('Isi harga jual per pcs (lebih dari Rp 0).');
      return;
    }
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

    const isReceiptPurchaseSave = Boolean(receiptSingleMeta && !editingProductId && totalUnitsFromPacks > 0);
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
      const receiptDateCheck = assertTransactionDateAllowed(docPayload.closedPeriods, receiptOccurredAt, 'Nota produk baru');
      if (!receiptDateCheck.ok) {
        showToast(receiptDateCheck.message);
        return;
      }
      if (!newProdIsCostUnknown && costPerPack !== null && costPerPack > 0 && !receiptSingleSourceMoney) {
        showToast('Pilih sumber uang belanja dulu: Uang Laci Kasir atau Modal Luar Laci.');
        return;
      }
    }

    const nextProducts = editingProductId
      ? (docPayload.products || []).some((p) => p.id === editingProductId)
        ? (docPayload.products || []).map((p) => (p.id === editingProductId ? savedProduct : p))
        : [...(docPayload.products || []), savedProduct]
      : [...(docPayload.products || []), savedProduct];

    let openingPurchases: PurchaseRecord[] = [];
    let openingMovement: StockMovementRecord[] = [];

    let stockDeltaOnEdit = 0;
    if (editingProductId) {
      const targetStockUnits = editStockDirty ? totalUnitsFromPacks : editOriginalStockUnits;
      stockDeltaOnEdit = targetStockUnits - editOriginalStockUnits;
      if (editStockDirty && stockDeltaOnEdit !== 0) {
        const nowEditIso = new Date().toISOString();
        const editDateCheck = assertTransactionDateAllowed(docPayload.closedPeriods, nowEditIso, 'Penyesuaian stok produk');
        if (!editDateCheck.ok) {
          showToast(editDateCheck.message);
          return;
        }
        if (stockDeltaOnEdit > 0) {
          openingMovement = [{
            id: `mov-edit-add-${savedProduct.id}-${Date.now()}`,
            occurredAt: nowEditIso,
            productId: savedProduct.id,
            type: 'IN_PURCHASE',
            quantity: stockDeltaOnEdit,
            unit: 'pcs',
            notes: `Penyesuaian Ubah Produk: ${newProdPurchasePacks} ${normalizedUnit} (+${stockDeltaOnEdit} pcs)`,
          }];
        } else {
          openingMovement = [{
            id: `mov-edit-sub-${savedProduct.id}-${Date.now()}`,
            occurredAt: nowEditIso,
            productId: savedProduct.id,
            type: 'LOSS_UNKNOWN',
            quantity: Math.abs(stockDeltaOnEdit),
            unit: 'pcs',
            notes: `Penyesuaian Ubah Produk: ${newProdPurchasePacks} ${normalizedUnit} (-${Math.abs(stockDeltaOnEdit)} pcs, bukan penjualan)`,
          }];
        }
      }
    } else if (isReceiptPurchaseSave) {
      const trimmedSupplier = receiptSingleMeta?.supplierName?.trim() || '';
      const supplierSuffix = trimmedSupplier ? ` · ${trimmedSupplier}` : '';
      const unitDesc = newProdPreset === 'Eceran (1 pcs)' || packSize === 1
        ? 'pcs'
        : `${newProdUnit || newProdPreset} (@${packSize} pcs)`;
      const knownTotalCost = !newProdIsCostUnknown && costPerPack !== null && costPerPack > 0
        ? Math.max(1, newProdPurchasePacks) * costPerPack
        : 0;
      if (knownTotalCost > 0 && receiptSingleSourceMoney) {
        openingPurchases = [{
          id: `purch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          occurredAt: receiptOccurredAt,
          productId: savedProduct.id,
          packs: Math.max(1, newProdPurchasePacks),
          unitsPerPack: packSize,
          totalCost: knownTotalCost,
          sourceMoney: receiptSingleSourceMoney,
          ...(trimmedSupplier ? { receiptRef: trimmedSupplier.slice(0, 60) } : {}),
        }];
      }
      openingMovement = [{
        id: `mov-rcpt-${savedProduct.id}-${Date.now()}`,
        occurredAt: receiptOccurredAt,
        productId: savedProduct.id,
        type: 'IN_PURCHASE',
        quantity: totalUnitsFromPacks,
        unit: 'pcs',
        notes: knownTotalCost > 0
          ? `Nota${supplierSuffix}: ${newProdPurchasePacks} ${unitDesc}`
          : `Nota${supplierSuffix}: ${newProdPurchasePacks} ${unitDesc} (modal belum diketahui)`,
      }];
    } else if (initialStockUnits > 0) {
      const nowInitIso = new Date().toISOString();
      const initDateCheck = assertTransactionDateAllowed(docPayload.closedPeriods, nowInitIso, 'Stok awal produk');
      if (!initDateCheck.ok) {
        showToast(initDateCheck.message);
        return;
      }
      openingMovement = [{
        id: `mov-init-${savedProduct.id}-${Date.now()}`,
        occurredAt: nowInitIso,
        productId: savedProduct.id,
        type: 'CHECK_ADJUSTMENT',
        quantity: initialStockUnits,
        unit: 'pcs',
        notes: `Stok awal fisik saat daftar produk: ${initialStockUnits} pcs`,
      }];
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

  const commitStockCheckEntries = async (
    entries: Array<[string, number | null]>,
    options?: { singleItemToast?: boolean }
  ) => {
    const nowIso = new Date().toISOString();
    if (entries.length === 0) {
      showToast('Belum ada item sisa fisik yang diisi untuk disimpan.');
      return;
    }
    const checkDateGuard = assertTransactionDateAllowed(docPayload.closedPeriods, nowIso, 'Cek sisa stok');
    if (!checkDateGuard.ok) {
      showToast(checkDateGuard.message);
      return;
    }

    const newMovements: typeof docPayload.stockMovements = [];
    const newSales: typeof docPayload.salesRecords = [];
    let totalPcsSold = 0;
    let totalSalesRevenue = 0;
    let totalCogs = 0;
    let itemsCounted = 0;
    let openingStockCount = 0;
    let lastSingleSummary: { name: string; sold: number; revenue: number; price: number; physical: number; isInitial: boolean } | null = null;

    for (const [pId, count] of entries) {
      if (count === null || count === undefined) continue;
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

      let soldUnitsForItem = 0;
      let salesValueForItem = 0;

      // Penjualan HANYA dihitung jika barang BUKAN stok awal dan physicalCount < currentAvailable
      if (!isInitial && physicalCount < currentAvailable) {
        soldUnitsForItem = currentAvailable - physicalCount;
        salesValueForItem = soldUnitsForItem * prod.sellingPricePerUnit;
        const latestUnitCost = getProductAverageUnitCost(pId, docPayload, catalogList);

        totalPcsSold += soldUnitsForItem;
        totalSalesRevenue += salesValueForItem;
        if (latestUnitCost !== null) {
          totalCogs += soldUnitsForItem * latestUnitCost;
        }

        newSales.push({
          id: `sale-${pId}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          occurredAt: nowIso,
          productId: pId,
          soldUnits: soldUnitsForItem,
          unitSellingPrice: prod.sellingPricePerUnit,
          totalSalesValue: salesValueForItem,
          isCalculatedFromStockCheck: true,
        });
      }

      lastSingleSummary = {
        name: prod.name,
        sold: soldUnitsForItem,
        revenue: salesValueForItem,
        price: prod.sellingPricePerUnit,
        physical: physicalCount,
        isInitial,
      };
    }

    if (itemsCounted === 0) {
      showToast('Belum ada item sisa fisik yang diisi untuk disimpan.');
      return;
    }

    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      stockMovements: [...newMovements, ...docPayload.stockMovements],
      salesRecords: [...newSales, ...docPayload.salesRecords],
    };

    const ok = await executeSaveTransaction(
      nextPayload,
      itemsCounted === 1 && lastSingleSummary
        ? lastSingleSummary.sold > 0
          ? lastSingleSummary.price > 0
            ? `Tersimpan · ${lastSingleSummary.name} terjual ${lastSingleSummary.sold} pcs (+Rp ${new Intl.NumberFormat('id-ID').format(lastSingleSummary.revenue)})`
            : `Tersimpan · ${lastSingleSummary.name} terjual ${lastSingleSummary.sold} pcs (isi harga jual agar nominal Rp muncul)`
          : lastSingleSummary.isInitial
          ? `Tersimpan · Stok awal ${lastSingleSummary.name}: ${lastSingleSummary.physical} pcs`
          : `Tersimpan · ${lastSingleSummary.name} pas (${lastSingleSummary.physical} pcs)`
        : `Pemeriksaan sisa stok (${itemsCounted} barang)`
    );

    if (ok) {
      const savedIds = new Set(entries.map(([pId]) => pId));

      // Bersihkan draft yang sudah tersimpan agar tidak memunculkan tombol simpan ganda
      setStockCounts((prev) => {
        const next = { ...prev };
        savedIds.forEach((pId) => {
          delete next[pId];
        });
        return next;
      });
      setDiscountCounts((prev) => {
        const next = { ...prev };
        savedIds.forEach((pId) => {
          delete next[pId];
        });
        return next;
      });

      const newlyChecked = new Set(checkedTodayIds);
      savedIds.forEach((pId) => newlyChecked.add(pId));
      setCheckedTodayIds(newlyChecked);

      if (!options?.singleItemToast && itemsCounted > 1) {
        let notes = '';
        if (openingStockCount > 0) {
          notes = `${openingStockCount} barang disimpan sebagai stok awal. Penjualan mulai dihitung pada cek berikutnya.${totalPcsSold > 0 ? ` ${totalPcsSold} pcs terjual dari barang lain.` : ''}`;
        } else if (totalPcsSold > 0) {
          notes = `${totalPcsSold} pcs terjual dihitung otomatis dari selisih catatan dan fisik.`;
        } else {
          notes = 'Sisa fisik sesuai atau lebih besar dari catatan. Tidak ada penjualan yang dihitung.';
        }

        const freshSummary = runStoreFinancialEngine(nextPayload, catalogList);
        setSaveResultModal({
          isOpen: true,
          title: 'Hasil Cek Sisa Stok Disimpan',
          itemsChecked: itemsCounted,
          unitsSold: totalPcsSold,
          salesRevenue: totalSalesRevenue,
          cogsKnown: totalCogs,
          grossProfit: totalSalesRevenue - totalCogs,
          certainty: freshSummary.certainty,
          notes,
        });
      }

      if (typeof window !== 'undefined') {
        window.history.replaceState(
          { screen: 'stok', committed: 'stock_check' },
          '',
          window.location.pathname + window.location.search
        );
      }
    }
  };

  const handleSaveStockCheck = async () => {
    const entries = Object.entries(stockCounts).filter(
      ([_, count]) => count !== null && count !== undefined
    );
    await commitStockCheckEntries(entries, { singleItemToast: entries.length === 1 });
  };

  const handleSaveSingleStockCheck = async (productId: string) => {
    const count = stockCounts[productId];
    if (count === null || count === undefined) return;
    await commitStockCheckEntries([[productId, count]], { singleItemToast: true });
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
    const freshNowIso = new Date().toISOString();
    const occurredAt =
      selectedDateTab === 'HARI_INI' ? freshNowIso : depositDateIso || freshNowIso;
    const depositDateCheck = assertTransactionDateAllowed(docPayload.closedPeriods, occurredAt, 'Setoran mitra');
    if (!depositDateCheck.ok) {
      showToast(depositDateCheck.message);
      return;
    }
    const depositItem: DepositRecord = {
      id: `dep-${Date.now()}`,
      occurredAt,
      expectedAmount: expected,
      receivedAmount: actualReceived,
      discrepancy,
      notes: depositNote.trim() ? `${depositDate} - ${depositNote.trim()}` : depositDate,
    };

    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      deposits: [depositItem, ...docPayload.deposits],
    };

    const ok = await executeSaveTransaction(nextPayload, 'Setoran mitra');
    if (ok) {
      const updatedCycles = buildDepositCycles(nextPayload, catalogList, occurredAt);
      const savedCycle = updatedCycles.find((c) => c.depositId === depositItem.id);
      const depositNumber = savedCycle?.cycleNumber ?? (docPayload.deposits?.length || 0) + 1;
      setActiveReceiptData(
        savedCycle
          ? buildReceiptDataForDepositCycle(savedCycle)
          : {
              depositNumber,
              occurredAt: depositItem.occurredAt,
              expectedAmount: expected,
              receivedAmount: actualReceived,
              discrepancy,
              grossSalesAfterDiscount: storeSummary.untungKotor.min,
              otherIncomeTotal: storeSummary.otherIncomeTotal,
              expensesLaci: storeSummary.expensesLaci,
              expensesOperational: storeSummary.expensesOperational,
              discountManual: storeSummary.discountTotal.max,
              sisaBarangRetail: storeSummary.sisaBarangRetail,
              omzetBersih: storeSummary.omzetBersih.min,
              saldoAkhirToko: storeSummary.saldoAkhirToko,
              notes: depositItem.notes,
            }
      );
      setShowReceiptSheet(true);
      setDepositNote('');
      setShowDepositNoteInput(false);
      setReceivedAmountInput(null);
      if (selectedDateTab === 'HARI_INI') {
        setDepositDateIso(new Date().toISOString());
      }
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
    const expenseDateCheck = assertTransactionDateAllowed(docPayload.closedPeriods, targetIso, 'Biaya operasional');
    if (!expenseDateCheck.ok) {
      showToast(expenseDateCheck.message);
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
    const purchaseDateCheck = assertTransactionDateAllowed(docPayload.closedPeriods, params.occurredAt, 'Belanja restok');
    if (!purchaseDateCheck.ok) {
      showToast(purchaseDateCheck.message);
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
    const damageDateCheck = assertTransactionDateAllowed(docPayload.closedPeriods, params.occurredAt, 'Barang rusak');
    if (!damageDateCheck.ok) {
      showToast(damageDateCheck.message);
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
    const wdDateCheck = assertTransactionDateAllowed(docPayload.closedPeriods, params.occurredAt, 'Pengambilan pemilik');
    if (!wdDateCheck.ok) {
      showToast(wdDateCheck.message);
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
    const incDateCheck = assertTransactionDateAllowed(docPayload.closedPeriods, targetIso, 'Pemasukan lain');
    if (!incDateCheck.ok) {
      showToast(incDateCheck.message);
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

  const handleSaveWithdrawal = async () => {
    const nominal = parseRupiahInput(withdrawAmountStr);
    if (nominal <= 0) {
      showToast('Nominal pengambilan harus lebih besar dari Rp 0.');
      return;
    }

    const nowIso = new Date().toISOString();
    const wdDateCheck = assertTransactionDateAllowed(docPayload.closedPeriods, nowIso, 'Pengambilan pemilik');
    if (!wdDateCheck.ok) {
      showToast(wdDateCheck.message);
      return;
    }

    const newWd: OwnerWithdrawalRecord = {
      id: `wd-${Date.now()}`,
      occurredAt: nowIso,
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
    showSakalaToast(msg);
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
      showSakalaToast(`Nominal Rp ${formatted} disalin ke papan klip.`, {
        tone: 'success',
        duration: 5500,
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
      showSakalaToast('Tombol simpan diringkas ke tepi kanan. Ketuk untuk membuka lagi.', { tone: 'info' });
    },
    onHold: () => {
      setShowFabActionSheet(true);
    },
  });

  const anyAppModalFlagOpen = Boolean(
    showDateModal ||
    bentoPeekBucket ||
    showFabActionSheet ||
    showPurchaseDateModal ||
    showAmountModal ||
    showDiscrepancyModal ||
    showAddProductModal ||
    showQuickRestokModal ||
    showCalculationWhyModal ||
    saveResultModal?.isOpen ||
    detailModal ||
    showItemsBreakdownModal ||
    showPriceCheckModal ||
    showWithdrawModal ||
    directCorrectionTarget ||
    showRingkasanDatePicker ||
    showDeleteSampleModal ||
    showCartSheet ||
    showKatalogFilterSheet ||
    showStokFilterSheet ||
    showCatatFilterSheet ||
    showRiwayatFilterSheet ||
    showTimelineFilterSheet ||
    showPackPickerSheet ||
    confirmActionSheet ||
    showSavedChecksSheet ||
    showDepositNoteInput ||
    showTimelineSheet
  );

  const isAnyOverlayOpen = Boolean(
    anyAppModalFlagOpen ||
    showCatatSheet ||
    showReceiptSheet ||
    showNotificationsSheet ||
    showReviewChecklistSheet ||
    exportSheetMode !== null ||
    showReceiptReviewSheet ||
    selectedCatalogProductDetail ||
    quickPriceTarget
  );

  useLenisSmoothScroll({
    enabled: ownerSessionChecked && ownerAuthenticated,
    paused: isAnyOverlayOpen,
  });

  useEffect(() => {
    setMountedLazySheets((prev) => {
      const nextCatat = prev.catat || showCatatSheet;
      const nextReceipt = prev.receipt || showReceiptSheet;
      const nextReceiptReview = prev.receiptReview || showReceiptReviewSheet;
      const nextExportSheet = prev.exportSheet || exportSheetMode !== null;
      const nextPack = prev.pack || showPackPickerSheet;
      const nextKatalogFilter = prev.katalogFilter || showKatalogFilterSheet;
      const nextStokFilter = prev.stokFilter || showStokFilterSheet;
      const nextCatatFilter = prev.catatFilter || showCatatFilterSheet;
      const nextRiwayatFilter = prev.riwayatFilter || showRiwayatFilterSheet;
      const nextTimelineFilter = prev.timelineFilter || showTimelineFilterSheet;
      const nextModals = prev.modals || anyAppModalFlagOpen;
      if (
        nextCatat === prev.catat &&
        nextReceipt === prev.receipt &&
        nextReceiptReview === prev.receiptReview &&
        nextExportSheet === prev.exportSheet &&
        nextPack === prev.pack &&
        nextKatalogFilter === prev.katalogFilter &&
        nextStokFilter === prev.stokFilter &&
        nextCatatFilter === prev.catatFilter &&
        nextRiwayatFilter === prev.riwayatFilter &&
        nextTimelineFilter === prev.timelineFilter &&
        nextModals === prev.modals
      ) {
        return prev;
      }
      return {
        catat: nextCatat,
        receipt: nextReceipt,
        receiptReview: nextReceiptReview,
        exportSheet: nextExportSheet,
        pack: nextPack,
        katalogFilter: nextKatalogFilter,
        stokFilter: nextStokFilter,
        catatFilter: nextCatatFilter,
        riwayatFilter: nextRiwayatFilter,
        timelineFilter: nextTimelineFilter,
        modals: nextModals,
      };
    });
  }, [
    showCatatSheet,
    showReceiptSheet,
    showReceiptReviewSheet,
    exportSheetMode,
    showPackPickerSheet,
    showKatalogFilterSheet,
    showStokFilterSheet,
    showCatatFilterSheet,
    showRiwayatFilterSheet,
    showTimelineFilterSheet,
    anyAppModalFlagOpen,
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
    const fmt = (val: number) => `${val < 0 ? '-' : ''}Rp ${new Intl.NumberFormat('id-ID').format(Math.abs(Math.round(val)))}`;
    const summaryText = [
      `Laporan Toko Sakala (${laporanPeriodCapsuleLabel})`,
      `• Barang Terjual (Kotor): ${fmt(ringkasanData.grossSales.min)}`,
      `• Pemasukan Lain: ${fmt(ringkasanData.otherIncomeTotal)}`,
      `• Biaya Operasional (+ Diskon Manual): ${fmt(ringkasanData.expensesTotal)}`,
      ...(ringkasanData.damageUnits > 0
        ? [`• Barang Rusak (${ringkasanData.damageUnits} pcs): ${fmt(ringkasanData.damageLossRetailTotal)}`]
        : []),
      `• Sisa Barang: ${fmt(ringkasanData.sisaBarangRetail)}`,
      `• Omzet Bersih / Setoran Seharusnya: ${fmt(ringkasanData.omzetBersih.min)}`,
      `• Setoran Mitra: ${fmt(ringkasanData.depositsTotal)}`,
      `• Saldo Akhir Toko: ${fmt(ringkasanData.saldoAkhirToko)}`,
      `• Uang Kas di Tangan: ${fmt(ringkasanData.cashInHandPure)}`,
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
        const prod = catalogById.get(p.productId);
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
        const prod = catalogById.get(m.productId);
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
  }, [docPayload, catalogById]);

  // 3. Riwayat Transaksi Lengkap
  const allHistoryItems = useMemo<UnifiedHistoryItem[]>(() => {
    const list: UnifiedHistoryItem[] = [];
    const salesByProductAndTime = new Map<string, (typeof docPayload.salesRecords)[number]>();
    (docPayload.salesRecords || []).forEach((sale) => {
      salesByProductAndTime.set(`${sale.productId}::${sale.occurredAt}`, sale);
    });

    // Belanja
    (docPayload.purchaseRecords || []).forEach((p) => {
      const prod = catalogById.get(p.productId);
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

    const pairedSaleIds = new Set<string>();

    (docPayload.stockMovements || []).forEach((m) => {
      const prod = catalogById.get(m.productId);
      const t = Date.parse(m.occurredAt);
      if (m.type === 'CHECK_ADJUSTMENT') {
        const relatedSale = salesByProductAndTime.get(`${m.productId}::${m.occurredAt}`);
        if (relatedSale) pairedSaleIds.add(relatedSale.id);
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
          typeLabel: relatedSale ? 'Terjual' : isInitialCheck ? 'Stok Awal' : 'Cek Stok',
          summary: `${prod?.name || 'Barang'}: sisa ${m.quantity} pcs${relatedSale ? ` · terjual ${relatedSale.soldUnits} pcs` : ''}`,
          nominal: relatedSale?.totalSalesValue ?? 0,
          nominalText: relatedSale
            ? `+Rp ${new Intl.NumberFormat('id-ID').format(relatedSale.totalSalesValue)}`
            : isInitialCheck
            ? 'Stok awal'
            : '0 terjual',
          detailTitle: relatedSale ? `Rincian Penjualan: ${prod?.name || 'Barang'}` : `Rincian Cek Stok: ${prod?.name || 'Barang'}`,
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
        const unitSell = prod?.sellingPricePerUnit ?? 0;
        const retailLoss = m.quantity * unitSell;
        const fmtRp = new Intl.NumberFormat('id-ID').format(retailLoss);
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
          nominal: retailLoss,
          nominalText: retailLoss > 0 ? `-Rp ${fmtRp}` : `-${m.quantity} pcs`,
          detailTitle: `Rincian Barang Rusak: ${prod?.name || 'Barang'}`,
          detailFormula: 'Nilai harga jual = jumlah rusak × harga jual satuan',
          detailRows: [
            { label: 'Barang', value: prod?.name || m.productId },
            { label: 'Jumlah rusak', value: `${m.quantity} pcs`, isHighlight: true },
            { label: 'Nilai harga jual', value: retailLoss > 0 ? `Rp ${fmtRp}` : 'Belum ada harga jual' },
            { label: 'Alasan', value: m.notes || 'Rusak/cacat fisik' },
          ],
          detailNote: 'Mengurangi stok fisik rak. Dihitung senilai harga jual barang di Laporan & Siklus Setoran.',
        });
      }
    });

    // Penjualan yang dipulihkan manual tanpa cek stok pasangannya tetap tampil sebagai Terjual
    (docPayload.salesRecords || []).forEach((s) => {
      if (pairedSaleIds.has(s.id)) return;
      const prod = catalogById.get(s.productId);
      const t = Date.parse(s.occurredAt);
      list.push({
        id: s.id,
        rawId: s.id,
        recordType: 'stock',
        isSample: s.isSample ?? false,
        time: s.occurredAt,
        timeMs: t,
        type: 'cek stok',
        typeLabel: 'Terjual',
        summary: `${prod?.name || 'Barang'}: terjual ${s.soldUnits} pcs`,
        nominal: s.totalSalesValue,
        nominalText: `+Rp ${new Intl.NumberFormat('id-ID').format(s.totalSalesValue)}`,
        detailTitle: `Rincian Penjualan: ${prod?.name || 'Barang'}`,
        detailFormula: 'Penjualan = terjual × harga jual satuan',
        detailRows: [
          { label: 'Barang', value: prod?.name || s.productId },
          { label: 'Terjual dihitung', value: `${s.soldUnits} pcs`, isHighlight: true },
          { label: 'Penjualan terhitung', value: `Rp ${new Intl.NumberFormat('id-ID').format(s.totalSalesValue)}` },
        ],
        detailNote: 'Catatan penjualan terpulihkan dan dihitung dalam riwayat transaksi.',
      });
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
        detailNote: e.sourceMoney === 'LACI' ? 'Biaya dari laci kasir mengurangi kewajiban setoran mitra.' : 'Biaya pribadi tidak mengurangi setoran kasir.',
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
        detailNote: 'Menambah Saldo Akhir Toko dan Setoran Seharusnya.',
      });
    });

    // Setoran (disinkronkan dengan hasil rekonsiliasi siklus agar angka Seharusnya & Selisih selalu akurat)
    const cycleByDepId = new Map(
      depositCycles.filter((c) => Boolean(c.depositId)).map((c) => [c.depositId as string, c])
    );
    (docPayload.deposits || []).forEach((d, idx) => {
      const matchedCycle = cycleByDepId.get(d.id);
      const authExpected = matchedCycle?.expectedDeposit ?? d.expectedAmount;
      const authDiscrepancy = d.receivedAmount - authExpected;
      const depositNum = matchedCycle?.cycleNumber ?? idx + 1;
      const statusTxt =
        authDiscrepancy === 0 ? 'Cocok' : authDiscrepancy < 0 ? 'Kurang' : 'Lebih';
      list.push({
        id: d.id,
        rawId: d.id,
        recordType: 'deposit',
        correctionTarget: { type: 'DEPOSIT', targetId: d.id, title: `Setoran ke-${depositNum}` },
        isSample: d.isSample ?? false,
        time: d.occurredAt,
        timeMs: Date.parse(d.occurredAt),
        type: 'setoran',
        typeLabel: 'Setoran',
        summary: `Setoran ke-${depositNum} (${statusTxt})`,
        nominal: d.receivedAmount,
        nominalText: `Rp ${new Intl.NumberFormat('id-ID').format(d.receivedAmount)}`,
        detailTitle: `Rincian Setoran ke-${depositNum}`,
        detailFormula: 'Selisih = Diterima − Seharusnya',
        detailRows: [
          { label: 'Setoran seharusnya', value: `Rp ${new Intl.NumberFormat('id-ID').format(authExpected)}` },
          { label: 'Uang fisik diterima', value: `Rp ${new Intl.NumberFormat('id-ID').format(d.receivedAmount)}`, isHighlight: true },
          {
            label: 'Selisih penyerahan',
            value: `${authDiscrepancy > 0 ? '+' : ''}Rp ${new Intl.NumberFormat('id-ID').format(authDiscrepancy)}`,
            isNegative: authDiscrepancy < 0,
          },
        ],
        detailNote: 'Penyerahan uang tunai dari mitra ke pemilik toko.',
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
        detailNote: 'Pengambilan pemilik dicatat terpisah dari biaya operasional dan setoran mitra.',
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
            const relatedEvent = eventsById.get(id);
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

    return list.map((item) => {
      const lookupId = item.rawId || item.id;
      const findings = forensicReport.findingsByRecordId.get(lookupId);
      if (!findings || findings.length === 0) return item;
      const top =
        findings.find((f) => f.severity === 'CRITICAL') ??
        findings.find((f) => f.severity === 'WARNING') ??
        findings[0];
      return {
        ...item,
        forensicFlag: {
          severity: top.severity,
          code: top.code,
          title: top.title,
          message: top.message,
          quarantined: top.quarantined,
        },
        detailRows: [
          ...item.detailRows,
          {
            label: top.quarantined ? 'Audit Forensik (Dikarantina)' : 'Catatan Audit Forensik',
            value: top.title,
            isNegative: top.severity === 'CRITICAL',
          },
        ],
        detailNote: item.detailNote ? `${item.detailNote} · Audit: ${top.message}` : top.message,
      };
    });
  }, [docPayload, catalogById, eventsById, depositCycles, forensicReport]);

  const filteredSortedHistory = useMemo(() => {
    let res = [...allHistoryItems];
    if (riwayatFilter !== 'semua') {
      res = res.filter((item) => item.type === riwayatFilter);
    }
    const searchTerm = deferredRiwayatSearch.trim().toLocaleLowerCase('id-ID');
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
  }, [allHistoryItems, riwayatFilter, riwayatSort, deferredRiwayatSearch]);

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

  const isCategoryCollapsed = (scopeKey: string, catName: string, totalVisibleCount?: number) => {
    if (Object.prototype.hasOwnProperty.call(collapsedCategories, scopeKey)) {
      return Boolean(collapsedCategories[scopeKey]);
    }
    if (totalVisibleCount !== undefined && totalVisibleCount <= 12) {
      return false;
    }
    return catName !== 'Makanan';
  };

  const toggleCategoryAccordion = (scopeKey: string, catName = 'Makanan', totalVisibleCount?: number) => {
    setCollapsedCategories((prev) => {
      const defaultCollapsed = totalVisibleCount !== undefined && totalVisibleCount <= 12
        ? false
        : catName !== 'Makanan';
      const current = Object.prototype.hasOwnProperty.call(prev, scopeKey)
        ? Boolean(prev[scopeKey])
        : defaultCollapsed;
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
    const deferredActiveSearch = source === 'stok' ? deferredStokSearch : deferredKatalogSearch;
    const setActiveSearch = source === 'stok' ? setStokSearch : setKatalogSearch;

    const totalPotentialSales = activeCatalogList.reduce((acc, prod) => {
      const avail = activeStoreSummary.stockByProduct.get(prod.id)?.availableUnits ?? 0;
      return acc + avail * prod.sellingPricePerUnit;
    }, 0);
    const stockedItemCount = activeCatalogList.filter(
      (prod) => (activeStoreSummary.stockByProduct.get(prod.id)?.availableUnits ?? 0) > 0
    ).length;
    const emptyItemCount = activeCatalogList.length - stockedItemCount;

    const hasClosedPeriod = (docPayload.closedPeriods?.length ?? 0) > 0;
    const isViewingArchive = katalogStockFilter === 'NONAKTIF';
    const defaultCatalogStockFilter = hasClosedPeriod ? 'TERSEDIA' : 'SEMUA';
    const showOutOfStockInCatalog = katalogStockFilter === 'SEMUA' || katalogStockFilter === 'HABIS';
    const baseCatalogPool = isViewingArchive ? inactiveCatalogList : getFilteredByIntelBucket(activeCatalogList);

    const filteredProducts = baseCatalogPool
      .filter((prod) => {
        const avail = activeStoreSummary.stockByProduct.get(prod.id)?.availableUnits ?? 0;
        const matchCat = activeCat === 'Semua' || prod.category === activeCat;
        const q = deferredActiveSearch.trim().toLowerCase();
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
      (katalogStockFilter !== defaultCatalogStockFilter ? 1 : 0) +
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

        {hasClosedPeriod && emptyItemCount > 0 && !isViewingArchive && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              marginBottom: '12px',
              flexWrap: 'wrap',
            }}
          >
            <button
              type="button"
              className={`utility-filter-btn ${showOutOfStockInCatalog ? 'active' : ''}`}
              aria-pressed={showOutOfStockInCatalog}
              onClick={() => {
                setKatalogStockFilter((prev) => (prev === 'TERSEDIA' ? 'SEMUA' : 'TERSEDIA'));
                setKatalogPage(1);
              }}
              style={{ minHeight: '44px' }}
            >
              <span>Stok Habis ({emptyItemCount})</span>
              <span style={{ fontSize: '12px', fontWeight: 700, opacity: 0.85 }}>
                {showOutOfStockInCatalog ? 'ON' : 'OFF'}
              </span>
            </button>
            <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)' }}>
              {katalogStockFilter === 'TERSEDIA'
                ? `Hanya tampilkan ${stockedItemCount} barang berstok`
                : `${stockedItemCount} tersedia · ${emptyItemCount} habis`}
            </span>
          </div>
        )}

        {filteredProducts.length === 0 ? (
          <div className="stock-empty-state">
            <Package size={36} strokeWidth={1.6} style={{ opacity: 0.65 }} />
            <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--ink)' }}>
              {isViewingArchive
                ? 'Belum Ada Produk Nonaktif'
                : hasClosedPeriod && katalogStockFilter === 'TERSEDIA' && stockedItemCount === 0 && emptyItemCount > 0
                ? 'Belum Ada Stok Tersisa (0 pcs)'
                : 'Produk Tidak Ditemukan'}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--muted)', maxWidth: '250px', lineHeight: 1.45 }}>
              {isViewingArchive
                ? 'Produk yang Anda nonaktifkan akan tersimpan aman di sini dan bisa diaktifkan kembali kapan saja.'
                : hasClosedPeriod && katalogStockFilter === 'TERSEDIA' && stockedItemCount === 0 && emptyItemCount > 0
                ? `Semua ${emptyItemCount} produk saat ini bersaldo 0 pcs. Aktifkan "Stok Habis" atau restok barang untuk menampilkannya lagi.`
                : 'Tidak ada produk yang cocok dengan filter atau pencarian saat ini.'}
            </div>
            <button
              type="button"
              className="btn btn-paper"
              onClick={() => {
                setActiveSearch('');
                setActiveCat('Semua');
                setKatalogStockFilter(
                  hasClosedPeriod && stockedItemCount === 0 && emptyItemCount > 0 && katalogStockFilter === 'TERSEDIA'
                    ? 'SEMUA'
                    : defaultCatalogStockFilter
                );
                setKatalogSort('default');
                setStockIntelBucket(null);
                setKatalogPage(1);
              }}
              style={{ minHeight: '44px', fontSize: '12px', fontWeight: 800, padding: '4px 14px', marginTop: '4px' }}
            >
              {isViewingArchive
                ? 'Kembali ke Produk Aktif'
                : hasClosedPeriod && katalogStockFilter === 'TERSEDIA' && stockedItemCount === 0 && emptyItemCount > 0
                ? 'Tampilkan Stok Habis'
                : 'Reset Filter'}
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
              <Suspense fallback={null}>
                <VirtualizedCardStack
                  items={filteredProducts}
                  getKey={(prod) => prod.id}
                  estimateSize={78}
                  gap={8}
                  className="katalog-card-list"
                  renderItem={renderCatalogCard}
                />
              </Suspense>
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
                          <Suspense fallback={<span style={{ width: '22px', height: '22px', display: 'inline-block' }} />}>
                            <CategoryBadge25D category={catName} size={22} />
                          </Suspense>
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
      <SakalaToaster theme={theme} />
      <div className="shell" data-theme={theme}>
      {!ownerSessionChecked || !ownerAuthenticated ? (
        <div
          className="auth-overlay"
          data-theme={theme}
          role="dialog"
          aria-modal="true"
          aria-labelledby="owner-auth-title"
        >
          <form className="auth-card" onSubmit={handleOwnerLogin}>
            <SakalaBrandLogo size="lg" className="auth-brand-lockup" subtitle="Pencatatan Toko Modern" />
            <h1 id="owner-auth-title" className="auth-title">
              Akses Pemilik TOKO SAKALA
            </h1>
            <p className="auth-desc">
              Masukkan kunci pemilik untuk membuka data toko. Kunci tidak disimpan di perangkat.
            </p>
            <p className="auth-status-slot">
              {!ownerSessionChecked
                ? 'Memeriksa sesi keamanan...'
                : ownerAuthPreviewMode
                ? 'Mode pratinjau aktif: masukkan kunci apa saja untuk masuk.'
                : '\u00A0'}
            </p>
            <label htmlFor="owner-api-key" className="auth-label">
              Kunci akses pemilik
            </label>
            <input
              id="owner-api-key"
              type="password"
              autoComplete="current-password"
              className="auth-input"
              value={ownerKeyInput}
              onChange={(e) => setOwnerKeyInput(e.target.value)}
              required
              placeholder="Masukkan kunci akses"
            />
            <p role={ownerAuthError ? 'alert' : undefined} className="auth-error">
              {ownerAuthError ?? '\u00A0'}
            </p>
            <button
              type="submit"
              className="auth-submit"
              disabled={!ownerSessionChecked || ownerAuthBusy || !ownerKeyInput.trim()}
            >
              {ownerAuthBusy ? 'Memverifikasi...' : 'Masuk ke TOKO SAKALA'}
            </button>
          </form>
        </div>
      ) : (
        <>
      <ScrollProgressHairline />
      {/* Accessibility skip link */}
      <a href="#main" className="skip">Lewati ke konten utama</a>

      {/* Desktop Navigation Rail (>= 760px) */}
      <aside className="desktop-rail" aria-label="Navigasi Desktop">
        <div className="rail-brand">
          <SakalaBrandLogo variant="horizontal" size="sm" subtitle="TOKO MODE" />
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
            <span>Setoran Mitra</span>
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
      <main id="main" ref={mainContentRef} className="main-content">
        <PullToRefreshStage
          containerRef={mainContentRef}
          onRefresh={handleManualRefresh}
          isRefreshing={syncStatus.isSyncing}
          disabled={
            showCatatSheet ||
            showReceiptSheet ||
            showNotificationsSheet ||
            showReviewChecklistSheet ||
            exportSheetMode !== null ||
            showReceiptReviewSheet ||
            Boolean(detailModal) ||
            Boolean(confirmActionSheet)
          }
        >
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
                  <SakalaMonogramMark size={44} />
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
            <div className="screen-header-row">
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
                  {currentScreen === 'setoran' && 'Setoran Mitra'}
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
                      setCatatSheetMode('RUSAK');
                      setShowCatatSheet(true);
                    }}
                    aria-label="Catat barang rusak"
                  >
                    <AlertCircle size={15} />
                    <span>Rusak</span>
                  </button>
                </div>
              )}

              {(currentScreen === 'laporan' || currentScreen === 'riwayat') && (
                <button
                  type="button"
                  className="btn btn-paper header-action-pill"
                  onClick={() => setExportSheetMode(currentScreen === 'riwayat' ? 'riwayat' : 'laporan')}
                  aria-label={currentScreen === 'riwayat' ? 'Ekspor riwayat PDF atau Excel' : 'Ekspor laporan PDF atau Excel'}
                >
                  <FileDown size={15} aria-hidden="true" />
                  <span>PDF / Excel</span>
                </button>
              )}

              {currentScreen === 'barang' && (
                <button
                  type="button"
                  className="btn btn-primary header-action-pill"
                  style={{ width: 'auto' }}
                  onClick={openAddProductModal}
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
          const needsReview = storeSummary.depositCertainty !== 'PASTI';
          const hasOutstandingHandover = storeSummary.remainingDeposit > 0;
          const heroStatusLabel = needsReview
            ? 'Perlu Dicek'
            : hasOutstandingHandover
            ? 'Siap Disetor'
            : 'Semua Cocok';

          const rangeStartMs = Date.parse(ringkasanRange.start);
          const rangeEndMs = Date.parse(ringkasanRange.end);
          const historyInSelectedRange = allHistoryItems.filter(
            (item) => Number.isFinite(item.timeMs) && item.timeMs >= rangeStartMs && item.timeMs <= rangeEndMs
          );
          const rangeSoldUnits = ringkasanData.soldUnits;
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

              {!serverDataLoaded ? (
                <div aria-busy="true" aria-label="Memuat ringkasan toko">
                  <div className="sakala-skeleton sakala-skeleton-hero" />
                  <div className="pastel-bento-grid" style={{ marginBottom: '16px' }}>
                    <div className="sakala-skeleton sakala-skeleton-bento" />
                    <div className="sakala-skeleton sakala-skeleton-bento" />
                    <div className="sakala-skeleton sakala-skeleton-bento" />
                    <div className="sakala-skeleton sakala-skeleton-bento" />
                  </div>
                  <div className="sakala-skeleton sakala-skeleton-card" />
                </div>
              ) : (
                <>
              {catalogList.length === 0 && (
                <OnboardingEmptyCard
                  onAddFirstProduct={openAddProductModal}
                  onLoadSampleData={handleLoadSampleData}
                  isBusy={syncStatus.isSyncing}
                  canMutate={serverDataLoaded && syncStatus.isOnline}
                />
              )}

              {/* TOKO SAKALA Authentic Platinum Bank ATM Card */}
              {(() => {
                const fmt = (n: number) => new Intl.NumberFormat('id-ID').format(n);
                const actualSaldoAkhir = ringkasanData.saldoAkhirToko;
                const surplusAmount = Math.max(0, ringkasanData.depositDiscrepancy);
                const saldoTrendVariant: 'up' | 'down' | 'pending' | null =
                  actualSaldoAkhir < 0
                    ? 'down'
                    : surplusAmount > 0
                    ? 'up'
                    : storeSummary.remainingDeposit > 0
                    ? 'pending'
                    : null;
                const omzetTrendVariant: 'up' | 'down' | null =
                  ringkasanData.omzetBersih.min > 0
                    ? 'up'
                    : ringkasanData.omzetBersih.min < 0
                    ? 'down'
                    : null;
                const surplusTrendVariant: 'up' | 'down' | 'pending' | null =
                  surplusAmount > 0
                    ? 'up'
                    : storeSummary.remainingDeposit > 0
                    ? 'pending'
                    : null;

                const openOmzetModal = () => setDetailModal({
                  title: 'Saldo Akhir Toko & Setoran',
                  formula: 'Omzet bersih = Barang terjual + Pemasukan − Biaya − Diskon − Rusak − Sisa; Saldo Akhir = Omzet − Setoran Mitra',
                  rows: [
                    { label: 'Barang terjual', value: `+Rp ${fmt(ringkasanData.grossSales.min)}` },
                    ...(ringkasanData.otherIncomeTotal > 0
                      ? [{ label: 'Pemasukan tambahan', value: `+Rp ${fmt(ringkasanData.otherIncomeTotal)}` }]
                      : []),
                    { label: 'Biaya operasional', value: `-Rp ${fmt(ringkasanData.expensesOperational)}`, isNegative: ringkasanData.expensesOperational > 0 },
                    ...(ringkasanData.discountTotal.max > 0
                      ? [{ label: 'Diskon manual (masuk biaya)', value: `-Rp ${fmt(ringkasanData.discountTotal.max)}`, isNegative: true }]
                      : []),
                    ...(ringkasanData.damageLossRetailTotal > 0
                      ? [{ label: 'Barang rusak', value: `-Rp ${fmt(ringkasanData.damageLossRetailTotal)}`, isNegative: true }]
                      : []),
                    { label: 'Sisa barang di toko', value: `-Rp ${fmt(ringkasanData.sisaBarangRetail)}`, isNegative: ringkasanData.sisaBarangRetail > 0 },
                    { label: 'Omzet bersih / Setoran seharusnya', value: `Rp ${fmt(ringkasanData.omzetBersih.min)}`, isHighlight: true },
                    { label: 'Setoran mitra (periode)', value: `-Rp ${fmt(ringkasanData.depositsTotal)}`, isNegative: ringkasanData.depositsTotal > 0 },
                    { label: 'Saldo akhir toko', value: `Rp ${fmt(actualSaldoAkhir)}`, isHighlight: true, isNegative: actualSaldoAkhir < 0 },
                  ],
                  note: 'Selisih lebih atau kurang pada setoran mitra bersifat informasional untuk periode berjalan dan tidak terbawa ke periode berikutnya.',
                });

                return (
              <section
                className={`home-priority-panel platinum-bank-card ${needsReview ? 'is-review' : hasOutstandingHandover ? 'is-pending' : 'is-clear'}`}
                aria-labelledby="home-priority-title"
              >
                <SakalaCardWaves />

                {/* Band 1: Store Mark + Unified [Status | Eye] Capsule */}
                <div className="platinum-card-header">
                  <div className="platinum-issuer-group">
                    <SakalaCardMark size={18} />
                    <span className="platinum-crest-divider" aria-hidden="true" />
                    <span className="platinum-issuer-name">TOKO SAKALA</span>
                  </div>

                  <div className="platinum-status-eye-capsule">
                    <span
                      className={`home-hero-inline-status home-priority-status ${
                        needsReview ? 'is-review' : hasOutstandingHandover ? 'is-pending' : 'is-clear'
                      }`}
                    >
                      {needsReview || hasOutstandingHandover ? (
                        <AlertCircle size={13} strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        <span className="platinum-status-check-dot" aria-hidden="true">
                          <Check size={9} strokeWidth={2.6} />
                        </span>
                      )}
                      <span>{heroStatusLabel}</span>
                    </span>
                    <span className="platinum-capsule-divider" aria-hidden="true" />
                    <button
                      type="button"
                      className="home-hero-eye-btn"
                      aria-pressed={privacyHidden}
                      aria-label={privacyHidden ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
                      onClick={() => setPrivacyHidden((p) => !p)}
                    >
                      <AnimatedEye hidden={privacyHidden} size={15} strokeWidth={1.75} />
                    </button>
                  </div>
                </div>

                {/* Band 2: Saldo Akhir Toko + Primary CTA */}
                <div className="home-hero-stage platinum-card-stage">
                  <div className="home-hero-balance-block">
                    <div className="home-hero-label-row">
                      <span id="home-priority-title" className="home-hero-label home-priority-label">
                        {needsReview ? 'Perkiraan Saldo Akhir Toko' : 'Saldo Akhir Toko'}
                      </span>
                      {saldoTrendVariant && (
                        <KineticHeroTrendIcon variant={saldoTrendVariant} size={14} />
                      )}
                    </div>
                    <div className="home-hero-amount home-priority-amount">
                      {!privacyHidden && needsReview ? (
                        <span className="home-hero-approx" aria-hidden="true">≈</span>
                      ) : null}
                      <MoneyDisplay
                        amount={actualSaldoAkhir}
                        size="hero"
                        privacyHidden={privacyHidden}
                      />
                    </div>
                  </div>

                  <div className="home-hero-actions">
                    <button
                      type="button"
                      className={`home-hero-cta ${
                        needsReview ? 'is-review' : hasOutstandingHandover ? 'is-pending' : 'is-clear'
                      }`}
                      onClick={() => {
                        if (needsReview) {
                          setShowReviewChecklistSheet(true);
                        } else {
                          navigateToScreen('setoran');
                        }
                      }}
                    >
                      <span>{needsReview ? 'Periksa Data' : hasOutstandingHandover ? 'Proses Setoran' : 'Lihat Setoran'}</span>
                      <span className="home-hero-cta-arrow" aria-hidden="true">
                        <ChevronRight size={13} strokeWidth={2} />
                      </span>
                    </button>
                  </div>
                </div>

                {/* Band 3: 2-Column Left-Aligned Footer — Setoran Mitra & Setoran Lebih */}
                <div className="home-hero-footer-bar">
                  <button
                    type="button"
                    className="home-hero-footer-item"
                    onClick={openOmzetModal}
                  >
                    <span className="home-hero-footer-label-row">
                      {omzetTrendVariant && <KineticHeroTrendIcon variant={omzetTrendVariant} size={14} />}
                      <span className="home-priority-meta-label">Setoran Mitra</span>
                    </span>
                    <strong className="home-priority-meta-val tabular-nums">
                      <MoneyDisplay
                        amount={ringkasanData.depositsTotal}
                        size="sm"
                        privacyHidden={privacyHidden}
                      />
                    </strong>
                  </button>

                  <span className="home-hero-ledger-divider" aria-hidden="true" />

                  <button
                    type="button"
                    className="home-hero-footer-item is-right"
                    onClick={() => navigateToScreen('setoran')}
                  >
                    <span className="home-hero-footer-label-row">
                      {surplusTrendVariant && <KineticHeroTrendIcon variant={surplusTrendVariant} size={14} />}
                      <span className="home-priority-meta-label">Setoran Lebih</span>
                    </span>
                    <strong className="home-priority-meta-val tabular-nums">
                      <MoneyDisplay
                        amount={surplusAmount}
                        size="sm"
                        showPlus={surplusAmount > 0}
                        privacyHidden={privacyHidden}
                      />
                    </strong>
                  </button>
                </div>
              </section>
                );
              })()}

              {/* Stadium-Pill Operational Action Bar under Hero (spotlight strictly on urgent task) */}
              <div className="home-quick-actions-row">
                <button
                  type="button"
                  className={
                    needsReview || recordedCount < totalCount
                      ? 'home-quick-pill-featured is-spotlight is-warning'
                      : 'home-quick-pill-surface'
                  }
                  onClick={() => {
                    setStokTab('CEK');
                    navigateToScreen('stok');
                  }}
                >
                  <ClipboardCheck size={16} strokeWidth={2.2} aria-hidden="true" />
                  <span>Cek Stok</span>
                  {recordedCount < totalCount && (
                    <span className="home-quick-pill-badge" title={`${totalCount - recordedCount} barang belum diisi stok awal`}>
                      {totalCount - recordedCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  className={
                    !needsReview && hasOutstandingHandover
                      ? 'home-quick-pill-featured is-spotlight is-primary'
                      : 'home-quick-pill-surface'
                  }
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

              {/* Section Header ("Hari ini") & 2x2 Bento Grid */}
              <ScrollReveal yOffset={12}>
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
                    formula: 'Barang terjual + Pemasukan − Biaya − Diskon − Rusak − Sisa barang',
                    rows: [
                      { label: 'Barang terjual', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.grossSales.min)}` },
                      ...(ringkasanData.otherIncomeTotal > 0
                        ? [{ label: 'Pemasukan tambahan', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.otherIncomeTotal)}` }]
                        : []),
                      { label: 'Biaya operasional', value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesOperational)}`, isNegative: ringkasanData.expensesOperational > 0 },
                      { label: 'Diskon manual', value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.discountTotal.max)}`, isNegative: ringkasanData.discountTotal.max > 0 },
                      ...(ringkasanData.damageLossRetailTotal > 0
                        ? [{ label: 'Barang rusak', value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.damageLossRetailTotal)}`, isNegative: true }]
                        : []),
                      { label: 'Sisa barang', value: `-Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.sisaBarangRetail)}`, isNegative: ringkasanData.sisaBarangRetail > 0 },
                      { label: 'Omzet bersih', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.omzetBersih.min)}`, isHighlight: true, isNegative: ringkasanData.omzetBersih.min < 0 },
                    ],
                    note: 'Nilai setoran seharusnya pada periode terpilih (diskon manual sudah masuk biaya pengeluaran).',
                  })}
                >
                  <span className="pastel-bento-icon-pill is-indigo">
                    <KPIStateIcon kind="revenue" active={ringkasanData.omzetBersih.min > 0} />
                  </span>
                  <span className="pastel-bento-label">Omzet Bersih</span>
                  <div className="pastel-bento-value">
                    <MoneyDisplay amount={ringkasanData.omzetBersih.min} size="lg" privacyHidden={privacyHidden} />
                  </div>
                  <span className="pastel-bento-sub">Setelah biaya, diskon &amp; sisa</span>
                </button>

                <button
                  type="button"
                  className="pastel-bento-card tone-2"
                  onClick={() => setDetailModal({
                    title: 'Biaya Operasional',
                    formula: 'Pengeluaran operasional toko (laci + luar laci) + Diskon manual',
                    rows: [
                      { label: 'Biaya dari uang laci', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesLaciTotal)}` },
                      { label: 'Biaya luar laci / pribadi', value: `Rp ${new Intl.NumberFormat('id-ID').format(Math.max(0, ringkasanData.expensesOperational - ringkasanData.expensesLaciTotal))}` },
                      ...(ringkasanData.manualDiscountTotal > 0
                        ? [{ label: 'Diskon manual (masuk biaya)', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.manualDiscountTotal)}` }]
                        : []),
                      { label: 'Total biaya & pengeluaran', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesTotal)}`, isHighlight: true },
                    ],
                    note: 'Diskon yang diisi manual otomatis digabung ke biaya operasional. Modal pembelian barang dipisahkan di menu Laporan.',
                  })}
                >
                  <span className="pastel-bento-icon-pill is-rose">
                    <KPIStateIcon kind="expense" active={ringkasanData.expensesTotal > 0} />
                  </span>
                  <span className="pastel-bento-label">Biaya Operasional</span>
                  <div className="pastel-bento-value">
                    <MoneyDisplay amount={ringkasanData.expensesTotal} size="lg" privacyHidden={privacyHidden} />
                  </div>
                  <span className="pastel-bento-sub">
                    {ringkasanData.manualDiscountTotal > 0 ? 'Termasuk diskon manual' : 'Operasional toko'}
                  </span>
                </button>

                <button
                  type="button"
                  className="pastel-bento-card tone-3"
                  onClick={() => setDetailModal({
                    title: 'Nilai Stok Toko',
                    formula: 'Σ (sisa stok per barang × harga jual satuan)',
                    rows: [
                      { label: 'Total fisik tersedia', value: `${new Intl.NumberFormat('id-ID').format(storeSummary.totalAvailableUnits)} pcs` },
                      { label: 'Potensi jual jika habis terjual', value: `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.totalRetailInventoryValue)}`, isHighlight: true },
                    ],
                    note: 'Nilai jual fisik stok di toko. Analisa modal persediaan terpisah di divisi modal pada menu Laporan.',
                  })}
                >
                  <span className={`pastel-bento-icon-pill is-amber${needsReview ? ' is-attention' : ''}`}>
                    <KPIStateIcon
                      kind="stock"
                      needsAttention={needsReview}
                      active={storeSummary.totalAvailableUnits > 0}
                    />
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
                    <KPIStateIcon kind="sold" active={rangeSoldUnits > 0} />
                  </span>
                  <span className="pastel-bento-label">Item Terjual</span>
                  <strong className="pastel-bento-value pastel-bento-count tabular-nums">
                    {new Intl.NumberFormat('id-ID').format(rangeSoldUnits)} pcs
                  </strong>
                  <span className="pastel-bento-sub">Cek fisik terjual</span>
                </button>
              </div>
              </ScrollReveal>

              {/* Aktivitas Terbaru (Single Card with Dividers + Swipe/Multi-Select Void) */}
              <ScrollReveal yOffset={14} staggerIndex={1}>
              <div className="home-activity-head">
                <div className="home-activity-title-group">
                  <h3 className="home-activity-title">Aktivitas Terbaru</h3>
                  <span className="home-activity-count-meta tabular-nums" aria-label={`${historyInSelectedRange.length} catatan`}>
                    · {historyInSelectedRange.length}
                  </span>
                </div>
                <div className="home-activity-head-actions">
                  {historyInSelectedRange.some((it) => Boolean(it.rawId && it.recordType)) && (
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
                {historyInSelectedRange.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '48px 24px', color: 'var(--muted)' }}>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink)' }}>Belum ada aktivitas pada rentang waktu ini</div>
                    <div style={{ fontSize: '12px', marginTop: '6px' }}>Pilih tanggal atau periode lain, atau catat transaksi baru.</div>
                  </div>
                ) : (
                  historyInSelectedRange.slice(0, 3).map((item) => {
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
              </ScrollReveal>
                </>
              )}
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
          <div style={{ paddingBottom: purchaseCart.length > 0 ? 'calc(144px + env(safe-area-inset-bottom, 0px))' : '24px' }}>

            {activeCatalogList.length === 0 ? (
              <OnboardingEmptyCard
                onAddFirstProduct={openAddProductModal}
                onLoadSampleData={handleLoadSampleData}
                isBusy={syncStatus.isSyncing}
                canMutate={serverDataLoaded && syncStatus.isOnline}
              />
            ) : (
              <>
            {/* Temporal Headline Bar (WIB Date/Time + LIVE/Riwayat) */}
            <TemporalHeadlineBar
              selectedAsOfIso={catatAsOfIso}
              onChangeAsOfIso={handleCatatTemporalChange}
              contextLabel="Tanggal Nota Belanja"
            />

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '10px', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>Pilih barang ({activeCatalogList.length})</h2>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-paper"
                  onClick={openReceiptScanner}
                  style={{ minHeight: '44px', fontSize: '12px', padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                >
                  <ReceiptText size={14} aria-hidden="true" />
                  <span>Baca Nota</span>
                </button>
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
            <div className="product-select-list" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {activeCatalogList
                .filter((p) => {
                  const matchCat = catatCategory === 'Semua' || p.category === catatCategory;
                  const matchQuery = p.name.toLowerCase().includes(deferredCatatSearch.toLowerCase());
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
                            padding: '14px 16px',
                            border: cartItem ? '1px solid var(--soft-active-border)' : '1px solid var(--border-hairline)',
                            borderRadius: '16px',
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
                        padding: '16px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '14px',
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
                            fontWeight: 700,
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
                              <Suspense fallback={<span style={{ width: '17px', height: '17px', display: 'inline-block' }} />}>
                                <DuotonePackIcon packType={cardDraftPackType} size={17} />
                              </Suspense>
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
                            style={{ width: '100%', minHeight: '44px', textAlign: 'center', fontWeight: 700 }}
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
                            style={{ minHeight: '44px', minWidth: '44px', padding: '4px 12px' }}
                          >
                            Kemasan ({cardDraftPackType})
                          </button>
                          <button
                            type="button"
                            className={`filter-chip ${cardDraftUnit === 'pcs' ? 'active' : ''}`}
                            aria-pressed={cardDraftUnit === 'pcs'}
                            onClick={() => handleCardUnitChange('pcs', item)}
                            style={{ minHeight: '44px', minWidth: '44px', padding: '4px 12px' }}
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
                        <Suspense fallback={<input type="text" inputMode="numeric" className="field-input tabular-nums" disabled placeholder="Contoh: Rp 240.000" />}>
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
                        </Suspense>
                        <div className="quick-nominal-row" role="group" aria-label="Pilih cepat total nota">
                          {[50_000, 100_000, 200_000, 500_000].map((presetAmt) => (
                            <button
                              key={presetAmt}
                              type="button"
                              className={`quick-nominal-chip ${totalCost === presetAmt ? 'active' : ''}`}
                              onClick={() => {
                                setCardDraftCostStr(formatRupiahInput(String(presetAmt)));
                                setCardValidationError(null);
                              }}
                            >
                              {presetAmt / 1000} rb
                            </button>
                          ))}
                        </div>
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
                            style={{ minHeight: '44px', padding: '4px 12px', fontSize: '12px' }}
                          >
                            Uang toko
                          </button>
                          <button
                            type="button"
                            className={`filter-chip ${cardDraftSourceMoney === 'PRIBADI' ? 'active' : ''}`}
                            aria-pressed={cardDraftSourceMoney === 'PRIBADI'}
                            onClick={() => setCardDraftSourceMoney('PRIBADI')}
                            style={{ minHeight: '44px', padding: '4px 12px', fontSize: '12px' }}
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
                                fontWeight: 700,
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
                            style={{ height: '48px', fontWeight: 700 }}
                          >
                            Ubah
                          </button>
                          <button
                            type="button"
                            className="btn btn-paper"
                            onClick={() => requestRemoveCartItems([item.id], item.name)}
                            style={{ height: '48px', fontWeight: 700, color: 'var(--red)', borderColor: 'var(--red)' }}
                          >
                            Hapus
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => handleAddOrUpdateCart(item)}
                          style={{ height: '48px', width: '100%', fontWeight: 700, marginTop: '2px' }}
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
                  <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--ink)' }}>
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
                      style={{ minHeight: '44px', fontSize: '12.5px', fontWeight: 700 }}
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
                <OnboardingEmptyCard
                  onAddFirstProduct={openAddProductModal}
                  onLoadSampleData={handleLoadSampleData}
                  isBusy={syncStatus.isSyncing}
                  canMutate={serverDataLoaded && syncStatus.isOnline}
                />
              )
            ) : (
              <>
            {/* Temporal Headline Bar (WIB Date/Time + LIVE/Riwayat) */}
            <TemporalHeadlineBar
              selectedAsOfIso={selectedAsOfIso}
              onChangeAsOfIso={setSelectedAsOfIso}
              contextLabel="Posisi Stok & Harga"
            />

            {/* Compact 3-Column Pastel Stok Bento Summary Strip (only in Katalog tab so Cek Stok shows products above the fold) */}
            {stokTab === 'KATALOG' && (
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
            )}

            {/* Segmented Switch Hub: WAJIB URUTAN Katalog PERTAMA, Cek Sisa Stok KEDUA */}
            {(() => {
              const needCheckTotal = activeCatalogList.filter((item) => {
                const avail = activeStoreSummary.stockByProduct.get(item.id)?.availableUnits ?? 0;
                const filled = stockCounts[item.id] !== null && stockCounts[item.id] !== undefined;
                return hasRecordedStock(item.id) && avail > 0 && !filled && !checkedTodayIds.has(item.id);
              }).length;

              return (
                <div style={{ marginBottom: '16px' }}>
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
              const hasClosedPeriod = (docPayload.closedPeriods?.length ?? 0) > 0;
              const cekEmptyCount = activeCatalogList.filter(
                (item) => (activeStoreSummary.stockByProduct.get(item.id)?.availableUnits ?? 0) <= 0
              ).length;
              const stokFilterCount =
                (stokStatusFilter !== 'SEMUA' ? 1 : 0) +
                (stokCategory !== 'Semua' ? 1 : 0) +
                (stokSort !== 'default' ? 1 : 0) +
                (stockIntelBucket ? 1 : 0);

              return (
                <>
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

                  {hasClosedPeriod && cekEmptyCount > 0 && stokStatusFilter !== 'STOK_KOSONG' && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        marginBottom: '12px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <button
                        type="button"
                        className={`utility-filter-btn ${showOutOfStockInCek ? 'active' : ''}`}
                        aria-pressed={showOutOfStockInCek}
                        onClick={() => {
                          setShowOutOfStockInCek((prev) => !prev);
                          setStokPage(1);
                        }}
                        style={{ minHeight: '44px' }}
                      >
                        <span>Stok Habis ({cekEmptyCount})</span>
                        <span style={{ fontSize: '12px', fontWeight: 700, opacity: 0.85 }}>
                          {showOutOfStockInCek ? 'ON' : 'OFF'}
                        </span>
                      </button>
                      <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)' }}>
                        {showOutOfStockInCek
                          ? `Menampilkan semua ${activeCatalogList.length} barang`
                          : `Fokus ${activeCatalogList.length - cekEmptyCount} barang berstok`}
                      </span>
                    </div>
                  )}
                </>
              );
            })()}

            {/* Slim 1-Row Audit Strip + Progress Bar */}
            {(() => {
              const hasClosedPeriod = (docPayload.closedPeriods?.length ?? 0) > 0;
              const cekVisibleBaseList =
                hasClosedPeriod && !showOutOfStockInCek && stokStatusFilter !== 'STOK_KOSONG'
                  ? activeCatalogList.filter((item) => (activeStoreSummary.stockByProduct.get(item.id)?.availableUnits ?? 0) > 0)
                  : activeCatalogList;
              const draftCount = Object.values(stockCounts).filter(v => v !== null && v !== undefined).length;
              const totalCount = cekVisibleBaseList.length;
              const lastDepositTimeMs = Math.max(
                0,
                ...(docPayload.deposits || []).map((d) => Date.parse(d.occurredAt) || 0)
              );
              const cycleCheckMovements = (docPayload.stockMovements || [])
                .filter((m) => m.type === 'CHECK_ADJUSTMENT' && Date.parse(m.occurredAt) > lastDepositTimeMs)
                .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
              const checkedCycleIds = new Set(cycleCheckMovements.map((m) => m.productId));
              const doneCount = cekVisibleBaseList.filter((item) => {
                const hasDraft = stockCounts[item.id] !== null && stockCounts[item.id] !== undefined;
                return hasDraft || checkedTodayIds.has(item.id) || checkedCycleIds.has(item.id);
              }).length;
              const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
              const untouchedStockedItems = activeCatalogList.filter((item) => {
                const avail = activeStoreSummary.stockByProduct.get(item.id)?.availableUnits ?? 0;
                const val = stockCounts[item.id];
                return hasRecordedStock(item.id) && avail > 0 && (val === null || val === undefined) && !checkedTodayIds.has(item.id);
              });

              return (
                <div className="audit-status-strip is-compact">
                  <div className="audit-compact-top">
                    <div className="audit-compact-progress-wrap">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                        <span
                          style={{
                            width: '7px',
                            height: '7px',
                            borderRadius: '50%',
                            flexShrink: 0,
                            background: pct === 100 ? 'var(--green)' : 'var(--cta-accent)',
                          }}
                        />
                        <span className="tabular-nums" style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--ink)' }}>
                          {doneCount}/{totalCount} dicek
                        </span>
                      </span>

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
                              showToast(`${untouchedStockedItems.length} barang diisi pas (${untouchedStockedItems.length > 1 ? 'ketuk Simpan di bawah' : 'ketuk Simpan'}).`);
                            }}
                          >
                            <Check size={13} strokeWidth={2.5} />
                            <span>Semua Pas ({untouchedStockedItems.length})</span>
                          </button>
                        )}
                        {draftCount > 0 && (
                          <button
                            type="button"
                            className="audit-compact-btn"
                            onClick={() => setStockCounts({})}
                          >
                            Batal ({draftCount})
                          </button>
                        )}
                        <button
                          type="button"
                          className="audit-compact-btn"
                          onClick={() => setShowSavedChecksSheet(true)}
                          aria-label={`Lihat riwayat cek (${cycleCheckMovements.length})`}
                        >
                          <History size={13} />
                          <span className="tabular-nums">{cycleCheckMovements.length}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                  <Suspense fallback={<div style={{ height: '6px' }} />}>
                    <TideProgress
                      value={doneCount}
                      max={totalCount}
                      ariaLabel={`Kemajuan pemeriksaan ${pct}%`}
                    />
                  </Suspense>
                </div>
              );
            })()}

            {/* Stock List with Collapsible Category Accordions, Pagination, Swipe & Streamlined 2-Row Card */}
            {(() => {
              const hasClosedPeriod = (docPayload.closedPeriods?.length ?? 0) > 0;
              const filteredCatalog = getFilteredByIntelBucket(activeCatalogList)
                .filter((item) => {
                  const matchCat = stokCategory === 'Semua' || item.category === stokCategory;
                  const q = deferredStokSearch.trim().toLowerCase();
                  const matchSearch = !q || item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q);
                  const avail = activeStoreSummary.stockByProduct.get(item.id)?.availableUnits ?? 0;
                  const isFilled = stockCounts[item.id] !== null && stockCounts[item.id] !== undefined;
                  const hasStock = hasRecordedStock(item.id);
                  if (hasClosedPeriod && !showOutOfStockInCek && stokStatusFilter !== 'STOK_KOSONG' && avail <= 0) {
                    return false;
                  }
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
                const onlyHiddenByEmptyStock =
                  hasClosedPeriod && !showOutOfStockInCek && stokStatusFilter === 'SEMUA' && !stokSearch.trim() && stokCategory === 'Semua';
                return (
                  <div className="stock-empty-state">
                    <Search size={42} strokeWidth={1.6} style={{ opacity: 0.65, color: 'var(--brand-tint-text)' }} />
                    <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--ink)' }}>
                      {onlyHiddenByEmptyStock ? 'Belum Ada Stok Tersisa (0 pcs)' : 'Barang Tidak Ditemukan'}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--muted)', maxWidth: '250px', lineHeight: 1.45 }}>
                      {onlyHiddenByEmptyStock
                        ? 'Semua barang saat ini bersaldo 0 pcs setelah tutup periode. Aktifkan "Stok Habis" atau restok barang.'
                        : 'Tidak ada barang yang cocok dengan kata kunci atau filter terpilih.'}
                    </div>
                    <button
                      type="button"
                      className="btn btn-paper"
                      onClick={() => {
                        if (onlyHiddenByEmptyStock) {
                          setShowOutOfStockInCek(true);
                        } else {
                          setStokSearch('');
                          setStokCategory('Semua');
                          setStokStatusFilter('SEMUA');
                          setStokSort('default');
                          setStockIntelBucket(null);
                          setShowOutOfStockInCek(false);
                        }
                        setStokPage(1);
                      }}
                      style={{ minHeight: '44px', fontSize: '12px', fontWeight: 800, padding: '4px 14px', marginTop: '4px' }}
                    >
                      {onlyHiddenByEmptyStock ? 'Tampilkan Stok Habis' : 'Reset Filter Pencarian'}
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

              const clearSingleDraft = (prodId: string) => {
                setStockCounts((prev) => {
                  const next = { ...prev };
                  delete next[prodId];
                  return next;
                });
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
                const needsAttentionCheck = !isStokAwal && currentAvailable > 0 && !isFilled && !isCheckedToday;

                return (
                  <SwipeableItemCard
                    key={item.id}
                    onSwipeRight={() => quickCheckProductWithUndo(item.id, item.name, currentAvailable)}
                    rightLabel="Pas & Simpan ✓"
                    onQuickEdit={() => openEditProductModal(item)}
                    onQuickDelete={() => requestRemoveProducts([item.id], item.name)}
                    deleteLabel="Hapus"
                    onHold={() => {
                      setStokMultiSelect(true);
                      setSelectedStokIds((prev) => new Set(prev).add(item.id));
                      showToast(`Mode pilih aktif (${item.name})`);
                    }}
                  >
                    <div className={`stock-check-card ${extraUnits > 0 ? 'has-excess' : isExactMatch ? 'is-pas' : previewSold > 0 ? 'has-sold' : ''} ${needsAttentionCheck ? 'is-attention' : ''}`.trim()}>
                      {/* ROW 1: Icon + Product Name + Inline Sisa & Harga + Single Smart Status Chip */}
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
                              {needsAttentionCheck && (
                                <span className="stock-attention-badge">Perlu cek</span>
                              )}
                              {isRestockedItem && (
                                <span className="intel-restok-badge">+Restok</span>
                              )}
                            </div>
                            <span className="stock-card-inline-sub">
                              {isStokAwal ? 'Belum ada stok (0 pcs)' : `Sisa ${currentAvailable} pcs`}
                              {item.sellingPricePerUnit > 0
                                ? ` · Rp ${new Intl.NumberFormat('id-ID').format(item.sellingPricePerUnit)}/pcs`
                                : ' · Harga jual Rp 0'}
                            </span>
                          </div>
                        </button>

                        {/* Single Unified Status Pill (menggantikan tombol Tandai Pas + chip Pas ganda) */}
                        {!isStokAwal && previewSold > 0 ? (
                          <button
                            type="button"
                            className="stock-status-pill is-sold"
                            aria-pressed={true}
                            onClick={() => clearSingleDraft(item.id)}
                            title="Ketuk untuk batalkan perubahan"
                          >
                            <span>Terjual {previewSold}</span>
                          </button>
                        ) : extraUnits > 0 ? (
                          <button
                            type="button"
                            className="stock-status-pill is-excess"
                            aria-pressed={true}
                            onClick={() => clearSingleDraft(item.id)}
                          >
                            <span>+{extraUnits} lebih</span>
                          </button>
                        ) : !isStokAwal && isExactMatch ? (
                          <button
                            type="button"
                            className="stock-status-pill is-pas"
                            aria-pressed={true}
                            onClick={() => clearSingleDraft(item.id)}
                          >
                            <Check size={13} strokeWidth={2.6} />
                            <span>Pas</span>
                          </button>
                        ) : !isStokAwal && !isFilled && isCheckedToday ? (
                          <button
                            type="button"
                            className="stock-status-pill is-saved"
                            aria-pressed={true}
                            onClick={() => setStockCounts(prev => ({ ...prev, [item.id]: currentAvailable }))}
                          >
                            <Check size={13} strokeWidth={2.6} />
                            <span>Dicek</span>
                          </button>
                        ) : !isStokAwal && currentAvailable > 0 ? (
                          <button
                            type="button"
                            className="stock-status-pill"
                            aria-pressed={false}
                            onClick={() => setStockCounts(prev => ({ ...prev, [item.id]: currentAvailable }))}
                          >
                            <span>Pas</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            className={`stock-status-pill ${isFilled ? 'is-pas' : ''}`}
                            aria-pressed={isFilled}
                            onClick={() => {
                              if (isFilled) clearSingleDraft(item.id);
                              else setStockCounts(prev => ({ ...prev, [item.id]: 0 }));
                            }}
                          >
                            <span>{isFilled ? `Stok ${physicalVal}` : 'Isi stok'}</span>
                          </button>
                        )}
                      </div>

                      {/* ROW 2: OdometerStepper + 2 Neutral Actions (Habis & +Restok) */}
                      <div className="stock-card-row2">
                        <Suspense fallback={<div style={{ width: '132px', height: '44px' }} />}>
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
                        </Suspense>

                        <div className="stock-card-quick-row">
                          {!isStokAwal && currentAvailable > 0 ? (
                            <>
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
                                <Plus size={12} strokeWidth={2.6} />
                                <span>Restok</span>
                              </button>
                            </>
                          ) : (
                            <>
                              {item.packSize > 1 ? (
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
                              ) : (
                                <button
                                  type="button"
                                  className={`stock-quick-chip ${isFilled && Number(count) === 0 ? 'active-pas' : ''}`}
                                  onClick={() => setStockCounts(prev => ({ ...prev, [item.id]: 0 }))}
                                >
                                  Isi 0
                                </button>
                              )}
                              <button
                                type="button"
                                className="stock-quick-chip restok"
                                onClick={() => openQuickRestokModal(item)}
                              >
                                <Plus size={12} strokeWidth={2.6} />
                                <span>Restok</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* ROW 3: Live Causal Meta + Instant 1-Tap Price Fix + Direct 1-Tap Simpan */}
                      {isFilled && ((!isStokAwal && (previewSold > 0 || isExactMatch)) || isStokAwal) && (
                        <div className="stock-card-live-meta tabular-nums">
                          {!isStokAwal && previewSold > 0 ? (
                            <>
                              <div className="stock-live-left">
                                <span style={{ color: 'var(--red)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                  <KineticStockTrendIcon trend="sold" size={14} />
                                  <span>Terjual {previewSold} pcs</span>
                                </span>
                                {item.sellingPricePerUnit > 0 ? (
                                  <span style={{ color: 'var(--green)', fontWeight: 800 }}>
                                    +Rp {new Intl.NumberFormat('id-ID').format(previewRevenue)}
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    className="stock-inline-price-btn"
                                    onClick={() => openQuickPriceSheet(item)}
                                  >
                                    Isi harga jual →
                                  </button>
                                )}
                              </div>
                              <button
                                type="button"
                                className="stock-inline-save-btn"
                                disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                                onClick={() => handleSaveSingleStockCheck(item.id)}
                              >
                                Simpan
                              </button>
                            </>
                          ) : (
                            <>
                              <span style={{ color: 'var(--green)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                <KineticStockTrendIcon trend="pas" size={14} />
                                <span>
                                  {isStokAwal
                                    ? `Stok awal ${physicalVal} pcs`
                                    : `Stok pas (${physicalVal} pcs)`}
                                </span>
                              </span>
                              <button
                                type="button"
                                className="stock-inline-save-btn"
                                disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                                onClick={() => handleSaveSingleStockCheck(item.id)}
                              >
                                Simpan
                              </button>
                            </>
                          )}
                        </div>
                      )}

                      {/* Causal Restok Bridge when user steps '+' above currentAvailable */}
                      {extraUnits > 0 && (
                        <div className="stock-excess-bridge">
                          <div className="stock-excess-copy">
                            <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                              <KineticStockTrendIcon trend="excess" size={14} />
                              <span>Tambah +{extraUnits} pcs?</span>
                            </strong>
                            <span>Catat restok supaya stok &amp; modal ikut bertambah.</span>
                          </div>
                          <div className="stock-excess-actions">
                            <button
                              type="button"
                              className="btn btn-primary"
                              onClick={() => openQuickRestokModal(item, extraUnits)}
                              style={{ minHeight: '44px', flex: 1, fontSize: '12.5px', fontWeight: 700 }}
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

                      {/* Input Terjual saat diskon (hanya muncul jika BUKAN stok awal, melintasi hari diskon, dan ada unit terjual) */}
                      {(() => {
                        if (isStokAwal || !item.discountDay || !item.discountPerUnit) return null;
                        const prodChecks = (docPayload.stockMovements || [])
                          .filter(m => m.productId === item.id && m.type === 'CHECK_ADJUSTMENT')
                          .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
                        const stockEntryIsoList: string[] = [
                          ...(docPayload.purchaseRecords || [])
                            .filter((p) => p.productId === item.id)
                            .map((p) => p.occurredAt),
                          ...(docPayload.stockMovements || [])
                            .filter((m) => m.productId === item.id && m.type === 'IN_PURCHASE')
                            .map((m) => m.occurredAt),
                        ].sort((a, b) => Date.parse(a) - Date.parse(b));
                        const prevCheckTime = prodChecks[0]?.occurredAt ?? stockEntryIsoList[0];
                        if (!prevCheckTime) return null;
                        const crossedDiscountDay = hasDayInInterval(prevCheckTime, new Date().toISOString(), item.discountDay);
                        const hasDraftDiscountVal = discountCounts[item.id] !== undefined && discountCounts[item.id] !== null;

                        if (!crossedDiscountDay || (previewSold <= 0 && !hasDraftDiscountVal)) return null;
                        const currentDiscountDraft = discountCounts[item.id];

                        return (
                          <div className="perforated-ticket-row">
                            <div className="perforated-ticket-head">
                              <span className="perforated-ticket-title">
                                <KineticPromoTagIcon size={15} />
                                <span>
                                  Terjual hari {item.discountDay}? <small>(−Rp {new Intl.NumberFormat('id-ID').format(item.discountPerUnit)}/pcs)</small>
                                </span>
                              </span>
                              <input
                                type="number"
                                min="0"
                                max={previewSold > 0 ? previewSold : undefined}
                                step="1"
                                inputMode="numeric"
                                className="stepper-input"
                                style={{ width: '72px', height: '44px', textAlign: 'center', fontSize: '14px', borderRadius: '10px', border: 'none', background: 'var(--surface-inset)' }}
                                placeholder="0"
                                aria-label={`Terjual saat diskon ${item.name}`}
                                value={currentDiscountDraft !== undefined && currentDiscountDraft !== null ? currentDiscountDraft : ''}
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
                            <div className="perforated-ticket-quick">
                              <button
                                type="button"
                                className={`stock-quick-chip ${currentDiscountDraft === 0 ? 'active-pas' : ''}`}
                                onClick={() => setDiscountCounts(prev => ({ ...prev, [item.id]: 0 }))}
                              >
                                0 pcs (Bukan {item.discountDay})
                              </button>
                              {previewSold > 0 && (
                                <button
                                  type="button"
                                  className={`stock-quick-chip ${currentDiscountDraft === previewSold ? 'active-zero' : ''}`}
                                  onClick={() => setDiscountCounts(prev => ({ ...prev, [item.id]: previewSold }))}
                                >
                                  Semua ({previewSold})
                                </button>
                              )}
                            </div>
                            {(currentDiscountDraft === null || currentDiscountDraft === undefined) && previewSold > 0 && (
                              <span className="perforated-ticket-warn">
                                Kosong = dianggap diskon semua &amp; masuk Perlu Diperiksa
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  </SwipeableItemCard>
                );
              };

              if (filteredCatalog.length > 36) {
                return (
                  <Suspense fallback={null}>
                    <VirtualizedCardStack
                      items={filteredCatalog}
                      getKey={(item) => item.id}
                      estimateSize={132}
                      gap={10}
                      className="stock-check-list"
                      renderItem={renderStockCheckCard}
                    />
                  </Suspense>
                );
              }

              return (
                <>
                  <div className="stock-check-list" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {Array.from(groupedStokByCategory.entries()).map(([catName, catItems]) => {
                      const accKey = `stok-${catName}`;
                      const isCollapsed = isCategoryCollapsed(accKey, catName, pagedStokCatalog.length);
                      return (
                        <div key={catName} className="category-accordion-group">
                          <button
                            type="button"
                            className="category-accordion-header"
                            aria-expanded={!isCollapsed}
                            onClick={() => toggleCategoryAccordion(accKey, catName, pagedStokCatalog.length)}
                          >
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                              <Suspense fallback={<span style={{ width: '22px', height: '22px', display: 'inline-block' }} />}>
                                <CategoryBadge25D category={catName} size={22} />
                              </Suspense>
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
        {/* SCREEN 4: SETORAN MITRA (LUXURY HANDOVER LEDGER V2)   */}
        {/* ======================================================== */}
        {currentScreen === 'setoran' && (() => {
          const sortedDeposits = [...(docPayload.deposits || [])].sort(
            (a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)
          );
          const activeDepositCycle =
            depositCycles.find((c) => c.isCurrent) ?? depositCycles[depositCycles.length - 1] ?? null;
          const salesStockChecksCount = activeDepositCycle?.stockChecksCount ?? 0;
          const hasOnlyOpeningStock =
            salesStockChecksCount === 0 && depositReadiness.stockedProductsCount > 0;
          const needsSalesCheckBeforeDeposit =
            depositReadiness.needsStockCheck || hasOnlyOpeningStock;
          const cycleNetSalesAfterDiscount = activeDepositCycle
            ? Math.max(0, activeDepositCycle.grossSales - activeDepositCycle.discountTotal.max)
            : Math.max(0, storeSummary.untungKotor.min);
          const cycleOtherIncome = activeDepositCycle?.otherIncomeTotal ?? storeSummary.otherIncomeTotal;
          const cycleExpensesLaci = activeDepositCycle?.expensesLaci ?? storeSummary.expensesLaci;
          const cycleNetCashDelta = cycleNetSalesAfterDiscount + cycleOtherIncome - cycleExpensesLaci;
          const cycleDamageRetail = activeDepositCycle?.damageLossRetail ?? 0;
          const cycleNetAfterOpsAndDamage =
            activeDepositCycle?.netAfterOpsAndDamage ?? Math.max(0, cycleNetCashDelta - cycleDamageRetail);
          const hasLaciDeficit = cycleNetCashDelta < 0;
          const cycleByDepositId = new Map(
            depositCycles.filter((c) => Boolean(c.depositId)).map((c) => [c.depositId as string, c])
          );
          const isCashCounted = receivedAmountInput !== null;
          const actualReceived = receivedAmountInput ?? 0;
          const discrepancy = actualReceived - expectedAmount;
          const canConfirmDeposit =
            serverDataLoaded && syncStatus.isOnline && !syncStatus.isSyncing && isCashCounted;
          const awaitingInitialSalesCheck =
            needsSalesCheckBeforeDeposit && expectedAmount === 0 && actualReceived === 0;

          let statusTag = 'MENUNGGU SETORAN';
          let statusColor = 'var(--muted)';
          let statusBg = 'var(--surface-subtle)';

          if (isCashCounted) {
            if (awaitingInitialSalesCheck || storeSummary.depositCertainty !== 'PASTI') {
              statusTag = 'PERLU DIPERIKSA';
              statusColor = 'var(--amber)';
              statusBg = 'var(--amber-pale)';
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
            ? 'Isi uang tunai yang diterima untuk dicocokkan.'
            : awaitingInitialSalesCheck
            ? 'Belum ada cek jual. Cek sisa stok dulu sebelum terima Rp 0.'
            : storeSummary.depositCertainty !== 'PASTI'
            ? 'Hitungan masih perkiraan. Lengkapi data stok atau diskon dulu.'
            : actualReceived === expectedAmount
            ? 'Uang diterima pas dengan target setoran.'
            : actualReceived < expectedAmount
            ? `Kurang Rp ${new Intl.NumberFormat('id-ID').format(expectedAmount - actualReceived)} dari target.`
            : `Lebih Rp ${new Intl.NumberFormat('id-ID').format(actualReceived - expectedAmount)} dari target.`;

          const compactDepositDateLabel = (() => {
            const d = depositDateIso ? new Date(depositDateIso) : new Date();
            if (Number.isNaN(d.getTime())) return depositDate;
            return new Intl.DateTimeFormat('id-ID', {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
            }).format(d);
          })();

          return (
            <div className="setoran-v2-root screen-reveal">
              {/* Header Bar: Docket Title & Date Pill */}
              <div className="master-settlement-slip">
                <div className="slip-header-bar">
                  <div className="slip-docket-title">
                    <span className="slip-docket-dot" />
                    <div>
                      <span>Setoran ke-{(docPayload.deposits?.length || 0) + 1}</span>
                      <span className="slip-docket-sub">
                        {salesStockChecksCount > 0
                          ? `${salesStockChecksCount}× cek stok terjual`
                          : 'Belum ada cek jual'}
                      </span>
                    </div>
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
                    <Calendar size={14} color="var(--brand-tint-text)" aria-hidden="true" />
                    <span>{compactDepositDateLabel}</span>
                    {selectedDateTab !== 'HARI_INI' && <span className="slip-date-badge-modified">Kustom</span>}
                    <ChevronDown size={14} style={{ opacity: 0.6 }} aria-hidden="true" />
                  </button>
                </div>

                {/* Warning Callout only if deposit calculation has uncertainty */}
                {isCashCounted && storeSummary.depositCertainty !== 'PASTI' && (
                  <div className="warning-callout" style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                      <KineticAlertPulseIcon size={16} />
                      <div style={{ fontSize: '12px', lineHeight: 1.4 }}>
                        {storeSummary.depositReviewReason || 'Hitungan belum final'}. Lengkapi dulu biar angka pasti.
                      </div>
                    </div>
                    <button
                      type="button"
                      className="setoran-clear-btn"
                      style={{ flexShrink: 0 }}
                      onClick={() => setShowReviewChecklistSheet(true)}
                    >
                      Lihat
                    </button>
                  </div>
                )}

                {(() => {
                  const closedDepositNotice = getLatestClosedPeriodDepositNotice(docPayload);
                  if (!closedDepositNotice) return null;
                  return (
                    <section
                      aria-label="Status setoran periode sebelumnya"
                      style={{
                        marginBottom: '12px',
                        padding: '12px',
                        borderRadius: '14px',
                        border:
                          closedDepositNotice.varianceStatus === 'SHORTAGE'
                            ? '1px solid rgba(220, 38, 38, 0.25)'
                            : closedDepositNotice.varianceStatus === 'SURPLUS'
                            ? '1px solid rgba(37, 99, 235, 0.22)'
                            : '1px solid rgba(22, 163, 74, 0.22)',
                        background:
                          closedDepositNotice.varianceStatus === 'SHORTAGE'
                            ? 'var(--red-pale)'
                            : closedDepositNotice.varianceStatus === 'SURPLUS'
                            ? 'var(--blue-pale)'
                            : 'var(--green-pale)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '12.5px', color: 'var(--ink)' }}>
                          Status Setoran Periode Sebelumnya
                        </strong>
                        <span
                          style={{
                            fontSize: '12px',
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: '8px',
                            background: 'var(--paper)',
                            color:
                              closedDepositNotice.varianceStatus === 'SHORTAGE'
                                ? 'var(--red)'
                                : closedDepositNotice.varianceStatus === 'SURPLUS'
                                ? 'var(--blue)'
                                : 'var(--green)',
                          }}
                        >
                          {closedDepositNotice.varianceStatus === 'SHORTAGE'
                            ? 'Kurang Setor'
                            : closedDepositNotice.varianceStatus === 'SURPLUS'
                            ? 'Lebih Setor'
                            : 'Selesai'}
                        </span>
                      </div>
                      <div className="tabular-nums" style={{ fontSize: '12px', color: 'var(--ink)', lineHeight: 1.45 }}>
                        Periode <strong>{closedDepositNotice.periodLabel}</strong>:{' '}
                        {closedDepositNotice.varianceStatus === 'SHORTAGE'
                          ? `kurang setor ${privacyHidden ? 'Rp ••••••' : `Rp ${new Intl.NumberFormat('id-ID').format(closedDepositNotice.varianceAmount)}`} tetap dicatat (tidak dihapus saat tutup periode).`
                          : closedDepositNotice.varianceStatus === 'SURPLUS'
                          ? `lebih setor ${privacyHidden ? 'Rp ••••••' : `+Rp ${new Intl.NumberFormat('id-ID').format(closedDepositNotice.varianceAmount)}`}.`
                          : 'setoran lunas sesuai target.'}
                      </div>
                      {closedDepositNotice.varianceNote && (
                        <div style={{ fontSize: '12px', color: 'var(--muted)', lineHeight: 1.4 }}>
                          Catatan selisih: {closedDepositNotice.varianceNote}
                        </div>
                      )}
                    </section>
                  );
                })()}

                {/* TIER 1: THEME-NATIVE LUXURY HERO SETTLEMENT CARD */}
                <section className="setoran-hero-sheet" aria-label="Target uang siap setoran">
                  <div className="setoran-hero-top">
                    <span className="setoran-hero-overline">Uang siap setoran</span>

                    {depositReadiness.stockedProductsCount > 0 && (
                      needsSalesCheckBeforeDeposit ? (
                        <button
                          type="button"
                          className="setoran-readiness-pill is-warning"
                          onClick={() => {
                            setStokTab('CEK');
                            navigateToScreen('stok');
                          }}
                        >
                          <span>
                            {hasOnlyOpeningStock
                              ? 'Belum cek jual · Cek Stok →'
                              : `Cek stok (${depositReadiness.checkedProductsCount}/${depositReadiness.stockedProductsCount}) →`}
                          </span>
                        </button>
                      ) : (
                        <span className="setoran-readiness-pill is-ready">
                          <CheckCircle2 size={13} aria-hidden="true" />
                          <span>
                            Stok dicek ({depositReadiness.checkedProductsCount}/{depositReadiness.stockedProductsCount})
                          </span>
                        </span>
                      )
                    )}
                  </div>

                  <button
                    type="button"
                    className="setoran-target-row chromatic-pocket-card"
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
                        formula: 'Omzet bersih = Barang terjual + Pemasukan − Biaya − Diskon − Rusak − Sisa',
                        rows: [
                          { label: 'Barang terjual', value: `+Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.grossSales.min)}` },
                          { label: 'Pemasukan tambahan', value: `+Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.otherIncomeTotal)}` },
                          { label: 'Biaya operasional', value: `-Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.expensesOperational)}`, isNegative: storeSummary.expensesOperational > 0 },
                          { label: 'Diskon manual (masuk biaya)', value: `-Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.discountTotal.max)}`, isNegative: storeSummary.discountTotal.max > 0 },
                          { label: 'Barang rusak', value: `-Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.damageLossRetailTotal)}`, isNegative: storeSummary.damageLossRetailTotal > 0 },
                          { label: 'Sisa barang', value: `-Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.sisaBarangRetail)}`, isNegative: storeSummary.sisaBarangRetail > 0 },
                          { label: 'Omzet bersih (periode aktif)', value: `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.omzetBersih.min)}`, isHighlight: true },
                          { label: 'Saldo akhir toko (omzet − setoran)', value: `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.saldoAkhirToko)}`, isNegative: storeSummary.saldoAkhirToko < 0 },
                          ...(storeSummary.hasNewDepositDue || storeSummary.previousExpectedTotal === 0
                            ? [{ label: 'Uang siap setoran saat ini', value: `Rp ${new Intl.NumberFormat('id-ID').format(expectedAmount)}`, isHighlight: true }]
                            : [{ label: 'Acuan setoran terakhir (tidak ada kewajiban baru)', value: `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.lastDepositExpectedAmount)}`, isHighlight: true }]),
                        ],
                        note: 'Selisih setoran siklus sebelumnya maupun periode berstatus Tutup Periode tidak memengaruhi kewajiban setoran periode berikutnya.',
                        showItemsLink: breakdown.length > 0,
                        itemsBreakdown: breakdown,
                      });
                    }}
                  >
                    <div className="setoran-hero-amount-row">
                      <div className="slip-target-amount tabular-nums">
                        <Suspense fallback={<MoneyDisplay amount={expectedAmount} size="hero" privacyHidden={privacyHidden} />}>
                          {privacyHidden ? (
                            <MoneyDisplay amount={expectedAmount} size="hero" privacyHidden />
                          ) : (
                            <OdometerCounter prefix="Rp " value={expectedAmount} />
                          )}
                        </Suspense>
                      </div>
                      <span className="setoran-hero-audit-cue">
                        <span>Rincian</span>
                        <ChevronRight size={14} aria-hidden="true" />
                      </span>
                    </div>

                    {!storeSummary.hasNewDepositDue && storeSummary.previousExpectedTotal > 0 && (
                      <p className="setoran-pocket-sub">
                        Tidak ada kewajiban baru. Nilai terakhir sebagai acuan.
                      </p>
                    )}
                  </button>

                  {/* Embedded Causal Reference Strip */}
                  <div className="slip-sales-reference">
                    <div className="slip-sales-ref-copy">
                      <span>Penjualan kotor terhitung</span>
                      <small>Dari cek stok siklus ini (sebelum diskon)</small>
                    </div>
                    <strong className="tabular-nums">
                      {(() => {
                        if (privacyHidden) return 'Rp ••••••';
                        const cycleGross = activeDepositCycle?.grossSales ?? 0;
                        const cycleDiscMin = activeDepositCycle?.discountTotal.min ?? 0;
                        const cycleDiscMax = activeDepositCycle?.discountTotal.max ?? 0;
                        const prefix = cycleDiscMin !== cycleDiscMax ? '≈ ' : '';
                        return `${prefix}Rp ${new Intl.NumberFormat('id-ID').format(cycleGross)}`;
                      })()}
                    </strong>
                  </div>

                  {/* Crystal-clear causal deficit notice when laci expenses > sales */}
                  {hasLaciDeficit && (
                    <div className="setoran-deficit-note" role="note">
                      <span>
                        Biaya laci ({`−Rp ${new Intl.NumberFormat('id-ID').format(cycleExpensesLaci)}`}) melebihi penjualan siklus ini.
                        Target setoran saat ini <strong>Rp 0</strong>, selisih{' '}
                        <strong className="tabular-nums">
                          −Rp {new Intl.NumberFormat('id-ID').format(Math.abs(cycleNetCashDelta))}
                        </strong>{' '}
                        otomatis diperhitungkan saat penjualan masuk.
                      </span>
                    </div>
                  )}
                </section>

                {/* Consolidated Causal Formula + Quick Biaya & Jasa Controls */}
                <ScrollReveal yOffset={10}>
                  <Suspense fallback={<div className="bento-card sakala-skeleton" style={{ minHeight: '140px' }} aria-hidden="true" />}>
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
                </ScrollReveal>

                {/* TIER 2: TACTILE CASH COUNTERPAD (SINGLE UNIFIED COMPONENT) */}
                <ScrollReveal yOffset={12}>
                <div className="setoran-focus-stack">
                  <div
                    className={`setoran-nominal-card bento-card native-touch-surface ${setoranNominalHoldGestures.isPressed ? 'is-pressing' : ''} ${setoranNominalHoldGestures.isHolding ? 'is-holding' : ''}`}
                    {...guardedSetoranHoldProps}
                  >
                    <div className="setoran-counter-head">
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
                        {receivedAmountInput !== null && (
                          <button
                            type="button"
                            className="setoran-clear-btn"
                            onClick={() => setReceivedAmountInput(null)}
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="slip-inline-input-box">
                      <span className="slip-inline-prefix">Rp</span>
                      <Suspense fallback={<input id="dep-received-amount" type="text" inputMode="numeric" className="slip-inline-input tabular-nums" disabled placeholder="Ketik nominal..." />}>
                        <CurrencyInput
                          id="dep-received-amount"
                          prefix=""
                          className="slip-inline-input tabular-nums"
                          placeholder="Ketik nominal..."
                          value={receivedAmountInput ?? ''}
                          onValueChange={(raw) => {
                            setReceivedAmountInput(raw === '' ? null : Number(raw));
                          }}
                          onFocus={(e) => e.target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })}
                        />
                      </Suspense>
                    </div>

                    {/* Contextual Rupiah Quick-Fill Strip */}
                    <div className="quick-amount-strip" role="group" aria-label="Pilih nominal cepat">
                      <HoldableQuickChip
                        active={isCashCounted && receivedAmountInput === expectedAmount}
                        onSelect={() => setReceivedAmountInput(expectedAmount)}
                        onHoldReset={() => {
                          setReceivedAmountInput(0);
                          showToast('Nominal setoran direset ke Rp 0');
                        }}
                      >
                        {expectedAmount > 0 ? 'Pas Target' : 'Nol (Rp 0)'}
                      </HoldableQuickChip>
                      <HoldableQuickChip
                        onSelect={() => setReceivedAmountInput((prev) => (prev ?? 0) + 10_000)}
                        onHoldReset={() => {
                          setReceivedAmountInput(0);
                          showToast('Nominal setoran direset ke Rp 0');
                        }}
                      >
                        +10 rb
                      </HoldableQuickChip>
                      <HoldableQuickChip
                        onSelect={() => setReceivedAmountInput((prev) => (prev ?? 0) + 50_000)}
                        onHoldReset={() => {
                          setReceivedAmountInput(0);
                          showToast('Nominal setoran direset ke Rp 0');
                        }}
                      >
                        +50 rb
                      </HoldableQuickChip>
                      <HoldableQuickChip
                        onSelect={() => setReceivedAmountInput((prev) => (prev ?? 0) + 100_000)}
                        onHoldReset={() => {
                          setReceivedAmountInput(0);
                          showToast('Nominal setoran direset ke Rp 0');
                        }}
                      >
                        +100 rb
                      </HoldableQuickChip>
                    </div>

                    {/* Integrated Note Row (No empty 3-column gap) */}
                    <button
                      type="button"
                      className={`setoran-note-row ${showDepositNoteInput || depositNote ? 'active' : ''}`}
                      aria-pressed={showDepositNoteInput || Boolean(depositNote)}
                      onClick={() => setShowDepositNoteInput(true)}
                    >
                      <span className="setoran-note-row-left">
                        <Pencil size={14} aria-hidden="true" />
                        <span className="setoran-note-row-text">
                          {depositNote ? `Catatan: ${depositNote}` : 'Tambah catatan (opsional)'}
                        </span>
                      </span>
                      <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} aria-hidden="true" />
                    </button>

                    {/* Integrated Reconciliation Footer inside Counterpad */}
                    <div className={`slip-reconcile-card ${!isCashCounted ? 'neutral' : awaitingInitialSalesCheck || storeSummary.depositCertainty !== 'PASTI' ? 'review' : actualReceived === expectedAmount ? 'match' : actualReceived > expectedAmount ? 'over' : 'short'}`}>
                      <div className="slip-reconcile-content">
                        <span className="slip-status-label" style={{ color: statusColor, background: statusBg }}>
                          {statusTag}
                        </span>
                        <span className="slip-reconcile-description">{reconciliationDescription}</span>
                        {awaitingInitialSalesCheck && (
                          <button
                            type="button"
                            className="setoran-reconcile-action-link"
                            onClick={() => {
                              setStokTab('CEK');
                              navigateToScreen('stok');
                            }}
                          >
                            Cek Sisa Stok dulu →
                          </button>
                        )}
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

                    {isCashCounted && (discrepancy > 0 || actualReceived > cycleNetAfterOpsAndDamage) && (
                      <div className="setoran-surplus-card" role="note">
                        <div className="setoran-surplus-head">
                          <span>Analisis Lebih Setor</span>
                          <strong className="tabular-nums">
                            +Rp {new Intl.NumberFormat('id-ID').format(Math.max(0, discrepancy))}
                          </strong>
                        </div>
                        <div className="setoran-surplus-rows">
                          <div className="setoran-surplus-row">
                            <span>Target setoran (sesudah biaya laci)</span>
                            <strong className="tabular-nums">
                              Rp {new Intl.NumberFormat('id-ID').format(expectedAmount)}
                            </strong>
                          </div>
                          {cycleDamageRetail > 0 && (
                            <div className="setoran-surplus-row">
                              <span>Sesudah dikurangi barang rusak (harga jual)</span>
                              <strong className="tabular-nums">
                                Rp {new Intl.NumberFormat('id-ID').format(cycleNetAfterOpsAndDamage)}
                              </strong>
                            </div>
                          )}
                          <div className="setoran-surplus-row">
                            <span>Selisih di atas hitungan laci &amp; rusak</span>
                            <strong className="tabular-nums" style={{ color: 'var(--blue)' }}>
                              +Rp {new Intl.NumberFormat('id-ID').format(Math.max(0, actualReceived - cycleNetAfterOpsAndDamage))}
                            </strong>
                          </div>
                        </div>
                        <p className="setoran-surplus-note">
                          Kelebihan atas target dicatat sebagai informasi pada transaksi siklus berjalan dan tidak memengaruhi kewajiban periode berikutnya.
                        </p>
                        {needsSalesCheckBeforeDeposit && (
                          <button
                            type="button"
                            className="btn btn-paper"
                            style={{ alignSelf: 'flex-start', minHeight: '44px', padding: '0 12px', fontSize: '12px', fontWeight: 700 }}
                            onClick={() => {
                              setStokTab('CEK');
                              navigateToScreen('stok');
                            }}
                          >
                            Cek Stok Terjual →
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                </ScrollReveal>
              </div>

              {/* TIER 3: SINGLE IN-FLOW PRIMARY SETTLEMENT ACTION (ZERO DOUBLE-BUTTON CLUTTER) */}
              <ScrollReveal yOffset={12}>
              <div className="setoran-sticky-confirm">
                {!isCashCounted && (
                  <p className="setoran-confirm-hint" role="status">
                    {expectedAmount === 0
                      ? 'Ketuk “Nol (Rp 0)” atau isi nominal uang untuk mengaktifkan simpan.'
                      : 'Ketuk “Pas Target” atau isi nominal uang untuk mengaktifkan simpan.'}
                  </p>
                )}

                <Suspense fallback={<div className="sakala-skeleton" style={{ height: '54px' }} />}>
                  <SwipeToConfirm
                    label={
                      isCashCounted
                        ? `Geser Simpan (Rp ${new Intl.NumberFormat('id-ID').format(actualReceived)})`
                        : 'Geser untuk Simpan Setoran'
                    }
                    busyLabel="Menyimpan Setoran..."
                    isBusy={syncStatus.isSyncing}
                    disabled={!canConfirmDeposit}
                    onConfirm={handleSaveDeposit}
                  />
                </Suspense>

                {isCashCounted && (
                  <button
                    type="button"
                    className="btn-subtle-save"
                    disabled={!canConfirmDeposit}
                    onClick={handleSaveDeposit}
                  >
                    <InteractiveSaveIcon size={15} active={syncStatus.isSyncing} />
                    <span>Simpan Setoran Langsung</span>
                  </button>
                )}
              </div>
              </ScrollReveal>

              {/* Compact Chronological History of Deposits */}
              {sortedDeposits.length > 0 && (
                <ScrollReveal yOffset={12}>
                <section aria-label="Riwayat setoran terakhir" style={{ marginBottom: '16px' }}>
                  <div className="section-label-luxury" style={{ marginBottom: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <span>Riwayat Setoran Terakhir</span>
                    <button
                      type="button"
                      onClick={() => {
                        setRiwayatFilter('setoran');
                        navigateToScreen('riwayat');
                      }}
                      style={{ fontSize: '12px', fontWeight: 800, color: 'var(--blue)', minHeight: '44px', padding: '0 4px' }}
                    >
                      Lihat Semua →
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {sortedDeposits.slice(0, 3).map((dep, idx) => {
                      const matchedCycle = cycleByDepositId.get(dep.id);
                      const authExpected = matchedCycle?.expectedDeposit ?? dep.expectedAmount;
                      const authDiscrepancy = dep.receivedAmount - authExpected;
                      const depositNum = matchedCycle?.cycleNumber ?? (sortedDeposits.length - idx);
                      return (
                      <SwipeableItemCard
                        key={dep.id}
                        editLabel="Detail"
                        onQuickEdit={() =>
                          setDetailModal({
                            title: `Rincian Setoran #${depositNum}`,
                            formula: 'Selisih = Diterima − Seharusnya',
                            rows: [
                              { label: 'Setoran seharusnya', value: `Rp ${new Intl.NumberFormat('id-ID').format(authExpected)}` },
                              { label: 'Uang fisik diterima', value: `Rp ${new Intl.NumberFormat('id-ID').format(dep.receivedAmount)}`, isHighlight: true },
                              { label: 'Selisih penyerahan (informasional)', value: `${authDiscrepancy > 0 ? '+' : ''}Rp ${new Intl.NumberFormat('id-ID').format(authDiscrepancy)}`, isNegative: authDiscrepancy < 0 },
                              ...(matchedCycle ? [{ label: 'Saldo akhir toko siklus', value: `${matchedCycle.saldoAkhirToko < 0 ? '−' : ''}Rp ${new Intl.NumberFormat('id-ID').format(Math.abs(matchedCycle.saldoAkhirToko))}`, isNegative: matchedCycle.saldoAkhirToko < 0 }] : []),
                            ],
                            note: dep.notes || 'Penyerahan uang tunai dari mitra ke pemilik toko (selisih tidak terbawa ke siklus berikutnya).',
                            correctionTarget: {
                              type: 'DEPOSIT',
                              targetId: dep.id,
                              title: `Setoran #${depositNum}`,
                            },
                          })
                        }
                        deleteLabel="Koreksi"
                        onQuickDelete={() =>
                          openDirectCorrection({
                            type: 'DEPOSIT',
                            targetId: dep.id,
                            title: `Setoran #${depositNum}`,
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
                            borderRadius: '14px',
                            background: 'var(--paper)',
                            border: '1px solid var(--border-hairline)',
                          }}
                        >
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <strong style={{ fontSize: '13px', display: 'block' }}>
                              Setoran #{depositNum}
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
                                  color: authDiscrepancy === 0 ? 'var(--green)' : authDiscrepancy < 0 ? 'var(--red)' : 'var(--blue)',
                                }}
                              >
                                {authDiscrepancy === 0
                                  ? 'Pas'
                                  : authDiscrepancy < 0
                                  ? `Kurang Rp ${new Intl.NumberFormat('id-ID').format(Math.abs(authDiscrepancy))}`
                                  : `Lebih Rp ${new Intl.NumberFormat('id-ID').format(authDiscrepancy)}`}
                              </span>
                            </div>
                            <button
                              type="button"
                              className="btn btn-paper"
                              aria-label={`Buka struk Setoran #${depositNum}`}
                              style={{ minHeight: '44px', padding: '0 10px', fontSize: '12px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveReceiptData(
                                  matchedCycle
                                    ? buildReceiptDataForDepositCycle(matchedCycle)
                                    : {
                                        depositNumber: depositNum,
                                        occurredAt: dep.occurredAt,
                                        expectedAmount: authExpected,
                                        receivedAmount: dep.receivedAmount,
                                        discrepancy: authDiscrepancy,
                                        notes: dep.notes,
                                      }
                                );
                                setShowReceiptSheet(true);
                              }}
                            >
                              <Printer size={13} aria-hidden="true" />
                              <span>Struk</span>
                            </button>
                          </div>
                        </div>
                      </SwipeableItemCard>
                    );
                    })}
                  </div>
                </section>
                </ScrollReveal>
              )}

              {/* Discreet Owner Action (Separated from Employee Handover Counterpad) */}
              <ScrollReveal yOffset={10}>
              <button
                type="button"
                className="setoran-owner-prive-card bento-card"
                onClick={() => setShowWithdrawModal(true)}
              >
                <span className="setoran-owner-prive-left">
                  <span className="setoran-owner-prive-icon">
                    <Wallet size={16} aria-hidden="true" />
                  </span>
                  <span>
                    <strong>Ambil Uang Pribadi (Prive)</strong>
                    <small>Pakai uang pribadi pemilik, bukan uang setoran kasir</small>
                  </span>
                </span>
                <KineticCashFlowIcon direction="out" size={16} />
              </button>
              </ScrollReveal>
            </div>
          );
        })()}

        {/* ======================================================== */}
        {/* SECONDARY SCREEN: BIAYA & PEMASUKAN                      */}
        {/* ======================================================== */}
        {currentScreen === 'biaya' && (
          <Suspense fallback={<div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }} aria-hidden="true"><div className="sakala-skeleton sakala-skeleton-card" /><div className="sakala-skeleton sakala-skeleton-row" /></div>}>
            <BiayaScreen
              docPayload={docPayload}
              catalogList={catalogList}
              storeSummary={storeSummary}
              expectedAmount={expectedAmount}
              biayaTab={biayaTab}
              setBiayaTab={setBiayaTab}
              expenseName={expenseName}
              setExpenseName={setExpenseName}
              expenseAmountStr={expenseAmountStr}
              setExpenseAmountStr={setExpenseAmountStr}
              expenseSourceMoney={expenseSourceMoney}
              setExpenseSourceMoney={setExpenseSourceMoney}
              otherIncomeName={otherIncomeName}
              setOtherIncomeName={setOtherIncomeName}
              otherIncomeNominalStr={otherIncomeNominalStr}
              setOtherIncomeNominalStr={setOtherIncomeNominalStr}
              otherIncomeQty={otherIncomeQty}
              setOtherIncomeQty={setOtherIncomeQty}
              serverDataLoaded={serverDataLoaded}
              syncStatus={syncStatus}
              navigateToScreen={navigateToScreen}
              handleSaveExpense={handleSaveExpense}
              handleSaveOtherIncome={handleSaveOtherIncome}
              requestVoidOperationalEntry={requestVoidOperationalEntry}
            />
          </Suspense>
        )}

        {/* ======================================================== */}
        {/* SECONDARY SCREEN: LAPORAN KEUANGAN SEJATI                */}
        {/* ======================================================== */}
        {currentScreen === 'laporan' && (
          <Suspense
            fallback={
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }} aria-hidden="true">
                <div className="sakala-skeleton sakala-skeleton-hero" />
                <div className="sakala-skeleton sakala-skeleton-card" />
              </div>
            }
          >
            <LaporanScreen
              laporanTab={laporanTab}
              setLaporanTab={setLaporanTab}
              ringkasanPeriod={ringkasanPeriod}
              setRingkasanPeriod={setRingkasanPeriod}
              ringkasanAnchorDate={ringkasanAnchorDate}
              setRingkasanAnchorDate={setRingkasanAnchorDate}
              computeSteppedAnchorDate={computeSteppedAnchorDate}
              canStepForwardAnchorDate={canStepForwardAnchorDate}
              laporanPeriodCapsuleLabel={laporanPeriodCapsuleLabel}
              setShowRingkasanDatePicker={setShowRingkasanDatePicker}
              docPayload={docPayload}
              catalogList={catalogList}
              ledgerEvents={ledgerEvents}
              ringkasanRange={ringkasanRange}
              ringkasanData={ringkasanData}
              laporanAsOfEngine={laporanAsOfEngine}
              privacyHidden={privacyHidden}
              serverDataLoaded={serverDataLoaded}
              hasRecordedStock={hasRecordedStock}
              forensicReport={forensicReport}
              handleShareReport={handleShareReport}
              onOpenExport={() => setExportSheetMode('laporan')}
              setDetailModal={setDetailModal}
              executeSaveTransaction={executeSaveTransaction}
              onPeriodClosed={() => {
                hasInitializedPostCloseFilterRef.current = true;
                setKatalogStockFilter('TERSEDIA');
                setShowOutOfStockInCek(false);
                setKatalogPage(1);
                setStokPage(1);
              }}
              onNavigateToStockCheck={() => {
                setStokTab('CEK');
                setStokStatusFilter('PERLU_DICEK');
                navigateToScreen('stok');
              }}
            />
          </Suspense>
        )}

        {/* ======================================================== */}
        {/* SECONDARY SCREEN: RIWAYAT CATATAN LENGKAP                */}
        {/* ======================================================== */}
        {currentScreen === 'riwayat' && (
          <Suspense
            fallback={
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }} aria-hidden="true">
                <div className="sakala-skeleton sakala-skeleton-row" />
                <div className="sakala-skeleton sakala-skeleton-row" />
                <div className="sakala-skeleton sakala-skeleton-row" />
              </div>
            }
          >
            <RiwayatScreen
              riwayatViewMode={riwayatViewMode}
              setRiwayatViewMode={setRiwayatViewMode}
              depositCycles={depositCycles}
              navigateToScreen={navigateToScreen}
              riwayatFilter={riwayatFilter}
              riwayatSort={riwayatSort}
              riwayatSearch={riwayatSearch}
              setRiwayatSearch={setRiwayatSearch}
              setRiwayatPageSize={setRiwayatPageSize}
              riwayatPageSize={riwayatPageSize}
              showRiwayatFilterSheet={showRiwayatFilterSheet}
              setShowRiwayatFilterSheet={setShowRiwayatFilterSheet}
              filteredSortedHistory={filteredSortedHistory}
              riwayatMultiSelect={riwayatMultiSelect}
              setRiwayatMultiSelect={setRiwayatMultiSelect}
              selectedRiwayatIds={selectedRiwayatIds}
              setSelectedRiwayatIds={setSelectedRiwayatIds}
              serverDataLoaded={serverDataLoaded}
              syncStatus={syncStatus}
              privacyHidden={privacyHidden}
              requestVoidHistoryTargets={requestVoidHistoryTargets}
              setDetailModal={setDetailModal}
              forensicReport={forensicReport}
            />
          </Suspense>
        )}

        {/* ======================================================== */}
        {/* SECONDARY SCREEN: LAINNYA & PENGATURAN                   */}
        {/* ======================================================== */}
        {currentScreen === 'lainnya' && (
          <div className="screen-reveal" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="kelola-profile-card bento-card">
              <div className="kelola-profile-left">
                <div className="home-greeting-avatar" aria-hidden="true">
                  <SakalaMonogramMark size={44} />
                </div>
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
                  setCatatSheetMode('RUSAK');
                  setShowCatatSheet(true);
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

            <button
              type="button"
              className="kelola-theme-shortcut"
              onClick={() => navigateToScreen('pengaturan')}
            >
              <div>
                <div style={{ fontSize: '13.5px', fontWeight: 700 }}>Tema Tampilan Toko</div>
                <div style={{ fontSize: '12px', color: 'var(--muted)' }}>
                  Pilih dari 4 tema di Pengaturan
                </div>
              </div>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: 700, color: 'var(--brand-tint-text)' }}>
                <span>Ubah</span>
                <ChevronRight size={15} />
              </span>
            </button>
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
                  <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--ink)' }}>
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
                      style={{ minHeight: '44px', fontSize: '12.5px', fontWeight: 700 }}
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
                <OnboardingEmptyCard
                  onAddFirstProduct={openAddProductModal}
                  onLoadSampleData={handleLoadSampleData}
                  isBusy={syncStatus.isSyncing}
                  canMutate={serverDataLoaded && syncStatus.isOnline}
                />
              )
            ) : (
              <>
                <TemporalHeadlineBar
                  selectedAsOfIso={selectedAsOfIso}
                  onChangeAsOfIso={setSelectedAsOfIso}
                  contextLabel="Posisi Katalog & Harga"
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
                  <Suspense fallback={<div className="sakala-skeleton sakala-skeleton-card" aria-hidden="true" />}>
                    <ThemeSelectorPanel activeTheme={theme} onSelectTheme={setTheme} />
                  </Suspense>
                </div>

                <div className="settings-row-item" style={{ flexWrap: 'wrap', gap: '10px' }}>
                  <div className="menu-inset-text" style={{ minWidth: '180px' }}>
                    <span className="menu-inset-title">Aplikasi Layar Utama (PWA)</span>
                    <span className="menu-inset-meta">Buka penuh seperti aplikasi native tanpa bar browser</span>
                  </div>
                  <Suspense fallback={null}>
                    <PWAInstallButton />
                  </Suspense>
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
        </PullToRefreshStage>
      </main>

      {/* Lazy-mounted secondary sheets & modals */}
      {(() => {
        const anyModalOpen = Boolean(
          showDateModal ||
          bentoPeekBucket ||
          showFabActionSheet ||
          showPurchaseDateModal ||
          showAmountModal ||
          showDiscrepancyModal ||
          showAddProductModal ||
          showQuickRestokModal ||
          showCalculationWhyModal ||
          saveResultModal?.isOpen ||
          detailModal ||
          showItemsBreakdownModal ||
          showPriceCheckModal ||
          showWithdrawModal ||
          directCorrectionTarget ||
          showRingkasanDatePicker ||
          showDeleteSampleModal ||
          showCartSheet ||
          showKatalogFilterSheet ||
          showStokFilterSheet ||
          showCatatFilterSheet ||
          showRiwayatFilterSheet ||
          showTimelineFilterSheet ||
          showPackPickerSheet ||
          confirmActionSheet ||
          showSavedChecksSheet ||
          showDepositNoteInput ||
          showTimelineSheet ||
          mountedLazySheets.katalogFilter ||
          mountedLazySheets.stokFilter ||
          mountedLazySheets.catatFilter ||
          mountedLazySheets.riwayatFilter ||
          mountedLazySheets.timelineFilter ||
          mountedLazySheets.pack
        );
        if (!anyModalOpen && !mountedLazySheets.modals) return null;
        return (
          <Suspense fallback={null}>
            <AppModals
              currentScreen={currentScreen}
              docPayload={docPayload}
              catalogList={catalogList}
              activeCatalogList={activeCatalogList}
              inactiveCatalogList={inactiveCatalogList}
              ledgerEvents={ledgerEvents}
              storeSummary={storeSummary}
              stockIntelligence={stockIntelligence}
              currentPeriodData={currentPeriodData}
              serverDataLoaded={serverDataLoaded}
              syncStatus={syncStatus}
              showToast={showToast}
              navigateToScreen={navigateToScreen}
              hasRecordedStock={hasRecordedStock}
              showDateModal={showDateModal}
              setShowDateModal={setShowDateModal}
              selectedDateTab={selectedDateTab}
              setSelectedDateTab={setSelectedDateTab}
              setDepositDate={setDepositDate}
              setDepositDateIso={setDepositDateIso}
              customDateInput={customDateInput}
              setCustomDateInput={setCustomDateInput}
              bentoPeekBucket={bentoPeekBucket}
              setBentoPeekBucket={setBentoPeekBucket}
              setStockIntelBucket={setStockIntelBucket}
              setStokPage={setStokPage}
              setKatalogPage={setKatalogPage}
              showFabActionSheet={showFabActionSheet}
              setShowFabActionSheet={setShowFabActionSheet}
              stockCounts={stockCounts}
              setStockCounts={setStockCounts}
              setDiscountCounts={setDiscountCounts}
              setCheckedTodayIds={setCheckedTodayIds}
              handleSaveStockCheck={handleSaveStockCheck}
              showPurchaseDateModal={showPurchaseDateModal}
              setShowPurchaseDateModal={setShowPurchaseDateModal}
              purchaseDateTab={purchaseDateTab}
              setPurchaseDateTab={setPurchaseDateTab}
              purchaseDateKey={purchaseDateKey}
              setPurchaseDateKey={setPurchaseDateKey}
              customPurchaseDateInput={customPurchaseDateInput}
              setCustomPurchaseDateInput={setCustomPurchaseDateInput}
              purchaseDateShortLabel={purchaseDateShortLabel}
              showAmountModal={showAmountModal}
              setShowAmountModal={setShowAmountModal}
              customAmountInput={customAmountInput}
              setCustomAmountInput={setCustomAmountInput}
              expectedAmount={expectedAmount}
              receivedAmount={receivedAmount}
              setReceivedAmountInput={setReceivedAmountInput}
              showDiscrepancyModal={showDiscrepancyModal}
              setShowDiscrepancyModal={setShowDiscrepancyModal}
              showCalculationWhyModal={showCalculationWhyModal}
              setShowCalculationWhyModal={setShowCalculationWhyModal}
              showAddProductModal={showAddProductModal}
              setShowAddProductModal={setShowAddProductModal}
              editingProductId={editingProductId}
              newProdName={newProdName}
              setNewProdName={setNewProdName}
              newProdCategory={newProdCategory}
              setNewProdCategory={setNewProdCategory}
              newProdPreset={newProdPreset}
              setNewProdPreset={setNewProdPreset}
              newProdUnit={newProdUnit}
              setNewProdUnit={setNewProdUnit}
              newProdPackSize={newProdPackSize}
              setNewProdPackSize={setNewProdPackSize}
              newProdPurchasePacks={newProdPurchasePacks}
              setNewProdPurchasePacks={setNewProdPurchasePacks}
              newProdCostPerPack={newProdCostPerPack}
              setNewProdCostPerPack={setNewProdCostPerPack}
              newProdIsCostUnknown={newProdIsCostUnknown}
              setNewProdIsCostUnknown={setNewProdIsCostUnknown}
              newProdSellingPrice={newProdSellingPrice}
              setNewProdSellingPrice={setNewProdSellingPrice}
              setNewProdIcon={setNewProdIcon}
              newProdDiscountDay={newProdDiscountDay}
              setNewProdDiscountDay={setNewProdDiscountDay}
              newProdDiscountPerUnit={newProdDiscountPerUnit}
              setNewProdDiscountPerUnit={setNewProdDiscountPerUnit}
              editOriginalStockUnits={editOriginalStockUnits}
              editStockDirty={editStockDirty}
              setEditStockDirty={setEditStockDirty}
              handleSaveProduct={handleSaveProduct}
              requestArchiveProducts={requestArchiveProducts}
              requestReactivateProducts={requestReactivateProducts}
              requestRemoveProducts={requestRemoveProducts}
              receiptPackSizeCheck={receiptPackSizeCheck}
              setReceiptPackSizeCheck={setReceiptPackSizeCheck}
              receiptSingleImageDraft={receiptSingleImageDraft}
              receiptSingleSourceMoney={receiptSingleSourceMoney}
              setReceiptSingleSourceMoney={setReceiptSingleSourceMoney}
              receiptSingleMeta={receiptSingleMeta}
              setReceiptSingleMeta={setReceiptSingleMeta}
              onDiscardSingleReceiptImage={handleDiscardSingleReceiptImage}
              onReprocessSingleReceiptImage={handleReprocessSingleReceiptImage}
              receiptSingleReprocessing={receiptSingleReprocessing}
              onReceiptScanInAddProduct={handleReceiptScanInAddProduct}
              onCloseAddProductModal={closeAddProductModal}
              showQuickRestokModal={showQuickRestokModal}
              setShowQuickRestokModal={setShowQuickRestokModal}
              quickRestokProductId={quickRestokProductId}
              setQuickRestokProductId={setQuickRestokProductId}
              quickRestokQty={quickRestokQty}
              setQuickRestokQty={setQuickRestokQty}
              quickRestokUnit={quickRestokUnit}
              setQuickRestokUnit={setQuickRestokUnit}
              quickRestokCostStr={quickRestokCostStr}
              setQuickRestokCostStr={setQuickRestokCostStr}
              quickRestokCostUnknown={quickRestokCostUnknown}
              setQuickRestokCostUnknown={setQuickRestokCostUnknown}
              quickRestokSourceMoney={quickRestokSourceMoney}
              setQuickRestokSourceMoney={setQuickRestokSourceMoney}
              handleSaveQuickRestok={handleSaveQuickRestok}
              openCatatForProduct={openCatatForProduct}
              saveResultModal={saveResultModal}
              setSaveResultModal={setSaveResultModal}
              detailModal={detailModal}
              setDetailModal={setDetailModal}
              showItemsBreakdownModal={showItemsBreakdownModal}
              setShowItemsBreakdownModal={setShowItemsBreakdownModal}
              openDirectCorrection={openDirectCorrection}
              showPriceCheckModal={showPriceCheckModal}
              setShowPriceCheckModal={setShowPriceCheckModal}
              selectedProduct={selectedProduct}
              purchaseQty={purchaseQty}
              purchaseUnit={purchaseUnit}
              customPurchaseCost={customPurchaseCost}
              newSellingPriceInput={newSellingPriceInput}
              setNewSellingPriceInput={setNewSellingPriceInput}
              handleUpdateSellingPrice={handleUpdateSellingPrice}
              showWithdrawModal={showWithdrawModal}
              setShowWithdrawModal={setShowWithdrawModal}
              withdrawAmountStr={withdrawAmountStr}
              setWithdrawAmountStr={setWithdrawAmountStr}
              withdrawNote={withdrawNote}
              setWithdrawNote={setWithdrawNote}
              handleSaveWithdrawal={handleSaveWithdrawal}
              directCorrectionTarget={directCorrectionTarget}
              setDirectCorrectionTarget={setDirectCorrectionTarget}
              directCorrectionValue={directCorrectionValue}
              setDirectCorrectionValue={setDirectCorrectionValue}
              directCorrectionReason={directCorrectionReason}
              setDirectCorrectionReason={setDirectCorrectionReason}
              directCorrectionError={directCorrectionError}
              setDirectCorrectionError={setDirectCorrectionError}
              handleSaveDirectCorrection={handleSaveDirectCorrection}
              showRingkasanDatePicker={showRingkasanDatePicker}
              setShowRingkasanDatePicker={setShowRingkasanDatePicker}
              ringkasanAnchorDate={ringkasanAnchorDate}
              setRingkasanAnchorDate={setRingkasanAnchorDate}
              showDeleteSampleModal={showDeleteSampleModal}
              setShowDeleteSampleModal={setShowDeleteSampleModal}
              handleConfirmDeleteSample={handleConfirmDeleteSample}
              showCartSheet={showCartSheet}
              setShowCartSheet={setShowCartSheet}
              purchaseCart={purchaseCart}
              cartSummary={cartSummary}
              cartTotalCost={cartTotalCost}
              handleOpenProductCard={handleOpenProductCard}
              requestRemoveCartItems={requestRemoveCartItems}
              handleSaveAllCartPurchases={handleSaveAllCartPurchases}
              mountedLazySheets={mountedLazySheets}
              showKatalogFilterSheet={showKatalogFilterSheet}
              setShowKatalogFilterSheet={setShowKatalogFilterSheet}
              katalogStockFilter={katalogStockFilter}
              setKatalogStockFilter={setKatalogStockFilter}
              barangCategory={barangCategory}
              setBarangCategory={setBarangCategory}
              stokCategory={stokCategory}
              setStokCategory={setStokCategory}
              katalogSort={katalogSort}
              setKatalogSort={setKatalogSort}
              showStokFilterSheet={showStokFilterSheet}
              setShowStokFilterSheet={setShowStokFilterSheet}
              stokStatusFilter={stokStatusFilter}
              setStokStatusFilter={setStokStatusFilter}
              stokSort={stokSort}
              setStokSort={setStokSort}
              showCatatFilterSheet={showCatatFilterSheet}
              setShowCatatFilterSheet={setShowCatatFilterSheet}
              catatCategory={catatCategory}
              setCatatCategory={setCatatCategory}
              catatSort={catatSort}
              setCatatSort={setCatatSort}
              showRiwayatFilterSheet={showRiwayatFilterSheet}
              setShowRiwayatFilterSheet={setShowRiwayatFilterSheet}
              riwayatFilter={riwayatFilter}
              setRiwayatFilter={setRiwayatFilter}
              riwayatSort={riwayatSort}
              setRiwayatSort={setRiwayatSort}
              setRiwayatPageSize={setRiwayatPageSize}
              showTimelineFilterSheet={showTimelineFilterSheet}
              setShowTimelineFilterSheet={setShowTimelineFilterSheet}
              timelineFilter={timelineFilter}
              setTimelineFilter={setTimelineFilter}
              showPackPickerSheet={showPackPickerSheet}
              setShowPackPickerSheet={setShowPackPickerSheet}
              cardDraftPackType={cardDraftPackType}
              setCardDraftPackType={setCardDraftPackType}
              setCardDraftUnit={setCardDraftUnit}
              setCardDraftUnitsPerPack={setCardDraftUnitsPerPack}
              openedCardId={openedCardId}
              confirmActionSheet={confirmActionSheet}
              setConfirmActionSheet={setConfirmActionSheet}
              showSavedChecksSheet={showSavedChecksSheet}
              setShowSavedChecksSheet={setShowSavedChecksSheet}
              savedChecksMultiSelect={savedChecksMultiSelect}
              setSavedChecksMultiSelect={setSavedChecksMultiSelect}
              selectedSavedCheckIds={selectedSavedCheckIds}
              setSelectedSavedCheckIds={setSelectedSavedCheckIds}
              requestVoidHistoryTargets={requestVoidHistoryTargets}
              showDepositNoteInput={showDepositNoteInput}
              setShowDepositNoteInput={setShowDepositNoteInput}
              depositNote={depositNote}
              setDepositNote={setDepositNote}
              showTimelineSheet={showTimelineSheet}
              setShowTimelineSheet={setShowTimelineSheet}
              expandedDays={expandedDays}
              setExpandedDays={setExpandedDays}
            />
          </Suspense>
        );
      })()}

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
                        setSelectedCatalogProductDetail(null);
                        setCatatSheetMode('RUSAK');
                        setShowCatatSheet(true);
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
              <span style={{ fontSize: '14px', fontWeight: 800, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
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
              fontWeight: 700,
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
                  closedPeriods={docPayload.closedPeriods}
                  stockByProduct={activeStoreSummary.stockByProduct}
                  canMutate={serverDataLoaded && syncStatus.isOnline}
                  isSyncing={syncStatus.isSyncing}
                  onSaveQuickPurchase={handleQuickCatatPurchase}
                  onSaveExpense={saveExpenseRecord}
                  onSaveOtherIncome={saveOtherIncomeRecord}
                  onSaveDamage={handleQuickCatatDamage}
                  onSaveOwnerWithdrawal={handleQuickCatatOwnerWithdrawal}
                  onOpenFullShoppingCart={() => navigateToScreen('catat')}
                  onOpenAddProduct={openAddProductModal}
                  onOpenReceiptScanner={openReceiptScanner}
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

              {mountedLazySheets.exportSheet && (
                <ExportReportSheet
                  open={exportSheetMode !== null}
                  onOpenChange={(open) => {
                    if (!open) setExportSheetMode(null);
                  }}
                  contextTitle={exportSheetMode === 'riwayat' ? 'Ekspor Riwayat & Siklus' : 'Ekspor & Cetak Laporan'}
                  contextSubtitle={
                    exportSheetMode === 'riwayat'
                      ? `${filteredSortedHistory.length} catatan · Filter: ${riwayatFilter === 'semua' ? 'Semua' : riwayatFilter}`
                      : `Periode: ${laporanPeriodCapsuleLabel}`
                  }
                  onExportPdf={async () => {
                    const mod = await import('@/utils/exportReports');
                    if (exportSheetMode === 'riwayat') {
                      return mod.exportRiwayatPdf({
                        viewMode: riwayatViewMode,
                        filterLabel: riwayatFilter === 'semua' ? 'Semua' : riwayatFilter,
                        searchQuery: riwayatSearch,
                        depositCycles,
                        historyItems: filteredSortedHistory,
                        forensicReport,
                      });
                    }
                    return mod.exportLaporanPdf({
                      periodLabel: laporanPeriodCapsuleLabel,
                      periodKind: ringkasanPeriod,
                      ringkasanData,
                      laporanAsOfEngine,
                      catalogList,
                      depositCycles,
                      historyItems: filteredSortedHistory,
                      hasRecordedStock,
                      forensicReport,
                    });
                  }}
                  onExportXlsx={async () => {
                    const mod = await import('@/utils/exportReports');
                    if (exportSheetMode === 'riwayat') {
                      return mod.exportRiwayatXlsx({
                        viewMode: riwayatViewMode,
                        filterLabel: riwayatFilter === 'semua' ? 'Semua' : riwayatFilter,
                        searchQuery: riwayatSearch,
                        depositCycles,
                        historyItems: filteredSortedHistory,
                        forensicReport,
                      });
                    }
                    return mod.exportLaporanXlsx({
                      periodLabel: laporanPeriodCapsuleLabel,
                      periodKind: ringkasanPeriod,
                      ringkasanData,
                      laporanAsOfEngine,
                      catalogList,
                      depositCycles,
                      historyItems: filteredSortedHistory,
                      hasRecordedStock,
                      forensicReport,
                    });
                  }}
                  onBrowserPrint={() => window.print()}
                  onShareText={exportSheetMode === 'laporan' ? handleShareReport : undefined}
                  onToast={showToast}
                />
              )}

              {mountedLazySheets.receiptReview && (
                <ReceiptReviewSheet
                  open={showReceiptReviewSheet}
                  onOpenChange={(nextOpen) => {
                    if (!nextOpen) {
                      cleanupReceiptDraft(receiptReviewImageDraft);
                      setReceiptReviewImageDraft(null);
                      setReceiptReviewInitialDraft(null);
                    }
                    setShowReceiptReviewSheet(nextOpen);
                  }}
                  initialDraft={receiptReviewInitialDraft}
                  initialImageDraft={receiptReviewImageDraft}
                  catalog={catalogList}
                  currentPayload={docPayload}
                  canMutate={serverDataLoaded && syncStatus.isOnline}
                  isSyncing={syncStatus.isSyncing}
                  onSaveReceipt={handleSaveReceiptBatch}
                  onToast={showToast}
                />
              )}
            </Suspense>

            <ResponsiveSheet
              open={showNotificationsSheet}
              onOpenChange={setShowNotificationsSheet}
              title="Pengingat & Status Kas"
              description="Ringkasan cek rak dan setoran kasir saat ini."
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
                      Cek Rak ({catalogList.filter((p) => hasRecordedStock(p.id)).length}/{catalogList.length} barang)
                    </strong>
                    <span style={{ fontSize: '12px', color: 'var(--muted)', lineHeight: 1.4 }}>
                      {catalogList.filter((p) => hasRecordedStock(p.id)).length === catalogList.length
                        ? 'Semua barang punya catatan stok.'
                        : 'Masih ada barang yang belum diisi stok fisiknya.'}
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
                        ? `Ada Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.remainingDeposit)} yang belum disetor ke pemilik.`
                        : 'Semua uang setoran sudah diterima.'}
                    </span>
                  </span>
                </button>
              </div>
            </ResponsiveSheet>

            {/* Actionable Perlu Diperiksa Checklist Sheet */}
            <ResponsiveSheet
              open={showReviewChecklistSheet}
              onOpenChange={setShowReviewChecklistSheet}
              title="Daftar Perlu Diperiksa"
              description="Lengkapi daftar di bawah agar angka penjualan & setoran pasti."
            >
              {(() => {
                const uncheckedProducts = catalogList.filter((p) => !hasRecordedStock(p.id));
                const issueCards: Array<{
                  id: string;
                  title: string;
                  desc: string;
                  actionLabel: string;
                  tone: 'amber' | 'red' | 'blue';
                  onAction: () => void;
                }> = [];

                if (uncheckedProducts.length > 0) {
                  issueCards.push({
                    id: 'unchecked-products',
                    title: `${uncheckedProducts.length} barang belum isi stok`,
                    desc: `Contoh: ${uncheckedProducts.slice(0, 2).map((p) => p.name).join(', ')}${uncheckedProducts.length > 2 ? ', dll.' : '.'}`,
                    actionLabel: 'Isi Stok',
                    tone: 'amber',
                    onAction: () => {
                      setShowReviewChecklistSheet(false);
                      setStokStatusFilter('STOK_KOSONG');
                      setStokTab('CEK');
                      navigateToScreen('stok');
                    },
                  });
                }

                // Check open discount review items directly from recorded checks (including purchase -> first Sunday check)
                catalogList.forEach((prod) => {
                  if (!prod.discountDay || !prod.discountPerUnit || prod.discountPerUnit <= 0) return;
                  const checks = (docPayload.stockMovements || [])
                    .filter((m) => m.productId === prod.id && m.type === 'CHECK_ADJUSTMENT')
                    .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt));
                  const earliestEntryMs = Math.min(
                    ...([
                      ...(docPayload.purchaseRecords || [])
                        .filter((p) => p.productId === prod.id)
                        .map((p) => Date.parse(p.occurredAt)),
                      ...(docPayload.stockMovements || [])
                        .filter((m) => m.productId === prod.id && m.type === 'IN_PURCHASE')
                        .map((m) => Date.parse(m.occurredAt)),
                    ].filter(Number.isFinite) as number[]),
                    Infinity
                  );

                  if (
                    checks.length > 0 &&
                    Number.isFinite(earliestEntryMs) &&
                    earliestEntryMs <= Date.parse(checks[0].occurredAt)
                  ) {
                    const firstCheck = checks[0];
                    const relatedSale = (docPayload.salesRecords || []).find(
                      (s) => s.productId === prod.id && s.occurredAt === firstCheck.occurredAt
                    );
                    const soldOnFirstCheck = relatedSale?.soldUnits ?? 0;
                    if (
                      soldOnFirstCheck > 0 &&
                      (firstCheck.discountSoldUnits === null || firstCheck.discountSoldUnits === undefined) &&
                      hasDayInInterval(new Date(earliestEntryMs).toISOString(), firstCheck.occurredAt, prod.discountDay)
                    ) {
                      issueCards.push({
                        id: `disc-${firstCheck.id}`,
                        title: `Diskon ${prod.discountDay}: ${prod.name}`,
                        desc: `${soldOnFirstCheck} pcs terjual lintas hari ${prod.discountDay}, jumlah diskonnya belum diisi.`,
                        actionLabel: 'Koreksi',
                        tone: 'amber',
                        onAction: () => {
                          setShowReviewChecklistSheet(false);
                          openDirectCorrection({
                            type: 'STOCK_COUNT',
                            targetId: firstCheck.id,
                            title: `Cek ${prod.name}`,
                          });
                        },
                      });
                    }
                  }

                  for (let i = 1; i < checks.length; i++) {
                    const prev = checks[i - 1];
                    const cur = checks[i];
                    const relatedSale = (docPayload.salesRecords || []).find(
                      (s) => s.productId === prod.id && s.occurredAt === cur.occurredAt
                    );
                    const soldInInterval = relatedSale?.soldUnits ?? Math.max(0, prev.quantity - cur.quantity);
                    if (
                      soldInInterval > 0 &&
                      (cur.discountSoldUnits === null || cur.discountSoldUnits === undefined) &&
                      hasDayInInterval(prev.occurredAt, cur.occurredAt, prod.discountDay)
                    ) {
                      issueCards.push({
                        id: `disc-${cur.id}`,
                        title: `Diskon ${prod.discountDay}: ${prod.name}`,
                        desc: `${soldInInterval} pcs terjual lintas hari ${prod.discountDay}, jumlah diskonnya belum diisi.`,
                        actionLabel: 'Koreksi',
                        tone: 'amber',
                        onAction: () => {
                          setShowReviewChecklistSheet(false);
                          openDirectCorrection({
                            type: 'STOCK_COUNT',
                            targetId: cur.id,
                            title: `Cek ${prod.name}`,
                          });
                        },
                      });
                    }
                  }
                });

                const seenIssueKeys = new Set<string>();
                (storeSummary.engineOutput.issues || []).forEach((issue, idx) => {
                  if (issue.code === 'PRODUCT_NOT_CHECKED' || issue.code === 'UNKNOWN_MODAL_SOLD') return;
                  const key = `${issue.code}-${issue.productId ?? 'store'}`;
                  if (seenIssueKeys.has(key)) return;
                  seenIssueKeys.add(key);
                  const prod = issue.productId ? catalogById.get(issue.productId) : undefined;

                  if (issue.code === 'STOCK_EXCESS' && prod) {
                    issueCards.push({
                      id: `issue-${key}-${idx}`,
                      title: `Stok lebih: ${prod.name}`,
                      desc: 'Sisa rak lebih banyak dari catatan. Catat restok jika baru belanja.',
                      actionLabel: 'Restok',
                      tone: 'blue',
                      onAction: () => {
                        setShowReviewChecklistSheet(false);
                        openQuickRestokModal(prod);
                      },
                    });
                  } else if (issue.code === 'MIXED_SELLING_PRICE' && prod) {
                    issueCards.push({
                      id: `issue-${key}-${idx}`,
                      title: `Harga jual berubah: ${prod.name}`,
                      desc: 'Harga sempat diubah di antara cek stok. Lakukan cek stok baru.',
                      actionLabel: 'Cek Stok',
                      tone: 'blue',
                      onAction: () => {
                        setShowReviewChecklistSheet(false);
                        setStokTab('CEK');
                        navigateToScreen('stok');
                      },
                    });
                  }
                });

                catalogList.forEach((prod) => {
                  if (prod.sellingPricePerUnit > 0) return;
                  const avail = storeSummary.stockByProduct.get(prod.id)?.availableUnits ?? 0;
                  if (!hasRecordedStock(prod.id) && avail <= 0) return;
                  issueCards.push({
                    id: `zero-price-${prod.id}`,
                    title: `Harga jual masih Rp 0: ${prod.name}`,
                    desc: 'Isi harga jual agar nominal penjualan tidak tertulis +Rp 0.',
                    actionLabel: 'Isi Harga',
                    tone: 'amber',
                    onAction: () => {
                      setShowReviewChecklistSheet(false);
                      openQuickPriceSheet(prod);
                    },
                  });
                });

                if (issueCards.length === 0) {
                  issueCards.push({
                    id: 'fallback-check',
                    title: 'Lengkapi Cek Sisa Stok',
                    desc: 'Pastikan semua barang sudah dicek sisa fisiknya.',
                    actionLabel: 'Cek Stok',
                    tone: 'amber',
                    onAction: () => {
                      setShowReviewChecklistSheet(false);
                      setStokTab('CEK');
                      navigateToScreen('stok');
                    },
                  });
                }

                return (
                  <div className="review-checklist-list">
                    {issueCards.map((card) => (
                      <div key={card.id} className={`review-checklist-row is-${card.tone}`}>
                        <div className="review-checklist-head">
                          <div className="review-checklist-icon">
                            <KineticAlertPulseIcon size={16} />
                          </div>
                          <div className="review-checklist-copy">
                            <strong>{card.title}</strong>
                            <span>{card.desc}</span>
                          </div>
                        </div>
                        <div className="review-checklist-footer">
                          <button
                            type="button"
                            className="review-checklist-cta"
                            onClick={card.onAction}
                          >
                            <span>{card.actionLabel}</span>
                            <ArrowRight size={14} strokeWidth={2.4} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </ResponsiveSheet>

            {/* Quick 1-Field Selling Price Sheet when user spots Rp 0 during Cek Stok */}
            <ResponsiveSheet
              open={Boolean(quickPriceTarget)}
              onOpenChange={(open) => {
                if (!open) setQuickPriceTarget(null);
              }}
              title={quickPriceTarget ? `Harga Jual: ${quickPriceTarget.name}` : 'Isi Harga Jual'}
              description="Nominal penjualan langsung dihitung setelah harga jual disimpan."
              snapPoints={[0.52, 0.72]}
            >
              {quickPriceTarget && (() => {
                const modalPerPcs = getProductAverageUnitCost(quickPriceTarget.id, docPayload, catalogList);
                const parsedPrice = Math.max(0, parseRupiahInput(quickPriceInput));
                const estMargin = modalPerPcs !== null && parsedPrice > 0 ? parsedPrice - modalPerPcs : null;
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {modalPerPcs !== null && (
                      <div style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--muted)' }}>
                        Modal rata-rata: <strong className="tabular-nums" style={{ color: 'var(--ink)' }}>Rp {new Intl.NumberFormat('id-ID').format(modalPerPcs)}/pcs</strong>
                      </div>
                    )}
                    <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--ink)' }}>
                        Harga jual per pcs (Rp)
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoFocus
                        className="field-input tabular-nums"
                        placeholder="Contoh: 3000"
                        value={quickPriceInput}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, '');
                          setQuickPriceInput(digits);
                        }}
                      />
                    </label>
                    {modalPerPcs !== null && modalPerPcs > 0 && (
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {[500, 1000, 1500].map((marginStep) => {
                          const suggested = Math.ceil((modalPerPcs + marginStep) / 500) * 500;
                          return (
                            <button
                              key={marginStep}
                              type="button"
                              className="stock-quick-chip"
                              onClick={() => setQuickPriceInput(String(suggested))}
                            >
                              Rp {new Intl.NumberFormat('id-ID').format(suggested)}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {estMargin !== null && (
                      <div style={{ fontSize: '12px', fontWeight: 700, color: estMargin >= 0 ? 'var(--green)' : 'var(--red)' }}>
                        {estMargin >= 0
                          ? `Untung +Rp ${new Intl.NumberFormat('id-ID').format(estMargin)}/pcs`
                          : `Rugi Rp ${new Intl.NumberFormat('id-ID').format(Math.abs(estMargin))}/pcs`}
                      </div>
                    )}
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={parsedPrice <= 0 || !serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                      onClick={handleSaveQuickPrice}
                    >
                      Simpan Harga Jual
                    </button>
                  </div>
                );
              })()}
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
