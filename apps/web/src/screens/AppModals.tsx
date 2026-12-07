import { lazy, Suspense, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bug,
  Calendar,
  Check,
  CheckSquare,
  History,
  PackageX,
  Pencil,
  SlidersHorizontal,
  Square,
  Trash2,
  Wallet,
} from 'lucide-react';
import type { ApiEvent } from '@/api/client';
import { ResponsiveSheet } from '@/components/ResponsiveSheet';
import { SwipeableItemCard } from '@/components/SwipeableItemCard';
import { ProductSemanticIcon } from '@/components/ui/animated-icons';
import { CategoryBadge25D, DuotonePackIcon } from '@/components/DuotoneIcons';
import { InteractiveDeleteIcon, InteractiveSaveIcon } from '@/components/icons/SolarIcons';
import { CurrencyInput } from '@/components/micro/CurrencyInput';
import { HoldToConfirm } from '@/components/micro/HoldToConfirm';
import { OdometerStepper } from '@/components/micro/OdometerStepper';
import { SearchableCombobox } from '@/components/micro/SearchableCombobox';
import { TriStateCheckbox } from '@/components/micro/TriStateCheckbox';
import { computeStockIntelligenceSnapshot, type StockIntelligenceBucket } from '@/domain/stock-intelligence';
import { getProductRemovalImpact, type HistoryCancellationTarget } from '@/domain/ledger-void';
import {
  findClosedPeriodForDate,
  findTargetRecord,
  formatCorrectionFieldValue,
  getCorrectionFieldName,
  getCorrectionTypeLabel,
  getCorrectionValueLabel,
  type CorrectionType,
} from '@/domain/correction-helpers';
import { findActiveCorrectionSourceEvent } from '@/domain/correction-source';
import type { calculateCartRetailSummary } from '@/engine/v1/purchase-preview';
import { PRODUCT_CATEGORIES, type ProductCategory } from '@/storage/types';
import { toLocalDateKey, yesterdayLocalDateKey, parseLocalDateKey, localDateKeyToIso } from '@/utils/localDate';
import { extractPackUnitLabel, formatCatalogUnitDisplay } from '@/utils/catalogUnits';
import { getProductAverageUnitCost, type StoreFinancialSummary } from '@/engine/v1/engineBridge';
import type { DepositRecord, TokoSakalaPayload } from '@/storage';
import {
  formatPhysicalBreakdown,
  formatRupiahInput,
  handleRoleButtonKeyDown,
  InfoButton,
  parseRupiahInput,
  RIWAYAT_FILTER_ORDER,
  TIMELINE_FILTER_ORDER,
  type ConfirmActionSheetState,
  type DetailModalState,
  type ProductItem,
  type PurchaseCartItem,
  type SaveResultModalState,
  type Screen,
  type SyncStatusState,
} from './appShared';

const FilterBottomSheet = lazy(() =>
  import('@/components/FilterBottomSheet').then((m) => ({ default: m.FilterBottomSheet }))
);
const PackTypePickerSheet = lazy(() =>
  import('@/components/PackTypePickerSheet').then((m) => ({ default: m.PackTypePickerSheet }))
);

export interface CurrentPeriodData {
  lastDeposit: DepositRecord | null;
  sinceTimeMs: number;
  depositNumber: number;
  items: Array<{
    id: string;
    time: string;
    timeMs: number;
    type: 'belanja' | 'cek stok' | 'biaya' | 'jasa' | 'rusak';
    title: string;
    desc: string;
    impactText?: string;
    amountText?: string;
    color: string;
  }>;
}

export interface AppModalsProps {
  currentScreen: Screen;
  docPayload: TokoSakalaPayload;
  catalogList: ProductItem[];
  activeCatalogList: ProductItem[];
  inactiveCatalogList: ProductItem[];
  ledgerEvents: ApiEvent[];
  storeSummary: StoreFinancialSummary;
  stockIntelligence: ReturnType<typeof computeStockIntelligenceSnapshot>;
  currentPeriodData: CurrentPeriodData;
  serverDataLoaded: boolean;
  syncStatus: SyncStatusState;
  showToast: (message: string) => void;
  navigateToScreen: (screen: Screen) => void;
  hasRecordedStock: (productId: string) => boolean;

  // Date / Amount / Discrepancy / Calculation sheets
  showDateModal: boolean;
  setShowDateModal: Dispatch<SetStateAction<boolean>>;
  selectedDateTab: 'HARI_INI' | 'KEMARIN' | 'PILIH_TANGGAL';
  setSelectedDateTab: Dispatch<SetStateAction<'HARI_INI' | 'KEMARIN' | 'PILIH_TANGGAL'>>;
  setDepositDate: Dispatch<SetStateAction<string>>;
  setDepositDateIso: Dispatch<SetStateAction<string>>;
  customDateInput: string;
  setCustomDateInput: Dispatch<SetStateAction<string>>;

