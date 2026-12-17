import { Suspense, useDeferredValue, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { CheckSquare, ChevronDown, Pencil, Plus, ReceiptText, SlidersHorizontal, Square, X } from 'lucide-react';
import { ExpandableSearch } from '@/components/ExpandableSearch';
import { SwipeableItemCard } from '@/components/SwipeableItemCard';
import { TemporalHeadlineBar } from '@/components/TemporalHeadlineBar';
import { DuotonePackIcon } from '@/components/DuotoneIcons';
import { InteractiveDeleteIcon } from '@/components/icons/SolarIcons';
import { ProductSemanticIcon } from '@/components/ui/animated-icons';
import { BentoCardSkeleton } from '@/components/ui/BentoSkeleton';
import { useNativeGestures } from '@/hooks/useNativeGestures';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { getProductAverageUnitCost } from '@/engine/v1/engineBridge';
import { calculateCartRetailSummary, calculatePurchasePreview } from '@/engine/v1/purchase-preview';
import type { TokoSakalaPayload } from '@/storage';
import { extractPackUnitLabel, formatCatalogUnitDisplay } from '@/utils/catalogUnits';
import { getEnterTransition, getStaggerDelay } from '@/utils/motion';
import {
  formatRupiahInput,
  InfoButton,
  parseRupiahInput,
  type DetailModalState,
  type ProductItem,
  type PurchaseCartItem,
  type SyncStatusState,
} from './appShared';

const OnboardingEmptyCard = lazyWithRetry(() =>
  import('@/components/OnboardingEmptyCard').then((m) => ({ default: m.OnboardingEmptyCard }))
);
const CurrencyInput = lazyWithRetry(() =>
  import('@/components/micro/CurrencyInput').then((m) => ({ default: m.CurrencyInput }))
);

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

export interface CatatScreenProps {
  docPayload: TokoSakalaPayload;
  catalogList: ProductItem[];
  activeCatalogList: ProductItem[];
  purchaseCart: PurchaseCartItem[];
  openedCardId: string | null;
  setOpenedCardId: Dispatch<SetStateAction<string | null>>;
  cardDraftQty: number;
  setCardDraftQty: Dispatch<SetStateAction<number>>;
  cardDraftUnit: 'kemasan' | 'pcs';
  cardDraftPackType: string;
  cardDraftUnitsPerPack: number;
  setCardDraftUnitsPerPack: Dispatch<SetStateAction<number>>;
  cardDraftCostStr: string;
  setCardDraftCostStr: Dispatch<SetStateAction<string>>;
  cardDraftSourceMoney: 'SETORAN' | 'PRIBADI';
  setCardDraftSourceMoney: Dispatch<SetStateAction<'SETORAN' | 'PRIBADI'>>;
  cardValidationError: string | null;
  setCardValidationError: Dispatch<SetStateAction<string | null>>;
  catatCategory: string;
  catatSort: 'default' | 'alphabetical';
  catatSearch: string;
  setCatatSearch: Dispatch<SetStateAction<string>>;
  catatSearchExpanded?: boolean;
  setCatatSearchExpanded?: Dispatch<SetStateAction<boolean>>;
  showCatatFilterSheet: boolean;
  setShowCatatFilterSheet: Dispatch<SetStateAction<boolean>>;
  catatMultiSelect: boolean;
  setCatatMultiSelect: Dispatch<SetStateAction<boolean>>;
  selectedCartIds: Set<string>;
  setSelectedCartIds: Dispatch<SetStateAction<Set<string>>>;
  catatAsOfIso: string | null;
  liveClockIso?: string;
  serverDataLoaded: boolean;
  syncStatus: SyncStatusState;
  setShowPackPickerSheet: Dispatch<SetStateAction<boolean>>;
  setDetailModal: Dispatch<SetStateAction<DetailModalState | null>>;
  openAddProductModal: () => void;
  onOpenReceiptScanner?: () => void;
  handleLoadSampleData: () => Promise<void> | void;
  handleCatatTemporalChange: (nextIso: string | null) => void;
  handleOpenProductCard: (prod: ProductItem) => void;
  handleCardQtyStep: (delta: number, prod: ProductItem) => void;
  handleCardQtyChange: (newQty: number, prod: ProductItem) => void;
  handleCardUnitChange: (newUnit: 'kemasan' | 'pcs', prod: ProductItem) => void;
  handleAddOrUpdateCart: (prod: ProductItem) => void;
  requestRemoveCartItems: (productIds: string[], label?: string) => void;
  quickRemoveCartItemWithUndo: (productId: string, label?: string) => void;
  showToast: (message: string) => void;
}

export function CatatScreen({
  docPayload,
  catalogList,
  activeCatalogList,
  purchaseCart,
  openedCardId,
  setOpenedCardId,
  cardDraftQty,
  setCardDraftQty,
  cardDraftUnit,
  cardDraftPackType,
  cardDraftUnitsPerPack,
  setCardDraftUnitsPerPack,
  cardDraftCostStr,
  setCardDraftCostStr,
  cardDraftSourceMoney,
  setCardDraftSourceMoney,
  cardValidationError,
  setCardValidationError,
  catatCategory,
  catatSort,
  catatSearch,
  setCatatSearch,
  catatSearchExpanded,
  setCatatSearchExpanded,
  showCatatFilterSheet,
  setShowCatatFilterSheet,
  catatMultiSelect,
  setCatatMultiSelect,
  selectedCartIds,
  setSelectedCartIds,
  catatAsOfIso,
  liveClockIso,
  serverDataLoaded,
  syncStatus,
  setShowPackPickerSheet,
  setDetailModal,
  openAddProductModal,
  onOpenReceiptScanner,
  handleLoadSampleData,
  handleCatatTemporalChange,
  handleOpenProductCard,
  handleCardQtyStep,
  handleCardQtyChange,
  handleCardUnitChange,
  handleAddOrUpdateCart,
  requestRemoveCartItems,
  quickRemoveCartItemWithUndo,
  showToast,
}: CatatScreenProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const [localSearchExpanded, setLocalSearchExpanded] = useState(false);
  const resolvedSearchExpanded = catatSearchExpanded ?? localSearchExpanded;
  const resolvedSetSearchExpanded = setCatatSearchExpanded ?? setLocalSearchExpanded;
  const deferredCatatSearch = useDeferredValue(catatSearch);

  const catatFilterCount =
    (catatCategory !== 'Semua' ? 1 : 0) +
    (catatSort !== 'default' ? 1 : 0);

  return (
    <div style={{ paddingBottom: purchaseCart.length > 0 ? 'calc(144px + env(safe-area-inset-bottom, 0px))' : '24px' }}>
      {activeCatalogList.length === 0 ? (
        <Suspense fallback={<BentoCardSkeleton minHeight={120} />}>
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

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
            <h2 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>Pilih barang ({activeCatalogList.length})</h2>
            <div className="catat-screen-utility-row" role="group" aria-label="Aksi cepat katalog belanja">
              <motion.button
                type="button"
                className="catat-screen-utility-btn is-toko-green"
                initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={getEnterTransition(prefersReduced, getStaggerDelay(0))}
                whileTap={!prefersReduced ? { scale: 0.965 } : undefined}
                onClick={openAddProductModal}
              >
                <Plus size={15} strokeWidth={2.1} aria-hidden="true" />
                <span>Produk Baru</span>
              </motion.button>
              {onOpenReceiptScanner && (
                <motion.button
                  type="button"
                  className="catat-screen-utility-btn"
                  initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={getEnterTransition(prefersReduced, getStaggerDelay(1))}
                  whileTap={!prefersReduced ? { scale: 0.965 } : undefined}
                  onClick={onOpenReceiptScanner}
                >
                  <ReceiptText size={15} strokeWidth={1.85} aria-hidden="true" />
                  <span>Baca Nota</span>
                </motion.button>
              )}
            </div>
          </div>

          {/* Compact Utility Bar: ExpandableSearch + Badge Filter + Multi-select */}
          <div className={`native-utility-toolbar ${resolvedSearchExpanded ? 'is-search-expanded' : ''}`}>
            <ExpandableSearch
              value={catatSearch}
              onChange={setCatatSearch}
              onExpandedChange={resolvedSetSearchExpanded}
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

          {/* Product Selection List with Inline Card Expansion & Structured Pack Calculator */}
          <div className="product-select-list" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {(() => {
              const filteredCatalog = activeCatalogList
                .filter((p) => {
                  const matchCat = catatCategory === 'Semua' || p.category === catatCategory;
                  const matchQuery = p.name.toLowerCase().includes(deferredCatatSearch.toLowerCase());
                  return matchCat && matchQuery;
                })
                .sort((a, b) => {
                  if (catatSort === 'alphabetical') return a.name.localeCompare(b.name, 'id-ID');
                  return 0;
                });

              if (filteredCatalog.length === 0) {
                return (
                  <div className="catat-empty-catalog-box">
                    <span>Tidak ada barang yang cocok dengan pencarian atau filter saat ini.</span>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                      {catatSearch.trim().length > 0 && (
                        <button
                          type="button"
                          className="btn btn-paper"
                          onClick={() => setCatatSearch('')}
                        >
                          Hapus Pencarian
                        </button>
                      )}
                      {catatFilterCount > 0 && (
                        <button
                          type="button"
                          className="btn btn-paper"
                          onClick={() => setShowCatatFilterSheet(true)}
                        >
                          Ubah Filter
                        </button>
                      )}
                    </div>
                  </div>
                );
              }

              return filteredCatalog.map((item) => {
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
                      <article
                        id={`prod-card-${item.id}`}
                        className={`product-select-card ${cartItem ? 'in-cart' : ''}`}
                      >
                        {catatMultiSelect && cartItem && (
                          <input
                            type="checkbox"
                            className="bulk-select-checkbox"
                            checked={isCartSelected}
                            aria-label={`Pilih ${item.name} di keranjang`}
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
                        <button
                          type="button"
                          className="product-select-card-trigger"
                          onClick={() => handleOpenProductCard(item)}
                        >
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
                        </button>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                          {cartItem && (
                            <button
                              type="button"
                              aria-label={`Hapus ${item.name} dari keranjang`}
                              onClick={() => requestRemoveCartItems([item.id], item.name)}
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
                            onClick={() => handleOpenProductCard(item)}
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
                      </article>
                    </SwipeableItemCard>
                  );
                }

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
                        aria-label={`Tutup kartu ${item.name}`}
                        style={{
                          width: '44px',
                          height: '44px',
                          display: 'grid',
                          placeItems: 'center',
                          background: 'transparent',
                          border: 'none',
                          color: 'var(--ink)',
                          cursor: 'pointer',
                        }}
                      >
                        <X size={18} strokeWidth={2.2} aria-hidden="true" />
                      </button>
                    </div>

                    {/* 1. Kemasan & Isi per Kemasan */}
                    <div className="pack-calc-grid">
                      <div>
                        <span style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                          Jenis Kemasan
                        </span>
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
                        <label htmlFor={`isi-kemasan-${item.id}`} style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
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

                    {/* 2. Jumlah Kemasan / Satuan */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                      <div>
                        <label htmlFor={`qty-kemasan-${item.id}`} style={{ fontSize: '12px', fontWeight: 700, display: 'block' }}>
                          Jumlah ({cardDraftPackType})
                        </label>
                        <span className="tabular-nums" style={{ fontSize: '12px', fontWeight: 700, color: 'var(--green)' }}>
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
                          id={`qty-kemasan-${item.id}`}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          aria-label={`Jumlah ${cardDraftPackType} untuk ${item.name}`}
                          className="catat-screen-qty-input tabular-nums"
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
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '12px', fontWeight: 700 }}>Mode Hitung</span>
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

                    {/* 3. Baris Total nota */}
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                        <label htmlFor={`cost-nota-${item.id}`} style={{ fontSize: '12px', fontWeight: 700 }}>Total nota</label>
                        <span style={{ fontSize: '12px', color: 'var(--muted)' }}>Awalan Rp</span>
                      </div>
                      <Suspense fallback={<input id={`cost-nota-${item.id}`} type="text" inputMode="numeric" aria-label="Total nota" className="field-input tabular-nums" disabled placeholder="Contoh: Rp 240.000" />}>
                        <CurrencyInput
                          id={`cost-nota-${item.id}`}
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
                            aria-pressed={totalCost === presetAmt}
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
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '12px', fontWeight: 700 }}>Sumber uang</span>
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

                    {/* 6. Tombol Aksi */}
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
              });
            })()}
          </div>
        </>
      )}
    </div>
  );
}
