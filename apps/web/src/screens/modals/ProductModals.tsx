import { SolarDangerTriangleLinear, SolarGalleryOffLinear, SolarHistoryLinear, SolarPen2Linear, SolarShopLinear, SolarSignalZeroLinear } from '../../components/icons/SolarFocusIcons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckSquare, Contrast, Loader2, RotateCw, Sparkles, Square } from 'lucide-react';
import type { ReceiptRotationDeg } from '@/utils/receiptImageOptimizer';
import { toLocalDateKey } from '@/utils/localDate';
import { prefersReducedMotion } from '@/utils/motion';
import {
  buildPureProductNameSuggestions,
  type PureProductNameSuggestion,
} from '@/utils/productNameSuggestions';
import { ResponsiveSheet } from '@/components/ResponsiveSheet';
import { SwipeableItemCard } from '@/components/SwipeableItemCard';
import { ReceiptScanTrigger } from '@/components/ui/ReceiptScanTrigger';
import { CategoryBadge25D, DuotonePackIcon } from '@/components/DuotoneIcons';
import { InteractiveDeleteIcon, InteractiveSaveIcon } from '@/components/icons/SolarIcons';
import { CurrencyInput } from '@/components/micro/CurrencyInput';
import { HoldToConfirm } from '@/components/micro/HoldToConfirm';
import { OdometerStepper } from '@/components/micro/OdometerStepper';
import { TriStateCheckbox } from '@/components/micro/TriStateCheckbox';
import { getProductRemovalImpact, type HistoryCancellationTarget } from '@/domain/ledger-void';
import { findClosedPeriodForDate } from '@/domain/correction-helpers';
import { PRODUCT_CATEGORIES } from '@/storage/types';
import { extractPackUnitLabel, formatCatalogUnitDisplay } from '@/utils/catalogUnits';
import { getProductAverageUnitCost } from '@/engine/v1/engineBridge';
import {
  formatPhysicalBreakdown,
  formatRupiahInput,
  InfoButton,
  parseRupiahInput,
} from '../appShared';
import type { AppModalsProps } from './modalTypes';

