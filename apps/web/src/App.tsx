import { Suspense, useDeferredValue, useState, useMemo, useEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode, type TouchEvent as ReactTouchEvent } from 'react';
import { QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { MotionConfig, motion, useReducedMotion } from 'motion/react';
import { SakalaToaster, showSakalaToast } from '@/components/ui/SakalaToast';
import { BentoCardSkeleton, BentoListSkeleton } from '@/components/ui/BentoSkeleton';
import { BerandaLoadingSkeleton } from '@/components/ui/BerandaLoadingSkeleton';
import './styles.css';
import { useNativeGestures } from '@/hooks/useNativeGestures';
import { useKeyboardViewport } from '@/hooks/useKeyboardViewport';
import { appQueryClient, TOKO_LEDGER_QUERY_KEY } from '@/lib/queryClient';
import { importWithRetry, lazyWithRetry } from '@/lib/lazyWithRetry';
import { ChevronLeft, ChevronRight, ChevronDown, ArrowLeft, Plus, Check, ArrowRight, CheckSquare, Square } from 'lucide-react';
import { readEvents, appendEventsBatch, toLedgerEvent, checkOwnerSessionStatus, createOwnerSession, endOwnerSession, ApiError, type ApiEvent } from '@/api/client';
import { classifyTransactionRecovery, type PendingTransactionEvent } from '@/api/transactionRecovery';
import { sanitizeTransactionFailure, type TransactionDiagnostic, type TransactionDiagnosticOutcome } from '@/api/transactionDiagnostics';
import { payloadToEvents, eventsToPayload, prepareEventsForAppend, type LedgerEvent } from '@/domain/eventMapper';
import { runForensicAudit, type ForensicAuditReport } from '@/domain/forensic-audit';
import { preloadResponsiveSheet, ResponsiveSheet } from '@/components/ResponsiveSheet';
import { TemporalHeadlineBar } from '@/components/TemporalHeadlineBar';
import { ExpandableSearch } from '@/components/ExpandableSearch';
import { LiveStockIntelligenceStrip } from '@/components/LiveStockIntelligenceStrip';
import { SwipeableItemCard } from '@/components/SwipeableItemCard';
import { OnboardingEmptyCard } from '@/components/OnboardingEmptyCard';
import { OwnerOnboardingBento } from '@/components/OwnerOnboardingBento';
import { MoneyDisplay } from '@/components/ui/MoneyDisplay';
import {
  AnimatedBell,
  AnimatedEye,
  KPIStateIcon,
  KineticAlertPulseIcon,
  KineticHeroTrendIcon,
  KineticStockTrendIcon,
  ProductSemanticIcon,
} from '@/components/ui/animated-icons';
import { SolarBagCheckBoldDuotone, SolarBillListBoldDuotone, SolarBillListLinear, SolarBoxBoldDuotone, SolarBoxLinear, SolarBoxMinimalisticLinear, SolarCenterPlusIcon, SolarChart2Linear, SolarClipboardCheckBoldDuotone, SolarClipboardCheckLinear, SolarClockCircleLinear, SolarDangerTriangleBoldDuotone, SolarDangerTriangleLinear, SolarDatabaseBoldDuotone, SolarDownloadMinimalisticLinear, SolarHistoryBoldDuotone, SolarHistoryLinear, SolarHome2Linear, SolarRestartLinear, SolarSettingsBoldDuotone, SolarShieldCheckBoldDuotone, SolarShieldCheckLinear, SolarWadOfMoneyBoldDuotone, SolarWalletMoneyBoldDuotone, SolarWalletMoneyLinear, SolarWidget5Linear } from './components/icons/SolarFocusIcons';
import {
  HeroBankCardShell,
  SakalaCardMark,
  SakalaCardWaves,
} from '@/components/ui/PlatinumCardChrome';
import type { BentoThemeId } from '@/components/ui/ThemeSelectorPanel';
import { FloatingDock, type PrimaryDockTab } from '@/components/ui/FloatingDock';
import { SakalaBrandLogo, SakalaMonogramMark } from '@/components/ui/SakalaBrandLogo';
import { SakalaClayMascot } from '@/components/ui/SakalaClayMascot';
import { SakalaCompanionSpot } from '@/components/ui/SakalaCompanionSpot';
import { SakalaTopbarCompanion, type TopbarSakaPointerItem } from '@/components/ui/SakalaTopbarCompanion';
import type { CatatSheetMode } from '@/components/ui/CatatBottomSheet';
import { CommandPaletteSheet } from '@/components/ui/CommandPaletteSheet';
import type { CommandPaletteTarget } from '@/utils/commandPaletteIndex';
import {
  loadCommandPalettePrefs,
  saveCommandPalettePrefs,
  type CommandPalettePrefs,
} from '@/utils/commandPalettePrefs';
import { resolveNonBlockingProductSaveTarget } from '@/utils/productNameSuggestions';
import type { DepositReceiptData } from '@/components/ui/DepositReceiptSheet';
import {
  InteractiveDeleteIcon,
  InteractiveSaveIcon,
  SolarCalendarIcon,
  SolarFilterIcon,
} from '@/components/icons/SolarIcons';

const ThemeSelectorPanel = lazyWithRetry(() =>
  import('@/components/ui/ThemeSelectorPanel').then((m) => ({ default: m.ThemeSelectorPanel }))
);
const CatatBottomSheet = lazyWithRetry(() =>
  import('@/components/ui/CatatBottomSheet').then((m) => ({ default: m.CatatBottomSheet }))
);
const DepositReceiptSheet = lazyWithRetry(() =>
  import('@/components/ui/DepositReceiptSheet').then((m) => ({ default: m.DepositReceiptSheet }))
);
const ReceiptReviewSheet = lazyWithRetry(() =>
  import('@/components/ui/ReceiptReviewSheet').then((m) => ({ default: m.ReceiptReviewSheet }))
);
const ExportReportSheet = lazyWithRetry(() =>
  import('@/components/ui/ExportReportSheet').then((m) => ({ default: m.ExportReportSheet }))
);
const CatatScreen = lazyWithRetry(() =>
  import('@/screens/CatatScreen').then((m) => ({ default: m.CatatScreen }))
);
const BiayaScreen = lazyWithRetry(() =>
  import('@/screens/BiayaScreen').then((m) => ({ default: m.BiayaScreen }))
);
const SetoranScreen = lazyWithRetry(() =>
  import('@/screens/SetoranScreen').then((m) => ({ default: m.SetoranScreen }))
);
const LaporanScreen = lazyWithRetry(() =>
  import('@/screens/LaporanScreen').then((m) => ({ default: m.LaporanScreen }))
);
const RiwayatScreen = lazyWithRetry(() =>
  import('@/screens/RiwayatScreen').then((m) => ({ default: m.RiwayatScreen }))
);
const AppModals = lazyWithRetry(() =>
  import('@/screens/AppModals').then((m) => ({ default: m.AppModals }))
);
const PWAInstallButton = lazyWithRetry(() =>
  import('@/components/PWAInstallButton').then((m) => ({ default: m.PWAInstallButton }))
);
import { CategoryBadge25D } from '@/components/DuotoneIcons';
import type { VirtualizedCardStackProps } from '@/components/micro/VirtualizedCardStack';

const VirtualizedCardStack = lazyWithRetry(() =>
  import('@/components/micro/VirtualizedCardStack').then((m) => ({ default: m.VirtualizedCardStack }))
) as unknown as <T>(props: VirtualizedCardStackProps<T>) => ReactNode;
const TideProgress = lazyWithRetry(() =>
  import('@/components/micro/StrokeChecklist').then((m) => ({ default: m.TideProgress }))
);
const OdometerStepper = lazyWithRetry(() =>
  import('@/components/micro/OdometerStepper').then((m) => ({ default: m.OdometerStepper }))
);

import { LeafTabs } from '@/components/micro/LeafTabs';
import { TriStateCheckbox } from '@/components/micro/TriStateCheckbox';
import { PullToRefreshStage } from '@/components/ui/PullToRefreshStage';
import { ScrollReveal } from '@/components/ui/ScrollMotion';
import { getEnterTransition, getStaggerDelay, prefersReducedMotion, scrollToTopSafe } from '@/utils/motion';
import { buildDepositCycles, buildReceiptDataForDepositCycle, getDepositReadinessStatus } from '@/domain/deposit-cycles';
import { computeStockIntelligenceSnapshot, type StockIntelligenceBucket } from '@/domain/stock-intelligence';
import {
  cancelHistoryEntriesCleanly,
  cancelOperationalRecord,
  cancelStockCheckMovements,
  findLatestReversibleZeroStockCheck,
  getProductRemovalImpact,
  reconcileZeroStockCheckWithDamage,
  removeProductsCleanly,
  setProductsActiveState,
  type HistoryCancellationTarget,
  type RemovedHistoryEntries,
  type ReversibleZeroStockCheckInfo,
} from '@/domain/ledger-void';
import {
  buildImmutableCorrectionSubmission,
  findClosedPeriodForDate,
  findTargetRecord,
  formatCorrectionHistorySummary,
  getCorrectionFieldName,
  getCorrectionTypeLabel,
  type CorrectionType,
} from '@/domain/correction-helpers';
import {
  assertTransactionDateAllowed,
} from '@/domain/period-close';
import { calculateCartRetailSummary } from '@/engine/v1/purchase-preview';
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
  findActiveCutoffClosedPeriod,
  getProductAverageUnitCost,
  syncOpenProductDerivedSales,
  validateStockDeductionsAllowed,
  type StoreFinancialSummary,
  type DateRangePeriodSummary,
} from '@/engine/v1/engineBridge';
import {
  computeSha256,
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
  parseRupiahInput,
  VALID_SCREENS,
  type ProductItem,
  type PurchaseCartItem,
  type RiwayatFilter,
  type Screen,
  type UnifiedHistoryItem,
} from '@/screens/appShared';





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
  const prefersReduced = Boolean(useReducedMotion());
  const [currentScreen, setCurrentScreen] = useState<Screen>('beranda');

  const navigateToScreen = (nextScreen: Screen, options?: { replace?: boolean }) => {
    setCurrentScreen(nextScreen);
    if (nextScreen !== 'laporan') {
      setShowTutupKoreksiInLaporan(false);
    }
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
      document.documentElement.style.colorScheme = theme === 'obsidian' ? 'dark' : 'light';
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
      const statusBarMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
      if (statusBarMeta) {
        statusBarMeta.setAttribute('content', theme === 'obsidian' ? 'black-translucent' : 'default');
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
  const [catatInitialExpenseCategory, setCatatInitialExpenseCategory] = useState<'OPERASIONAL' | 'DISKON' | null>(null);
  const [catatInitialProductId, setCatatInitialProductId] = useState<string | null>(null);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [commandPalettePrefs, setCommandPalettePrefs] = useState<CommandPalettePrefs>(() =>
    loadCommandPalettePrefs(),
  );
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
  const headerSentinelRef = useRef<HTMLDivElement | null>(null);
  const [isHeaderScrolled, setIsHeaderScrolled] = useState(false);
  useKeyboardViewport();

  useEffect(() => {
    if (!ownerAuthenticated || typeof window === 'undefined') {
      setIsHeaderScrolled(false);
      return;
    }
    const sentinel = headerSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') {
      setIsHeaderScrolled(window.scrollY > 8);
      return;
    }
    setIsHeaderScrolled(window.scrollY > 8);
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const scrolledPast = !entry.isIntersecting && entry.boundingClientRect.top <= 0;
        setIsHeaderScrolled(scrolledPast);
      },
      { threshold: 0 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [ownerAuthenticated, currentScreen]);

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

  const [ledgerChecksumStatus, setLedgerChecksumStatus] = useState<'VALID' | 'CORRUPT' | 'UNCHECKED'>('UNCHECKED');

  useEffect(() => {
    let cancelled = false;
    if (!serverDataLoaded || ledgerEvents.length === 0) {
      setLedgerChecksumStatus('UNCHECKED');
      return;
    }
    const eventsWithHash = ledgerEvents.filter(
      (ev) => typeof ev.payload_sha256 === 'string' && ev.payload_sha256.length === 64
    );
    if (eventsWithHash.length === 0) {
      setLedgerChecksumStatus('UNCHECKED');
      return;
    }
    if (eventsWithHash.length !== ledgerEvents.length) {
      setLedgerChecksumStatus('CORRUPT');
      return;
    }
    void (async () => {
      try {
        const ordered = [...ledgerEvents].sort((a, b) => a.seq - b.seq);
        for (let i = 0; i < ordered.length; i++) {
          if (i > 0 && ordered[i].seq !== ordered[i - 1].seq + 1) {
            if (!cancelled) setLedgerChecksumStatus('CORRUPT');
            return;
          }
          const ev = ordered[i];
          const expected = await computeSha256({
            kind: ev.kind,
            occurredAt: ev.occurred_at ?? null,
            occurredPrecision: ev.occurred_precision,
            payload: ev.payload,
            supersedesEventId: ev.supersedes_event_id ?? null,
          });
          if (expected.toLowerCase() !== String(ev.payload_sha256).toLowerCase()) {
            if (!cancelled) setLedgerChecksumStatus('CORRUPT');
            return;
          }
        }
        if (!cancelled) setLedgerChecksumStatus('VALID');
      } catch {
        if (!cancelled) setLedgerChecksumStatus('UNCHECKED');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [serverDataLoaded, ledgerEvents]);

  const forensicReport = useMemo<ForensicAuditReport>(() => {
    return runForensicAudit(docPayload, catalogList, mappedLedgerEvents, {
      checksumStatus: ledgerChecksumStatus,
    });
  }, [docPayload, catalogList, mappedLedgerEvents, ledgerChecksumStatus]);

const correctionHistoryValue = formatCorrectionHistorySummary;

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
  const [newProdInitialStock, setNewProdInitialStock] = useState<string>('');
  const [newProdReuseMode, setNewProdReuseMode] = useState<'reuse_existing' | 'create_new'>('reuse_existing');
  const [newProdReuseTargetId, setNewProdReuseTargetId] = useState<string | null>(null);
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
  const [zeroCheckDamageFix, setZeroCheckDamageFix] = useState<{
    product: ProductItem;
    info: ReversibleZeroStockCheckInfo;
    qty: number;
    reason: string;
  } | null>(null);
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
  const [expenseCategory, setExpenseCategory] = useState<'OPERASIONAL' | 'DISKON'>('OPERASIONAL');
  const [expenseDiscountDay, setExpenseDiscountDay] = useState<
    'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Minggu' | null
  >(null);

  // Tab switch in Screen Biaya (Pengeluaran vs Pemasukan Lain)
  const [biayaTab, setBiayaTab] = useState<'PENGELUARAN' | 'PEMASUKAN'>('PENGELUARAN');

  // Tab switch in Screen Laporan (Ringkasan vs Setoran Mitra) & Tutup dan Koreksi sub-view
  const [laporanTab, setLaporanTab] = useState<'RINGKASAN' | 'SETORAN_MITRA'>('RINGKASAN');
  const [showTutupKoreksiInLaporan, setShowTutupKoreksiInLaporan] = useState<boolean>(false);

  // Modal Cek Harga Jual saat modal naik
  const [showPriceCheckModal, setShowPriceCheckModal] = useState<boolean>(false);
  const [newSellingPriceInput, setNewSellingPriceInput] = useState<string>('');

  // Pemasukan Lain State (Jasa seduh, titip barang, dll) — form langsung di tab
  const [otherIncomeName, setOtherIncomeName] = useState<string>('');
  const [otherIncomeNominalStr, setOtherIncomeNominalStr] = useState<string>('');
  const [otherIncomeQty, setOtherIncomeQty] = useState<number>(1);
  const [otherIncomeNotes, setOtherIncomeNotes] = useState<string>('');

  // O(1) lookup set untuk mengecek apakah barang sudah punya rekaman pergerakan / pembelian stok
  const recordedProductIds = useMemo(() => {
    const ids = new Set<string>();
    for (const m of docPayload.stockMovements || []) ids.add(m.productId);
    for (const pr of docPayload.purchaseRecords || []) ids.add(pr.productId);
    return ids;
  }, [docPayload.stockMovements, docPayload.purchaseRecords]);

  const hasRecordedStock = (productId: string) => recordedProductIds.has(productId);

  const productPurchaseFrequency = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const pr of docPayload.purchaseRecords || []) {
      counts[pr.productId] = (counts[pr.productId] ?? 0) + 2;
    }
    for (const m of docPayload.stockMovements || []) {
      if (m.type === 'IN_PURCHASE' || m.type === 'LOSS_DAMAGE') {
        counts[m.productId] = (counts[m.productId] ?? 0) + 1;
      }
    }
    return counts;
  }, [docPayload.purchaseRecords, docPayload.stockMovements]);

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
    itemsBreakdown?: Array<{ name: string; calculation: string; total: string; productId?: string }>;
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
  const [directCorrectionSecondaryValue, setDirectCorrectionSecondaryValue] = useState<string>('');
  const [directCorrectionReason, setDirectCorrectionReason] = useState<string>('');
  const [directCorrectionError, setDirectCorrectionError] = useState<string | null>(null);
  const [showItemsBreakdownModal, setShowItemsBreakdownModal] = useState<Array<{ name: string; calculation: string; total: string; productId?: string }> | null>(null);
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
    const safePrefetch = (loader: () => Promise<unknown>) => {
      void loader().catch(() => undefined);
    };
    const prefetchWave1 = () => {
      void Promise.all([
        import('@/components/ui/CatatBottomSheet').catch(() => undefined),
        preloadResponsiveSheet().catch(() => undefined),
      ]).then(() => {
        setMountedLazySheets((prev) => (prev.catat ? prev : { ...prev, catat: true }));
      });
      safePrefetch(() => import('@/screens/CatatScreen'));
      safePrefetch(() => import('@/screens/AppModals'));
      safePrefetch(() => import('@/screens/LaporanScreen'));
      safePrefetch(() => import('@/screens/RiwayatScreen'));
    };
    const prefetchWave2 = () => {
      safePrefetch(() => import('@/components/ui/ReportsChartCard'));
      safePrefetch(() => import('@/components/PeriodManagementPanel'));
      safePrefetch(() => import('@/components/DepositCyclesView'));
      safePrefetch(() => import('@/screens/BiayaScreen'));
      safePrefetch(() => import('@/screens/SetoranScreen'));
      safePrefetch(() => import('@/components/SetoranCausalPanel'));
      safePrefetch(() => import('@/components/ui/ReceiptReviewSheet'));
      safePrefetch(() => import('@/storage/sampleData'));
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
    const costPerPack = newProdIsCostUnknown || !newProdCostPerPack.trim()
      ? null
      : Math.max(0, parseRupiahInput(newProdCostPerPack));
    const normalizedUnit = newProdPreset === 'Eceran (1 pcs)' || packSize === 1
      ? (newProdUnit.trim() || 'Pcs')
      : buildNormalizedUnitString(newProdUnit || newProdPreset, packSize);

    const totalUnitsFromPacks = Math.max(0, newProdPurchasePacks) * packSize;
    const initialStockUnits = !editingProductId
      ? (newProdInitialStock.trim() !== ''
        ? Math.max(0, parseRupiahInput(newProdInitialStock))
        : totalUnitsFromPacks)
      : 0;

    const savePlan = resolveNonBlockingProductSaveTarget({
      editingProductId,
      trimmedName,
      catalogProducts: docPayload.products || [],
      mode: newProdReuseMode,
      preferredMatchId: newProdReuseTargetId,
      buildUpdatedProduct: (existing) => ({
        ...(existing ?? {}),
        id: existing?.id || `prod-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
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
    } else if (isReusingExistingOnCreate && initialStockUnits > 0) {
      const nowBatchIso = new Date().toISOString();
      const batchDateCheck = assertTransactionDateAllowed(docPayload.closedPeriods, nowBatchIso, 'Batch periode aktif');
      if (!batchDateCheck.ok) {
        showToast(batchDateCheck.message);
        return;
      }
      const hasPackBatch = newProdPurchasePacks > 0 && costPerPack !== null && costPerPack > 0;
      if (hasPackBatch) {
        openingPurchases = [{
          id: `purch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          occurredAt: nowBatchIso,
          productId: savedProduct.id,
          packs: Math.max(1, newProdPurchasePacks),
          unitsPerPack: packSize,
          totalCost: Math.max(1, newProdPurchasePacks) * costPerPack,
          sourceMoney: purchaseSourceMoney,
          receiptRef: `Batch aktif: ${savedProduct.name}`.slice(0, 60),
        }];
      }
      openingMovement = [{
        id: `mov-batch-${savedProduct.id}-${Date.now()}`,
        occurredAt: nowBatchIso,
        productId: savedProduct.id,
        type: 'IN_PURCHASE',
        quantity: initialStockUnits,
        unit: 'pcs',
        notes: hasPackBatch
          ? `Batch periode aktif: ${newProdPurchasePacks} ${normalizedUnit} (+${initialStockUnits} pcs)`
          : `Stok masuk periode aktif: +${initialStockUnits} pcs (modal belum diketahui)`,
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
      if (!Number.isSafeInteger(physicalCount) || physicalCount < 0) {
        showToast(`Jumlah sisa fisik ${prod.name} harus berupa bilangan bulat non-negatif.`);
        return;
      }
      const isInitial = !hasRecordedStock(pId);

      if (isInitial) {
        openingStockCount++;
      }

      newMovements.push({
        id: `mov-stock-${pId}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        occurredAt: nowIso,
        productId: pId,
        type: 'CHECK_ADJUSTMENT' as const,
        quantity: physicalCount,
        unit: 'pcs',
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
              totalCycleRetailPotential: storeSummary.totalStockRetailPotential,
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
    expenseCategory?: 'OPERASIONAL' | 'DISKON';
    discountDay?: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Minggu' | null;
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
      ...(params.expenseCategory ? { expenseCategory: params.expenseCategory } : {}),
      ...(params.expenseCategory === 'DISKON' ? { discountDay: params.discountDay ?? null } : {}),
    };

    const nextPayload: TokoSakalaPayload = {
      ...docPayload,
      expenses: [newExpense, ...docPayload.expenses],
    };

    const prefix = params.expenseCategory === 'DISKON' ? 'Diskon' : 'Biaya';
    return executeSaveTransaction(nextPayload, `${prefix}: ${trimmed}`);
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

  const reversibleZeroCheckProductIds = useMemo(() => {
    const set = new Set<string>();
    const zeroCheckProductIds = new Set(
      (docPayload.stockMovements || [])
        .filter((m) => m.type === 'CHECK_ADJUSTMENT' && m.quantity === 0)
        .map((m) => m.productId)
    );
    for (const pid of zeroCheckProductIds) {
      const avail = activeStoreSummary.stockByProduct.get(pid)?.availableUnits ?? 0;
      if (avail !== 0) continue;
      if (findLatestReversibleZeroStockCheck(docPayload, catalogList, pid)) {
        set.add(pid);
      }
    }
    return set;
  }, [docPayload, catalogList, activeStoreSummary]);

  const openZeroCheckDamageFix = (productId: string, preferredMovementId?: string) => {
    const prod = catalogList.find((p) => p.id === productId);
    if (!prod) {
      showToast('Barang tidak ditemukan.');
      return;
    }
    const info = preferredMovementId
      ? (() => {
          const matched = findLatestReversibleZeroStockCheck(
            {
              ...docPayload,
              stockMovements: (docPayload.stockMovements || []).filter(
                (m) => m.id === preferredMovementId || m.type !== 'CHECK_ADJUSTMENT' || m.productId !== productId || m.quantity !== 0
              ),
            },
            catalogList,
            productId
          );
          return matched ?? findLatestReversibleZeroStockCheck(docPayload, catalogList, productId);
        })()
      : findLatestReversibleZeroStockCheck(docPayload, catalogList, productId);

    if (!info) {
      showToast('Tidak ada cek Habis periode terbuka yang bisa dikoreksi untuk barang ini.');
      return;
    }
    setZeroCheckDamageFix({
      product: prod,
      info,
      qty: Math.min(2, info.availableBeforeCheck),
      reason: 'Hama / Jamur',
    });
  };

  const commitZeroCheckDamageFix = async () => {
    if (!zeroCheckDamageFix) return;
    const { product, info, qty, reason } = zeroCheckDamageFix;
    const result = reconcileZeroStockCheckWithDamage(docPayload, catalogList, {
      productId: product.id,
      stockCheckMovementId: info.movementId,
      damageQty: qty,
      reason,
    });
    if (!result.ok) {
      showToast(result.error);
      return;
    }
    const fmt = new Intl.NumberFormat('id-ID');
    const summaryText =
      result.salesReductionAmount > 0
        ? `Terkoreksi · ${product.name}: ${result.damageQty} pcs rusak, terjual ${result.previousSoldUnits}→${result.nextSoldUnits} pcs (−Rp ${fmt.format(result.salesReductionAmount)})`
        : `Terkoreksi · ${product.name}: ${result.damageQty} pcs rusak, terjual ${result.previousSoldUnits}→${result.nextSoldUnits} pcs`;
    const ok = await executeSaveTransaction(result.nextPayload, summaryText);
    if (ok) {
      setZeroCheckDamageFix(null);
    }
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
      expenseCategory,
      discountDay: expenseCategory === 'DISKON' ? expenseDiscountDay : null,
    });
    if (ok) {
      setExpenseName('');
      setExpenseAmount(0);
      setExpenseAmountStr('');
      setExpenseDiscountDay(null);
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
    const isPurchase = target.type === 'PURCHASE';
    const fieldName = getCorrectionFieldName(target.type, isPurchase ? 'packs' : 'totalCost');
    const current = record?.[fieldName];
    const secondary = isPurchase ? record?.totalCost : undefined;
    setDetailModal(null);
    setDirectCorrectionTarget(target);
    setDirectCorrectionValue(current === undefined || current === null ? '' : String(current));
    setDirectCorrectionSecondaryValue(secondary === undefined || secondary === null ? '' : String(secondary));
    setDirectCorrectionReason('');
    setDirectCorrectionError(null);
  };

  const handleSaveDirectCorrection = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!directCorrectionTarget) return;
    setDirectCorrectionError(null);

    const isPurchase = directCorrectionTarget.type === 'PURCHASE';
    const result = buildImmutableCorrectionSubmission({
      payload: docPayload,
      ledgerEvents,
      catalog: catalogList,
      correctionType: directCorrectionTarget.type,
      targetId: directCorrectionTarget.targetId,
      rawNewValue: directCorrectionValue,
      reason: directCorrectionReason,
      ...(isPurchase
        ? {
            purchaseField: 'packs' as const,
            rawSecondaryValue: directCorrectionSecondaryValue,
          }
        : {}),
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
      setDirectCorrectionSecondaryValue('');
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
    showTimelineSheet ||
    showCommandPalette
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') return;
      const target = event.target as HTMLElement | null;
      const isEditingField = Boolean(
        target &&
          target.id !== 'command-palette-input' &&
          (target.matches('input, textarea, select') || target.isContentEditable)
      );
      if (isEditingField) return;
      event.preventDefault();
      void preloadResponsiveSheet();
      setShowCommandPalette((prev) => !prev);
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  const handleCommandPalettePrefsChange = (nextPrefs: CommandPalettePrefs) => {
    const saved = saveCommandPalettePrefs(nextPrefs);
    setCommandPalettePrefs(saved);
  };

  const handleExecuteCommandPaletteTarget = (target: CommandPaletteTarget) => {
    if (target.kind === 'quick_command') {
      switch (target.commandId) {
        case 'cmd-catat-belanja':
          setCatatInitialProductId(null);
          setCatatSheetMode('BELANJA');
          setMountedLazySheets((prev) => (prev.catat ? prev : { ...prev, catat: true }));
          void importWithRetry(() => import('@/components/ui/CatatBottomSheet'));
          void preloadResponsiveSheet();
          setShowCatatSheet(true);
          return;
        case 'cmd-catat-biaya':
          setCatatInitialProductId(null);
          setCatatInitialExpenseCategory('OPERASIONAL');
          setCatatSheetMode('BIAYA');
          setMountedLazySheets((prev) => (prev.catat ? prev : { ...prev, catat: true }));
          void importWithRetry(() => import('@/components/ui/CatatBottomSheet'));
          void preloadResponsiveSheet();
          setShowCatatSheet(true);
          return;
        case 'cmd-cek-stok':
          setStokTab('CEK');
          navigateToScreen('stok');
          return;
        case 'cmd-setoran':
          navigateToScreen('setoran');
          return;
        case 'cmd-tambah-produk':
          openAddProductModal();
          return;
        case 'cmd-riwayat':
          navigateToScreen('riwayat');
          return;
        case 'cmd-tutup-periode':
          setLaporanTab('SETORAN_MITRA');
          setShowTutupKoreksiInLaporan(true);
          navigateToScreen('laporan');
          return;
        case 'cmd-laporan':
          setShowTutupKoreksiInLaporan(false);
          setLaporanTab('RINGKASAN');
          navigateToScreen('laporan');
          return;
        case 'cmd-scan-nota':
          openReceiptScanner();
          return;
        default:
          return;
      }
    }

    if (target.kind === 'catalog_product') {
      const prod = catalogList.find((p) => p.id === target.productId);
      if (!prod) return;
      const avail = storeSummary.stockByProduct.get(prod.id)?.availableUnits ?? 0;
      setBarangCategory('Semua');
      if (prod.active === false) {
        setKatalogStockFilter('NONAKTIF');
      } else if (avail === 0 && katalogStockFilter === 'TERSEDIA') {
        setKatalogStockFilter('SEMUA');
      }
      setKatalogSearch(prod.name);
      setStokTab('KATALOG');
      navigateToScreen('stok');
      return;
    }

    if (target.kind === 'belanja_product') {
      const prod = catalogList.find((p) => p.id === target.productId);
      if (!prod) return;
      void handleQuickBelanjaExistingProduct(prod);
      return;
    }

    if (target.kind === 'biaya_entry') {
      if (target.expenseId) {
        const hist = allHistoryItems.find((it) => it.rawId === target.expenseId && it.recordType === 'expense');
        navigateToScreen('biaya');
        if (hist) {
          setDetailModal({
            title: hist.detailTitle,
            formula: hist.detailFormula || '',
            rows: hist.detailRows,
            note: hist.detailNote,
            correctionTarget: hist.isLockedByPeriod ? undefined : hist.correctionTarget,
            cancelEntryAction: hist.isLockedByPeriod ? undefined : hist.cancelEntryAction,
          });
        }
        return;
      }
      setCatatInitialProductId(null);
      setCatatInitialExpenseCategory(target.isDiscount ? 'DISKON' : 'OPERASIONAL');
      setCatatSheetMode('BIAYA');
      setMountedLazySheets((prev) => (prev.catat ? prev : { ...prev, catat: true }));
      void importWithRetry(() => import('@/components/ui/CatatBottomSheet'));
      void preloadResponsiveSheet();
      setShowCatatSheet(true);
      return;
    }

    if (target.kind === 'history_item') {
      const hist = allHistoryItems.find((it) => it.id === target.historyId);
      setRiwayatFilter('semua');
      setRiwayatViewMode('kartu');
      setRiwayatSearch(target.queryHint);
      navigateToScreen('riwayat');
      if (hist) {
        setDetailModal({
          title: hist.detailTitle,
          formula: hist.detailFormula || '',
          rows: hist.detailRows,
          note: hist.detailNote,
          correctionTarget: hist.isLockedByPeriod ? undefined : hist.correctionTarget,
          cancelEntryAction: hist.isLockedByPeriod ? undefined : hist.cancelEntryAction,
        });
      }
      return;
    }

    if (target.kind === 'cycle_or_period') {
      if (target.closedPeriodId) {
        setLaporanTab('SETORAN_MITRA');
        setShowTutupKoreksiInLaporan(true);
        navigateToScreen('laporan');
        return;
      }
      if (target.isCurrent) {
        navigateToScreen('setoran');
        return;
      }
      setRiwayatViewMode('siklus');
      setRiwayatFilter('semua');
      setRiwayatSearch('');
      navigateToScreen('riwayat');
    }
  };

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
      `• Potensi Jual Total Stok: ${fmt(ringkasanData.totalStockRetailPotential)}`,
      `• Pemasukan Lain: ${fmt(ringkasanData.otherIncomeTotal)}`,
      `• Biaya Operasional: ${fmt(ringkasanData.expensesOperational)}`,
      ...(ringkasanData.discountTotal.max > 0
        ? [`• Diskon Manual: ${fmt(ringkasanData.discountTotal.max)}`]
        : []),
      ...(ringkasanData.damageUnits > 0
        ? [`• Barang Rusak (${ringkasanData.damageUnits} pcs): ${fmt(ringkasanData.damageLossRetailTotal)}`]
        : []),
      `• Sisa Barang: ${fmt(ringkasanData.sisaBarangRetail)}`,
      `• Omzet Bersih: ${fmt(ringkasanData.omzetBersih.min)}`,
      `• Setoran Mitra: ${fmt(ringkasanData.depositsTotal)}`,
      `• Saldo Akhir Toko (Omzet − Setoran): ${fmt(ringkasanData.saldoAkhirToko)}`,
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
    const latestClosedEndMs = (docPayload.closedPeriods || []).reduce((maxMs, cp) => {
      const endMs = Date.parse(cp.periodEnd);
      return Number.isFinite(endMs) && endMs > maxMs ? endMs : maxMs;
    }, 0);
    const sinceTimeMs = Math.max(
      lastDeposit ? Date.parse(lastDeposit.occurredAt) : 0,
      latestClosedEndMs
    );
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

    // Deteksi IN_PURCHASE yang belum punya pasangan PurchaseRecord (sama seperti engineBridge)
    const periodMatchCounts = new Map<string, number>();
    for (const p of docPayload.purchaseRecords || []) {
      const k = `${p.productId}|${Date.parse(p.occurredAt)}|${p.packs * p.unitsPerPack}`;
      periodMatchCounts.set(k, (periodMatchCounts.get(k) || 0) + 1);
    }
    const sortedPeriodMovements = [...(docPayload.stockMovements || [])].sort(
      (a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt)
    );

    // Cek Stok, Restok Tanpa Nota, & Barang Rusak
    sortedPeriodMovements.forEach((m) => {
      const t = Date.parse(m.occurredAt);
      const prod = catalogById.get(m.productId);
      if (m.type === 'IN_PURCHASE') {
        const k = `${m.productId}|${t}|${m.quantity}`;
        const matches = periodMatchCounts.get(k) || 0;
        const matched = matches > 0;
        if (matched) periodMatchCounts.set(k, matches - 1);
        if (!matched && m.quantity > 0 && t > sinceTimeMs) {
          items.push({
            id: m.id,
            time: m.occurredAt,
            timeMs: t,
            type: 'belanja',
            title: `Restok Masuk ${prod?.name || 'Barang'}`,
            desc: m.notes || `+${m.quantity} pcs masuk tanpa nota belanja`,
            impactText: `+${m.quantity} pcs stok tersedia`,
            color: 'var(--blue)',
          });
        }
      } else if (t > sinceTimeMs) {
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
      const isInClosedPeriod = Boolean(findClosedPeriodForDate(docPayload.closedPeriods, p.occurredAt));
      list.push({
        id: p.id,
        rawId: p.id,
        recordType: 'purchase',
        correctionTarget: { type: 'PURCHASE', targetId: p.id, title: summary },
        cancelEntryAction: !isInClosedPeriod
          ? {
              label: 'Batalkan Belanja Ini',
              onTrigger: () => requestVoidHistoryTargets([{ id: p.id, recordType: 'purchase' }], summary),
            }
          : undefined,
        isLockedByPeriod: isInClosedPeriod,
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

    // Cek Stok, Restok Tanpa Nota, & Rusak
    const earliestCheckByProduct = new Map<string, { id: string; timeMs: number }>();
    const historyPurchaseMatchCounts = new Map<string, number>();
    (docPayload.purchaseRecords || []).forEach((p) => {
      const k = `${p.productId}|${Date.parse(p.occurredAt)}|${p.packs * p.unitsPerPack}`;
      historyPurchaseMatchCounts.set(k, (historyPurchaseMatchCounts.get(k) || 0) + 1);
    });
    const sortedHistoryMovements = [...(docPayload.stockMovements || [])].sort(
      (a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt)
    );
    sortedHistoryMovements.forEach((m) => {
      if (m.type !== 'CHECK_ADJUSTMENT') return;
      const t = Date.parse(m.occurredAt);
      const prev = earliestCheckByProduct.get(m.productId);
      if (!prev || t < prev.timeMs || (t === prev.timeMs && m.id < prev.id)) {
        earliestCheckByProduct.set(m.productId, { id: m.id, timeMs: t });
      }
    });

    const pairedSaleIds = new Set<string>();

    sortedHistoryMovements.forEach((m) => {
      const prod = catalogById.get(m.productId);
      const t = Date.parse(m.occurredAt);
      const isInClosedPeriod = Boolean(findClosedPeriodForDate(docPayload.closedPeriods, m.occurredAt));
      if (m.type === 'IN_PURCHASE') {
        const k = `${m.productId}|${t}|${m.quantity}`;
        const matches = historyPurchaseMatchCounts.get(k) || 0;
        const representedByPurchase = matches > 0;
        if (representedByPurchase) historyPurchaseMatchCounts.set(k, matches - 1);
        if (!representedByPurchase && m.quantity > 0) {
          const summary = `${prod?.name || 'Barang'}: +${m.quantity} pcs (tanpa nota)`;
          list.push({
            id: m.id,
            rawId: m.id,
            recordType: 'stock',
            cancelEntryAction: !isInClosedPeriod
              ? {
                  label: 'Hapus Stok Masuk Ini',
                  onTrigger: () => requestVoidHistoryTargets([{ id: m.id, recordType: 'stock' }], summary),
                }
              : undefined,
            isLockedByPeriod: isInClosedPeriod,
            isSample: m.isSample ?? false,
            time: m.occurredAt,
            timeMs: t,
            type: 'belanja',
            typeLabel: 'Restok',
            summary,
            nominal: 0,
            nominalText: `+${m.quantity} pcs`,
            detailTitle: `Restok Masuk: ${prod?.name || 'Barang'}`,
            detailFormula: 'Mutasi stok masuk menambah stok tersedia tanpa nota modal',
            detailRows: [
              { label: 'Barang', value: prod?.name || m.productId },
              { label: 'Jumlah masuk', value: `+${m.quantity} pcs`, isHighlight: true },
              { label: 'Catatan', value: m.notes || 'Stok masuk tanpa catatan belanja' },
            ],
            detailNote: 'Mutasi stok masuk ini tidak berpasangan dengan nota belanja. Jika salah input atau duplikat, hapus dari riwayat.',
          });
        }
      } else if (m.type === 'CHECK_ADJUSTMENT') {
        const relatedSale = salesByProductAndTime.get(`${m.productId}::${m.occurredAt}`);
        if (relatedSale) pairedSaleIds.add(relatedSale.id);
        const isInitialCheck = earliestCheckByProduct.get(m.productId)?.id === m.id;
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
          isLockedByPeriod: isInClosedPeriod,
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
            ...(m.discountSoldUnits != null && m.discountSoldUnits > 0
              ? [{ label: 'Terjual saat diskon', value: `${m.discountSoldUnits} pcs` }]
              : []),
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
        const summary = `${prod?.name || 'Barang'}: ${m.quantity} pcs (${m.notes || 'rusak'})`;
        list.push({
          id: m.id,
          rawId: m.id,
          recordType: 'stock',
          cancelEntryAction: !isInClosedPeriod
            ? {
                label: 'Batalkan Barang Rusak Ini',
                onTrigger: () => requestVoidHistoryTargets([{ id: m.id, recordType: 'stock' }], summary),
              }
            : undefined,
          isLockedByPeriod: isInClosedPeriod,
          isSample: m.isSample ?? false,
          time: m.occurredAt,
          timeMs: t,
          type: 'rusak',
          typeLabel: 'Rusak',
          summary,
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
      const isInClosedPeriod = Boolean(findClosedPeriodForDate(docPayload.closedPeriods, s.occurredAt));
      const summary = `${prod?.name || 'Barang'}: terjual ${s.soldUnits} pcs`;
      list.push({
        id: s.id,
        rawId: s.id,
        recordType: 'sale',
        cancelEntryAction: !isInClosedPeriod
          ? {
              label: 'Hapus Penjualan Ini',
              onTrigger: () => requestVoidHistoryTargets([{ id: s.id, recordType: 'sale' }], summary),
            }
          : undefined,
        isLockedByPeriod: isInClosedPeriod,
        isSample: s.isSample ?? false,
        time: s.occurredAt,
        timeMs: t,
        type: 'cek stok',
        typeLabel: 'Terjual',
        summary,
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
        isLockedByPeriod: isInClosedPeriod,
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
        isLockedByPeriod: isInClosedPeriod,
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
      const isInClosedPeriod = Boolean(findClosedPeriodForDate(docPayload.closedPeriods, d.occurredAt));
      list.push({
        id: d.id,
        rawId: d.id,
        recordType: 'deposit',
        correctionTarget: { type: 'DEPOSIT', targetId: d.id, title: `Setoran ke-${depositNum}` },
        cancelEntryAction: !isInClosedPeriod
          ? {
              label: 'Batalkan Setoran Ini',
              onTrigger: () => requestVoidHistoryTargets([{ id: d.id, recordType: 'deposit' }], `Setoran ke-${depositNum}`),
            }
          : undefined,
        isLockedByPeriod: isInClosedPeriod,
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
      const isInClosedPeriod = Boolean(findClosedPeriodForDate(docPayload.closedPeriods, withdrawal.occurredAt));
      const summary = withdrawal.notes || 'Pengambilan uang pemilik';
      list.push({
        id: withdrawal.id,
        rawId: withdrawal.id,
        recordType: 'ownerWithdrawal',
        correctionTarget: { type: 'OWNER_WITHDRAWAL', targetId: withdrawal.id, title: withdrawal.notes || 'Prive Pemilik' },
        cancelEntryAction: !isInClosedPeriod
          ? {
              label: 'Batalkan Prive Ini',
              onTrigger: () => requestVoidHistoryTargets([{ id: withdrawal.id, recordType: 'ownerWithdrawal' }], summary),
            }
          : undefined,
        isLockedByPeriod: isInClosedPeriod,
        isSample: withdrawal.isSample ?? false,
        time: withdrawal.occurredAt,
        timeMs: Date.parse(withdrawal.occurredAt),
        type: 'prive',
        typeLabel: 'Prive',
        summary,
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

  const historyInLaporanRange = useMemo(() => {
    const startMs = Date.parse(ringkasanRange.start);
    const endMs = Date.parse(ringkasanRange.end);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) return [];
    const cutoffClosed = findActiveCutoffClosedPeriod(docPayload.closedPeriods, endMs);
    const cutoffMs = cutoffClosed ? Date.parse(cutoffClosed.periodEnd) : -Infinity;
    const effectiveStartMs = Number.isFinite(cutoffMs) ? Math.max(startMs, cutoffMs + 1) : startMs;
    return allHistoryItems
      .filter((item) => Number.isFinite(item.timeMs) && item.timeMs >= effectiveStartMs && item.timeMs <= endMs)
      .sort((a, b) => b.timeMs - a.timeMs);
  }, [allHistoryItems, ringkasanRange.start, ringkasanRange.end, docPayload.closedPeriods]);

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
        {/* Ringkasan Katalog 1 Baris 3 Kolom — tampil di halaman Katalog standalone saja agar tidak duplikat dengan ringkasan hub Stok */}
        {source !== 'stok' && (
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
        )}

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
            <SolarFilterIcon size={16} active={activeFilterCount > 0} />
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span key={activeFilterCount} className="utility-filter-badge tabular-nums">{activeFilterCount}</span>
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
            <SakalaCompanionSpot
              variant="empty"
              mood="sad"
              emote="question"
              size={74}
              tips={[
                isViewingArchive
                  ? 'Arsip barang nonaktif masih kosong nih.'
                  : hasClosedPeriod && katalogStockFilter === 'TERSEDIA' && stockedItemCount === 0 && emptyItemCount > 0
                  ? `Semua ${emptyItemCount} barang lagi 0 pcs. Aktifkan Stok Habis ya.`
                  : 'Barang belum ketemu nih, coba kata lain ya.',
                'Mau tambah barang baru? Ketuk tombol + aja.',
              ]}
              action={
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
              }
            />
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
                          <ChevronDown size={16} className={`accordion-chevron ${!isCollapsed ? 'is-open' : ''}`} aria-hidden="true" />
                        </span>
                      </button>

                      <div
                        className={`accordion-glide ${!isCollapsed ? 'is-open' : ''}`}
                        aria-hidden={isCollapsed}
                        inert={isCollapsed || undefined}
                      >
                        <div className="accordion-glide-inner">
                          <div className="katalog-card-list">
                            {catItems.map(renderCatalogCard)}
                          </div>
                        </div>
                      </div>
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
        <OwnerOnboardingBento
          theme={theme}
          sessionChecked={ownerSessionChecked}
          previewMode={ownerAuthPreviewMode}
          keyInput={ownerKeyInput}
          busy={ownerAuthBusy}
          errorMessage={ownerAuthError}
          defaultExpanded
          onKeyInputChange={setOwnerKeyInput}
          onSubmit={handleOwnerLogin}
        />
      ) : (
        <>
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
            <SolarHome2Linear size={18} />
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
            <SolarBoxMinimalisticLinear size={18} />
            <span>Stok &amp; Katalog</span>
          </button>
          <button
            type="button"
            className={`rail-nav-btn ${currentScreen === 'setoran' ? 'active' : ''}`}
            aria-current={currentScreen === 'setoran' ? 'page' : undefined}
            onClick={() => navigateToScreen('setoran')}
          >
            <SolarWalletMoneyLinear size={18} />
            <span>Setoran Mitra</span>
          </button>
          <button
            type="button"
            className={`rail-nav-btn ${currentScreen === 'biaya' ? 'active' : ''}`}
            aria-current={currentScreen === 'biaya' ? 'page' : undefined}
            onClick={() => navigateToScreen('biaya')}
          >
            <SolarBillListLinear size={18} />
            <span>Biaya Toko</span>
          </button>
          <button
            type="button"
            className={`rail-nav-btn ${currentScreen === 'laporan' ? 'active' : ''}`}
            aria-current={currentScreen === 'laporan' ? 'page' : undefined}
            onClick={() => navigateToScreen('laporan')}
          >
            <SolarChart2Linear size={18} />
            <span>Laporan</span>
          </button>
          <button
            type="button"
            className={`rail-nav-btn ${currentScreen === 'riwayat' ? 'active' : ''}`}
            aria-current={currentScreen === 'riwayat' ? 'page' : undefined}
            onClick={() => navigateToScreen('riwayat')}
          >
            <SolarHistoryLinear size={18} />
            <span>Riwayat</span>
          </button>
          <button
            type="button"
            className={`rail-nav-btn ${currentScreen === 'lainnya' ? 'active' : ''}`}
            aria-current={currentScreen === 'lainnya' ? 'page' : undefined}
            onClick={() => navigateToScreen('lainnya')}
          >
            <SolarWidget5Linear size={18} />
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
        <div ref={headerSentinelRef} className="header-scroll-sentinel" aria-hidden="true" />
        {/* Top Greeting Bar (Beranda) */}
        {currentScreen === 'beranda' && (() => {
          const hour = new Date().getHours();
          const greetingTime = hour < 11 ? 'Selamat pagi,' : hour < 15 ? 'Selamat siang,' : hour < 18 ? 'Selamat sore,' : 'Selamat malam,';
          const periodLabel =
            ringkasanPeriod === 'HARI'
              ? 'Hari'
              : ringkasanPeriod === 'MINGGU'
              ? 'Minggu'
              : ringkasanPeriod === 'BULAN'
              ? 'Bulan'
              : 'Tahun';
          const anchorDateObj = parseLocalDateKey(ringkasanAnchorDate) ?? new Date();
          const shortAnchorDate = new Intl.DateTimeFormat('id-ID', {
            day: 'numeric',
            month: 'short',
          }).format(anchorDateObj);
          const contextSummary = `Ringkasan · ${periodLabel} (${shortAnchorDate})`;
          const liveStatusLabel = !syncStatus.isOnline
            ? 'Offline'
            : syncStatus.isSyncing
            ? 'Menyinkronkan data toko'
            : syncStatus.lastError
            ? 'Sinkronisasi perlu dicoba ulang'
            : 'Data toko terhubung';
          const liveStatusTone = !syncStatus.isOnline
            ? 'is-offline'
            : syncStatus.isSyncing
            ? 'is-syncing'
            : syncStatus.lastError
            ? 'is-error'
            : 'is-online';

          return (
            <header
              className="home-greeting-bar"
              data-scrolled={isHeaderScrolled ? 'true' : 'false'}
              onClick={(e) => {
                if (!isHeaderScrolled) return;
                const target = e.target as HTMLElement | null;
                if (target?.closest('button, a, input')) return;
                scrollToTopSafe();
              }}
            >
              <div className="home-greeting-left">
                <button
                  type="button"
                  className="home-greeting-avatar"
                  aria-label="Pengaturan dan profil toko"
                  onClick={() => navigateToScreen('pengaturan')}
                >
                  <SakalaMonogramMark size={44} />
                </button>
                <div className="home-greeting-copy">
                  <div className="home-greeting-sub-slot">
                    <span className="home-greeting-sub is-greeting">{greetingTime}</span>
                    <span className="home-greeting-sub is-context">{contextSummary}</span>
                  </div>
                  <div className="home-greeting-name-row">
                    <h1 className="home-greeting-name">Toko Sakala</h1>
                    <span
                      className={`home-live-status-dot ${liveStatusTone}`}
                      role="status"
                      aria-live="polite"
                      title={liveStatusLabel}
                    >
                      <span className="sr-only">{liveStatusLabel}</span>
                    </span>
                  </div>
                </div>
              </div>
              <div className="home-greeting-actions">
                <button
                  type="button"
                  className={`home-search-btn is-saka ${
                    !syncStatus.isOnline || syncStatus.lastError
                      ? 'is-offline'
                      : storeSummary.depositCertainty !== 'PASTI'
                      ? 'has-attention'
                      : ''
                  }`}
                  aria-label="Cari cepat bersama SAKA"
                  onPointerDown={() => {
                    void preloadResponsiveSheet();
                  }}
                  onClick={() => {
                    void preloadResponsiveSheet();
                    setShowCommandPalette(true);
                  }}
                >
                  <SakalaClayMascot
                    size={32}
                    mood={
                      !syncStatus.isOnline || syncStatus.lastError
                        ? 'calm'
                        : storeSummary.depositCertainty !== 'PASTI'
                        ? 'nudge'
                        : 'curious'
                    }
                    paused={showCommandPalette}
                    reducedMotion={prefersReduced}
                  />
                  {(!syncStatus.isOnline || syncStatus.lastError || storeSummary.depositCertainty !== 'PASTI' || storeSummary.remainingDeposit > 0) && (
                    <span
                      className={`home-search-saka-dot ${
                        !syncStatus.isOnline || syncStatus.lastError || storeSummary.depositCertainty !== 'PASTI' ? 'is-warning' : 'is-ready'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                </button>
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
              </div>
            </header>
          );
        })()}

        {/* Header for non-beranda screens (Back button strictly on sub-screens, never on primary tabs) */}
        {currentScreen !== 'beranda' && (() => {
          const isPrimaryTab = ['stok', 'laporan', 'lainnya'].includes(currentScreen);
          const isSecondaryTool = ['biaya', 'riwayat', 'barang', 'pengaturan'].includes(currentScreen);
          const screenContextSub = (() => {
            if (currentScreen === 'stok') {
              return stokTab === 'CEK' ? 'Tab Cek Sisa Stok' : `Tab Katalog (${activeCatalogList.length})`;
            }
            if (currentScreen === 'laporan') {
              return `${laporanPeriodCapsuleLabel} · ${
                showTutupKoreksiInLaporan
                  ? 'Tutup & Koreksi'
                  : laporanTab === 'RINGKASAN'
                  ? 'Ringkasan'
                  : 'Setoran Mitra'
              }`;
            }
            if (currentScreen === 'riwayat') {
              return riwayatViewMode === 'siklus'
                ? 'Per Siklus Setoran'
                : `${filteredSortedHistory.length} catatan`;
            }
            if (currentScreen === 'biaya') {
              return biayaTab === 'PENGELUARAN' ? 'Pengeluaran & Diskon' : 'Pemasukan Lain';
            }
            if (currentScreen === 'setoran') {
              return depositDate;
            }
            if (currentScreen === 'catat') {
              return purchaseCart.length > 0 ? `${purchaseCart.length} item di keranjang` : 'Pilih barang masuk';
            }
            if (currentScreen === 'barang') {
              return `${activeCatalogList.length} produk aktif`;
            }
            if (currentScreen === 'pengaturan') {
              return syncStatus.isOnline ? 'Sinkronisasi online' : 'Offline';
            }
            if (currentScreen === 'lainnya') {
              return `${catalogList.length} produk · ${syncStatus.isOnline ? 'Online' : 'Offline'}`;
            }
            return '';
          })();

          return (
            <header
              className="screen-header-row"
              data-scrolled={isHeaderScrolled ? 'true' : 'false'}
              onClick={(e) => {
                if (!isHeaderScrolled) return;
                const target = e.target as HTMLElement | null;
                if (target?.closest('button, a, input')) return;
                scrollToTopSafe();
              }}
            >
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
                <div className="screen-header-title-stack">
                  <h1 className="screen-header-title">
                    {currentScreen === 'catat' && 'Catat Belanja'}
                    {currentScreen === 'stok' && (stokTab === 'CEK' ? 'Stok & Cek Rak' : `Katalog (${activeCatalogList.length})`)}
                    {currentScreen === 'setoran' && 'Setoran Mitra'}
                    {currentScreen === 'biaya' && 'Biaya & Pemasukan'}
                    {currentScreen === 'laporan' && 'Laporan'}
                    {currentScreen === 'riwayat' && 'Riwayat'}
                    {currentScreen === 'barang' && `Katalog Produk (${activeCatalogList.length})`}
                    {currentScreen === 'asisten' && 'Asisten Pencatatan'}
                    {currentScreen === 'pengaturan' && 'Pengaturan'}
                    {currentScreen === 'lainnya' && 'Kelola'}
                  </h1>
                  {screenContextSub && (
                    <span className="screen-header-sub">{screenContextSub}</span>
                  )}
                </div>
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
                    <SolarDangerTriangleLinear size={16} />
                    <span>Rusak</span>
                  </button>
                </div>
              )}

              {currentScreen === 'biaya' && (() => {
                const pointers: TopbarSakaPointerItem[] = [
                  {
                    id: 'biaya-catat',
                    label: 'Catat biaya atau diskon',
                    detail: 'Pilih uang dari Laci Kas atau Setoran Mitra.',
                    tone: 'ready',
                    ctaLabel: 'Catat',
                    onSelect: () => {
                      setCatatInitialProductId(null);
                      setCatatSheetMode('BIAYA');
                      setShowCatatSheet(true);
                    },
                  },
                  {
                    id: 'setoran-mitra',
                    label: storeSummary.remainingDeposit > 0
                      ? `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.remainingDeposit)} siap setor`
                      : 'Cek Setoran & Tutup Kas',
                    detail: 'Biaya laci langsung ngurangin uang setoran.',
                    tone: storeSummary.remainingDeposit > 0 ? 'warning' : 'ok',
                    ctaLabel: 'Setoran',
                    onSelect: () => navigateToScreen('setoran'),
                  },
                  {
                    id: 'biaya-laporan',
                    label: 'Cek pengaruh ke laba',
                    detail: 'Lihat ringkasan biaya dan untung di Laporan.',
                    tone: 'neutral',
                    ctaLabel: 'Laporan',
                    onSelect: () => navigateToScreen('laporan'),
                  },
                ];

                return (
                  <SakalaTopbarCompanion
                    context="biaya"
                    mood={!syncStatus.isOnline ? 'sad' : storeSummary.remainingDeposit > 0 ? 'curious' : 'idle'}
                    emote={!syncStatus.isOnline ? 'tear' : storeSummary.remainingDeposit > 0 ? 'question' : 'none'}
                    headline="Info Biaya"
                    hasAttention={!syncStatus.isOnline}
                    statusTone={!syncStatus.isOnline ? 'warning' : storeSummary.remainingDeposit > 0 ? 'ready' : 'clear'}
                    tips={[
                      'Catat uang keluar kecil di sini biar laci nggak selisih.',
                      'Diskon kasir juga masuk sini biar untungnya pas.',
                    ]}
                    pointers={pointers}
                    ariaLabel="Tanya SAKA soal Biaya"
                  />
                );
              })()}

              {currentScreen === 'laporan' && (() => {
                const needStokCount = activeCatalogList.filter((p) => {
                  const avail = storeSummary.stockByProduct.get(p.id)?.availableUnits ?? 0;
                  return hasRecordedStock(p.id) && avail > 0 && stockCounts[p.id] == null && !checkedTodayIds.has(p.id);
                }).length;
                const needsReviewLaporan = storeSummary.depositCertainty !== 'PASTI';
                const laporanNeedsCheck = needsReviewLaporan || needStokCount > 0;
                const hasDepositDue = storeSummary.remainingDeposit > 0;
                const auditCount = forensicReport.findings.length;
                const unknownCostCount = activeCatalogList.filter(
                  (p) => (storeSummary.stockByProduct.get(p.id)?.availableUnits ?? 0) > 0 &&
                    (storeSummary.stockByProduct.get(p.id)?.latestUnitCost ?? null) === null
                ).length;

                const pointers: TopbarSakaPointerItem[] = [];
                if (!syncStatus.isOnline) {
                  pointers.push({
                    id: 'offline-sync',
                    label: 'Sinyal lagi putus',
                    detail: 'Muat ulang pas internet nyambung lagi ya.',
                    tone: 'warning',
                    ctaLabel: 'Muat Ulang',
                    onSelect: handleManualRefresh,
                  });
                }
                if (laporanNeedsCheck) {
                  pointers.push({
                    id: 'cek-stok',
                    label: needStokCount > 0 ? `${needStokCount} barang belum dicek` : 'Penjualan masih kira-kira',
                    detail: 'Hitung fisik di rak biar angka pasti.',
                    tone: 'warning',
                    ctaLabel: 'Cek Stok',
                    onSelect: () => {
                      setStokTab('CEK');
                      navigateToScreen('stok');
                    },
                  });
                }
                if (hasDepositDue) {
                  pointers.push({
                    id: 'setoran-siap',
                    label: `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.remainingDeposit)} siap setor`,
                    detail: 'Cocokkan uang laci di menu Setoran.',
                    tone: 'ready',
                    ctaLabel: 'Setoran',
                    onSelect: () => navigateToScreen('setoran'),
                  });
                }
                if (auditCount > 0 || unknownCostCount > 0) {
                  pointers.push({
                    id: 'audit-modal',
                    label: auditCount > 0 ? `${auditCount} catatan perlu dicek` : `${unknownCostCount} barang belum ada modal`,
                    detail: auditCount > 0 ? 'Buka Tutup & Koreksi buat periksa lagi.' : 'Isi harga modal lewat Belanja biar untung pas.',
                    tone: 'warning',
                    ctaLabel: 'Periksa',
                    onSelect: () => {
                      if (auditCount > 0) {
                        setShowTutupKoreksiInLaporan(true);
                      } else {
                        setStokTab('KATALOG');
                        navigateToScreen('stok');
                      }
                    },
                  });
                }
                if (pointers.length === 0) {
                  pointers.push({
                    id: 'laporan-rapi',
                    label: 'Semua catatan klop',
                    detail: 'Stok dan setoran periode ini sudah beres.',
                    tone: 'ok',
                    ctaLabel: 'Riwayat',
                    onSelect: () => navigateToScreen('riwayat'),
                  });
                }

                const tips = [
                  !syncStatus.isOnline
                    ? 'Lagi offline nih. Muat ulang pas sinyal aman ya.'
                    : laporanNeedsCheck
                    ? needStokCount > 0
                      ? `Ada ${needStokCount} barang belum dicek nih, yuk cek dulu.`
                      : 'Angka penjualan masih kira-kira, cek stok dulu ya.'
                    : hasDepositDue
                    ? `Stok aman! Tinggal setor Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.remainingDeposit)}.`
                    : 'Semua udah klop, tinggal simpan PDF atau Excel.',
                  'Mau ubah catatan lama atau tutup hari? Cek Tutup & Koreksi.',
                ];

                const hasWarning = !syncStatus.isOnline || laporanNeedsCheck || auditCount > 0;
                const statusTone = hasWarning ? 'warning' : hasDepositDue ? 'ready' : 'clear';

                return (
                  <div className="screen-header-actions">
                    <SakalaTopbarCompanion
                      context="laporan"
                      mood={
                        !syncStatus.isOnline
                          ? 'sad'
                          : auditCount > 0
                          ? 'angry'
                          : laporanNeedsCheck
                          ? 'surprised'
                          : hasDepositDue
                          ? 'curious'
                          : 'celebrate'
                      }
                      emote={
                        !syncStatus.isOnline
                          ? 'tear'
                          : auditCount > 0
                          ? 'steam'
                          : laporanNeedsCheck
                          ? 'exclaim'
                          : hasDepositDue
                          ? 'question'
                          : 'heart'
                      }
                      headline="Info Laporan"
                      hasAttention={hasWarning || hasDepositDue}
                      statusTone={statusTone}
                      tips={tips}
                      pointers={pointers}
                      ariaLabel="Tanya SAKA soal Laporan"
                    />
                    <button
                      type="button"
                      className="btn btn-paper header-action-pill"
                      onClick={() => setExportSheetMode('laporan')}
                      aria-label="Ekspor laporan PDF atau Excel"
                    >
                      <SolarDownloadMinimalisticLinear size={16} />
                      <span>PDF / Excel</span>
                    </button>
                  </div>
                );
              })()}

              {currentScreen === 'riwayat' && (() => {
                const auditCount = forensicReport.findings.length;
                const pointers: TopbarSakaPointerItem[] = [];
                if (auditCount > 0) {
                  pointers.push({
                    id: 'audit-riwayat',
                    label: `${auditCount} catatan perlu dicek`,
                    detail: 'Buka Tutup & Koreksi di Laporan buat lihat selisih.',
                    tone: 'warning',
                    ctaLabel: 'Periksa',
                    onSelect: () => {
                      setShowTutupKoreksiInLaporan(true);
                      navigateToScreen('laporan');
                    },
                  });
                }
                pointers.push({
                  id: 'ekspor-riwayat',
                  label: 'Simpan arsip PDF / Excel',
                  detail: 'Enak buat pegangan tutup shift atau arsip.',
                  tone: 'ok',
                  ctaLabel: 'Simpan',
                  onSelect: () => setExportSheetMode('riwayat'),
                });

                return (
                  <div className="screen-header-actions">
                    <SakalaTopbarCompanion
                      context="riwayat"
                      mood={!syncStatus.isOnline ? 'sad' : auditCount > 0 ? 'surprised' : 'curious'}
                      emote={!syncStatus.isOnline ? 'tear' : auditCount > 0 ? 'exclaim' : 'question'}
                      headline="Info Riwayat"
                      hasAttention={auditCount > 0 || !syncStatus.isOnline}
                      statusTone={!syncStatus.isOnline || auditCount > 0 ? 'warning' : 'clear'}
                      tips={[
                        'Ketuk siklus atau pilih tanggal buat cek urutannya.',
                        'Salah catat? Batalin aja, jejak kas tetap rapi.',
                      ]}
                      pointers={pointers}
                      ariaLabel="Tanya SAKA soal Riwayat"
                    />
                    <button
                      type="button"
                      className="btn btn-paper header-action-pill"
                      onClick={() => setExportSheetMode('riwayat')}
                      aria-label="Ekspor riwayat PDF atau Excel"
                    >
                      <SolarDownloadMinimalisticLinear size={16} />
                      <span>PDF / Excel</span>
                    </button>
                  </div>
                );
              })()}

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

              {currentScreen === 'lainnya' && (() => {
                const needStokCount = activeCatalogList.filter((p) => {
                  const avail = storeSummary.stockByProduct.get(p.id)?.availableUnits ?? 0;
                  return hasRecordedStock(p.id) && avail > 0 && stockCounts[p.id] == null && !checkedTodayIds.has(p.id);
                }).length;
                const needsReviewKelola = storeSummary.depositCertainty !== 'PASTI';
                const kelolaNeedsCheck = needsReviewKelola || needStokCount > 0;
                const hasDepositDue = storeSummary.remainingDeposit > 0;
                const pointers: TopbarSakaPointerItem[] = [];

                if (!syncStatus.isOnline) {
                  pointers.push({
                    id: 'offline-sync',
                    label: 'Sinyal lagi putus',
                    detail: 'Coba muat ulang pas internet nyambung lagi.',
                    tone: 'warning',
                    ctaLabel: 'Muat Ulang',
                    onSelect: handleManualRefresh,
                  });
                }
                if (kelolaNeedsCheck) {
                  pointers.push({
                    id: 'cek-stok',
                    label: needStokCount > 0 ? `${needStokCount} barang belum dicek` : 'Stok perlu dicek',
                    detail: 'Hitung sisa rak biar setoran langsung pas.',
                    tone: 'warning',
                    ctaLabel: 'Cek Stok',
                    onSelect: () => {
                      setStokTab('CEK');
                      navigateToScreen('stok');
                    },
                  });
                }
                if (hasDepositDue) {
                  pointers.push({
                    id: 'setoran-mitra',
                    label: `Rp ${new Intl.NumberFormat('id-ID').format(storeSummary.remainingDeposit)} siap setor`,
                    detail: 'Cocokkan uang laci di Setoran & Tutup Kas.',
                    tone: 'ready',
                    ctaLabel: 'Setoran',
                    onSelect: () => navigateToScreen('setoran'),
                  });
                }
                if (sampleStats.count > 0) {
                  pointers.push({
                    id: 'contoh-aktif',
                    label: `${sampleStats.count} data contoh masih aktif`,
                    detail: 'Bisa dihapus di Pengaturan sebelum pakai beneran.',
                    tone: 'neutral',
                    ctaLabel: 'Pengaturan',
                    onSelect: () => navigateToScreen('pengaturan'),
                  });
                }
                if (pointers.length === 0) {
                  pointers.push({
                    id: 'audit-aman',
                    label: 'Semua alur toko beres',
                    detail: 'Cek Riwayat atau atur tema di Pengaturan.',
                    tone: 'ok',
                    ctaLabel: 'Riwayat',
                    onSelect: () => navigateToScreen('riwayat'),
                  });
                }

                const tips = [
                  !syncStatus.isOnline
                    ? 'Sinyal lagi putus nih, muat ulang sebentar lagi ya.'
                    : kelolaNeedsCheck
                    ? needStokCount > 0
                      ? `Ada ${needStokCount} barang belum dicek, cek sebelum tutup ya.`
                      : 'Masih ada stok belum dihitung, cek dulu yuk.'
                    : hasDepositDue
                    ? 'Stok beres, tinggal setoran kas hari ini.'
                    : 'Toko aman. Tinggal catat seperti biasa.',
                  'Alurnya simpel: Belanja → Cek Stok → Setoran.',
                ];

                const hasWarning = !syncStatus.isOnline || kelolaNeedsCheck;
                const statusTone = hasWarning ? 'warning' : hasDepositDue ? 'ready' : 'clear';

                return (
                  <div className="screen-header-actions">
                    <SakalaTopbarCompanion
                      context="kelola"
                      mood={!syncStatus.isOnline ? 'sad' : kelolaNeedsCheck ? 'surprised' : hasDepositDue ? 'curious' : 'celebrate'}
                      emote={!syncStatus.isOnline ? 'tear' : kelolaNeedsCheck ? 'exclaim' : hasDepositDue ? 'question' : 'sparkle'}
                      headline="Info Kelola"
                      hasAttention={hasWarning || hasDepositDue}
                      statusTone={statusTone}
                      tips={tips}
                      pointers={pointers}
                      ariaLabel="Tanya SAKA soal Kelola"
                    />
                    <button
                      type="button"
                      className="kelola-sync-btn"
                      aria-label="Perbarui data toko"
                      onClick={handleManualRefresh}
                      disabled={syncStatus.isSyncing}
                    >
                      <SolarRestartLinear size={18} className={syncStatus.isSyncing ? 'is-spinning' : ''} />
                    </button>
                  </div>
                );
              })()}
            </header>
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
          const cutoffClosed = findActiveCutoffClosedPeriod(docPayload.closedPeriods, rangeEndMs);
          const cutoffMs = cutoffClosed ? Date.parse(cutoffClosed.periodEnd) : -Infinity;
          const effectiveRangeStartMs = Number.isFinite(cutoffMs)
            ? Math.max(rangeStartMs, cutoffMs + 1)
            : rangeStartMs;
          const historyInSelectedRange = allHistoryItems.filter(
            (item) => Number.isFinite(item.timeMs) && item.timeMs >= effectiveRangeStartMs && item.timeMs <= rangeEndMs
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
                <BerandaLoadingSkeleton />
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
                const setoranMitraTrendVariant: 'up' | 'pending' | null =
                  ringkasanData.depositsTotal > 0
                    ? ringkasanData.depositDiscrepancy < 0
                      ? 'pending'
                      : 'up'
                    : ringkasanData.expectedDeposit > 0
                    ? 'pending'
                    : null;
                const surplusTrendVariant: 'up' | 'down' | 'pending' | null =
                  surplusAmount > 0
                    ? 'up'
                    : storeSummary.remainingDeposit > 0
                    ? 'pending'
                    : null;

                const openOmzetModal = () => setDetailModal({
                  title: 'Saldo Akhir Toko & Setoran',
                  formula: 'Potensi jual total stok + Pemasukan − Biaya operasional − Diskon manual − Barang rusak − Sisa barang',
                  rows: [
                    { label: 'Potensi jual total stok', value: `+Rp ${fmt(ringkasanData.totalStockRetailPotential)}` },
                    ...(ringkasanData.otherIncomeTotal > 0
                      ? [{ label: 'Pemasukan tambahan', value: `+Rp ${fmt(ringkasanData.otherIncomeTotal)}` }]
                      : []),
                    { label: 'Biaya operasional', value: `-Rp ${fmt(ringkasanData.expensesOperational)}`, isNegative: ringkasanData.expensesOperational > 0 },
                    ...(ringkasanData.discountTotal.max > 0
                      ? [{ label: 'Diskon manual', value: `-Rp ${fmt(ringkasanData.discountTotal.max)}`, isNegative: true }]
                      : []),
                    ...(ringkasanData.damageLossRetailTotal > 0
                      ? [{ label: 'Barang rusak', value: `-Rp ${fmt(ringkasanData.damageLossRetailTotal)}`, isNegative: true }]
                      : []),
                    { label: 'Sisa barang di toko', value: `-Rp ${fmt(ringkasanData.sisaBarangRetail)}`, isNegative: ringkasanData.sisaBarangRetail > 0 },
                    { label: 'Omzet bersih', value: `Rp ${fmt(ringkasanData.omzetBersih.min)}` },
                    { label: 'Setoran mitra tercatat (periode)', value: `-Rp ${fmt(ringkasanData.depositsTotal)}`, isNegative: ringkasanData.depositsTotal > 0 },
                    { label: 'Saldo akhir toko (Omzet − Setoran)', value: `${actualSaldoAkhir < 0 ? '−' : ''}Rp ${fmt(Math.abs(actualSaldoAkhir))}`, isHighlight: true, isNegative: actualSaldoAkhir < 0 },
                  ],
                  note: 'Saldo akhir toko = Omzet bersih − Setoran mitra (boleh positif maupun minus). Selisih setoran mitra bersifat informasional dan tidak terbawa ke periode berikutnya.',
                });

                return (
              <motion.div
                className="home-hero-motion-wrap"
                initial={prefersReduced ? { opacity: 0.72 } : { opacity: 0, y: 12, scale: 0.975 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={getEnterTransition(prefersReduced, 0)}
              >
                <HeroBankCardShell
                  statusClass={needsReview ? 'is-review' : hasOutstandingHandover ? 'is-pending' : 'is-clear'}
                  ariaLabelledBy="home-priority-title"
                  prefersReduced={Boolean(prefersReduced)}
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
                      {needsReview ? (
                        <SolarDangerTriangleLinear size={13} strokeWidth={1.9} />
                      ) : hasOutstandingHandover ? (
                        <SolarClockCircleLinear size={13} strokeWidth={1.85} />
                      ) : (
                        <span className="platinum-status-check-dot" aria-hidden="true">
                          <Check size={12} strokeWidth={2.5} />
                        </span>
                      )}
                      <span>{heroStatusLabel}</span>
                    </span>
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
                      {setoranMitraTrendVariant && <KineticHeroTrendIcon variant={setoranMitraTrendVariant} size={14} />}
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
                </HeroBankCardShell>
              </motion.div>
                );
              })()}

              {/* Stadium-Pill Operational Action Bar under Hero (spotlight strictly on urgent task) */}
              <motion.div
                className="home-quick-actions-row"
                initial={prefersReduced ? { opacity: 0.72 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={getEnterTransition(prefersReduced, getStaggerDelay(1, 4))}
              >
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
                  <SolarClipboardCheckBoldDuotone size={16} />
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
                  <SolarWalletMoneyBoldDuotone size={16} />
                  <span>Setoran</span>
                </button>

                <button
                  type="button"
                  className="home-quick-pill-surface"
                  onClick={() => {
                    setCatatInitialProductId(null);
                    setCatatSheetMode('BIAYA');
                    setShowCatatSheet(true);
                  }}
                >
                  <SolarBillListBoldDuotone size={16} />
                  <span>Biaya</span>
                </button>
              </motion.div>

              {catalogList.length > 0 && (() => {
                const isOfflineOrError = !syncStatus.isOnline || (Boolean(syncStatus.lastError) && !serverDataLoaded);
                if (isOfflineOrError) {
                  return (
                    <SakalaCompanionSpot
                      variant="strip"
                      mood="calm"
                      tone="warning"
                      size={48}
                      kicker="SAKA · Offline"
                      tips={[
                        'Sinyal lagi putus nih, coba lagi pelan-pelan ya.',
                        'Tenang, catatan yang udah masuk aman.',
                      ]}
                      action={
                        <button
                          type="button"
                          className="sakala-companion-strip-btn"
                          onClick={handleManualRefresh}
                          disabled={syncStatus.isSyncing}
                        >
                          {syncStatus.isSyncing ? 'Mencoba...' : 'Coba Lagi'}
                        </button>
                      }
                      mascotAriaLabel="Ketuk SAKA buat lihat info offline"
                    />
                  );
                }
                if (needsReview || recordedCount < totalCount) {
                  return (
                    <SakalaCompanionSpot
                      variant="strip"
                      mood="nudge"
                      tone="warning"
                      size={48}
                      kicker="SAKA"
                      tips={[
                        recordedCount < totalCount
                          ? `${totalCount - recordedCount} barang belum dicatat stoknya nih, cek yuk.`
                          : 'Ada sisa rak belum dicek nih, cek sebentar yuk.',
                        'Ketuk Cek Stok di kanan ya.',
                      ]}
                      action={
                        <button
                          type="button"
                          className="sakala-companion-strip-btn"
                          onClick={() => {
                            setStokTab('CEK');
                            navigateToScreen('stok');
                          }}
                        >
                          Cek Stok
                        </button>
                      }
                      mascotAriaLabel="Ketuk SAKA buat pengingat cek stok"
                    />
                  );
                }
                if (hasOutstandingHandover) {
                  return (
                    <SakalaCompanionSpot
                      variant="strip"
                      mood="curious"
                      tone="ready"
                      size={48}
                      kicker="SAKA"
                      tips={[
                        'Stok beres, tinggal setoran kas hari ini.',
                        'Ketuk Setoran di kanan buat cocokkan kas.',
                      ]}
                      action={
                        <button
                          type="button"
                          className="sakala-companion-strip-btn"
                          onClick={() => navigateToScreen('setoran')}
                        >
                          Setoran
                        </button>
                      }
                      mascotAriaLabel="Ketuk SAKA buat info setoran hari ini"
                    />
                  );
                }
                return null;
              })()}

              {/* Section Header ("Hari ini") & 2x2 Bento Grid */}
              <ScrollReveal yOffset={10} staggerIndex={2} immediate>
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
                    formula: 'Potensi jual total stok + Pemasukan − Biaya operasional − Diskon manual − Barang rusak − Sisa barang',
                    rows: [
                      { label: 'Potensi jual total stok', value: `+Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.totalStockRetailPotential)}` },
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
                    note: 'Menjadi acuan Setoran Seharusnya. Saldo akhir toko = Omzet bersih − Setoran mitra.',
                  })}
                >
                  <span className="pastel-bento-icon-pill is-indigo">
                    <KPIStateIcon kind="revenue" active={ringkasanData.omzetBersih.min > 0} />
                  </span>
                  <span className="pastel-bento-label">Omzet Bersih</span>
                  <div className="pastel-bento-value">
                    <MoneyDisplay amount={ringkasanData.omzetBersih.min} size="lg" privacyHidden={privacyHidden} />
                  </div>
                  <span className="pastel-bento-sub">Setelah biaya &amp; diskon</span>
                </button>

                <button
                  type="button"
                  className="pastel-bento-card tone-2"
                  onClick={() => setDetailModal({
                    title: 'Biaya Operasional',
                    formula: 'Pengeluaran operasional toko (laci + luar laci)',
                    rows: [
                      { label: 'Biaya dari uang laci', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesLaciTotal)}` },
                      { label: 'Biaya luar laci / pribadi', value: `Rp ${new Intl.NumberFormat('id-ID').format(Math.max(0, ringkasanData.expensesOperational - ringkasanData.expensesLaciTotal))}` },
                      { label: 'Total biaya operasional', value: `Rp ${new Intl.NumberFormat('id-ID').format(ringkasanData.expensesOperational)}`, isHighlight: true },
                    ],
                    note: 'Hanya menampilkan biaya operasional toko (tanpa diskon manual). Modal pembelian barang dipisahkan di menu Laporan.',
                  })}
                >
                  <span className="pastel-bento-icon-pill is-rose">
                    <KPIStateIcon kind="expense" active={ringkasanData.expensesOperational > 0} />
                  </span>
                  <span className="pastel-bento-label">Biaya Operasional</span>
                  <div className="pastel-bento-value">
                    <MoneyDisplay amount={ringkasanData.expensesOperational} size="lg" privacyHidden={privacyHidden} />
                  </div>
                  <span className="pastel-bento-sub">Operasional toko</span>
                </button>

                <button
                  type="button"
                  className="pastel-bento-card tone-3"
                  onClick={() => setDetailModal({
                    title: 'Nilai Stok Toko',
                    formula: 'Σ (sisa stok per barang × harga jual satuan)',
                    rows: [
                      { label: 'Total fisik tersedia', value: `${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.totalAvailableUnits)} pcs` },
                      { label: 'Potensi jual jika habis terjual', value: `Rp ${new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.totalRetailInventoryValue)}`, isHighlight: true },
                    ],
                    note: 'Nilai jual fisik stok di toko pada akhir rentang tanggal terpilih. Analisa modal persediaan terpisah di divisi modal pada menu Laporan.',
                  })}
                >
                  <span className={`pastel-bento-icon-pill is-amber${laporanAsOfEngine.depositCertainty !== 'PASTI' ? ' is-attention' : ''}`}>
                    <KPIStateIcon
                      kind="stock"
                      needsAttention={laporanAsOfEngine.depositCertainty !== 'PASTI'}
                      active={laporanAsOfEngine.totalAvailableUnits > 0}
                    />
                  </span>
                  <span className="pastel-bento-label">Nilai Stok Toko</span>
                  <div className="pastel-bento-value">
                    <MoneyDisplay amount={laporanAsOfEngine.totalRetailInventoryValue} size="lg" privacyHidden={privacyHidden} />
                  </div>
                  <span className="pastel-bento-sub tabular-nums">
                    {new Intl.NumberFormat('id-ID').format(laporanAsOfEngine.totalAvailableUnits)} pcs · Potensi jual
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
              <ScrollReveal yOffset={12} staggerIndex={3} immediate>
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
                  <div style={{ textAlign: 'center', padding: '24px 16px', color: 'var(--muted)' }}>
                    <SakalaCompanionSpot
                      variant="empty"
                      mood="curious"
                      size={72}
                      tips={[
                        'Belum ada transaksi di tanggal ini.',
                        'Ketuk tombol di bawah untuk mulai mencatat.',
                      ]}
                      action={
                        <button
                          type="button"
                          className="btn btn-primary home-empty-cta"
                          onClick={() => {
                            setCatatSheetMode('BELANJA');
                            setShowCatatSheet(true);
                          }}
                        >
                          <Plus size={16} strokeWidth={2.5} aria-hidden="true" />
                          <span>Catat Transaksi</span>
                        </button>
                      }
                    />
                  </div>
                ) : (
                  historyInSelectedRange.slice(0, 3).map((item) => {
                    const isLockedByPeriod = Boolean(item.isLockedByPeriod);
                    const voidTarget: HistoryCancellationTarget | null =
                      !isLockedByPeriod && item.rawId && item.recordType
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
                              correctionTarget: isLockedByPeriod ? undefined : item.correctionTarget,
                              cancelEntryAction: isLockedByPeriod
                                ? undefined
                                : voidTarget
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
                              {item.type === 'belanja' && <SolarBagCheckBoldDuotone size={16} />}
                              {item.type === 'cek stok' && <SolarBoxBoldDuotone size={16} />}
                              {item.type === 'setoran' && <SolarWalletMoneyBoldDuotone size={16} />}
                              {item.type === 'jasa' && <SolarWadOfMoneyBoldDuotone size={16} />}
                              {item.type === 'biaya' && <SolarBillListBoldDuotone size={16} />}
                              {item.type === 'rusak' && <SolarDangerTriangleBoldDuotone size={16} />}
                              {item.type !== 'belanja' && item.type !== 'cek stok' && item.type !== 'setoran' && item.type !== 'jasa' && item.type !== 'biaya' && item.type !== 'rusak' && <SolarHistoryBoldDuotone size={16} />}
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
          <Suspense fallback={null}>
            <CatatScreen
              docPayload={docPayload}
              catalogList={catalogList}
              activeCatalogList={activeCatalogList}
              purchaseCart={purchaseCart}
              openedCardId={openedCardId}
              setOpenedCardId={setOpenedCardId}
              cardDraftQty={cardDraftQty}
              setCardDraftQty={setCardDraftQty}
              cardDraftUnit={cardDraftUnit}
              cardDraftPackType={cardDraftPackType}
              cardDraftUnitsPerPack={cardDraftUnitsPerPack}
              setCardDraftUnitsPerPack={setCardDraftUnitsPerPack}
              cardDraftCostStr={cardDraftCostStr}
              setCardDraftCostStr={setCardDraftCostStr}
              cardDraftSourceMoney={cardDraftSourceMoney}
              setCardDraftSourceMoney={setCardDraftSourceMoney}
              cardValidationError={cardValidationError}
              setCardValidationError={setCardValidationError}
              catatCategory={catatCategory}
              catatSort={catatSort}
              catatSearch={catatSearch}
              setCatatSearch={setCatatSearch}
              showCatatFilterSheet={showCatatFilterSheet}
              setShowCatatFilterSheet={setShowCatatFilterSheet}
              catatMultiSelect={catatMultiSelect}
              setCatatMultiSelect={setCatatMultiSelect}
              selectedCartIds={selectedCartIds}
              setSelectedCartIds={setSelectedCartIds}
              catatAsOfIso={catatAsOfIso}
              serverDataLoaded={serverDataLoaded}
              syncStatus={syncStatus}
              setShowPackPickerSheet={setShowPackPickerSheet}
              setDetailModal={setDetailModal}
              openAddProductModal={openAddProductModal}
              onOpenReceiptScanner={openReceiptScanner}
              handleLoadSampleData={handleLoadSampleData}
              handleCatatTemporalChange={handleCatatTemporalChange}
              handleOpenProductCard={handleOpenProductCard}
              handleCardQtyStep={handleCardQtyStep}
              handleCardQtyChange={handleCardQtyChange}
              handleCardUnitChange={handleCardUnitChange}
              handleAddOrUpdateCart={handleAddOrUpdateCart}
              requestRemoveCartItems={requestRemoveCartItems}
              quickRemoveCartItemWithUndo={quickRemoveCartItemWithUndo}
              showToast={showToast}
            />
          </Suspense>
        )}

        {/* ======================================================== */}
        {/* SCREEN 3: KATALOG & CEK SISA STOK TERPADU                */}
        {/* ======================================================== */}
        {currentScreen === 'stok' && (
          <div>
            {activeCatalogList.length === 0 ? (
              inactiveCatalogList.length > 0 ? (
                <div className="katalog-archive-notice">
                  <SakalaCompanionSpot
                    variant="empty"
                    mood="calm"
                    size={72}
                    tips={[
                      `${inactiveCatalogList.length} barang lagi dinonaktifkan.`,
                      'Bisa diaktifkan lagi kapan aja dari Katalog.',
                    ]}
                    action={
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
                    }
                  />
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
                        icon: <SolarBoxLinear size={16} />,
                      },
                      {
                        id: 'CEK',
                        label: 'Cek Sisa Stok',
                        icon: <SolarBoxMinimalisticLinear size={16} />,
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
                      <SolarFilterIcon size={16} active={stokFilterCount > 0} />
                      <span>Filter</span>
                      {stokFilterCount > 0 && (
                        <span key={stokFilterCount} className="utility-filter-badge tabular-nums">{stokFilterCount}</span>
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
                          <SolarHistoryLinear size={13} />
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
                    <SakalaCompanionSpot
                      variant="empty"
                      mood="curious"
                      size={74}
                      tips={[
                        onlyHiddenByEmptyStock
                          ? 'Semua barang lagi 0 pcs. Aktifkan Stok Habis ya.'
                          : 'Barang nggak ketemu, coba kata lain ya.',
                        'Tips cepat: geser kartu ke kanan buat tandai Pas.',
                      ]}
                      action={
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
                      }
                    />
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
                              <ChevronDown size={16} className={`accordion-chevron ${!isCollapsed ? 'is-open' : ''}`} aria-hidden="true" />
                            </span>
                          </button>

                          <div
                            className={`accordion-glide ${!isCollapsed ? 'is-open' : ''}`}
                            aria-hidden={isCollapsed}
                            inert={isCollapsed || undefined}
                          >
                            <div className="accordion-glide-inner">
                              <div className="stock-check-grid">
                                {catItems.map(renderStockCheckCard)}
                              </div>
                            </div>
                          </div>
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
        {/* SCREEN 4: SETORAN MITRA (LUXURY HANDOVER LEDGER V2)      */}
        {/* ======================================================== */}
        {currentScreen === 'setoran' && (
          <Suspense fallback={<BentoCardSkeleton minHeight={220} lines={4} />}>
            <SetoranScreen
              docPayload={docPayload}
              catalogList={catalogList}
              storeSummary={storeSummary}
              depositCycles={depositCycles}
              depositReadiness={depositReadiness}
              expectedAmount={expectedAmount}
              receivedAmountInput={receivedAmountInput}
              setReceivedAmountInput={setReceivedAmountInput}
              depositDate={depositDate}
              depositDateIso={depositDateIso}
              selectedDateTab={selectedDateTab}
              setCustomDateInput={setCustomDateInput}
              setShowDateModal={setShowDateModal}
              showDepositNoteInput={showDepositNoteInput}
              setShowDepositNoteInput={setShowDepositNoteInput}
              depositNote={depositNote}
              setShowWithdrawModal={setShowWithdrawModal}
              privacyHidden={privacyHidden}
              serverDataLoaded={serverDataLoaded}
              syncStatus={syncStatus}
              setStokTab={setStokTab}
              setBiayaTab={setBiayaTab}
              setRiwayatFilter={setRiwayatFilter}
              navigateToScreen={navigateToScreen}
              setDetailModal={setDetailModal}
              openDirectCorrection={openDirectCorrection}
              saveExpenseRecord={saveExpenseRecord}
              saveOtherIncomeRecord={saveOtherIncomeRecord}
              requestVoidOperationalEntry={requestVoidOperationalEntry}
              handleSaveDeposit={handleSaveDeposit}
              setActiveReceiptData={setActiveReceiptData}
              setShowReceiptSheet={setShowReceiptSheet}
              onOpenReviewChecklist={() => setShowReviewChecklistSheet(true)}
              onOpenTutupKoreksi={() => {
                setLaporanTab('SETORAN_MITRA');
                setShowTutupKoreksiInLaporan(true);
                navigateToScreen('laporan');
              }}
              showToast={showToast}
            />
          </Suspense>
        )}

        {/* ======================================================== */}
        {/* SECONDARY SCREEN: BIAYA & PEMASUKAN                      */}
        {/* ======================================================== */}
        {currentScreen === 'biaya' && (
          <Suspense fallback={<BentoCardSkeleton minHeight={180} lines={4} />}>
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
              expenseCategory={expenseCategory}
              setExpenseCategory={setExpenseCategory}
              expenseDiscountDay={expenseDiscountDay}
              setExpenseDiscountDay={setExpenseDiscountDay}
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
        {/* SECONDARY SCREEN: LAPORAN (RINGKASAN & SETORAN MITRA)    */}
        {/* ======================================================== */}
        {currentScreen === 'laporan' && (
          <Suspense fallback={<BentoCardSkeleton minHeight={220} lines={4} />}>
            <LaporanScreen
              laporanTab={laporanTab}
              setLaporanTab={setLaporanTab}
              showTutupKoreksi={showTutupKoreksiInLaporan}
              setShowTutupKoreksi={setShowTutupKoreksiInLaporan}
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
              historyInLaporanRange={historyInLaporanRange}
              privacyHidden={privacyHidden}
              serverDataLoaded={serverDataLoaded}
              hasRecordedStock={hasRecordedStock}
              forensicReport={forensicReport}
              handleShareReport={handleShareReport}
              onOpenExport={() => setExportSheetMode('laporan')}
              onNavigateToRiwayat={() => navigateToScreen('riwayat')}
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
              setoranProps={{
                docPayload,
                catalogList,
                storeSummary,
                depositCycles,
                depositReadiness,
                expectedAmount,
                receivedAmountInput,
                setReceivedAmountInput,
                depositDate,
                depositDateIso,
                selectedDateTab,
                setCustomDateInput,
                setShowDateModal,
                showDepositNoteInput,
                setShowDepositNoteInput,
                depositNote,
                setShowWithdrawModal,
                privacyHidden,
                serverDataLoaded,
                syncStatus,
                setStokTab,
                setBiayaTab,
                setRiwayatFilter,
                navigateToScreen,
                setDetailModal,
                openDirectCorrection,
                saveExpenseRecord,
                saveOtherIncomeRecord,
                requestVoidOperationalEntry,
                handleSaveDeposit,
                setActiveReceiptData,
                setShowReceiptSheet,
                onOpenReviewChecklist: () => setShowReviewChecklistSheet(true),
                showToast,
              }}
            />
          </Suspense>
        )}

        {/* ======================================================== */}
        {/* SECONDARY SCREEN: RIWAYAT CATATAN LENGKAP                */}
        {/* ======================================================== */}
        {currentScreen === 'riwayat' && (
          <Suspense fallback={<BentoListSkeleton rows={4} />}>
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
                    {catalogList.length} produk terdaftar
                    {!syncStatus.isOnline ? ' · Offline' : ''}
                    {sampleStats.count > 0 ? ` · ${sampleStats.count} contoh aktif` : ''}
                  </span>
                </div>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                <span className={`settings-status-dot ${syncStatus.isOnline ? 'ok' : 'idle'}`} />
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--muted)' }}>
                  {syncStatus.isOnline ? 'Operasional' : 'Luring'}
                </span>
              </div>
            </div>

            <div className="kelola-inset-group bento-card">
              <button
                type="button"
                className="menu-inset-row kelola-bento-nav-row"
                onClick={() => {
                  setStokTab('KATALOG');
                  navigateToScreen('stok');
                }}
              >
                <div className="kelola-icon-plate tone-3"><SolarBoxBoldDuotone size={24} /></div>
                <div className="menu-inset-text">
                  <span className="menu-inset-title">Menu, Kemasan &amp; HPP</span>
                  <span className="menu-inset-meta">{catalogList.length} produk · harga jual &amp; modal kemasan</span>
                </div>
                <ChevronRight size={18} className="menu-inset-chevron" />
              </button>

              <button
                type="button"
                className="menu-inset-row kelola-bento-nav-row"
                onClick={() => navigateToScreen('setoran')}
              >
                <div className="kelola-icon-plate tone-1"><SolarWalletMoneyBoldDuotone size={24} /></div>
                <div className="menu-inset-text">
                  <span className="menu-inset-title">Setoran &amp; Tutup Kas</span>
                  <span className="menu-inset-meta">Rekonsiliasi laci &amp; serah terima kasir</span>
                </div>
                <ChevronRight size={18} className="menu-inset-chevron" />
              </button>

              <button
                type="button"
                className="menu-inset-row kelola-bento-nav-row"
                onClick={() => navigateToScreen('biaya')}
              >
                <div className="kelola-icon-plate tone-2"><SolarBillListBoldDuotone size={24} /></div>
                <div className="menu-inset-text">
                  <span className="menu-inset-title">Biaya Rutin &amp; Pemasukan</span>
                  <span className="menu-inset-meta">Listrik, gas, perlengkapan &amp; jasa seduh</span>
                </div>
                <ChevronRight size={18} className="menu-inset-chevron" />
              </button>

              <button
                type="button"
                className="menu-inset-row kelola-bento-nav-row"
                onClick={() => {
                  if (catalogList.length === 0) {
                    showToast('Tambahkan barang dulu lewat katalog produk.');
                    return;
                  }
                  setCatatSheetMode('RUSAK');
                  setShowCatatSheet(true);
                }}
              >
                <div className="kelola-icon-plate tone-2"><SolarDangerTriangleBoldDuotone size={24} /></div>
                <div className="menu-inset-text">
                  <span className="menu-inset-title">Catat Barang Rusak</span>
                  <span className="menu-inset-meta">Kedaluwarsa, pecah &amp; susut modal</span>
                </div>
                <ChevronRight size={18} className="menu-inset-chevron" />
              </button>

              <button
                type="button"
                className="menu-inset-row kelola-bento-nav-row"
                onClick={() => navigateToScreen('riwayat')}
              >
                <div className="kelola-icon-plate tone-4"><SolarHistoryBoldDuotone size={24} /></div>
                <div className="menu-inset-text">
                  <span className="menu-inset-title">Koreksi &amp; Audit Ledger</span>
                  <span className="menu-inset-meta">Arsip belanja, stok, setoran &amp; koreksi</span>
                </div>
                <ChevronRight size={18} className="menu-inset-chevron" />
              </button>

              <button
                type="button"
                className="menu-inset-row kelola-bento-nav-row"
                onClick={() => navigateToScreen('pengaturan')}
              >
                <div className="kelola-icon-plate tone-neutral"><SolarSettingsBoldDuotone size={24} /></div>
                <div className="menu-inset-text">
                  <span className="menu-inset-title">Pengaturan</span>
                  <span className="menu-inset-meta">Tema, keamanan &amp; preferensi</span>
                </div>
                <ChevronRight size={18} className="menu-inset-chevron" />
              </button>
            </div>

            {!syncStatus.isOnline && (
              <div style={{ marginTop: '12px' }}>
                <SakalaCompanionSpot
                  variant="strip"
                  mood="calm"
                  tone="warning"
                  size={48}
                  kicker="SAKA · Offline"
                  tips={['Sinyal lagi putus nih, coba lagi pelan-pelan ya.']}
                  action={
                    <button
                      type="button"
                      className="sakala-companion-strip-btn"
                      onClick={handleManualRefresh}
                      disabled={syncStatus.isSyncing}
                    >
                      {syncStatus.isSyncing ? 'Mencoba...' : 'Coba Lagi'}
                    </button>
                  }
                />
              </div>
            )}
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
                  <SakalaCompanionSpot
                    variant="empty"
                    mood="calm"
                    size={72}
                    tips={[
                      `${inactiveCatalogList.length} barang lagi disimpan di arsip nonaktif.`,
                      'Bisa diaktifkan lagi kapan aja atau tambah baru.',
                    ]}
                    action={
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
                    }
                  />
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
                  <Suspense fallback={<BentoCardSkeleton minHeight={120} lines={3} />}>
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
                  <div className="menu-inset-icon emerald"><SolarDatabaseBoldDuotone size={22} /></div>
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
                  <div className="menu-inset-icon dark"><SolarShieldCheckBoldDuotone size={22} /></div>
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
                      <SolarBoxBoldDuotone size={22} />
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
                    <SolarDatabaseBoldDuotone size={16} />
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
                    <InteractiveDeleteIcon size={15} />
                    <span>Hapus semua contoh</span>
                  </button>
                </div>
              </div>
            </div>

            {!syncStatus.isOnline && (
              <SakalaCompanionSpot
                variant="strip"
                mood="calm"
                tone="warning"
                size={48}
                kicker="SAKA · Offline"
                tips={[
                  'Sinyal lagi putus nih, coba lagi pelan-pelan ya.',
                  'Tenang, catatan yang udah masuk aman.',
                ]}
                action={
                  <button
                    type="button"
                    className="sakala-companion-strip-btn"
                    onClick={handleManualRefresh}
                    disabled={syncStatus.isSyncing}
                  >
                    {syncStatus.isSyncing ? 'Mencoba...' : 'Coba Lagi'}
                  </button>
                }
              />
            )}

            <div className="pro-hint-bar" style={{ justifyContent: 'center', padding: '2px 8px 4px' }}>
              <SolarShieldCheckLinear size={16} strokeWidth={1.9} style={{ color: 'var(--cta-accent)', flexShrink: 0 }} />
              <span>Sesi pemilik terlindungi · Data toko tersimpan terpusat</span>
            </div>
            <p className="sakala-prose-note" style={{ textAlign: 'center', fontSize: '12px', marginTop: '2px' }}>
              Ikon fokus: Solar Icons oleh 480 Design (CC BY 4.0) · stroke disesuaikan
            </p>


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
              editOriginalStockUnits={editOriginalStockUnits}
              editStockDirty={editStockDirty}
              setEditStockDirty={setEditStockDirty}
              handleSaveProduct={handleSaveProduct}
              newProdReuseMode={newProdReuseMode}
              setNewProdReuseMode={setNewProdReuseMode}
              newProdReuseTargetId={newProdReuseTargetId}
              setNewProdReuseTargetId={setNewProdReuseTargetId}
              onApplyProductSuggestion={applyProductPresetFromExisting}
              onQuickBelanjaExistingProduct={handleQuickBelanjaExistingProduct}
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
              onInspectHistoryItem={(itemName) => {
                setShowItemsBreakdownModal(null);
                setDetailModal(null);
                setRiwayatFilter('semua');
                setRiwayatViewMode('kartu');
                setRiwayatSearch(itemName);
                navigateToScreen('riwayat');
              }}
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
              directCorrectionSecondaryValue={directCorrectionSecondaryValue}
              setDirectCorrectionSecondaryValue={setDirectCorrectionSecondaryValue}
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
              onOpenFixZeroStockWithDamage={openZeroCheckDamageFix}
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
        const asOfCutoffMs = selectedAsOfIso ? Date.parse(selectedAsOfIso) : Infinity;
        const detailStockInfo = detailProd ? activeStoreSummary.stockByProduct.get(detailProd.id) : undefined;
        const avail = detailStockInfo?.availableUnits ?? 0;
        const avgCost = detailStockInfo?.latestUnitCost ?? null;
        const breakdown = detailProd ? formatPhysicalBreakdown(avail, detailProd.packSize, detailProd.unit) : null;
        const unitProfit = detailProd && avgCost !== null ? detailProd.sellingPricePerUnit - avgCost : null;
        const retailTotal = detailProd ? avail * detailProd.sellingPricePerUnit : 0;
        const impact = detailProd ? getProductRemovalImpact(docPayload, detailProd.id) : null;
        const isProdActive = detailProd ? detailProd.active !== false : true;
        const draftCount = detailProd ? stockCounts[detailProd.id] : null;
        const hasDraftCount = draftCount !== null && draftCount !== undefined;

        const productHistoryEntries = detailProd
          ? [
              ...(docPayload.purchaseRecords || [])
                .filter((r) => r.productId === detailProd.id)
                .map((r) => {
                  const timeMs = Date.parse(r.occurredAt);
                  const totalUnits = Math.max(0, r.packs) * Math.max(1, r.unitsPerPack);
                  const kindLabel = r.totalCost === 0 ? 'Bonus' : 'Belanja';
                  return {
                    id: `p-${r.id}`,
                    timeMs,
                    kindLabel,
                    tone: 'in' as const,
                    summary: `+${totalUnits} pcs · ${r.totalCost === null ? 'Modal ?' : `Rp ${new Intl.NumberFormat('id-ID').format(r.totalCost)}`}`,
                  };
                }),
              ...(docPayload.stockMovements || [])
                .filter((m) => m.productId === detailProd.id && m.type !== 'IN_PURCHASE')
                .map((m) => {
                  const timeMs = Date.parse(m.occurredAt);
                  const kindLabel =
                    m.type === 'CHECK_ADJUSTMENT'
                      ? 'Cek Stok'
                      : m.type === 'LOSS_DAMAGE'
                      ? 'Rusak'
                      : m.type === 'LOSS_UNKNOWN'
                      ? 'Susut'
                      : m.type === 'OUT_SALE'
                      ? 'Terjual'
                      : 'Mutasi';
                  const tone =
                    m.type === 'LOSS_DAMAGE' || m.type === 'LOSS_UNKNOWN' || m.type === 'OUT_SALE'
                      ? ('out' as const)
                      : ('check' as const);
                  const summary =
                    m.type === 'CHECK_ADJUSTMENT'
                      ? `Sisa tercatat ${m.quantity} pcs`
                      : m.type === 'LOSS_DAMAGE'
                      ? `−${m.quantity} pcs rusak`
                      : m.type === 'LOSS_UNKNOWN'
                      ? `−${m.quantity} pcs susut`
                      : `−${m.quantity} pcs terjual`;
                  return {
                    id: `m-${m.id}`,
                    timeMs,
                    kindLabel,
                    tone,
                    summary,
                  };
                }),
            ]
              .filter((entry) => Number.isFinite(entry.timeMs) && entry.timeMs <= asOfCutoffMs)
              .sort((a, b) => b.timeMs - a.timeMs)
          : [];

        const recentProductHistory = productHistoryEntries.slice(0, 3);
        const asOfBadgeText = selectedAsOfIso
          ? `Posisi ${new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(selectedAsOfIso))}`
          : 'Stok Live';
        const idrFmt = new Intl.NumberFormat('id-ID');
        const profitLabel =
          unitProfit === null
            ? 'Menunggu modal'
            : unitProfit === 0
            ? 'Impas (Rp 0/pcs)'
            : unitProfit > 0
            ? `Untung +Rp ${idrFmt.format(unitProfit)}/pcs`
            : `Rugi −Rp ${idrFmt.format(Math.abs(unitProfit))}/pcs`;

        return (
          <ResponsiveSheet
            open={Boolean(detailProd)}
            onOpenChange={(open) => {
              if (!open) setSelectedCatalogProductDetail(null);
            }}
            title={detailProd?.name || 'Detail Produk'}
            description={detailProd ? `${detailProd.category || 'Toko'} · ${formatCatalogUnitDisplay(detailProd.unit, detailProd.packSize)}` : undefined}
            snapPoints={[0.78, 0.94]}
          >
            {detailProd && (
              <div className="katalog-detail-stack">
                <div className="katalog-detail-meta-strip">
                  <div className="product-medallion katalog-detail-icon">
                    <ProductSemanticIcon name={detailProd.name} category={detailProd.category} size={18} />
                  </div>
                  <div className="katalog-detail-chips">
                    <span className={`katalog-detail-chip ${isProdActive ? 'is-active' : 'is-archived'}`}>
                      {isProdActive ? 'Aktif' : 'Nonaktif'}
                    </span>
                    <span className={`katalog-detail-chip ${selectedAsOfIso ? 'is-history' : 'is-live'}`}>
                      {asOfBadgeText}
                    </span>
                    {hasDraftCount && (
                      <span className="katalog-detail-chip">
                        Draft: {draftCount} pcs
                      </span>
                    )}
                    {avail <= 0 && (
                      <span className="katalog-detail-chip is-empty">Habis</span>
                    )}
                  </div>
                </div>

                <div className="katalog-detail-grid">
                  <div className="katalog-detail-cell">
                    <span className="katalog-detail-label">Stok Nyata</span>
                    <strong className={`katalog-detail-val tabular-nums ${avail <= 0 ? 'is-danger' : ''}`}>
                      {avail} pcs
                    </strong>
                    {breakdown && (
                      <span className="katalog-detail-sub">{breakdown}</span>
                    )}
                  </div>
                  <div className="katalog-detail-cell">
                    <span className="katalog-detail-label">Harga Jual</span>
                    <strong className="katalog-detail-val tabular-nums">
                      Rp {idrFmt.format(detailProd.sellingPricePerUnit)}/pcs
                    </strong>
                  </div>
                  <div className="katalog-detail-cell">
                    <span className="katalog-detail-label">Potensi Jual</span>
                    <strong className={`katalog-detail-val tabular-nums ${retailTotal > 0 ? 'is-positive' : ''}`}>
                      Rp {idrFmt.format(retailTotal)}
                    </strong>
                    <span className={`katalog-detail-sub tabular-nums ${unitProfit !== null && unitProfit < 0 ? 'is-danger' : ''}`}>
                      {profitLabel}
                    </span>
                  </div>
                  <div className="katalog-detail-cell is-optional">
                    <span className="katalog-detail-label">
                      <span>Modal/pcs</span>
                      <span className="katalog-detail-opt-tag">opsional</span>
                    </span>
                    <strong className={`katalog-detail-val tabular-nums ${avgCost === null ? 'is-muted' : ''}`}>
                      {avgCost !== null ? `Rp ${idrFmt.format(avgCost)}` : 'Belum diisi'}
                    </strong>
                    {detailStockInfo && detailStockInfo.unitsSold > 0 && (
                      <span className="katalog-detail-sub tabular-nums">
                        {detailStockInfo.unitsSold} pcs terjual
                      </span>
                    )}
                  </div>
                </div>

                <div className="katalog-detail-history">
                  <div className="katalog-detail-history-head">
                    <span className="katalog-detail-history-title">
                      Riwayat Produk ({productHistoryEntries.length})
                    </span>
                    {productHistoryEntries.length > 0 && (
                      <button
                        type="button"
                        className="katalog-detail-history-link"
                        onClick={() => {
                          const targetName = detailProd.name;
                          setSelectedCatalogProductDetail(null);
                          setRiwayatFilter('semua');
                          setRiwayatViewMode('kartu');
                          setRiwayatSearch(targetName);
                          navigateToScreen('riwayat');
                        }}
                      >
                        {productHistoryEntries.length > 3
                          ? `Lihat semua (${productHistoryEntries.length}) →`
                          : 'Lihat di Riwayat →'}
                      </button>
                    )}
                  </div>
                  {recentProductHistory.length === 0 ? (
                    <SakalaCompanionSpot
                      variant="strip"
                      mood="curious"
                      size={40}
                      kicker="SAKA"
                      tips={[
                        selectedAsOfIso
                          ? 'Belum ada catatan barang ini sampai jam tersebut.'
                          : 'Barang ini belum ada riwayat belanja atau cek stok.',
                        'Ketuk + Belanja di bawah buat mulai nyatat.',
                      ]}
                    />
                  ) : (
                    <div className="katalog-detail-history-list">
                      {recentProductHistory.map((item) => (
                        <div key={item.id} className="katalog-detail-history-row">
                          <div className="katalog-detail-history-top">
                            <span className={`katalog-detail-history-kind is-${item.tone}`}>
                              {item.kindLabel}
                            </span>
                            <span className="katalog-detail-history-summary tabular-nums">
                              {item.summary}
                            </span>
                          </div>
                          <span className="katalog-detail-history-date tabular-nums">
                            {new Intl.DateTimeFormat('id-ID', {
                              day: 'numeric',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            }).format(new Date(item.timeMs))}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="katalog-detail-actions">
                  <button
                    type="button"
                    className="btn btn-primary katalog-detail-action-btn"
                    onClick={() => {
                      const target = detailProd;
                      setSelectedCatalogProductDetail(null);
                      openQuickRestokModal(target);
                    }}
                  >
                    + Belanja
                  </button>
                  <button
                    type="button"
                    className="btn btn-paper katalog-detail-action-btn"
                    onClick={() => {
                      const target = detailProd;
                      setSelectedCatalogProductDetail(null);
                      openCheckStockForProduct(target);
                    }}
                  >
                    Cek Stok
                  </button>
                  <button
                    type="button"
                    className="btn btn-paper katalog-detail-action-btn"
                    onClick={() => {
                      const target = detailProd;
                      setSelectedCatalogProductDetail(null);
                      openEditProductModal(target);
                    }}
                  >
                    Ubah
                  </button>
                  {avail > 0 ? (
                    <button
                      type="button"
                      className="btn btn-paper katalog-detail-action-btn"
                      onClick={() => {
                        setSelectedCatalogProductDetail(null);
                        setCatatSheetMode('RUSAK');
                        setShowCatatSheet(true);
                      }}
                    >
                      Rusak
                    </button>
                  ) : reversibleZeroCheckProductIds.has(detailProd.id) ? (
                    <button
                      type="button"
                      className="btn btn-paper katalog-detail-action-btn"
                      disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                      onClick={() => {
                        const targetId = detailProd.id;
                        setSelectedCatalogProductDetail(null);
                        openZeroCheckDamageFix(targetId);
                      }}
                    >
                      Koreksi Rusak
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-paper katalog-detail-action-btn"
                      disabled
                    >
                      Rusak
                    </button>
                  )}
                </div>

                <div className="katalog-detail-footer-action">
                  <button
                    type="button"
                    className={`katalog-detail-status-btn ${isProdActive ? 'is-danger' : ''}`}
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
                  >
                    {!isProdActive
                      ? 'Aktifkan produk'
                      : impact?.hasClosedPeriodHistory
                      ? 'Nonaktifkan produk'
                      : 'Hapus produk'}
                  </button>
                </div>
              </div>
            )}
          </ResponsiveSheet>
        );
      })()}

      {/* Sheet: Koreksi Cek Habis -> Sebagian Barang Rusak / Dimakan Hama */}
      {(() => {
        const fix = zeroCheckDamageFix;
        const maxQty = fix ? fix.info.availableBeforeCheck : 1;
        const safeQty = fix ? Math.max(1, Math.min(maxQty, fix.qty)) : 1;
        const prevSold = fix ? fix.info.recordedSoldUnits : 0;
        const nextSold = fix ? Math.max(0, maxQty - safeQty) : 0;
        const pricePerUnit = fix ? fix.info.sellingPricePerUnit : 0;
        const reduceAmount = Math.max(0, (prevSold - nextSold) * pricePerUnit);
        const fmt = new Intl.NumberFormat('id-ID');
        const reasonOptions = ['Hama / Jamur', 'Kemasan Pecah', 'Kedaluwarsa', 'Cacat Fisik'] as const;

        return (
          <ResponsiveSheet
            open={Boolean(fix)}
            onOpenChange={(open) => {
              if (!open) setZeroCheckDamageFix(null);
            }}
            title="Koreksi Habis → Ada Rusak"
            description={
              fix
                ? `${fix.product.name} · sebelum cek Habis ada ${maxQty} pcs`
                : undefined
            }
            snapPoints={[0.72, 0.9]}
            footer={
              fix ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                  onClick={() => {
                    void commitZeroCheckDamageFix();
                  }}
                  style={{ width: '100%', minHeight: '48px', fontSize: '13.5px', fontWeight: 800 }}
                >
                  Simpan Koreksi ({safeQty} pcs Rusak)
                </button>
              ) : undefined
            }
          >
            {fix && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <SakalaCompanionSpot
                  variant="whisper"
                  mood="sad"
                  emote="tear"
                  size={34}
                  tone="warning"
                  tips={[
                    'Tenang, cek Habis tadi dibatalin otomatis, lalu rusak & terjualnya dicatat ulang yang bener.',
                    'Stok akhir tetap 0 pcs, tapi target setoran langsung turun sesuai barang rusak.',
                  ]}
                />

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    padding: '12px 14px',
                    borderRadius: '16px',
                    background: 'var(--surface-subtle)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ink)' }}>
                    Jumlah rusak / hama
                  </span>
                  <div className="catat-stepper-inline" data-vaul-no-drag="true">
                    <button
                      type="button"
                      className="catat-qty-circle-btn"
                      aria-label="Kurangi jumlah rusak koreksi"
                      disabled={safeQty <= 1}
                      onClick={() =>
                        setZeroCheckDamageFix((prev) =>
                          prev ? { ...prev, qty: Math.max(1, prev.qty - 1) } : null
                        )
                      }
                    >
                      −
                    </button>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      aria-label="Jumlah rusak koreksi (pcs)"
                      className="catat-stepper-input tabular-nums"
                      value={safeQty}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/\D/g, '');
                        const parsed = clean === '' ? 1 : Math.min(maxQty, Math.max(1, Number(clean)));
                        setZeroCheckDamageFix((prev) => (prev ? { ...prev, qty: parsed } : null));
                      }}
                    />
                    <button
                      type="button"
                      className="catat-qty-circle-btn"
                      aria-label="Tambah jumlah rusak koreksi"
                      disabled={safeQty >= maxQty}
                      onClick={() =>
                        setZeroCheckDamageFix((prev) =>
                          prev ? { ...prev, qty: Math.min(maxQty, prev.qty + 1) } : null
                        )
                      }
                    >
                      +
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--muted)' }}>
                    Alasan kerusakan
                  </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {reasonOptions.map((opt) => {
                      const active = fix.reason === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          className={`catat-pill-chip ${active ? 'active' : ''}`}
                          aria-pressed={active}
                          style={{ minHeight: '44px', padding: '0 14px' }}
                          onClick={() =>
                            setZeroCheckDamageFix((prev) => (prev ? { ...prev, reason: opt } : null))
                          }
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div
                  role="status"
                  style={{
                    padding: '12px 14px',
                    borderRadius: '16px',
                    background: 'var(--amber-pale)',
                    border: '1px solid rgba(180, 83, 9, 0.24)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                    fontSize: '12.5px',
                    color: 'var(--ink)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                    <span>Terjual tercatat</span>
                    <strong className="tabular-nums">
                      {prevSold} pcs → {nextSold} pcs
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                    <span>Barang rusak</span>
                    <strong className="tabular-nums">{safeQty} pcs ({fix.reason})</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                    <span>Target setoran turun</span>
                    <strong className="tabular-nums">
                      {pricePerUnit > 0 ? `−Rp ${fmt.format(reduceAmount)}` : 'Menunggu harga jual'}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                    <span>Sisa stok akhir</span>
                    <strong className="tabular-nums">0 pcs</strong>
                  </div>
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
              <span key={purchaseCart.length} className="sakala-badge-pop" style={{ fontSize: '12.5px', fontWeight: 800 }}>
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
                  onPointerDown={() => {
                    void importWithRetry(() => import('@/components/ui/CatatBottomSheet'));
                    void preloadResponsiveSheet();
                    setMountedLazySheets((prev) => (prev.catat ? prev : { ...prev, catat: true }));
                  }}
                  onFocus={() => {
                    void importWithRetry(() => import('@/components/ui/CatatBottomSheet'));
                    void preloadResponsiveSheet();
                    setMountedLazySheets((prev) => (prev.catat ? prev : { ...prev, catat: true }));
                  }}
                  onClick={() => {
                    setCatatInitialProductId(null);
                    setCatatSheetMode('BELANJA');
                    setShowCatatSheet(true);
                  }}
                  aria-label="Catat"
                >
                  <SolarCenterPlusIcon isOpen={showCatatSheet} size={22} />
                  <span className="dock-center-label">Catat</span>
                </button>
              }
              onToggleSelectAll={onToggleSelectAll}
              onBulkCheck={onBulkCheck}
              onBulkUndo={onBulkUndo}
              onBulkDelete={onBulkDelete}
              onCancelMultiSelect={onCancelMultiSelect}
            />

            <CommandPaletteSheet
              open={showCommandPalette}
              onOpenChange={setShowCommandPalette}
              catalogList={catalogList}
              docPayload={docPayload}
              storeSummary={storeSummary}
              allHistoryItems={allHistoryItems}
              depositCycles={depositCycles}
              prefs={commandPalettePrefs}
              onChangePrefs={handleCommandPalettePrefsChange}
              onExecuteTarget={handleExecuteCommandPaletteTarget}
              onCreateProductFromQuery={(q) => openAddProductModal(q)}
            />

            <Suspense fallback={null}>
              {mountedLazySheets.catat && (
                <CatatBottomSheet
                  open={showCatatSheet}
                  onOpenChange={(nextOpen) => {
                    setShowCatatSheet(nextOpen);
                    if (!nextOpen) {
                      setCatatInitialProductId(null);
                      setCatatInitialExpenseCategory(null);
                    }
                  }}
                  initialMode={catatSheetMode}
                  initialExpenseCategory={catatInitialExpenseCategory}
                  initialProductId={catatInitialProductId}
                  catalog={activeCatalogList}
                  closedPeriods={docPayload.closedPeriods}
                  stockByProduct={activeStoreSummary.stockByProduct}
                  productFrequency={productPurchaseFrequency}
                  canMutate={serverDataLoaded && syncStatus.isOnline}
                  isSyncing={syncStatus.isSyncing}
                  onSaveQuickPurchase={handleQuickCatatPurchase}
                  onSaveExpense={saveExpenseRecord}
                  onSaveOtherIncome={saveOtherIncomeRecord}
                  onSaveDamage={handleQuickCatatDamage}
                  onSaveOwnerWithdrawal={handleQuickCatatOwnerWithdrawal}
                  onOpenFullShoppingCart={(draft) => {
                    navigateToScreen('catat');
                    if (draft?.productId) {
                      const targetProd = activeCatalogList.find((p) => p.id === draft.productId);
                      if (targetProd) {
                        handleOpenProductCard(targetProd);
                        const packLabel = extractPackUnitLabel(targetProd.unit) || (targetProd.packSize > 1 ? 'Dus' : 'Pcs');
                        const isPcs = draft.unit === 'pcs' || packLabel.toLowerCase() === 'pcs';
                        setCardDraftQty(Math.max(1, draft.qty));
                        setCardDraftUnit(draft.unit);
                        setCardDraftPackType(isPcs ? 'Pcs' : packLabel);
                        setCardDraftUnitsPerPack(isPcs ? 1 : Math.max(1, targetProd.packSize));
                        if (draft.totalCost > 0) {
                          setCardDraftCostStr(formatRupiahInput(String(draft.totalCost)));
                        }
                        setCardDraftSourceMoney(draft.sourceMoney);
                      }
                    }
                  }}
                  onOpenAddProduct={openAddProductModal}
                  onOpenReceiptScanner={openReceiptScanner}
                  reversibleZeroCheckProductIds={reversibleZeroCheckProductIds}
                  onOpenFixZeroStockWithDamage={(pid) => openZeroCheckDamageFix(pid)}
                  onToast={showToast}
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
                      historyItems: historyInLaporanRange,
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
                      historyItems: historyInLaporanRange,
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
                    <SolarClipboardCheckLinear size={24} />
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
                    <SolarWalletMoneyLinear size={24} />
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
