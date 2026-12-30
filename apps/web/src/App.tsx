import { Suspense, useDeferredValue, useState, useMemo, useEffect, useRef, type PointerEvent as ReactPointerEvent, type TouchEvent as ReactTouchEvent } from 'react';
import { QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { MotionConfig, useReducedMotion } from 'motion/react';
import { SakalaToaster, showSakalaToast } from '@/components/ui/SakalaToast';
import { BentoCardSkeleton, BentoListSkeleton } from '@/components/ui/BentoSkeleton';
import './styles.css';
import './styles/toast-and-date.css';
import './styles/laporan-and-utilities.css';
import './styles/command-and-companion.css';
import './styles/compact-and-motion.css';
import './styles/polish-v4-v6.css';
import './styles/polish-v7-v8.css';
import './styles/hero-card-motion.css';
import './styles/polish-v9-v11.css';
import './styles/hardening-v12.css';
import { useNativeGestures } from '@/hooks/useNativeGestures';
import { useKeyboardViewport } from '@/hooks/useKeyboardViewport';
import {
  fetchAuthoritativeSnapshot,
  useLedgerTransaction,
} from '@/hooks/useLedgerTransaction';
import { usePurchaseCart } from '@/hooks/usePurchaseCart';
import { useProductMutations } from '@/hooks/useProductMutations';
import { useHistoryAndVoidActions } from '@/hooks/useHistoryAndVoidActions';
import { useStockCheckAndDeposit } from '@/hooks/useStockCheckAndDeposit';
import { useCashAndCorrectionActions } from '@/hooks/useCashAndCorrectionActions';
import { appQueryClient, TOKO_LEDGER_QUERY_KEY } from '@/lib/queryClient';
import { importWithRetry, lazyWithRetry } from '@/lib/lazyWithRetry';
import { ChevronRight, ArrowLeft, ArrowRight } from 'lucide-react';
import { checkOwnerSessionStatus, createOwnerSession, endOwnerSession, ApiError, type ApiEvent } from '@/api/client';
import { type TransactionDiagnostic } from '@/api/transactionDiagnostics';
import { type LedgerEvent } from '@/domain/eventMapper';
import { runForensicAudit, type ForensicAuditReport } from '@/domain/forensic-audit';
import { preloadResponsiveSheet, ResponsiveSheet } from '@/components/ResponsiveSheet';
import { OwnerOnboardingBento } from '@/components/OwnerOnboardingBento';
import { KineticAlertPulseIcon } from '@/components/ui/animated-icons';
import { SolarBillListBoldDuotone, SolarBoxBoldDuotone, SolarCenterPlusIcon, SolarDangerTriangleBoldDuotone, SolarHistoryBoldDuotone, SolarSettingsBoldDuotone, SolarWalletMoneyBoldDuotone } from './components/icons/SolarFocusIcons';
import type { BentoThemeId } from '@/components/ui/ThemeSelectorPanel';
import { FloatingDock, type PrimaryDockTab } from '@/components/ui/FloatingDock';
import { SakalaMonogramMark } from '@/components/ui/SakalaBrandLogo';
import { SakalaCompanionSpot } from '@/components/ui/SakalaCompanionSpot';
import type { CatatSheetMode } from '@/components/ui/CatatBottomSheet';
import { CommandPaletteSheet } from '@/components/ui/CommandPaletteSheet';
import type { CommandPaletteTarget } from '@/utils/commandPaletteIndex';
import {
  loadCommandPalettePrefs,
  saveCommandPalettePrefs,
  type CommandPalettePrefs,
} from '@/utils/commandPalettePrefs';
import type { DepositReceiptData } from '@/components/ui/DepositReceiptSheet';
import { InteractiveSaveIcon } from '@/components/icons/SolarIcons';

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
import { DesktopNavRail } from '@/components/shell/DesktopNavRail';
import { PengaturanScreen } from '@/screens/PengaturanScreen';
import { CatalogProductDetailSheet } from '@/components/sheets/CatalogProductDetailSheet';
import { ZeroCheckDamageFixSheet } from '@/components/sheets/ZeroCheckDamageFixSheet';
import { QuickPriceSheet } from '@/components/sheets/QuickPriceSheet';
import { NotificationsSheet } from '@/components/sheets/NotificationsSheet';
import { HomeGreetingHeader } from '@/components/shell/HomeGreetingHeader';
import { ScreenHeaderActions } from '@/components/shell/ScreenHeaderActions';
import { resolveMultiSelectDockState } from '@/components/shell/multiSelectDock';
import { BerandaView } from '@/screens/BerandaView';
import { StokCekView } from '@/screens/StokCekView';
import { BarangView } from '@/screens/BarangView';
import { UnifiedCatalogSection } from '@/screens/catalog/UnifiedCatalogSection';
import { INITIAL_CATALOG } from '@/data/initialCatalog';
import { PullToRefreshStage } from '@/components/ui/PullToRefreshStage';
import { scrollToTopSafe } from '@/utils/motion';
import { buildDepositCycles, getDepositReadinessStatus } from '@/domain/deposit-cycles';
import { computeStockIntelligenceSnapshot, type StockIntelligenceBucket } from '@/domain/stock-intelligence';
import { type ReversibleZeroStockCheckInfo } from '@/domain/ledger-void';
import {
  findClosedPeriodForDate,
  formatCorrectionHistorySummary,
  type CorrectionType,
} from '@/domain/correction-helpers';
import { type ProductCategory } from '@/storage/types';
import { toLocalDateKey, parseLocalDateKey } from '@/utils/localDate';
import { extractPackUnitLabel } from '@/utils/catalogUnits';
import {
  cleanupReceiptDraft,
  type ReceiptImageDraft,
} from '@/utils/receiptImageOptimizer';
import {
  type ReceiptOcrProvider,
  type ReceiptReviewDraft,
} from '@/utils/receiptParser';
import {
  runStoreFinancialEngine,
  calculatePeriodSummary,
  findActiveCutoffClosedPeriod,
  type StoreFinancialSummary,
  type DateRangePeriodSummary,
} from '@/engine/v1/engineBridge';
import {
  computeSha256,
  createDefaultPayload,
  type TokoSakalaPayload,
} from '@/storage';
import {
  formatRupiahInput,
  handleRoleButtonKeyDown,
  VALID_SCREENS,
  type ProductItem,
  type PurchaseCartItem,
  type RiwayatFilter,
  type Screen,
  type UnifiedHistoryItem,
} from '@/screens/appShared';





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

  const showToast = (msg: string) => {
    showSakalaToast(msg);
  };

  const { executeSaveTransaction } = useLedgerTransaction({
    serverDataLoaded,
    docPayloadRef,
    ledgerEventsRef,
    lastLoadedSeqRef,
    setDocPayload,
    setLedgerEvents,
    setLastLoadedSeq,
    setServerDataLoaded,
    setOwnerAuthenticated,
    setOwnerAuthError,
    setSyncStatus,
    setLastTransactionDiagnostic,
    showToast,
  });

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

  const depositCycles = useMemo(() => {
    return buildDepositCycles(docPayload, catalogList);
  }, [docPayload, catalogList]);

  const depositReadiness = useMemo(() => {
    return getDepositReadinessStatus(docPayload, catalogList, storeSummary);
  }, [docPayload, catalogList, storeSummary]);

  const {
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
  } = usePurchaseCart({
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
  });

  const {
    requestVoidStockCheckMovements,
    requestVoidOperationalEntry,
    requestVoidHistoryTargets,
  } = useHistoryAndVoidActions({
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
    onClearDetailModal: () => setDetailModal(null),
    executeSaveTransaction,
    showToast,
  });

  const {
    quickCheckProductWithUndo,
    requestArchiveProducts,
    requestReactivateProducts,
    requestRemoveProducts,
    handleUpdateSellingPrice,
    openCheckStockForProduct,
    openQuickRestokModal,
    handleSaveQuickRestok,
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
  } = useProductMutations({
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
  });

  const {
    handleSaveStockCheck,
    handleSaveSingleStockCheck,
    handleSaveDeposit,
  } = useStockCheckAndDeposit({
    docPayload,
    catalogList,
    storeSummary,
    stockCounts,
    setStockCounts,
    checkedTodayIds,
    setCheckedTodayIds,
    hasRecordedStock,
    setSaveResultModal,
    receivedAmountInput,
    setReceivedAmountInput,
    receivedAmount,
    selectedDateTab,
    depositDateIso,
    setDepositDateIso,
    depositDate,
    depositNote,
    setDepositNote,
    setShowDepositNoteInput,
    setActiveReceiptData,
    setShowReceiptSheet,
    executeSaveTransaction,
    navigateToScreen,
    showToast,
  });

  const {
    saveExpenseRecord,
    handleQuickCatatPurchase,
    handleQuickCatatDamage,
    reversibleZeroCheckProductIds,
    openZeroCheckDamageFix,
    commitZeroCheckDamageFix,
    handleQuickCatatOwnerWithdrawal,
    handleSaveExpense,
    saveOtherIncomeRecord,
    handleSaveOtherIncome,
    openDirectCorrection,
    handleSaveDirectCorrection,
    handleSaveWithdrawal,
  } = useCashAndCorrectionActions({
    docPayload,
    ledgerEvents,
    catalogList,
    storeSummary,
    activeStoreSummary,
    expenseName,
    setExpenseName,
    expenseAmount,
    setExpenseAmount,
    expenseAmountStr,
    setExpenseAmountStr,
    expenseSourceMoney,
    expenseCategory,
    expenseDiscountDay,
    setExpenseDiscountDay,
    otherIncomeName,
    setOtherIncomeName,
    otherIncomeNominalStr,
    setOtherIncomeNominalStr,
    otherIncomeQty,
    setOtherIncomeQty,
    otherIncomeNotes,
    setOtherIncomeNotes,
    zeroCheckDamageFix,
    setZeroCheckDamageFix,
    directCorrectionTarget,
    setDirectCorrectionTarget,
    directCorrectionValue,
    setDirectCorrectionValue,
    directCorrectionSecondaryValue,
    setDirectCorrectionSecondaryValue,
    directCorrectionReason,
    setDirectCorrectionReason,
    setDirectCorrectionError,
    onClearDetailModal: () => setDetailModal(null),
    withdrawAmountStr,
    setWithdrawAmountStr,
    withdrawNote,
    setWithdrawNote,
    setShowWithdrawModal,
    executeSaveTransaction,
    showToast,
  });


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

  const renderUnifiedCatalogSection = (source: 'stok' | 'barang') => (
    <UnifiedCatalogSection
      source={source}
      activeCat={source === 'stok' ? stokCategory : barangCategory}
      setActiveCat={source === 'stok' ? setStokCategory : setBarangCategory}
      activeSearch={source === 'stok' ? stokSearch : katalogSearch}
      deferredActiveSearch={source === 'stok' ? deferredStokSearch : deferredKatalogSearch}
      setActiveSearch={source === 'stok' ? setStokSearch : setKatalogSearch}
      activeCatalogList={activeCatalogList}
      inactiveCatalogList={inactiveCatalogList}
      activeStoreSummary={activeStoreSummary}
      hasClosedPeriod={(docPayload.closedPeriods?.length ?? 0) > 0}
      katalogStockFilter={katalogStockFilter}
      setKatalogStockFilter={setKatalogStockFilter}
      katalogSort={katalogSort}
      setKatalogSort={setKatalogSort}
      stockIntelBucket={stockIntelBucket}
      setStockIntelBucket={setStockIntelBucket}
      getFilteredByIntelBucket={getFilteredByIntelBucket}
      katalogPage={katalogPage}
      setKatalogPage={setKatalogPage}
      itemsPerPage={ITEMS_PER_PAGE}
      showKatalogFilterSheet={showKatalogFilterSheet}
      setShowKatalogFilterSheet={setShowKatalogFilterSheet}
      katalogMultiSelect={katalogMultiSelect}
      setKatalogMultiSelect={setKatalogMultiSelect}
      selectedKatalogIds={selectedKatalogIds}
      setSelectedKatalogIds={setSelectedKatalogIds}
      restockedProductIds={stockIntelligence.restockedProductIds}
      hasRecordedStock={hasRecordedStock}
      quickCheckProductWithUndo={quickCheckProductWithUndo}
      openEditProductModal={openEditProductModal}
      requestReactivateProducts={requestReactivateProducts}
      requestRemoveProducts={requestRemoveProducts}
      setSelectedCatalogProductDetail={setSelectedCatalogProductDetail}
      isCategoryCollapsed={isCategoryCollapsed}
      toggleCategoryAccordion={toggleCategoryAccordion}
      showToast={showToast}
    />
  );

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
      <DesktopNavRail
        currentScreen={currentScreen}
        onNavigate={(nextScreen) => navigateToScreen(nextScreen)}
        syncStatus={syncStatus}
        serverDataLoaded={serverDataLoaded}
      />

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
        {currentScreen === 'beranda' && (
          <HomeGreetingHeader
            ringkasanPeriod={ringkasanPeriod}
            ringkasanAnchorDate={ringkasanAnchorDate}
            syncStatus={syncStatus}
            storeSummary={storeSummary}
            isHeaderScrolled={isHeaderScrolled}
            showCommandPalette={showCommandPalette}
            prefersReduced={Boolean(prefersReduced)}
            bellRingKey={bellRingKey}
            onNavigate={(nextScreen) => navigateToScreen(nextScreen)}
            onOpenCommandPalette={() => setShowCommandPalette(true)}
            onOpenNotifications={() => {
              setBellRingKey((k) => k + 1);
              setShowNotificationsSheet(true);
            }}
          />
        )}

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

              <ScreenHeaderActions
                currentScreen={currentScreen}
                catalogList={catalogList}
                activeCatalogList={activeCatalogList}
                storeSummary={storeSummary}
                forensicReport={forensicReport}
                stockCounts={stockCounts}
                checkedTodayIds={checkedTodayIds}
                sampleStats={sampleStats}
                syncStatus={syncStatus}
                hasRecordedStock={hasRecordedStock}
                onNavigate={(nextScreen) => navigateToScreen(nextScreen)}
                onSetStokTab={setStokTab}
                onSetShowTutupKoreksiInLaporan={setShowTutupKoreksiInLaporan}
                onOpenAddProduct={openAddProductModal}
                onOpenDamageSheet={() => {
                  setCatatSheetMode('RUSAK');
                  setShowCatatSheet(true);
                }}
                onOpenBiayaSheet={() => {
                  setCatatInitialProductId(null);
                  setCatatSheetMode('BIAYA');
                  setShowCatatSheet(true);
                }}
                onOpenExportSheet={(mode) => setExportSheetMode(mode)}
                onManualRefresh={handleManualRefresh}
                showToast={showToast}
              />
            </header>
          );
        })()}

        {/* ======================================================== */}
        {/* SCREEN 1: BERANDA (LUXURY BENTO)                         */}
        {/* ======================================================== */}
        {currentScreen === 'beranda' && (
          <BerandaView
            catalogList={catalogList}
            docPayload={docPayload}
            storeSummary={storeSummary}
            laporanAsOfEngine={laporanAsOfEngine}
            ringkasanRange={ringkasanRange}
            ringkasanData={ringkasanData}
            ringkasanPeriod={ringkasanPeriod}
            setRingkasanPeriod={setRingkasanPeriod}
            ringkasanAnchorDate={ringkasanAnchorDate}
            allHistoryItems={allHistoryItems}
            serverDataLoaded={serverDataLoaded}
            syncStatus={syncStatus}
            privacyHidden={privacyHidden}
            setPrivacyHidden={setPrivacyHidden}
            prefersReduced={Boolean(prefersReduced)}
            homeActivityMultiSelect={homeActivityMultiSelect}
            setHomeActivityMultiSelect={setHomeActivityMultiSelect}
            selectedHomeHistoryIds={selectedHomeHistoryIds}
            setSelectedHomeHistoryIds={setSelectedHomeHistoryIds}
            hasRecordedStock={hasRecordedStock}
            setDetailModal={setDetailModal}
            onOpenDatePicker={() => setShowRingkasanDatePicker(true)}
            onOpenAddProduct={openAddProductModal}
            onLoadSampleData={handleLoadSampleData}
            onOpenReviewChecklist={() => setShowReviewChecklistSheet(true)}
            onOpenCatatSheet={(mode) => {
              setCatatInitialProductId(null);
              setCatatSheetMode(mode);
              setShowCatatSheet(true);
            }}
            onOpenCekStok={() => {
              setStokTab('CEK');
              navigateToScreen('stok');
            }}
            onNavigate={(nextScreen) => navigateToScreen(nextScreen)}
            onManualRefresh={handleManualRefresh}
            requestVoidHistoryTargets={requestVoidHistoryTargets}
          />
        )}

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
          <StokCekView
            activeCatalogList={activeCatalogList}
            inactiveCatalogList={inactiveCatalogList}
            docPayload={docPayload}
            activeStoreSummary={activeStoreSummary}
            stockIntelligence={stockIntelligence}
            stockIntelBucket={stockIntelBucket}
            setStockIntelBucket={setStockIntelBucket}
            getFilteredByIntelBucket={getFilteredByIntelBucket}
            selectedAsOfIso={selectedAsOfIso}
            setSelectedAsOfIso={setSelectedAsOfIso}
            stokTab={stokTab}
            setStokTab={setStokTab}
            stokSearch={stokSearch}
            deferredStokSearch={deferredStokSearch}
            setStokSearch={setStokSearch}
            stokCategory={stokCategory}
            setStokCategory={setStokCategory}
            stokStatusFilter={stokStatusFilter}
            setStokStatusFilter={setStokStatusFilter}
            stokSort={stokSort}
            setStokSort={setStokSort}
            showOutOfStockInCek={showOutOfStockInCek}
            setShowOutOfStockInCek={setShowOutOfStockInCek}
            showStokFilterSheet={showStokFilterSheet}
            setShowStokFilterSheet={setShowStokFilterSheet}
            stokMultiSelect={stokMultiSelect}
            setStokMultiSelect={setStokMultiSelect}
            selectedStokIds={selectedStokIds}
            setSelectedStokIds={setSelectedStokIds}
            stockCounts={stockCounts}
            setStockCounts={setStockCounts}
            checkedTodayIds={checkedTodayIds}
            stokPage={stokPage}
            setStokPage={setStokPage}
            setKatalogPage={setKatalogPage}
            itemsPerPage={ITEMS_PER_PAGE}
            privacyHidden={privacyHidden}
            fabDocked={fabDocked}
            setFabDocked={setFabDocked}
            fabGestures={fabGestures}
            guardedTabSwipeProps={guardedTabSwipeProps}
            serverDataLoaded={serverDataLoaded}
            syncStatus={syncStatus}
            hasRecordedStock={hasRecordedStock}
            isCategoryCollapsed={isCategoryCollapsed}
            toggleCategoryAccordion={toggleCategoryAccordion}
            quickCheckProductWithUndo={quickCheckProductWithUndo}
            openEditProductModal={openEditProductModal}
            openAddProductModal={openAddProductModal}
            openQuickRestokModal={openQuickRestokModal}
            openQuickPriceSheet={openQuickPriceSheet}
            requestRemoveProducts={requestRemoveProducts}
            setSelectedCatalogProductDetail={setSelectedCatalogProductDetail}
            onShowInactiveCatalog={() => {
              setKatalogStockFilter('NONAKTIF');
              navigateToScreen('barang');
            }}
            onOpenSavedChecksSheet={() => setShowSavedChecksSheet(true)}
            onLoadSampleData={handleLoadSampleData}
            handleSaveStockCheck={handleSaveStockCheck}
            handleSaveSingleStockCheck={handleSaveSingleStockCheck}
            showToast={showToast}
            renderCatalogSection={() => renderUnifiedCatalogSection('stok')}
          />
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
          <BarangView
            activeCatalogList={activeCatalogList}
            inactiveCatalogList={inactiveCatalogList}
            katalogStockFilter={katalogStockFilter}
            selectedAsOfIso={selectedAsOfIso}
            stockIntelligence={stockIntelligence}
            stockIntelBucket={stockIntelBucket}
            serverDataLoaded={serverDataLoaded}
            syncStatus={syncStatus}
            onChangeAsOfIso={setSelectedAsOfIso}
            onSelectBucket={(bucket) => {
              setStockIntelBucket(bucket);
              setKatalogPage(1);
            }}
            onShowArchive={() => setKatalogStockFilter('NONAKTIF')}
            onOpenAddProduct={openAddProductModal}
            onLoadSampleData={handleLoadSampleData}
            renderCatalogSection={() => renderUnifiedCatalogSection('barang')}
          />
        )}

        {currentScreen === 'pengaturan' && (
          <PengaturanScreen
            theme={theme}
            onSelectTheme={setTheme}
            syncStatus={syncStatus}
            serverDataLoaded={serverDataLoaded}
            lastTransactionDiagnostic={lastTransactionDiagnostic}
            sampleStats={sampleStats}
            onOwnerLogout={handleOwnerLogout}
            onLoadSampleData={handleLoadSampleData}
            onOpenDeleteSampleModal={() => setShowDeleteSampleModal(true)}
            onManualRefresh={handleManualRefresh}
          />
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
      <CatalogProductDetailSheet
        selectedProduct={selectedCatalogProductDetail}
        catalogList={catalogList}
        selectedAsOfIso={selectedAsOfIso}
        activeStoreSummary={activeStoreSummary}
        docPayload={docPayload}
        stockCounts={stockCounts}
        reversibleZeroCheckProductIds={reversibleZeroCheckProductIds}
        serverDataLoaded={serverDataLoaded}
        syncStatus={syncStatus}
        onClose={() => setSelectedCatalogProductDetail(null)}
        onOpenRiwayatForProduct={(productName) => {
          setRiwayatFilter('semua');
          setRiwayatViewMode('kartu');
          setRiwayatSearch(productName);
          navigateToScreen('riwayat');
        }}
        onQuickRestok={(target) => openQuickRestokModal(target)}
        onCheckStock={(target) => openCheckStockForProduct(target)}
        onEditProduct={(target) => openEditProductModal(target)}
        onOpenDamageSheet={() => {
          setCatatSheetMode('RUSAK');
          setShowCatatSheet(true);
        }}
        onOpenZeroCheckDamageFix={(targetId) => openZeroCheckDamageFix(targetId)}
        onRequestReactivate={(id, name) => requestReactivateProducts([id], name)}
        onRequestArchive={(id, name) => requestArchiveProducts([id], name)}
        onRequestRemove={(id, name) => requestRemoveProducts([id], name)}
      />

      {/* Sheet: Koreksi Cek Habis -> Sebagian Barang Rusak / Dimakan Hama */}
      <ZeroCheckDamageFixSheet
        fix={zeroCheckDamageFix}
        setFix={setZeroCheckDamageFix}
        serverDataLoaded={serverDataLoaded}
        syncStatus={syncStatus}
        onCommit={commitZeroCheckDamageFix}
      />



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
        const {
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
        } = resolveMultiSelectDockState({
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
        });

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

            <NotificationsSheet
              open={showNotificationsSheet}
              onOpenChange={setShowNotificationsSheet}
              catalogList={catalogList}
              storeSummary={storeSummary}
              hasRecordedStock={hasRecordedStock}
              onOpenCekStok={() => {
                setStokTab('CEK');
                navigateToScreen('stok');
              }}
              onOpenSetoran={() => navigateToScreen('setoran')}
            />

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
            <QuickPriceSheet
              target={quickPriceTarget}
              priceInput={quickPriceInput}
              docPayload={docPayload}
              catalogList={catalogList}
              serverDataLoaded={serverDataLoaded}
              syncStatus={syncStatus}
              onClose={() => setQuickPriceTarget(null)}
              onChangeInput={setQuickPriceInput}
              onSave={handleSaveQuickPrice}
            />
          </>
        );
      })()}
        </>
      )}
      </div>
    </>
  );
}