export function ProductModals({
  docPayload,
  catalogList,
  activeCatalogList,
  storeSummary,
  serverDataLoaded,
  syncStatus,
  showToast,
  hasRecordedStock,
  showFabActionSheet,
  setShowFabActionSheet,
  stockCounts,
  setStockCounts,
  setCheckedTodayIds,
  handleSaveStockCheck,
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
  editOriginalStockUnits = 0,
  editStockDirty = false,
  setEditStockDirty,
  handleSaveProduct,
  newProdReuseMode = 'reuse_existing',
  setNewProdReuseMode,
  newProdReuseTargetId = null,
  setNewProdReuseTargetId,
  onApplyProductSuggestion,
  requestArchiveProducts,
  requestReactivateProducts,
  requestRemoveProducts,
  receiptPackSizeCheck = false,
  setReceiptPackSizeCheck,
  receiptSingleImageDraft = null,
  receiptSingleSourceMoney = null,
  setReceiptSingleSourceMoney,
  receiptSingleMeta = null,
  setReceiptSingleMeta,
  onDiscardSingleReceiptImage,
  onReprocessSingleReceiptImage,
  receiptSingleReprocessing = false,
  onReceiptScanInAddProduct,
  onCloseAddProductModal,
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
  setDetailModal,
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
  showSavedChecksSheet,
  setShowSavedChecksSheet,
  savedChecksMultiSelect,
  setSavedChecksMultiSelect,
  selectedSavedCheckIds,
  setSelectedSavedCheckIds,
  requestVoidHistoryTargets,
  onOpenFixZeroStockWithDamage,
}: AppModalsProps) {
  const npPackSizeNum = Math.max(1, Number(newProdPackSize) || 1);
  const npTotalUnits = Math.max(0, newProdPurchasePacks) * npPackSizeNum;
  const npActionDisabled = !serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing;
  const npSellNum = Math.max(0, parseRupiahInput(newProdSellingPrice));
  const npCostNum =
    newProdIsCostUnknown || !newProdCostPerPack.trim()
      ? null
      : Math.max(0, parseRupiahInput(newProdCostPerPack));
  const npMissingName = !newProdName.trim();
  const npMissingSell = npSellNum <= 0;
  const npMissingReceiptSource = Boolean(
    receiptSingleMeta &&
    !editingProductId &&
    npTotalUnits > 0 &&
    npCostNum !== null &&
    npCostNum > 0 &&
    !receiptSingleSourceMoney
  );
  const npHasMissingRequired = npMissingName || npMissingSell || npMissingReceiptSource;
  const npIsIncompleteActive = npHasMissingRequired && !syncStatus.isSyncing;
  const isSubmittingRef = useRef(false);
  const [isNameSuggestionsOpen, setIsNameSuggestionsOpen] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const [npSaveAttempted, setNpSaveAttempted] = useState(false);
  const [packsDraft, setPacksDraft] = useState<string | null>(null);
  const [packSizeDraft, setPackSizeDraft] = useState<string | null>(null);

  useEffect(() => {
    if (!showAddProductModal) {
      setIsNameSuggestionsOpen(false);
      setActiveSuggestionIdx(-1);
      setNpSaveAttempted(false);
      setPacksDraft(null);
      setPackSizeDraft(null);
    }
  }, [showAddProductModal]);

  useEffect(() => {
    setPackSizeDraft(null);
  }, [newProdPreset]);

  useEffect(() => {
    if (!npHasMissingRequired && npSaveAttempted) {
      setNpSaveAttempted(false);
    }
  }, [npHasMissingRequired, npSaveAttempted]);

  const trimmedNameQuery = newProdName.trim();

  const nameSuggestions = useMemo(() => {
    if (editingProductId || trimmedNameQuery.length === 0) return [];
    return buildPureProductNameSuggestions({
      query: newProdName,
      catalogList,
      storeSummary,
      limit: 12,
    });
  }, [editingProductId, trimmedNameQuery, newProdName, catalogList, storeSummary]);

  const exactSuggestion = useMemo(
    () => nameSuggestions.find((s) => s.isExactMatch) ?? null,
    [nameSuggestions],
  );

  const showSuggestionsPanel =
    !editingProductId &&
    trimmedNameQuery.length >= 1 &&
    isNameSuggestionsOpen &&
    nameSuggestions.length > 0;

  useEffect(() => {
    if (!showSuggestionsPanel || activeSuggestionIdx < 0) return;
    const target = document.getElementById(`np-name-opt-${activeSuggestionIdx}`);
    target?.scrollIntoView({ behavior: 'auto', inline: 'nearest', block: 'nearest' });
  }, [showSuggestionsPanel, activeSuggestionIdx]);

  const handleSelectNameSuggestion = (suggestion: PureProductNameSuggestion) => {
    onApplyProductSuggestion?.(suggestion.primaryProduct);
    setNewProdReuseMode?.('reuse_existing');
    setNewProdReuseTargetId?.(suggestion.primaryProduct.id);
    setIsNameSuggestionsOpen(false);
    setActiveSuggestionIdx(-1);
  };

  const focusFieldById = (fieldId: string) => {
    const el = document.getElementById(fieldId) as HTMLElement | null;
    if (!el) return;
    el.focus();
    el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
  };

  const runSaveProductGuarded = async (mode: 'stay' | 'catat') => {
    if (npActionDisabled || isSubmittingRef.current) return;
    if (npHasMissingRequired) {
      setNpSaveAttempted(true);
      if (npMissingName && npMissingSell) {
        showToast('Belum lengkap: isi Nama Produk dan Harga Jual wajib dulu.');
        focusFieldById('np-name');
      } else if (npMissingName) {
        showToast('Belum lengkap: Nama Produk wajib diisi.');
        focusFieldById('np-name');
      } else if (npMissingSell) {
        showToast('Belum lengkap: Harga Jual (Rp/pcs) wajib diisi.');
        focusFieldById('np-sell');
      } else if (npMissingReceiptSource) {
        showToast('Belum lengkap: pilih Sumber Dana belanja dulu.');
      }
      return;
    }
    isSubmittingRef.current = true;
    try {
      await handleSaveProduct(mode);
    } finally {
      isSubmittingRef.current = false;
    }
  };

  const runSaveQuickRestokGuarded = async (missingCost: boolean) => {
    if (npActionDisabled || isSubmittingRef.current) return;
    if (missingCost) {
      showToast('Belum lengkap: isi total nota beli atau centang modal belum diketahui.');
      focusFieldById('qr-cost');
      return;
    }
    isSubmittingRef.current = true;
    try {
      await handleSaveQuickRestok();
    } finally {
      isSubmittingRef.current = false;
    }
  };

  const npIncompleteLabel =
    npMissingName && npMissingSell
      ? 'Belum lengkap · Ada yang belum terisi'
      : npMissingName
      ? 'Belum lengkap · Isi nama produk'
      : npMissingSell
      ? 'Belum lengkap · Isi harga jual'
      : 'Belum lengkap · Pilih sumber dana';

  const addProductFooter = (
    <div className="new-prod-footer-stack">
      <button
        type="button"
        className={`btn btn-primary new-prod-footer-primary ${npIsIncompleteActive ? 'is-incomplete' : ''}`}
        aria-busy={syncStatus.isSyncing}
        aria-disabled={npActionDisabled ? 'true' : undefined}
        data-incomplete={npIsIncompleteActive ? 'true' : undefined}
        onClick={() => void runSaveProductGuarded('stay')}
        disabled={npActionDisabled}
      >
        {npIsIncompleteActive ? (
          <SolarDangerTriangleLinear size={16} />
        ) : (
          <InteractiveSaveIcon size={17} active={syncStatus.isSyncing} />
        )}
        <span>
          {syncStatus.isSyncing
            ? 'Menyimpan...'
            : npIsIncompleteActive
            ? npIncompleteLabel
            : editingProductId
            ? 'Simpan Perubahan'
            : exactSuggestion && newProdReuseMode === 'reuse_existing'
            ? npTotalUnits > 0
              ? `Simpan Batch (+${npTotalUnits} pcs)`
              : 'Simpan & Aktifkan Batch'
            : npTotalUnits > 0
            ? `Simpan Produk (+${npTotalUnits} pcs)`
            : 'Simpan Produk Baru'}
        </span>
      </button>
    </div>
  );

  return (
    <>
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
                disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing || filledEntries.length === 0}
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
                  showToast(`Draft ${filledEntries.length} barang disimpan sebagai Sudah Dicek`);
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

      {/* Sheet: Tambah / Ubah Produk di Master Katalog (5-Step Natural Flow) */}
      <ResponsiveSheet
        open={showAddProductModal}
        onOpenChange={(open) => {
          if (!open && onCloseAddProductModal) {
            onCloseAddProductModal();
          } else {
            setShowAddProductModal(open);
          }
        }}
        title={editingProductId ? 'Ubah Produk' : 'Tambah Produk Baru'}
        snapPoints={[0.88, 0.96]}
        footer={addProductFooter}
      >
        {(() => {
          const packSizeNum = npPackSizeNum;
          const packLabel = newProdPreset === 'Eceran (1 pcs)' ? 'pcs' : extractPackUnitLabel(newProdUnit || newProdPreset);
          const totalUnits = npTotalUnits;
          const sellNum = parseRupiahInput(newProdSellingPrice);
          const costNum = !newProdIsCostUnknown && parseRupiahInput(newProdCostPerPack) > 0
            ? parseRupiahInput(newProdCostPerPack)
            : null;
          const newModalPerPcs = costNum !== null ? Math.round(costNum / packSizeNum) : null;
          const unitProfit = sellNum > 0 && newModalPerPcs !== null ? sellNum - newModalPerPcs : null;
          const wholesalePresets = [
            { label: 'Dus', unit: 'Dus', defaultSize: 24 },
            { label: 'Pack', unit: 'Pack', defaultSize: 12 },
            { label: 'Toples', unit: 'Toples', defaultSize: 20 },
            { label: 'Renceng', unit: 'Renceng', defaultSize: 10 },
            { label: 'Ball', unit: 'Ball', defaultSize: 10 },
            { label: 'Karton', unit: 'Karton', defaultSize: 40 },
          ];
          const retailPreset = { label: 'Eceran (1 pcs)', unit: 'Pcs', defaultSize: 1 };
          const allPresets = [...wholesalePresets, retailPreset];
          const selectPackPreset = (pre: { label: string; unit: string; defaultSize: number }) => {
            setNewProdPreset(pre.label);
            setNewProdUnit(pre.unit);
            if (pre.label === 'Eceran (1 pcs)') {
              setNewProdPackSize(1);
            } else if (newProdPackSize === 1 || allPresets.some((p) => p.defaultSize === newProdPackSize)) {
              setNewProdPackSize(pre.defaultSize);
            }
          };

          return (
            <>
              {!editingProductId && onReceiptScanInAddProduct && (
                <ReceiptScanTrigger
                  compact
                  catalog={catalogList}
                  disabled={npActionDisabled}
                  onScanResult={onReceiptScanInAddProduct}
                  onError={showToast}
                />
              )}

              {!editingProductId && receiptSingleImageDraft?.previewObjectUrl && (
                <div className="receipt-memory-card">
                  <div className="receipt-memory-banner">
                    <img
                      src={receiptSingleImageDraft.previewObjectUrl}
                      alt="Pratinjau nota sementara"
                      decoding="async"
                      className="receipt-thumb-img"
                    />
                    <div className="receipt-memory-meta">
                      <strong className="tabular-nums">
                        Foto Sementara ({Math.max(1, Math.round(receiptSingleImageDraft.compressedBytes / 1024))} KB WebP)
                      </strong>
                      <span>Hanya di RAM · hilang saat simpan/tutup.</span>
                    </div>
                    {onDiscardSingleReceiptImage && (
                      <button
                        type="button"
                        className="receipt-discard-photo-btn"
                        aria-label="Buang foto nota sementara"
                        onClick={onDiscardSingleReceiptImage}
                      >
                        <SolarGalleryOffLinear size={16} />
                        <span>Buang</span>
                      </button>
                    )}
                  </div>
                  {receiptSingleImageDraft.sourceBlob && onReprocessSingleReceiptImage && (
                    <div className="receipt-memory-tools">
                      {receiptSingleReprocessing ? (
                        <div className="receipt-busy-banner" style={{ width: '100%' }} role="status" aria-live="polite">
                          <Loader2 size={15} className="receipt-spin-icon" aria-hidden="true" />
                          <span>Memproses ulang foto...</span>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="receipt-tool-btn"
                            disabled={npActionDisabled}
                            onClick={() =>
                              void onReprocessSingleReceiptImage({
                                rotationDeg: (((receiptSingleImageDraft.rotationDeg + 90) % 360) as ReceiptRotationDeg),
                                grayscale: receiptSingleImageDraft.grayscale,
                              })
                            }
                          >
                            <RotateCw size={15} aria-hidden="true" />
                            <span>Putar 90°</span>
                          </button>
                          <button
                            type="button"
                            className={`receipt-tool-btn ${!receiptSingleImageDraft.grayscale ? 'is-active' : ''}`}
                            disabled={npActionDisabled}
                            aria-pressed={!receiptSingleImageDraft.grayscale}
                            onClick={() =>
                              void onReprocessSingleReceiptImage({
                                rotationDeg: receiptSingleImageDraft.rotationDeg,
                                grayscale: !receiptSingleImageDraft.grayscale,
                              })
                            }
                          >
                            <Contrast size={15} aria-hidden="true" />
                            <span>{receiptSingleImageDraft.grayscale ? 'Coba Warna Asli' : 'Mode Hitam-Putih'}</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              {!editingProductId && receiptSingleMeta && (
                <section className="receipt-single-meta-card" aria-label="Detail nota terdeteksi">
                  <div
                    className={`receipt-provider-banner ${
                      receiptSingleMeta.sourceProvider === 'ppocrv5' ||
                      receiptSingleMeta.sourceProvider === 'hybrid' ||
                      receiptSingleMeta.sourceProvider === 'gemini' ||
                      receiptSingleMeta.sourceProvider === 'groq' ||
                      receiptSingleMeta.sourceProvider === 'ocrspace'
                        ? 'is-ai'
                        : 'is-offline'
                    }`}
                  >
                    <span className="receipt-provider-badge">
                      {receiptSingleMeta.sourceProvider === 'ppocrv5' ||
                      receiptSingleMeta.sourceProvider === 'hybrid' ||
                      receiptSingleMeta.sourceProvider === 'gemini' ||
                      receiptSingleMeta.sourceProvider === 'groq' ||
                      receiptSingleMeta.sourceProvider === 'ocrspace' ? (
                        <>
                          <Sparkles size={13} aria-hidden="true" />
                          <span>
                            {receiptSingleMeta.sourceProvider === 'ppocrv5'
                              ? 'PP-OCRv5'
                              : receiptSingleMeta.sourceProvider === 'hybrid'
                                ? 'Hybrid OCR'
                                : receiptSingleMeta.sourceProvider === 'ocrspace'
                                  ? 'OCR.space'
                                  : receiptSingleMeta.sourceProvider === 'groq'
                                    ? 'Groq AI'
                                    : 'AI Gemini'}
                          </span>
                        </>
                      ) : (
                        <>
                          <SolarSignalZeroLinear size={13} />
                          <span>Pembaca Offline</span>
                        </>
                      )}
                    </span>
                    <span className="receipt-provider-desc">
                      Detail nota (bisa diedit)
                    </span>
                  </div>
                  <div className="form-row-pair receipt-header-pair">
                    <div className="field-group">
                      <label htmlFor="np-receipt-supplier" className="field-label" style={{ fontSize: '12px' }}>
                        Nama Supplier / Toko
                      </label>
                      <div className="receipt-input-icon-wrap">
                        <SolarShopLinear size={14} className="receipt-input-icon" />
                        <input
                          id="np-receipt-supplier"
                          type="text"
                          data-vaul-no-drag="true"
                          className="field-input"
                          placeholder="Contoh: Toko Grosir Jaya"
                          value={receiptSingleMeta.supplierName}
                          onChange={(e) =>
                            setReceiptSingleMeta?.((prev) =>
                              prev ? { ...prev, supplierName: e.target.value } : prev,
                            )
                          }
                        />
                      </div>
                    </div>
                    <div className="field-group">
                      <label htmlFor="np-receipt-date" className="field-label" style={{ fontSize: '12px' }}>
                        Tanggal Nota
                      </label>
                      <input
                        id="np-receipt-date"
                        type="date"
                        data-vaul-no-drag="true"
                        className="field-input tabular-nums"
                        max={toLocalDateKey()}
                        value={receiptSingleMeta.receiptDateKey}
                        onChange={(e) =>
                          setReceiptSingleMeta?.((prev) =>
                            prev ? { ...prev, receiptDateKey: e.target.value } : prev,
                          )
                        }
                      />
                    </div>
                  </div>
                </section>
              )}

              {/* Step 1: Nama Produk */}
              <div
                className="field-group np-name-combobox-wrap"
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setIsNameSuggestionsOpen(false);
                    setActiveSuggestionIdx(-1);
                  }
                }}
              >
                <label htmlFor="np-name" className="new-prod-step-label">
                  <span>Nama Produk *</span>
                </label>
                <input
                  id="np-name"
                  type="text"
                  role="combobox"
                  data-vaul-no-drag="true"
                  className="field-input"
                  placeholder="Contoh: Mie Suksess"
                  value={newProdName}
                  autoComplete="off"
                  aria-invalid={npSaveAttempted && npMissingName ? 'true' : undefined}
                  aria-autocomplete="list"
                  aria-expanded={showSuggestionsPanel}
                  aria-controls={showSuggestionsPanel ? 'np-name-suggestions-list' : undefined}
                  aria-activedescendant={
                    showSuggestionsPanel && activeSuggestionIdx >= 0 && nameSuggestions[activeSuggestionIdx]
                      ? `np-name-opt-${activeSuggestionIdx}`
                      : undefined
                  }
                  onFocus={() => {
                    if (!editingProductId && trimmedNameQuery.length >= 1 && nameSuggestions.length > 0) {
                      setIsNameSuggestionsOpen(true);
                    }
                  }}
                  onClick={() => {
                    if (!editingProductId && trimmedNameQuery.length >= 1 && nameSuggestions.length > 0) {
                      setIsNameSuggestionsOpen(true);
                    }
                  }}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setNewProdName(nextVal);
                    setActiveSuggestionIdx(-1);
                    if (newProdReuseTargetId) {
                      setNewProdReuseTargetId?.(null);
                    }
                    if (!editingProductId) {
                      setIsNameSuggestionsOpen(nextVal.trim().length >= 1);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (editingProductId) return;
                    if (e.key === 'ArrowDown' && trimmedNameQuery.length >= 1 && nameSuggestions.length > 0) {
                      e.preventDefault();
                      setIsNameSuggestionsOpen(true);
                      setActiveSuggestionIdx((prev) => (prev + 1) % nameSuggestions.length);
                    } else if (e.key === 'ArrowUp' && showSuggestionsPanel && nameSuggestions.length > 0) {
                      e.preventDefault();
                      setActiveSuggestionIdx((prev) => (prev <= 0 ? nameSuggestions.length - 1 : prev - 1));
                    } else if (e.key === 'Enter' && showSuggestionsPanel && activeSuggestionIdx >= 0) {
                      const picked = nameSuggestions[activeSuggestionIdx];
                      if (picked) {
                        e.preventDefault();
                        handleSelectNameSuggestion(picked);
                      }
                    } else if (e.key === 'Escape' && showSuggestionsPanel) {
                      e.preventDefault();
                      e.stopPropagation();
                      setIsNameSuggestionsOpen(false);
                      setActiveSuggestionIdx(-1);
                    }
                  }}
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />

                {showSuggestionsPanel && (
                  <div className="np-suggestion-panel">
                    <div
                      id="np-name-suggestions-list"
                      role="listbox"
                      aria-label="Daftar saran nama produk"
                      className="np-suggestion-strip"
                      data-vaul-no-drag="true"
                    >
                      {nameSuggestions.map((s, idx) => {
                        const isSelected = newProdReuseTargetId === s.primaryProduct.id;
                        const isHighlighted = activeSuggestionIdx === idx;
                        return (
                          <button
                            key={s.name}
                            id={`np-name-opt-${idx}`}
                            type="button"
                            role="option"
                            aria-selected={isSelected || isHighlighted}
                            className={`np-suggestion-pick-btn ${isSelected || isHighlighted ? 'is-selected' : ''}`}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleSelectNameSuggestion(s)}
                          >
                            <span className="np-suggestion-name">{s.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Kategori */}
              <div className="field-group">
                <div className="new-prod-step-label">
                  <span>Kategori</span>
                </div>
                <div className="category-grid-25d">
                  {PRODUCT_CATEGORIES.map((cat) => (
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
              </div>

              {/* Kemasan */}
              <div className="field-group">
                <div className="new-prod-step-label">
                  <span>Kemasan</span>
                </div>
                <div className="pack-chip-grid">
                  {wholesalePresets.map((pre) => {
                    const active = newProdPreset === pre.label;
                    return (
                      <button
                        key={pre.label}
                        type="button"
                        className={`pack-chip-pill ${active ? 'active' : ''}`}
                        aria-pressed={active}
                        onClick={() => selectPackPreset(pre)}
                      >
                        <DuotonePackIcon packType={pre.unit} size={15} active={active} />
                        <span>{pre.label}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    className={`pack-chip-pill is-retail ${newProdPreset === retailPreset.label ? 'active' : ''}`}
                    aria-pressed={newProdPreset === retailPreset.label}
                    onClick={() => selectPackPreset(retailPreset)}
                  >
                    <span className="pack-chip-retail-left">
                      <DuotonePackIcon packType={retailPreset.unit} size={15} active={newProdPreset === retailPreset.label} />
                      <span>{retailPreset.label}</span>
                    </span>
                    <span className="pack-chip-retail-hint">Satuan 1 pcs</span>
                  </button>
                </div>
              </div>

              {/* Jumlah & Isi Kemasan */}
              <div className="field-group">
                <div className="new-prod-step-label">
                  <span>
                    {editingProductId ? 'Stok & Isi Kemasan' : 'Jumlah & Isi Kemasan'}
                  </span>
                </div>
                <div className="catat-detail-strip new-prod-stepper-strip">
                  <div className="form-row-pair">
                    <div className="field-group">
                      <label htmlFor="np-packs" className="field-label" style={{ fontSize: '12px' }}>
                        {editingProductId ? 'Total Kemasan' : 'Jumlah Masuk'}
                      </label>
                      <div className="catat-stepper-inline" data-vaul-no-drag="true">
                        <button
                          type="button"
                          className="catat-mini-step"
                          aria-label="Kurangi jumlah kemasan"
                          onClick={() => {
                            setPacksDraft(null);
                            setNewProdPurchasePacks(Math.max(0, newProdPurchasePacks - 1));
                            if (editingProductId) setEditStockDirty?.(true);
                          }}
                        >
                          −
                        </button>
                        <input
                          id="np-packs"
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          data-vaul-no-drag="true"
                          aria-label={editingProductId ? 'Total kemasan stok' : 'Jumlah kemasan dibeli'}
                          className="catat-stepper-input tabular-nums"
                          value={packsDraft !== null ? packsDraft : String(newProdPurchasePacks)}
                          onChange={(e) => {
                            const clean = e.target.value.replace(/\D/g, '');
                            setPacksDraft(clean);
                            const nextVal = clean === '' ? 0 : Math.min(99999, Number(clean));
                            setNewProdPurchasePacks(nextVal);
                            if (editingProductId) setEditStockDirty?.(true);
                          }}
                          onBlur={() => setPacksDraft(null)}
                        />
                        <button
                          type="button"
                          className="catat-mini-step"
                          aria-label="Tambah jumlah kemasan"
                          onClick={() => {
                            setPacksDraft(null);
                            setNewProdPurchasePacks(Math.min(99999, newProdPurchasePacks + 1));
                            if (editingProductId) setEditStockDirty?.(true);
                          }}
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className={`field-group ${receiptPackSizeCheck ? 'receipt-field-attention' : ''}`}>
                      <label htmlFor="np-packsize" className="field-label" style={{ fontSize: '12px' }}>
                        Isi / Kemasan (pcs)
                      </label>
                      <div className="catat-stepper-inline" data-vaul-no-drag="true">
                        <button
                          type="button"
                          className="catat-mini-step"
                          aria-label="Kurangi isi per kemasan"
                          onClick={() => {
                            setPackSizeDraft(null);
                            setNewProdPackSize(Math.max(1, newProdPackSize - 1));
                            setReceiptPackSizeCheck?.(false);
                          }}
                        >
                          −
                        </button>
                        <input
                          id="np-packsize"
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          data-vaul-no-drag="true"
                          aria-label="Isi per kemasan (pcs)"
                          className="catat-stepper-input tabular-nums"
                          value={packSizeDraft !== null ? packSizeDraft : String(newProdPackSize)}
                          onChange={(e) => {
                            const clean = e.target.value.replace(/\D/g, '');
                            setPackSizeDraft(clean);
                            if (clean !== '') {
                              setNewProdPackSize(Math.max(1, Math.min(9999, Number(clean))));
                            }
                            setReceiptPackSizeCheck?.(false);
                          }}
                          onBlur={() => {
                            setPackSizeDraft(null);
                            if (newProdPackSize < 1) setNewProdPackSize(1);
                          }}
                        />
                        <button
                          type="button"
                          className="catat-mini-step"
                          aria-label="Tambah isi per kemasan"
                          onClick={() => {
                            setPackSizeDraft(null);
                            setNewProdPackSize(Math.min(9999, newProdPackSize + 1));
                            setReceiptPackSizeCheck?.(false);
                          }}
                        >
                          +
                        </button>
                      </div>
                      {receiptPackSizeCheck && (
                        <span className="receipt-attention-note">
                          Isi kemasan tidak tertulis di nota — cek angka ini
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="field-group" style={{ marginTop: '6px' }}>
                  <label htmlFor="np-unit" className="field-label" style={{ fontSize: '12px' }}>
                    Satuan Kemasan
                  </label>
                  <input
                    id="np-unit"
                    type="text"
                    data-vaul-no-drag="true"
                    className="field-input"
                    placeholder="Dus, Renceng, Pack, Pcs"
                    value={newProdUnit}
                    onChange={(e) => setNewProdUnit(e.target.value)}
                    style={{ width: '100%', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              {/* Harga & Modal */}
              <div className="field-group">
                <div className="new-prod-step-label">
                  <span>Harga Jual &amp; Modal</span>
                </div>

                <div className="form-row-pair">
                  <div className={`field-group ${receiptSingleMeta && !newProdSellingPrice.trim() ? 'receipt-field-required' : ''}`}>
                    <label htmlFor="np-sell" className="field-label" style={{ fontSize: '12px' }}>
                      Harga Jual (Rp/pcs) *
                    </label>
                    <CurrencyInput
                      id="np-sell"
                      value={newProdSellingPrice.replace(/\D/g, '')}
                      placeholder="Contoh: 4.000"
                      className="field-input tabular-nums"
                      aria-invalid={npSaveAttempted && npMissingSell ? 'true' : undefined}
                      onValueChange={(raw) => setNewProdSellingPrice(raw)}
                      onFocus={(e) => e.target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })}
                    />
                    {receiptSingleMeta && !newProdSellingPrice.trim() && (
                      <span className="receipt-required-hint">Isi harga jual eceran</span>
                    )}
                  </div>

                  <div className="field-group">
                    <label htmlFor="np-cost" className="field-label" style={{ fontSize: '12px' }}>
                      Modal/{packLabel} (Opsional)
                    </label>
                    <CurrencyInput
                      id="np-cost"
                      disabled={newProdIsCostUnknown}
                      value={!newProdIsCostUnknown ? newProdCostPerPack.replace(/\D/g, '') : ''}
                      placeholder={newProdIsCostUnknown ? 'Belum diketahui' : 'Boleh kosong'}
                      prefix={newProdIsCostUnknown ? '' : 'Rp '}
                      className="field-input tabular-nums"
                      onValueChange={(raw) => setNewProdCostPerPack(raw)}
                      onFocus={(e) => e.target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })}
                    />
                  </div>
                </div>

                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', minHeight: '44px', fontSize: '12px', fontWeight: 600, color: 'var(--ink)', marginTop: '2px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    data-vaul-no-drag="true"
                    checked={newProdIsCostUnknown}
                    onChange={(e) => setNewProdIsCostUnknown(e.target.checked)}
                  />
                  <span>Modal belum diketahui</span>
                </label>

                {receiptSingleMeta && !editingProductId && totalUnits > 0 && costNum !== null && costNum > 0 && setReceiptSingleSourceMoney && (
                  <div className="receipt-source-section" style={{ marginTop: '10px' }}>
                    <div className="receipt-source-head">
                      <span className="field-label" style={{ fontSize: '12px', margin: 0 }}>
                        Sumber Dana *
                      </span>
                      {!receiptSingleSourceMoney && (
                        <span className="receipt-required-hint">Pilih salah satu</span>
                      )}
                    </div>
                    <div className="biaya-source-grid" style={{ marginBottom: 0 }}>
                      <button
                        type="button"
                        className={`biaya-source-btn ${receiptSingleSourceMoney === 'SETORAN' ? 'active' : ''}`}
                        aria-pressed={receiptSingleSourceMoney === 'SETORAN'}
                        onClick={() => setReceiptSingleSourceMoney('SETORAN')}
                      >
                        <span className="biaya-source-title">Uang Laci Kasir</span>
                        <span className="biaya-source-sub">Dari uang toko</span>
                      </button>
                      <button
                        type="button"
                        className={`biaya-source-btn ${receiptSingleSourceMoney === 'PRIBADI' ? 'active' : ''}`}
                        aria-pressed={receiptSingleSourceMoney === 'PRIBADI'}
                        onClick={() => setReceiptSingleSourceMoney('PRIBADI')}
                      >
                        <span className="biaya-source-title">Modal Luar Laci</span>
                        <span className="biaya-source-sub">Uang pribadi</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="new-prod-emerald-preview">
                  <div className="new-prod-emerald-headline">
                    {!editingProductId
                      ? `${newProdPurchasePacks} ${packLabel} × ${packSizeNum} pcs = ${totalUnits} pcs`
                      : editStockDirty
                      ? `${newProdPurchasePacks} ${packLabel} × ${packSizeNum} pcs = ${totalUnits} pcs`
                      : `${editOriginalStockUnits} pcs · 1 ${packLabel} = ${packSizeNum} pcs`}
                  </div>
                  <div className="new-prod-emerald-row">
                    <span style={{ color: 'var(--muted)' }}>Modal / pcs</span>
                    <strong style={{ color: newModalPerPcs === null ? 'var(--muted)' : 'var(--ink)', fontWeight: newModalPerPcs === null ? 600 : 700 }}>
                      {newModalPerPcs === null
                        ? (newProdIsCostUnknown ? 'Belum diketahui' : 'Belum diisi')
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
                              note: 'Modal per pcs = modal kemasan ÷ isi kemasan.',
                            })}
                            label="Rincian untung produk baru"
                          />
                        </>
                      ) : (
                        <span style={{ color: 'var(--muted)' }}>
                          {sellNum > 0
                            ? (newProdIsCostUnknown ? 'Modal belum diketahui' : 'Isi modal')
                            : 'Isi harga jual'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </>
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
                  ? 'Periode tutup terkunci. Nonaktifkan sementara untuk menyembunyikan.'
                  : impact.totalLinkedCount === 0
                  ? 'Belum ada transaksi. Aman dinonaktifkan atau dihapus.'
                  : `Terkait ${impact.purchaseCount} belanja, ${impact.movementCount} cek stok, ${impact.saleCount} penjualan. Hapus akan hitung ulang setoran.`}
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
                  style={{ minHeight: '44px', fontSize: '12px', fontWeight: 700 }}
                >
                  {isProdActive ? 'Nonaktifkan Sementara' : 'Aktifkan Kembali'}
                </button>
                <button
                  type="button"
                  className="btn btn-paper katalog-danger-remove-btn"
                  disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing || impact.hasClosedPeriodHistory}
                  onClick={() => requestRemoveProducts([editingProd.id], editingProd.name)}
                  style={{ minHeight: '44px', fontSize: '12px', fontWeight: 700 }}
                >
                  <InteractiveDeleteIcon size={14} />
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
                      >
                        Pcs
                      </button>
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '8px' }}>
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
                <div className="template-chip-row" style={{ marginBottom: '12px' }}>
                  {[1, 2, 5, 10].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`template-chip-btn tabular-nums ${quickRestokQty === n ? 'active' : ''}`}
                      aria-pressed={quickRestokQty === n}
                      onClick={() => {
                        setQuickRestokQty(n);
                        updateQuickCostDefault(n, quickRestokUnit);
                      }}
                    >
                      {n} {isKemasan ? packLabel : 'pcs'}
                    </button>
                  ))}
                </div>

                <div className="restok-cost-card">
                  <div className="restok-cost-head">
                    <label htmlFor="qr-cost" style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink)' }}>
                      Total Nota Beli (Rp)
                    </label>
                    <label className="restok-cost-check-label">
                      <input
                        type="checkbox"
                        data-vaul-no-drag="true"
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
                        onFocus={(e) => e.target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })}
                      />
                      {newUnitCost !== null && (
                        <div className="tabular-nums" style={{ marginTop: '6px', fontSize: '12px', color: 'var(--muted)', fontWeight: 600 }}>
                          Modal beli batch ini: <strong style={{ color: 'var(--ink)' }}>Rp {new Intl.NumberFormat('id-ID').format(newUnitCost)}/pcs</strong>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="tag-chip-contoh restok-unknown-note">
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
                  {(() => {
                    const qrMissingCost = !quickRestokCostUnknown && parsedCost <= 0;
                    const qrIncomplete = qrMissingCost && !syncStatus.isSyncing;
                    return (
                      <button
                        type="button"
                        className={`btn btn-primary ${qrIncomplete ? 'is-incomplete' : ''}`}
                        aria-busy={syncStatus.isSyncing}
                        aria-disabled={npActionDisabled ? 'true' : undefined}
                        data-incomplete={qrIncomplete ? 'true' : undefined}
                        onClick={() => void runSaveQuickRestokGuarded(qrMissingCost)}
                        disabled={npActionDisabled}
                        style={{ minHeight: '48px', width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                      >
                        {qrIncomplete ? (
                          <SolarDangerTriangleLinear size={16} />
                        ) : (
                          <InteractiveSaveIcon size={17} active={syncStatus.isSyncing} />
                        )}
                        <span>
                          {syncStatus.isSyncing
                            ? 'Menyimpan...'
                            : qrIncomplete
                            ? 'Belum lengkap · Isi total nota beli'
                            : `Simpan Restok (+${piecesToAdd} pcs) →`}
                        </span>
                      </button>
                    );
                  })()}
                  <button
                    type="button"
                    className="btn btn-paper"
                    onClick={() => {
                      setShowQuickRestokModal(false);
                      openCatatForProduct(restokProd);
                    }}
                    style={{ minHeight: '44px', fontSize: '12px', fontWeight: 600 }}
                  >
                    Atau gabung di keranjang Catat Belanja
                  </button>
                </div>
              </>
            )}
          </ResponsiveSheet>
        );
      })()}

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
            <div className="price-check-summary-box">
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
                data-vaul-no-drag="true"
                className="field-input tabular-nums"
                placeholder={`Contoh: ${selectedProduct.sellingPricePerUnit}`}
                value={newSellingPriceInput ? formatRupiahInput(newSellingPriceInput) : ''}
                onChange={(e) => setNewSellingPriceInput(e.target.value)}
                onFocus={(e) => e.target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })}
              />
              {newSellPrice > 0 && (
                <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '4px' }}>
                  Selisih baru: <strong style={{ color: newMargin >= 0 ? 'var(--green)' : 'var(--red)' }}>Rp {new Intl.NumberFormat('id-ID').format(newMargin)} / pcs</strong>
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              {(() => {
                const pcIncomplete = newSellPrice <= 0 && !syncStatus.isSyncing;
                return (
                  <button
                    type="button"
                    className={`btn btn-primary ${pcIncomplete ? 'is-incomplete' : ''}`}
                    aria-disabled={npActionDisabled ? 'true' : undefined}
                    data-incomplete={pcIncomplete ? 'true' : undefined}
                    onClick={() => {
                      if (newSellPrice <= 0) {
                        showToast('Belum lengkap: isi harga jual baru (> Rp 0).');
                        focusFieldById('new-sell-price');
                        return;
                      }
                      handleUpdateSellingPrice(newSellPrice);
                    }}
                    disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                    style={{ minHeight: '44px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                  >
                    {pcIncomplete ? (
                      <SolarDangerTriangleLinear size={16} />
                    ) : (
                      <InteractiveSaveIcon size={16} active={syncStatus.isSyncing} />
                    )}
                    <span>
                      {syncStatus.isSyncing
                        ? 'Menyimpan...'
                        : pcIncomplete
                        ? 'Belum lengkap'
                        : 'Simpan Harga'}
                    </span>
                  </button>
                );
              })()}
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
                <SolarHistoryLinear size={28} style={{ margin: '0 auto 8px', opacity: 0.5 }} />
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
                            {!isClosed &&
                              mov.quantity === 0 &&
                              relatedSale &&
                              relatedSale.soldUnits > 0 &&
                              onOpenFixZeroStockWithDamage && (
                                <button
                                  type="button"
                                  className="sakala-companion-whisper-link"
                                  style={{ marginTop: '6px' }}
                                  disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                                  onClick={() => {
                                    setShowSavedChecksSheet(false);
                                    onOpenFixZeroStockWithDamage(mov.productId, mov.id);
                                  }}
                                >
                                  Ada yg rusak?
                                </button>
                              )}
                          </div>
                        </div>

                        {isClosed ? (
                          <span className="stok-card-locked-badge">Terkunci</span>
                        ) : (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                            <button
                              type="button"
                              className="stock-mini-btn"
                              aria-label={`Ubah sisa fisik ${summaryName}`}
                              disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                              onClick={() => {
                                setShowSavedChecksSheet(false);
                                openDirectCorrection({
                                  type: 'STOCK_COUNT',
                                  targetId: mov.id,
                                  title: `${summaryName} (sisa ${mov.quantity} pcs)`,
                                });
                              }}
                              style={{ width: '44px', height: '44px', flexShrink: 0 }}
                            >
                              <SolarPen2Linear size={16} />
                            </button>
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
                          </div>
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
    </>
  );
}