  bentoPeekBucket: StockIntelligenceBucket | null;
  setBentoPeekBucket: Dispatch<SetStateAction<StockIntelligenceBucket | null>>;
  setStockIntelBucket: Dispatch<SetStateAction<StockIntelligenceBucket | null>>;
  setStokPage: Dispatch<SetStateAction<number>>;
  setKatalogPage: Dispatch<SetStateAction<number>>;

  showFabActionSheet: boolean;
  setShowFabActionSheet: Dispatch<SetStateAction<boolean>>;
  stockCounts: Record<string, number | null>;
  setStockCounts: Dispatch<SetStateAction<Record<string, number | null>>>;
  setDiscountCounts: Dispatch<SetStateAction<Record<string, number | null>>>;
  setCheckedTodayIds: Dispatch<SetStateAction<Set<string>>>;
  handleSaveStockCheck: () => Promise<void> | void;

  showPurchaseDateModal: boolean;
  setShowPurchaseDateModal: Dispatch<SetStateAction<boolean>>;
  purchaseDateTab: 'HARI_INI' | 'KEMARIN' | 'PILIH_TANGGAL';
  setPurchaseDateTab: Dispatch<SetStateAction<'HARI_INI' | 'KEMARIN' | 'PILIH_TANGGAL'>>;
  purchaseDateKey: string;
  setPurchaseDateKey: Dispatch<SetStateAction<string>>;
  customPurchaseDateInput: string;
  setCustomPurchaseDateInput: Dispatch<SetStateAction<string>>;
  purchaseDateShortLabel: string;

  showAmountModal: boolean;
  setShowAmountModal: Dispatch<SetStateAction<boolean>>;
  customAmountInput: string;
  setCustomAmountInput: Dispatch<SetStateAction<string>>;
  expectedAmount: number;
  receivedAmount: number;
  setReceivedAmountInput: Dispatch<SetStateAction<number | null>>;

  showDiscrepancyModal: boolean;
  setShowDiscrepancyModal: Dispatch<SetStateAction<boolean>>;
  showCalculationWhyModal: boolean;
  setShowCalculationWhyModal: Dispatch<SetStateAction<boolean>>;

  // Add/Edit Product Sheet
  showAddProductModal: boolean;
  setShowAddProductModal: Dispatch<SetStateAction<boolean>>;
  editingProductId: string | null;
  newProdName: string;
  setNewProdName: Dispatch<SetStateAction<string>>;
  newProdCategory: ProductCategory;
  setNewProdCategory: Dispatch<SetStateAction<ProductCategory>>;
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
  setNewProdIcon: Dispatch<SetStateAction<string>>;
  newProdDiscountDay: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Minggu' | null;
  setNewProdDiscountDay: Dispatch<SetStateAction<'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Minggu' | null>>;
  newProdDiscountPerUnit: string;
  setNewProdDiscountPerUnit: Dispatch<SetStateAction<string>>;
  handleSaveProduct: (afterSave?: 'stay' | 'catat') => Promise<void> | void;
  requestArchiveProducts: (productIds: string[], label?: string) => void;
  requestReactivateProducts: (productIds: string[], label?: string) => void;
  requestRemoveProducts: (productIds: string[], label?: string) => void;

  // Quick Restok Sheet
  showQuickRestokModal: boolean;
  setShowQuickRestokModal: Dispatch<SetStateAction<boolean>>;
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
  handleSaveQuickRestok: () => Promise<void> | void;
  openCatatForProduct: (prod: ProductItem) => void;

  // Save Result, Detail, Breakdown, Price Check
  saveResultModal: SaveResultModalState | null;
  setSaveResultModal: Dispatch<SetStateAction<SaveResultModalState | null>>;
  detailModal: DetailModalState | null;
  setDetailModal: Dispatch<SetStateAction<DetailModalState | null>>;
  showItemsBreakdownModal: Array<{ name: string; calculation: string; total: string }> | null;
  setShowItemsBreakdownModal: Dispatch<SetStateAction<Array<{ name: string; calculation: string; total: string }> | null>>;
  openDirectCorrection: (target: { type: CorrectionType; targetId: string; title: string }) => void;

