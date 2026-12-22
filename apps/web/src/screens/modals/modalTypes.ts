import type { Dispatch, FormEvent, SetStateAction } from 'react';
import type { ApiEvent } from '@/api/client';
import type { computeStockIntelligenceSnapshot, StockIntelligenceBucket } from '@/domain/stock-intelligence';
import type { HistoryCancellationTarget } from '@/domain/ledger-void';
import type { CorrectionType } from '@/domain/correction-helpers';
import type { calculateCartRetailSummary } from '@/engine/v1/purchase-preview';
import type { ProductCategory } from '@/storage/types';
import type { StoreFinancialSummary } from '@/engine/v1/engineBridge';
import type { DepositRecord, TokoSakalaPayload } from '@/storage';
import type { ReceiptOcrProvider } from '@/utils/receiptParser';
import type { ReceiptImageDraft, ReceiptRotationDeg } from '@/utils/receiptImageOptimizer';
import type { ReceiptProcessResult } from '@/utils/receiptPipeline';
import type {
  ConfirmActionSheetState,
  DetailModalState,
  ProductItem,
  PurchaseCartItem,
  SaveResultModalState,
  Screen,
  SyncStatusState,
} from '../appShared';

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
  editOriginalStockUnits?: number;
  editStockDirty?: boolean;
  setEditStockDirty?: Dispatch<SetStateAction<boolean>>;
  handleSaveProduct: (afterSave?: 'stay' | 'catat') => Promise<void> | void;
  newProdReuseMode?: 'reuse_existing' | 'create_new';
  setNewProdReuseMode?: Dispatch<SetStateAction<'reuse_existing' | 'create_new'>>;
  newProdReuseTargetId?: string | null;
  setNewProdReuseTargetId?: Dispatch<SetStateAction<string | null>>;
  onApplyProductSuggestion?: (prod: ProductItem) => void;
  onQuickBelanjaExistingProduct?: (prod: ProductItem) => Promise<void> | void;
  requestArchiveProducts: (productIds: string[], label?: string) => void;
  requestReactivateProducts: (productIds: string[], label?: string) => void;
  requestRemoveProducts: (productIds: string[], label?: string) => void;
  receiptPackSizeCheck?: boolean;
  setReceiptPackSizeCheck?: Dispatch<SetStateAction<boolean>>;
  receiptSingleImageDraft?: ReceiptImageDraft | null;
  receiptSingleSourceMoney?: 'SETORAN' | 'PRIBADI' | null;
  setReceiptSingleSourceMoney?: Dispatch<SetStateAction<'SETORAN' | 'PRIBADI' | null>>;
  receiptSingleMeta?: {
    supplierName: string;
    receiptDateKey: string;
    sourceProvider?: ReceiptOcrProvider;
  } | null;
  setReceiptSingleMeta?: Dispatch<SetStateAction<{
    supplierName: string;
    receiptDateKey: string;
    sourceProvider?: ReceiptOcrProvider;
  } | null>>;
  onDiscardSingleReceiptImage?: () => void;
  onReprocessSingleReceiptImage?: (nextOpts: { rotationDeg: ReceiptRotationDeg; grayscale: boolean }) => Promise<void> | void;
  receiptSingleReprocessing?: boolean;
  onReceiptScanInAddProduct?: (result: ReceiptProcessResult) => void;
  onCloseAddProductModal?: () => void;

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
  showItemsBreakdownModal: Array<{ name: string; calculation: string; total: string; productId?: string }> | null;
  setShowItemsBreakdownModal: Dispatch<SetStateAction<Array<{ name: string; calculation: string; total: string; productId?: string }> | null>>;
  onInspectHistoryItem?: (itemName: string) => void;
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
  directCorrectionSecondaryValue: string;
  setDirectCorrectionSecondaryValue: Dispatch<SetStateAction<string>>;
  directCorrectionReason: string;
  setDirectCorrectionReason: Dispatch<SetStateAction<string>>;
  directCorrectionError: string | null;
  setDirectCorrectionError: Dispatch<SetStateAction<string | null>>;
  handleSaveDirectCorrection: (event: FormEvent<HTMLFormElement>) => Promise<void> | void;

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
  onOpenFixZeroStockWithDamage?: (productId: string, movementId?: string) => void;

  showDepositNoteInput: boolean;
  setShowDepositNoteInput: Dispatch<SetStateAction<boolean>>;
  depositNote: string;
  setDepositNote: Dispatch<SetStateAction<string>>;

  showTimelineSheet: boolean;
  setShowTimelineSheet: Dispatch<SetStateAction<boolean>>;
  expandedDays: Record<string, boolean>;
  setExpandedDays: Dispatch<SetStateAction<Record<string, boolean>>>;
}