  showPriceCheckModal: boolean;
  setShowPriceCheckModal: Dispatch<SetStateAction<boolean>>;
  selectedProduct: ProductItem;
  purchaseQty: number;
  purchaseUnit: 'kemasan' | 'pcs';
  customPurchaseCost: string;
  newSellingPriceInput: string;
  setNewSellingPriceInput: Dispatch<SetStateAction<string>>;
  handleUpdateSellingPrice: (newPrice: number) => Promise<void> | void;

  // Withdraw & Direct Correction & Damage
  showWithdrawModal: boolean;
  setShowWithdrawModal: Dispatch<SetStateAction<boolean>>;
  withdrawAmountStr: string;
  setWithdrawAmountStr: Dispatch<SetStateAction<string>>;
  withdrawNote: string;
  setWithdrawNote: Dispatch<SetStateAction<string>>;
  handleSaveWithdrawal: () => Promise<void> | void;

  directCorrectionTarget: { type: CorrectionType; targetId: string; title: string } | null;
  setDirectCorrectionTarget: Dispatch<SetStateAction<{ type: CorrectionType; targetId: string; title: string } | null>>;
  directCorrectionValue: string;
  setDirectCorrectionValue: Dispatch<SetStateAction<string>>;
  directCorrectionReason: string;
  setDirectCorrectionReason: Dispatch<SetStateAction<string>>;
  directCorrectionError: string | null;
  setDirectCorrectionError: Dispatch<SetStateAction<string | null>>;
  handleSaveDirectCorrection: (event: FormEvent<HTMLFormElement>) => Promise<void> | void;

  showDamageModal: boolean;
  setShowDamageModal: Dispatch<SetStateAction<boolean>>;
  damageProductId: string;
  setDamageProductId: Dispatch<SetStateAction<string>>;
  damageQty: number;
  setDamageQty: Dispatch<SetStateAction<number>>;
  damageReason: 'rusak' | 'cacat' | 'dimakan tikus';
  setDamageReason: Dispatch<SetStateAction<'rusak' | 'cacat' | 'dimakan tikus'>>;
  handleSaveDamagedProduct: () => Promise<void> | void;

  // Ringkasan Date, Delete Sample, Cart Sheet
  showRingkasanDatePicker: boolean;
  setShowRingkasanDatePicker: Dispatch<SetStateAction<boolean>>;
  ringkasanAnchorDate: string;
  setRingkasanAnchorDate: Dispatch<SetStateAction<string>>;
  showDeleteSampleModal: boolean;
  setShowDeleteSampleModal: Dispatch<SetStateAction<boolean>>;
  handleConfirmDeleteSample: () => Promise<void> | void;

  showCartSheet: boolean;
  setShowCartSheet: Dispatch<SetStateAction<boolean>>;
  purchaseCart: PurchaseCartItem[];
  cartSummary: ReturnType<typeof calculateCartRetailSummary>;
  cartTotalCost: number;
  handleOpenProductCard: (prod: ProductItem) => void;
  requestRemoveCartItems: (productIds: string[], label?: string) => void;
  handleSaveAllCartPurchases: () => Promise<void> | void;

  // Lazy Filter Sheets + Pack Picker
  mountedLazySheets: {
    catat: boolean;
    receipt: boolean;
    pack: boolean;
    katalogFilter: boolean;
    stokFilter: boolean;
    catatFilter: boolean;
    riwayatFilter: boolean;
    timelineFilter: boolean;
  };
  showKatalogFilterSheet: boolean;
  setShowKatalogFilterSheet: Dispatch<SetStateAction<boolean>>;
  katalogStockFilter: 'SEMUA' | 'TERSEDIA' | 'HABIS' | 'NONAKTIF';
  setKatalogStockFilter: Dispatch<SetStateAction<'SEMUA' | 'TERSEDIA' | 'HABIS' | 'NONAKTIF'>>;
  barangCategory: string;
  setBarangCategory: Dispatch<SetStateAction<string>>;
  stokCategory: string;
  setStokCategory: Dispatch<SetStateAction<string>>;
  katalogSort: 'default' | 'alphabetical' | 'stock-desc';
  setKatalogSort: Dispatch<SetStateAction<'default' | 'alphabetical' | 'stock-desc'>>;

  showStokFilterSheet: boolean;
  setShowStokFilterSheet: Dispatch<SetStateAction<boolean>>;
  stokStatusFilter: 'SEMUA' | 'PERLU_DICEK' | 'STOK_KOSONG' | 'SUDAH_DICEK';
  setStokStatusFilter: Dispatch<SetStateAction<'SEMUA' | 'PERLU_DICEK' | 'STOK_KOSONG' | 'SUDAH_DICEK'>>;
  stokSort: 'default' | 'alphabetical' | 'stock-desc';
  setStokSort: Dispatch<SetStateAction<'default' | 'alphabetical' | 'stock-desc'>>;

  showCatatFilterSheet: boolean;
  setShowCatatFilterSheet: Dispatch<SetStateAction<boolean>>;
  catatCategory: string;
  setCatatCategory: Dispatch<SetStateAction<string>>;
  catatSort: 'default' | 'alphabetical';
  setCatatSort: Dispatch<SetStateAction<'default' | 'alphabetical'>>;

  showRiwayatFilterSheet: boolean;
  setShowRiwayatFilterSheet: Dispatch<SetStateAction<boolean>>;
  riwayatFilter: 'semua' | 'belanja' | 'cek stok' | 'biaya' | 'jasa' | 'rusak' | 'setoran' | 'prive' | 'koreksi';
  setRiwayatFilter: Dispatch<SetStateAction<'semua' | 'belanja' | 'cek stok' | 'biaya' | 'jasa' | 'rusak' | 'setoran' | 'prive' | 'koreksi'>>;
  riwayatSort: 'terbaru' | 'terlama' | 'nominal';
  setRiwayatSort: Dispatch<SetStateAction<'terbaru' | 'terlama' | 'nominal'>>;
  setRiwayatPageSize: Dispatch<SetStateAction<number>>;

  showTimelineFilterSheet: boolean;
  setShowTimelineFilterSheet: Dispatch<SetStateAction<boolean>>;
  timelineFilter: 'semua' | 'belanja' | 'cek stok' | 'biaya' | 'jasa' | 'rusak';
  setTimelineFilter: Dispatch<SetStateAction<'semua' | 'belanja' | 'cek stok' | 'biaya' | 'jasa' | 'rusak'>>;

  showPackPickerSheet: boolean;
  setShowPackPickerSheet: Dispatch<SetStateAction<boolean>>;
  cardDraftPackType: string;
  setCardDraftPackType: Dispatch<SetStateAction<string>>;
  setCardDraftUnit: Dispatch<SetStateAction<'kemasan' | 'pcs'>>;
  setCardDraftUnitsPerPack: Dispatch<SetStateAction<number>>;
  openedCardId: string | null;

  // Confirm, Saved Checks, Deposit Note, Timeline
  confirmActionSheet: ConfirmActionSheetState | null;
  setConfirmActionSheet: Dispatch<SetStateAction<ConfirmActionSheetState | null>>;
  showSavedChecksSheet: boolean;
  setShowSavedChecksSheet: Dispatch<SetStateAction<boolean>>;
  savedChecksMultiSelect: boolean;
  setSavedChecksMultiSelect: Dispatch<SetStateAction<boolean>>;
  selectedSavedCheckIds: Set<string>;
  setSelectedSavedCheckIds: Dispatch<SetStateAction<Set<string>>>;
  requestVoidHistoryTargets: (
    targets: readonly HistoryCancellationTarget[],
    summaryLabel?: string,
    directWithoutConfirm?: boolean
  ) => void;

  showDepositNoteInput: boolean;
  setShowDepositNoteInput: Dispatch<SetStateAction<boolean>>;
  depositNote: string;
  setDepositNote: Dispatch<SetStateAction<string>>;

  showTimelineSheet: boolean;
  setShowTimelineSheet: Dispatch<SetStateAction<boolean>>;
  expandedDays: Record<string, boolean>;
  setExpandedDays: Dispatch<SetStateAction<Record<string, boolean>>>;
}

export function AppModals(props: AppModalsProps) {
  const {
    currentScreen,
    docPayload,
    catalogList,
    activeCatalogList,
    inactiveCatalogList,
    ledgerEvents,
    storeSummary,
    stockIntelligence,
    currentPeriodData,
    serverDataLoaded,
    syncStatus,
    showToast,
    navigateToScreen,
    showDateModal,
    setShowDateModal,
    selectedDateTab,
    setSelectedDateTab,
    setDepositDate,
    setDepositDateIso,
    customDateInput,
    setCustomDateInput,
    bentoPeekBucket,
    setBentoPeekBucket,
    setStockIntelBucket,
    setStokPage,
    setKatalogPage,
    showFabActionSheet,
    setShowFabActionSheet,
    stockCounts,
    setStockCounts,
    setDiscountCounts,
    setCheckedTodayIds,
    handleSaveStockCheck,
    hasRecordedStock,
    showPurchaseDateModal,
    setShowPurchaseDateModal,
    purchaseDateTab,
    setPurchaseDateTab,
    purchaseDateKey,
    setPurchaseDateKey,
    customPurchaseDateInput,
    setCustomPurchaseDateInput,
    purchaseDateShortLabel,
    showAmountModal,
    setShowAmountModal,
    customAmountInput,
    setCustomAmountInput,
    expectedAmount,
    receivedAmount,
    setReceivedAmountInput,
    showDiscrepancyModal,
    setShowDiscrepancyModal,
    showCalculationWhyModal,
    setShowCalculationWhyModal,
    showAddProductModal,
    setShowAddProductModal,
    editingProductId,
    newProdName,
    setNewProdName,
    newProdCategory,
    setNewProdCategory,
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
    setNewProdIcon,
    newProdDiscountDay,
    setNewProdDiscountDay,
    newProdDiscountPerUnit,
    setNewProdDiscountPerUnit,
    handleSaveProduct,
    requestArchiveProducts,
    requestReactivateProducts,
    requestRemoveProducts,
    showQuickRestokModal,
    setShowQuickRestokModal,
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
    handleSaveQuickRestok,
    openCatatForProduct,
    saveResultModal,
    setSaveResultModal,
    detailModal,
    setDetailModal,
    showItemsBreakdownModal,
    setShowItemsBreakdownModal,
    openDirectCorrection,
    showPriceCheckModal,
    setShowPriceCheckModal,
    selectedProduct,
    purchaseQty,
    purchaseUnit,
    customPurchaseCost,
    newSellingPriceInput,
    setNewSellingPriceInput,
    handleUpdateSellingPrice,
    showWithdrawModal,
    setShowWithdrawModal,
    withdrawAmountStr,
    setWithdrawAmountStr,
    withdrawNote,
    setWithdrawNote,
    handleSaveWithdrawal,
    directCorrectionTarget,
    setDirectCorrectionTarget,
    directCorrectionValue,
    setDirectCorrectionValue,
    directCorrectionReason,
    setDirectCorrectionReason,
    directCorrectionError,
    setDirectCorrectionError,
    handleSaveDirectCorrection,
    showDamageModal,
    setShowDamageModal,
    damageProductId,
    setDamageProductId,
    damageQty,
    setDamageQty,
    damageReason,
    setDamageReason,
    handleSaveDamagedProduct,
    showRingkasanDatePicker,
    setShowRingkasanDatePicker,
    ringkasanAnchorDate,
    setRingkasanAnchorDate,
    showDeleteSampleModal,
    setShowDeleteSampleModal,
    handleConfirmDeleteSample,
    showCartSheet,
    setShowCartSheet,
    purchaseCart,
    cartSummary,
    cartTotalCost,
    handleOpenProductCard,
    requestRemoveCartItems,
    handleSaveAllCartPurchases,
    mountedLazySheets,
    showKatalogFilterSheet,
    setShowKatalogFilterSheet,
    katalogStockFilter,
    setKatalogStockFilter,
    barangCategory,
    setBarangCategory,
    stokCategory,
    setStokCategory,
    katalogSort,
    setKatalogSort,
    showStokFilterSheet,
    setShowStokFilterSheet,
    stokStatusFilter,
    setStokStatusFilter,
    stokSort,
    setStokSort,
    showCatatFilterSheet,
    setShowCatatFilterSheet,
    catatCategory,
    setCatatCategory,
    catatSort,
    setCatatSort,
    showRiwayatFilterSheet,
    setShowRiwayatFilterSheet,
    riwayatFilter,
    setRiwayatFilter,
    riwayatSort,
    setRiwayatSort,
    setRiwayatPageSize,
    showTimelineFilterSheet,
    setShowTimelineFilterSheet,
    timelineFilter,
    setTimelineFilter,
    showPackPickerSheet,
    setShowPackPickerSheet,
    cardDraftPackType,
    setCardDraftPackType,
    setCardDraftUnit,
    setCardDraftUnitsPerPack,
    openedCardId,
    confirmActionSheet,
    setConfirmActionSheet,
    showSavedChecksSheet,
    setShowSavedChecksSheet,
    savedChecksMultiSelect,
    setSavedChecksMultiSelect,
    selectedSavedCheckIds,
    setSelectedSavedCheckIds,
    requestVoidHistoryTargets,
    showDepositNoteInput,
    setShowDepositNoteInput,
    depositNote,
    setDepositNote,
    showTimelineSheet,
    setShowTimelineSheet,
    expandedDays,
    setExpandedDays,
  } = props;

  return (
    <>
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

              <div className="damage-perforated-tear" />

              <p style={{ fontSize: '12px', color: 'var(--muted)', margin: '0 0 10px 0', lineHeight: 1.4 }}>
                Mengurangi stok fisik &amp; dihitung sebagai rugi modal di Laporan (tidak memotong tagihan setoran kasir).
              </p>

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
    </>
  );
}
