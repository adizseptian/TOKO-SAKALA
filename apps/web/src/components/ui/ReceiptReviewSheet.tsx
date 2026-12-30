import { SolarDangerTriangleLinear, SolarGalleryOffLinear, SolarPen2Linear, SolarShopLinear, SolarSignalZeroLinear } from '../icons/SolarFocusIcons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Contrast, Loader2, PackagePlus, Plus, RotateCw, Sparkles } from 'lucide-react';
import { ResponsiveSheet } from '@/components/ResponsiveSheet';
import { InteractiveDeleteIcon, InteractiveSaveIcon } from '@/components/icons/SolarIcons';
import { CurrencyInput } from '@/components/micro/CurrencyInput';
import { OdometerCounter, OdometerStepper } from '@/components/micro/OdometerStepper';
import { SearchableCombobox, type ComboboxOption } from '@/components/micro/SearchableCombobox';
import { CategoryBadge25D, DuotonePackIcon } from '@/components/DuotoneIcons';
import { ProductSemanticIcon } from '@/components/ui/animated-icons';
import { ReceiptScanTrigger } from '@/components/ui/ReceiptScanTrigger';
import { SakalaCompanionSpot } from '@/components/ui/SakalaCompanionSpot';
import { PRODUCT_CATEGORIES, type ProductCategory, type TokoSakalaPayload } from '@/storage/types';
import { extractPackUnitLabel } from '@/utils/catalogUnits';
import { toLocalDateKey } from '@/utils/localDate';
import {
  getEnterTransition,
  getExitTransition,
  getStaggerDelay,
  prefersReducedMotion,
  SAKALA_DURATIONS,
  SAKALA_EASE_OUT,
} from '@/utils/motion';
import {
  cleanupReceiptDraft,
  type ReceiptImageDraft,
  type ReceiptRotationDeg,
} from '@/utils/receiptImageOptimizer';
import {
  RECEIPT_PACKAGING_OPTIONS,
  buildReceiptSavePayload,
  computeDraftGrandTotalMismatch,
  computeModalPerPcsWithCore,
  computeRowMathMismatch,
  createBlankReceiptDraftItem,
  findBestCatalogMatch,
  getDefaultEmojiForCategory,
  normalizeReceiptPackaging,
  type ReceiptCatalogProduct,
  type ReceiptDraftItem,
  type ReceiptPackagingLabel,
  type ReceiptReviewDraft,
  type ReceiptSaveResult,
  type ReceiptWeekday,
} from '@/utils/receiptParser';
import {
  processReceiptImageSource,
  type ReceiptProcessResult,
} from '@/utils/receiptPipeline';

export interface ReceiptReviewSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialDraft: ReceiptReviewDraft | null;
  initialImageDraft: ReceiptImageDraft | null;
  catalog: readonly ReceiptCatalogProduct[];
  currentPayload: TokoSakalaPayload;
  canMutate: boolean;
  isSyncing: boolean;
  onSaveReceipt: (result: ReceiptSaveResult, draft: ReceiptReviewDraft) => Promise<boolean>;
  onToast: (message: string) => void;
}

const WEEKDAYS: readonly ReceiptWeekday[] = [
  'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu',
];

const fmtId = (n: number) => new Intl.NumberFormat('id-ID').format(Math.max(0, Math.round(n)));

export function ReceiptReviewSheet({
  open,
  onOpenChange,
  initialDraft,
  initialImageDraft,
  catalog,
  currentPayload,
  canMutate,
  isSyncing,
  onSaveReceipt,
  onToast,
}: ReceiptReviewSheetProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const [draft, setDraft] = useState<ReceiptReviewDraft | null>(initialDraft);
  const [imageDraft, setImageDraft] = useState<ReceiptImageDraft | null>(initialImageDraft);
  const [showImagePreview, setShowImagePreview] = useState(false);
  const [reprocessStage, setReprocessStage] = useState<string | null>(null);
  const [isManualDraft, setIsManualDraft] = useState(false);
  const [showNotaAdjustments, setShowNotaAdjustments] = useState(false);
  const [expandedExtraPcsIds, setExpandedExtraPcsIds] = useState<Record<string, boolean>>({});
  const [itemViewFilter, setItemViewFilter] = useState<'ALL' | 'REVIEW'>('ALL');
  const latestImageDraftRef = useRef<ReceiptImageDraft | null>(initialImageDraft);
  latestImageDraftRef.current = imageDraft;
  const isSubmittingRef = useRef(false);

  const activeCatalog = useMemo(
    () => catalog.filter((p) => p.active !== false),
    [catalog],
  );

  const catalogComboboxOptions = useMemo<ComboboxOption[]>(() => {
    return activeCatalog.map((prod) => ({
      value: prod.id,
      label: prod.name,
      meta: `${prod.category} · Jual Rp ${fmtId(prod.sellingPricePerUnit)}/pcs`,
      category: prod.category,
      iconName: prod.name,
      rightMeta:
        prod.packSize > 1
          ? `${extractPackUnitLabel(prod.unit)} (${prod.packSize})`
          : 'Ecer (1)',
    }));
  }, [activeCatalog]);

  const syncItemWithCatalogProduct = (
    prev: ReceiptDraftItem,
    picked: ReceiptCatalogProduct,
  ): ReceiptDraftItem => {
    const normPack = normalizeReceiptPackaging(picked.unit, picked.packSize, true);
    return {
      ...prev,
      mode: 'RESTOCK',
      matchedProductId: picked.id,
      namaProduk: picked.name,
      kategori: picked.category,
      ikonEmoji: picked.icon || getDefaultEmojiForCategory(picked.category),
      kemasanPreset: normPack.preset,
      isiPerKemasanPcs: normPack.isiPerKemasanPcs,
      extraLoosePcs: normPack.preset === 'Eceran (1 pcs)' ? 0 : prev.extraLoosePcs,
      needsPackSizeCheck: false,
      hargaJualPerPcs: picked.sellingPricePerUnit,
    };
  };

  // Sync incoming draft when opened
  useEffect(() => {
    if (open) {
      setDraft(initialDraft);
      setImageDraft(initialImageDraft);
      setShowImagePreview(false);
      setReprocessStage(null);
      setIsManualDraft(false);
      setShowNotaAdjustments(Boolean(initialDraft?.discountNota || initialDraft?.extraFeeNota));
      setExpandedExtraPcsIds({});
      setItemViewFilter('ALL');
    }
  }, [open, initialDraft, initialImageDraft]);

  // Process & Discard Policy: Always clean up ephemeral WebP/Blob memory when sheet closes or unmounts
  useEffect(() => {
    if (!open && imageDraft) {
      cleanupReceiptDraft(imageDraft);
      setImageDraft(null);
    }
  }, [open, imageDraft]);

  useEffect(() => {
    return () => {
      cleanupReceiptDraft(latestImageDraftRef.current);
    };
  }, []);

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      cleanupReceiptDraft(imageDraft);
      setImageDraft(null);
      setDraft(null);
      setShowImagePreview(false);
      setReprocessStage(null);
      setIsManualDraft(false);
    }
    onOpenChange(nextOpen);
  };

  const handleScanComplete = (result: ReceiptProcessResult) => {
    if (imageDraft && imageDraft.id !== result.imageDraft?.id) {
      cleanupReceiptDraft(imageDraft);
    }
    const existingManualItems =
      isManualDraft && draft
        ? draft.items.filter((row) => row.namaProduk.trim().length > 0 || (row.modalPerKemasan ?? 0) > 0)
        : [];
    setIsManualDraft(false);
    setImageDraft(result.imageDraft);
    setShowNotaAdjustments(Boolean(result.draft.discountNota || result.draft.extraFeeNota));
    setExpandedExtraPcsIds({});
    setItemViewFilter('ALL');
    if (result.draft.items.length === 0) {
      setDraft({
        ...result.draft,
        items: existingManualItems.length > 0 ? existingManualItems : [createBlankReceiptDraftItem(0)],
      });
    } else if (existingManualItems.length > 0) {
      setDraft({
        ...result.draft,
        items: [...result.draft.items, ...existingManualItems],
      });
    } else {
      setDraft(result.draft);
    }
    onToast(result.statusMessage);
  };

  const handleReprocessImage = async (nextOpts: { rotationDeg: ReceiptRotationDeg; grayscale: boolean }) => {
    if (!imageDraft?.sourceBlob || reprocessStage || isSyncing) return;
    const sourceBlob = imageDraft.sourceBlob;
    setReprocessStage(
      nextOpts.rotationDeg !== imageDraft.rotationDeg
        ? 'Memutar & membaca ulang nota...'
        : nextOpts.grayscale
          ? 'Meningkatkan kontras hitam-putih...'
          : 'Membaca ulang dengan warna asli...',
    );
    try {
      const result = await processReceiptImageSource(sourceBlob, catalog, setReprocessStage, nextOpts);
      cleanupReceiptDraft(imageDraft);
      setImageDraft(result.imageDraft);
      setDraft((prev) => ({
        ...(result.draft.items.length > 0 ? result.draft : { ...result.draft, items: [createBlankReceiptDraftItem(0)] }),
        sourceMoney: prev?.sourceMoney ?? result.draft.sourceMoney,
      }));
      onToast(result.statusMessage);
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Gagal terbaca — coba foto lebih terang atau isi manual.');
    } finally {
      setReprocessStage(null);
    }
  };

  const updateItem = (itemId: string, updater: (prev: ReceiptDraftItem) => ReceiptDraftItem) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((item) => {
          if (item.id !== itemId) return item;
          const updated = updater(item);
          const mismatch = computeRowMathMismatch(
            updated.jumlahKemasanDibeli,
            updated.modalPerKemasan,
            updated.subtotalDariNota,
            updated.isFreeBonus,
          );
          return {
            ...updated,
            mathMismatchReason: mismatch,
            needsReview: Boolean(
              mismatch !== null ||
              updated.needsThousandsSuggestion ||
              (!updated.isFreeBonus && !updated.isCostUnknown && updated.modalPerKemasan === null),
            ),
          };
        }),
      };
    });
  };

  const summary = useMemo(() => {
    if (!draft) {
      return {
        totalItems: 0,
        totalPieces: 0,
        totalCost: 0,
        newProductsCount: 0,
        reviewCount: 0,
        readyItemsCount: 0,
        grandMismatch: false,
      };
    }
    let totalPieces = 0;
    let itemsCost = 0;
    let newProductsCount = 0;
    let reviewCount = 0;
    let readyItemsCount = 0;
    for (const item of draft.items) {
      const isi = item.kemasanPreset === 'Eceran (1 pcs)' ? 1 : Math.max(1, item.isiPerKemasanPcs);
      const extraPcs = item.kemasanPreset === 'Eceran (1 pcs)' ? 0 : Math.max(0, item.extraLoosePcs || 0);
      totalPieces += Math.max(1, item.jumlahKemasanDibeli) * isi + extraPcs;
      if (!item.isCostUnknown && !item.isFreeBonus && item.modalPerKemasan && item.modalPerKemasan > 0) {
        const qty = Math.max(1, item.jumlahKemasanDibeli);
        const bulkCost = qty * Math.round(item.modalPerKemasan);
        const looseCost = extraPcs > 0 ? Math.round((item.modalPerKemasan / isi) * extraPcs) : 0;
        itemsCost += bulkCost + looseCost;
      }
      if (item.mode === 'NEW_PRODUCT') newProductsCount += 1;
      const flagged = Boolean(item.needsReview || item.mathMismatchReason);
      if (flagged) {
        reviewCount += 1;
      } else if (
        item.namaProduk.trim().length > 0 &&
        !(item.mode === 'NEW_PRODUCT' && (!item.hargaJualPerPcs || item.hargaJualPerPcs <= 0))
      ) {
        readyItemsCount += 1;
      }
    }
    const totalCost = Math.max(0, itemsCost - (draft.discountNota ?? 0) + (draft.extraFeeNota ?? 0));
    return {
      totalItems: draft.items.length,
      totalPieces,
      totalCost,
      newProductsCount,
      reviewCount,
      readyItemsCount,
      grandMismatch: computeDraftGrandTotalMismatch(
        draft.items,
        draft.grandTotalNota,
        draft.discountNota,
        draft.extraFeeNota,
      ),
    };
  }, [draft]);

  const receiptMissingInfo = useMemo<{
    ctaLabel: string;
    toastMessage: string;
    focusSelector?: string;
  } | null>(() => {
    if (!draft) return null;
    if (!draft.sourceMoney) {
      return {
        ctaLabel: 'Belum lengkap · Pilih sumber dana',
        toastMessage: 'Belum lengkap: pilih Sumber Dana Belanja dulu (Uang Laci Kasir atau Modal Luar Laci).',
        focusSelector: '.receipt-source-section button',
      };
    }
    if (draft.items.length === 0) {
      return {
        ctaLabel: 'Belum lengkap · Tambah item nota',
        toastMessage: 'Belum lengkap: tambahkan minimal 1 barang nota sebelum menyimpan.',
        focusSelector: '.receipt-add-row-btn',
      };
    }
    for (let i = 0; i < draft.items.length; i += 1) {
      const it = draft.items[i];
      if (!it.namaProduk.trim()) {
        return {
          ctaLabel: 'Belum lengkap · Isi nama barang',
          toastMessage: `Belum lengkap: isi nama barang pada baris #${i + 1}.`,
          focusSelector: `#rcpt-name-${it.id}`,
        };
      }
      if (it.mode === 'RESTOCK' && !it.matchedProductId) {
        return {
          ctaLabel: 'Belum lengkap · Pilih produk katalog',
          toastMessage: `Belum lengkap: pilih produk katalog pada baris #${i + 1}.`,
          focusSelector: `#rcpt-cat-${it.id}`,
        };
      }
      const normName = it.namaProduk.trim().toLowerCase();
      const linkedBonus =
        it.isFreeBonus &&
        Boolean(normName) &&
        draft.items.some(
          (other, otherIdx) =>
            otherIdx !== i && !other.isFreeBonus && other.namaProduk.trim().toLowerCase() === normName,
        );
      if (it.mode === 'NEW_PRODUCT' && !linkedBonus && (!it.hargaJualPerPcs || it.hargaJualPerPcs <= 0)) {
        return {
          ctaLabel: 'Belum lengkap · Isi harga jual',
          toastMessage: `Belum lengkap: isi Harga Jual (Rp/pcs) * untuk "${it.namaProduk || `baris #${i + 1}`}".`,
          focusSelector: `#rcpt-sell-${it.id}`,
        };
      }
    }
    return null;
  }, [draft]);

  const handleSave = async () => {
    if (!draft) return;
    if (!canMutate || isSyncing || isSubmittingRef.current) return;

    if (receiptMissingInfo) {
      onToast(receiptMissingInfo.toastMessage);
      if (receiptMissingInfo.focusSelector && typeof document !== 'undefined') {
        const target = document.querySelector(receiptMissingInfo.focusSelector) as HTMLElement | null;
        if (target) {
          target.focus();
          target.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' });
        }
      }
      return;
    }

    isSubmittingRef.current = true;
    try {
      const todayKey = toLocalDateKey();
      const dateKey = draft.receiptDateKey && draft.receiptDateKey <= todayKey
        ? draft.receiptDateKey
        : todayKey;
      const occurredAtIso =
        dateKey === todayKey
          ? new Date().toISOString()
          : new Date(`${dateKey}T12:00:00`).toISOString();

      const built = buildReceiptSavePayload({
        draft,
        currentPayload,
        catalog,
        occurredAtIso,
      });

      const saved = await onSaveReceipt(built, draft);
      if (saved) {
        cleanupReceiptDraft(imageDraft);
        setImageDraft(null);
        setDraft(null);
        onOpenChange(false);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg === 'SOURCE_MONEY_REQUIRED') {
        onToast('Pilih sumber uang belanja (Uang Laci Kasir atau Modal Luar Laci).');
      } else if (msg.startsWith('EMPTY_PRODUCT_NAME:')) {
        onToast(`Isi nama produk pada baris #${msg.split(':')[1]}.`);
      } else if (msg.startsWith('DUPLICATE_PRODUCT_NAME:')) {
        onToast(`Nama produk "${msg.split(':')[1]}" sudah ada. Pilih Cocok Katalog (Restock) atau ubah nama.`);
      } else if (msg.startsWith('MISSING_SELLING_PRICE:')) {
        onToast(`Isi Harga Jual (Rp/pcs) * untuk produk baru "${msg.split(':')[1]}".`);
      } else if (msg.startsWith('INVALID_DISCOUNT_AMOUNT:')) {
        onToast(`Isi nominal potongan diskon untuk "${msg.split(':')[1]}".`);
      } else if (msg.startsWith('MISSING_MATCHED_PRODUCT:')) {
        onToast(`Pilih produk katalog untuk baris restok "${msg.split(':')[1]}".`);
      } else {
        onToast('Periksa isian item nota lalu coba simpan lagi.');
      }
    } finally {
      isSubmittingRef.current = false;
    }
  };

  const isReceiptIncompleteActive = Boolean(receiptMissingInfo) && canMutate && !isSyncing;

  const footer = draft ? (
    <div className="receipt-review-footer">
      <div className="receipt-review-footer-summary tabular-nums">
        <span>
          {summary.totalItems} item · +{fmtId(summary.totalPieces)} pcs
          {summary.newProductsCount > 0 ? ` · ${summary.newProductsCount} produk baru` : ''}
        </span>
        <strong>
          Total <OdometerCounter prefix="Rp " value={summary.totalCost} />
        </strong>
      </div>
      <div className="receipt-review-footer-actions">
        <button
          type="button"
          className="btn btn-paper receipt-footer-cancel"
          onClick={() => handleClose(false)}
        >
          Tutup
        </button>
        <button
          type="button"
          className={`btn btn-primary receipt-footer-save ${isReceiptIncompleteActive ? 'is-incomplete' : ''}`}
          aria-busy={isSyncing}
          aria-disabled={!canMutate || isSyncing ? 'true' : undefined}
          data-incomplete={isReceiptIncompleteActive ? 'true' : undefined}
          disabled={!canMutate || isSyncing}
          onClick={() => void handleSave()}
        >
          {isReceiptIncompleteActive ? (
            <SolarDangerTriangleLinear size={16} />
          ) : (
            <InteractiveSaveIcon size={17} active={isSyncing} />
          )}
          <span>
            {isSyncing
              ? 'Menyimpan...'
              : isReceiptIncompleteActive && receiptMissingInfo
                ? receiptMissingInfo.ctaLabel
                : summary.newProductsCount > 0
                  ? 'Simpan Belanja & Produk Baru'
                  : 'Simpan Belanja Nota'}
          </span>
        </button>
      </div>
    </div>
  ) : undefined;

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={handleClose}
      title={draft ? 'Tinjauan & Edit Nota Belanja' : 'Baca Nota / Struk Belanja'}
      description={
        draft
          ? 'Semua hasil scan dapat diedit manual penuh sebelum masuk katalog dan kas toko.'
          : 'Foto nota atau pilih dari galeri — foto otomatis dihapus dari memori setelah selesai.'
      }
      snapPoints={[0.92, 0.98]}
      zIndex={12050}
      footer={footer}
    >
      <div className="receipt-sheet-stack">
        {!draft ? (
          <div className="receipt-capture-landing">
            <ReceiptScanTrigger
              catalog={catalog}
              disabled={isSyncing}
              onScanResult={handleScanComplete}
              onError={onToast}
            />

            <button
              type="button"
              className="btn btn-paper receipt-manual-start-btn"
              onClick={() => {
                setIsManualDraft(true);
                setShowNotaAdjustments(false);
                setDraft({
                  sourceProvider: 'text',
                  extractionSource: 'local-offline',
                  averageConfidence: 1,
                  fallbackTriggered: false,
                  fallbackReason: null,
                  parseNotice: null,
                  supplierName: '',
                  receiptDateKey: toLocalDateKey(),
                  sourceMoney: null,
                  grandTotalNota: null,
                  discountNota: null,
                  extraFeeNota: null,
                  items: [createBlankReceiptDraftItem(0)],
                });
              }}
            >
              <Plus size={16} aria-hidden="true" />
              <span>Input Nota Manual Tanpa Scan</span>
            </button>
          </div>
        ) : (
          <>
            {/* Ephemeral RAM-only WebP preview banner + Rotate/Contrast tools */}
            {imageDraft?.previewObjectUrl && (
              <div className="receipt-memory-card">
                <div className="receipt-memory-banner">
                  <button
                    type="button"
                    className="receipt-thumb-btn"
                    onClick={() => setShowImagePreview((p) => !p)}
                    aria-expanded={showImagePreview}
                    aria-label={showImagePreview ? 'Tutup pratinjau foto nota' : 'Lihat pratinjau foto nota sementara'}
                  >
                    <img
                      src={imageDraft.previewObjectUrl}
                      alt="Pratinjau nota sementara"
                      decoding="async"
                      className="receipt-thumb-img"
                    />
                  </button>
                  <div className="receipt-memory-meta">
                    <strong className="tabular-nums">
                      Foto Sementara ({Math.max(1, Math.round(imageDraft.compressedBytes / 1024))} KB WebP
                      {(imageDraft.tiles?.length ?? 0) > 1 ? ` · ${imageDraft.tiles!.length} bagian` : ''})
                    </strong>
                    <span>WebP Sementara · Otomatis dihapus setelah simpan.</span>
                  </div>
                  <button
                    type="button"
                    className="receipt-discard-photo-btn"
                    aria-label="Buang foto sementara dari memori"
                    onClick={() => {
                      cleanupReceiptDraft(imageDraft);
                      setImageDraft(null);
                      setShowImagePreview(false);
                      onToast('Foto sementara dibuang dari memori.');
                    }}
                  >
                    <SolarGalleryOffLinear size={16} />
                    <span>Buang</span>
                  </button>
                </div>

                {imageDraft.sourceBlob && (
                  <div className="receipt-memory-tools">
                    {reprocessStage ? (
                      <div className="receipt-busy-banner" style={{ width: '100%' }} role="status" aria-live="polite">
                        <Loader2 size={15} className="receipt-spin-icon" aria-hidden="true" />
                        <span>{reprocessStage}</span>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="receipt-tool-btn"
                          disabled={isSyncing}
                          onClick={() =>
                            void handleReprocessImage({
                              rotationDeg: (((imageDraft.rotationDeg + 90) % 360) as ReceiptRotationDeg),
                              grayscale: imageDraft.grayscale,
                            })
                          }
                        >
                          <RotateCw size={15} aria-hidden="true" />
                          <span>Putar 90°</span>
                        </button>
                        <button
                          type="button"
                          className={`receipt-tool-btn ${!imageDraft.grayscale ? 'is-active' : ''}`}
                          disabled={isSyncing}
                          aria-pressed={!imageDraft.grayscale}
                          onClick={() =>
                            void handleReprocessImage({
                              rotationDeg: imageDraft.rotationDeg,
                              grayscale: !imageDraft.grayscale,
                            })
                          }
                        >
                          <Contrast size={15} aria-hidden="true" />
                          <span>{imageDraft.grayscale ? 'Coba Warna Asli' : 'Mode Hitam-Putih'}</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            {showImagePreview && imageDraft?.previewObjectUrl && (
              <div className="receipt-expanded-preview">
                <img
                  src={imageDraft.previewObjectUrl}
                  alt="Pratinjau lengkap nota belanja sementara"
                  decoding="async"
                />
              </div>
            )}

            {/* Rescan shortcut */}
            <ReceiptScanTrigger
              compact
              catalog={catalog}
              disabled={isSyncing || Boolean(reprocessStage)}
              onScanResult={handleScanComplete}
              onError={onToast}
            />

            {/* 4-Step Compact Flow Indicator + Goal-Gradient Readiness */}
            {(() => {
              const allChecksReady = summary.reviewCount === 0 && Boolean(draft.sourceMoney) && draft.items.length > 0;
              const totalChecklist = Math.max(1, summary.totalItems + 1);
              const readyCount = summary.readyItemsCount + (draft.sourceMoney ? 1 : 0);
              const readinessPct = Math.round((readyCount / totalChecklist) * 100);
              return (
                <>
                  <div className="receipt-step-strip" aria-label="Tahapan baca struk">
                    <span className="receipt-step-pill is-done">1. Foto</span>
                    <span className="receipt-step-sep" aria-hidden="true">→</span>
                    <span className="receipt-step-pill is-done">2. Baca</span>
                    <span className="receipt-step-sep" aria-hidden="true">→</span>
                    <span className={`receipt-step-pill ${allChecksReady ? 'is-done' : 'is-active'}`}>3. Cek</span>
                    <span className="receipt-step-sep" aria-hidden="true">→</span>
                    <span className={`receipt-step-pill ${allChecksReady ? 'is-active' : ''}`}>4. Simpan</span>
                  </div>
                  <div className="ux-progress-strip" aria-label="Kemajuan pengecekan nota">
                    <div className="ux-progress-head">
                      <span>Kesiapan simpan ({readyCount}/{totalChecklist})</span>
                      <span className={`ux-progress-sub ${allChecksReady ? 'is-ready' : summary.reviewCount > 0 ? 'is-attention' : ''}`}>
                        {allChecksReady ? '100% siap simpan' : `${readinessPct}%`}
                      </span>
                    </div>
                    <div className="ux-progress-track" aria-hidden="true">
                      <motion.div
                        className={`ux-progress-fill ${allChecksReady ? 'is-ready' : ''}`}
                        initial={false}
                        animate={{ scaleX: Math.max(0.18, readinessPct / 100) }}
                        transition={
                          prefersReduced
                            ? { duration: SAKALA_DURATIONS.fade, ease: 'easeOut' }
                            : { duration: 0.24, ease: SAKALA_EASE_OUT }
                        }
                        style={{ width: '100%', transformOrigin: 'left center' }}
                      />
                    </div>
                  </div>
                </>
              );
            })()}

            {/* Contextual SAKA Penunjuk Nota (Quiet Threshold: only shown when attention needed) */}
            {(() => {
              const allReady = !receiptMissingInfo && summary.reviewCount === 0 && !summary.grandMismatch && draft.items.length > 0;
              if (allReady) return null;

              const tips: string[] = [];
              if (receiptMissingInfo) {
                tips.push(receiptMissingInfo.toastMessage);
              }
              if (summary.reviewCount > 0) {
                tips.push(
                  `Ada ${summary.reviewCount} baris nota yang angka atau isinya perlu diperiksa ulang sebelum simpan.`,
                );
              }
              if (summary.grandMismatch) {
                tips.push('Total nota sedikit berbeda dengan jumlah per baris — cek lagi diskon/biaya nota ya.');
              }
              if (tips.length === 0) {
                tips.push('Periksa nama barang, jumlah kemasan, dan harga jual sebelum menyimpan nota.');
              }

              return (
                <SakalaCompanionSpot
                  variant="strip"
                  mood="nudge"
                  tone="warning"
                  size={36}
                  kicker="Penunjuk Nota"
                  tips={tips}
                  action={
                    summary.reviewCount > 0 && itemViewFilter !== 'REVIEW' ? (
                      <button
                        type="button"
                        className="sakala-companion-strip-btn"
                        onClick={() => setItemViewFilter('REVIEW')}
                      >
                        Baris Cek ({summary.reviewCount})
                      </button>
                    ) : receiptMissingInfo?.focusSelector ? (
                      <button
                        type="button"
                        className="sakala-companion-strip-btn"
                        onClick={() => {
                          if (typeof document === 'undefined' || !receiptMissingInfo.focusSelector) return;
                          const target = document.querySelector(receiptMissingInfo.focusSelector) as HTMLElement | null;
                          if (target) {
                            target.focus();
                            target.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' });
                          }
                        }}
                      >
                        Fokus Bagian
                      </button>
                    ) : undefined
                  }
                />
              );
            })()}

            {/* Nota Header: Supplier, Tanggal, Total & Sumber Dana */}
            <section className="receipt-header-card" aria-label="Detail nota belanja">
              <div
                className={`receipt-provider-banner ${
                  draft.sourceProvider === 'ppocrv5' ||
                  draft.sourceProvider === 'hybrid' ||
                  draft.sourceProvider === 'gemini' ||
                  draft.sourceProvider === 'groq' ||
                  draft.sourceProvider === 'ocrspace'
                    ? 'is-ai'
                    : isManualDraft
                      ? 'is-manual'
                      : 'is-offline'
                }`}
                role="status"
              >
                <span className="receipt-provider-badge">
                  {draft.sourceProvider === 'ppocrv5' ? (
                    <>
                      <Sparkles size={13} aria-hidden="true" />
                      <span>PP-OCRv5</span>
                    </>
                  ) : draft.sourceProvider === 'hybrid' ? (
                    <>
                      <Sparkles size={13} aria-hidden="true" />
                      <span>Hybrid OCR</span>
                    </>
                  ) : draft.sourceProvider === 'ocrspace' ? (
                    <>
                      <Sparkles size={13} aria-hidden="true" />
                      <span>OCR.space</span>
                    </>
                  ) : draft.sourceProvider === 'gemini' ? (
                    <>
                      <Sparkles size={13} aria-hidden="true" />
                      <span>AI Gemini</span>
                    </>
                  ) : draft.sourceProvider === 'groq' ? (
                    <>
                      <Sparkles size={13} aria-hidden="true" />
                      <span>Groq AI</span>
                    </>
                  ) : isManualDraft ? (
                    <>
                      <SolarPen2Linear size={13} />
                      <span>Input Manual</span>
                    </>
                  ) : (
                    <>
                      <SolarSignalZeroLinear size={13} />
                      <span>Pembaca Offline</span>
                    </>
                  )}
                </span>
                <span className="receipt-provider-desc">
                  {isManualDraft
                    ? 'Nota diisi manual oleh kasir'
                    : draft.parseNotice ||
                      (draft.sourceProvider === 'ppocrv5'
                        ? 'Struk dibaca cepat dari foto'
                        : draft.sourceProvider === 'hybrid'
                          ? 'Gabungan PP-OCRv5 & cadangan gratis'
                          : draft.sourceProvider === 'gemini' || draft.sourceProvider === 'groq' || draft.sourceProvider === 'ocrspace'
                            ? 'Hasil pembacaan cadangan · bisa diedit penuh'
                            : 'Pembaca perangkat · bisa diedit penuh')}
                </span>
              </div>
              <div className="form-row-pair receipt-header-pair">
                <div className="field-group">
                  <label htmlFor="rcpt-supplier" className="field-label" style={{ fontSize: '12px' }}>
                    Nama Supplier / Toko
                  </label>
                  <div className="receipt-input-icon-wrap">
                    <SolarShopLinear size={14} className="receipt-input-icon" />
                    <input
                      id="rcpt-supplier"
                      type="text"
                      data-vaul-no-drag="true"
                      className="field-input"
                      placeholder="Contoh: Toko Grosir Jaya"
                      value={draft.supplierName}
                      onChange={(e) => setDraft({ ...draft, supplierName: e.target.value })}
                    />
                  </div>
                </div>
                <div className="field-group">
                  <label htmlFor="rcpt-date" className="field-label" style={{ fontSize: '12px' }}>
                    Tanggal Nota
                  </label>
                  <input
                    id="rcpt-date"
                    type="date"
                    data-vaul-no-drag="true"
                    className="field-input tabular-nums"
                    max={toLocalDateKey()}
                    value={draft.receiptDateKey}
                    onChange={(e) => setDraft({ ...draft, receiptDateKey: e.target.value })}
                  />
                </div>
              </div>

              <div className="receipt-source-section">
                <div className="receipt-source-head">
                  <span className="field-label" style={{ fontSize: '12px', margin: 0 }}>
                    Sumber Dana Belanja *
                  </span>
                  {!draft.sourceMoney && (
                    <span className="receipt-required-hint">Wajib pilih salah satu</span>
                  )}
                </div>
                <div className="biaya-source-grid" style={{ marginBottom: 0 }}>
                  <button
                    type="button"
                    className={`biaya-source-btn ${draft.sourceMoney === 'SETORAN' ? 'active' : ''}`}
                    aria-pressed={draft.sourceMoney === 'SETORAN'}
                    onClick={() => setDraft({ ...draft, sourceMoney: 'SETORAN' })}
                  >
                    <span className="biaya-source-title">Uang Laci Kasir</span>
                    <span className="biaya-source-sub">Putar dari kas / setoran toko</span>
                  </button>
                  <button
                    type="button"
                    className={`biaya-source-btn ${draft.sourceMoney === 'PRIBADI' ? 'active' : ''}`}
                    aria-pressed={draft.sourceMoney === 'PRIBADI'}
                    onClick={() => setDraft({ ...draft, sourceMoney: 'PRIBADI' })}
                  >
                    <span className="biaya-source-title">Modal Luar Laci</span>
                    <span className="biaya-source-sub">Talangan pribadi / luar laci</span>
                  </button>
                </div>
              </div>

              <div className="receipt-grandtotal-row">
                <div className="field-group" style={{ flex: 1 }}>
                  <label htmlFor="rcpt-grandtotal" className="field-label" style={{ fontSize: '12px' }}>
                    Total Tertulis di Nota (Opsional)
                  </label>
                  <CurrencyInput
                    id="rcpt-grandtotal"
                    value={draft.grandTotalNota ? String(draft.grandTotalNota) : ''}
                    placeholder="Contoh: 240.000"
                    className="field-input tabular-nums"
                    onValueChange={(raw) => {
                      const val = Number(raw.replace(/\D/g, '')) || 0;
                      setDraft({ ...draft, grandTotalNota: val > 0 ? val : null });
                    }}
                  />
                </div>
                {summary.grandMismatch && (
                  <div className="receipt-sanity-badge" role="status">
                    <SolarDangerTriangleLinear size={14} />
                    <span>Periksa angka</span>
                  </div>
                )}
              </div>

              {(showNotaAdjustments || draft.discountNota || draft.extraFeeNota) ? (
                <div className="form-row-pair">
                  <div className="field-group">
                    <label htmlFor="rcpt-discount-nota" className="field-label" style={{ fontSize: '12px' }}>
                      Diskon Nota (Rp)
                    </label>
                    <CurrencyInput
                      id="rcpt-discount-nota"
                      value={draft.discountNota ? String(draft.discountNota) : ''}
                      placeholder="Contoh: 15.000"
                      className="field-input tabular-nums"
                      onValueChange={(raw) => {
                        const val = Number(raw.replace(/\D/g, '')) || 0;
                        setDraft({ ...draft, discountNota: val > 0 ? val : null });
                      }}
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="rcpt-extra-fee" className="field-label" style={{ fontSize: '12px' }}>
                      Ongkir / Biaya (Rp)
                    </label>
                    <CurrencyInput
                      id="rcpt-extra-fee"
                      value={draft.extraFeeNota ? String(draft.extraFeeNota) : ''}
                      placeholder="Contoh: 10.000"
                      className="field-input tabular-nums"
                      onValueChange={(raw) => {
                        const val = Number(raw.replace(/\D/g, '')) || 0;
                        setDraft({ ...draft, extraFeeNota: val > 0 ? val : null });
                      }}
                    />
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="receipt-tool-btn"
                  onClick={() => setShowNotaAdjustments(true)}
                >
                  <Plus size={14} aria-hidden="true" />
                  <span>Tambah Diskon Nota / Ongkir</span>
                </button>
              )}
            </section>

            {/* Von Restorff Attention Filter & Quick Jump */}
            {summary.reviewCount > 0 && (() => {
              const firstFlaggedIndex = draft.items.findIndex(
                (it) => Boolean(it.needsReview || it.mathMismatchReason),
              );
              const firstFlagged = firstFlaggedIndex >= 0 ? draft.items[firstFlaggedIndex] : null;
              return (
                <div className="receipt-filter-bar" role="region" aria-label="Filter baris nota">
                  <div className="receipt-filter-pills">
                    <button
                      type="button"
                      className={`receipt-filter-chip ${itemViewFilter === 'ALL' ? 'active' : ''}`}
                      aria-pressed={itemViewFilter === 'ALL'}
                      onClick={() => setItemViewFilter('ALL')}
                    >
                      Semua ({draft.items.length})
                    </button>
                    <button
                      type="button"
                      className={`receipt-filter-chip is-attention ${itemViewFilter === 'REVIEW' ? 'active' : ''}`}
                      aria-pressed={itemViewFilter === 'REVIEW'}
                      onClick={() => setItemViewFilter('REVIEW')}
                    >
                      <SolarDangerTriangleLinear size={13} />
                      <span>Perlu Cek ({summary.reviewCount})</span>
                    </button>
                  </div>
                  {firstFlagged && (
                    <button
                      type="button"
                      className="receipt-jump-btn"
                      onClick={() => {
                        setItemViewFilter('ALL');
                        setTimeout(() => {
                          const targetEl = document.querySelector(`[data-receipt-item-id="${firstFlagged.id}"]`);
                          targetEl?.scrollIntoView({
                            behavior: prefersReducedMotion() ? 'auto' : 'smooth',
                            block: 'center',
                          });
                        }, 30);
                      }}
                    >
                      <span>Cek baris #{firstFlaggedIndex + 1}</span>
                    </button>
                  )}
                </div>
              );
            })()}

            {/* Item Rows */}
            <div className="receipt-items-list">
              <AnimatePresence initial={false}>
              {(() => {
                const effectiveFilter = itemViewFilter === 'REVIEW' && summary.reviewCount > 0 ? 'REVIEW' : 'ALL';
                return draft.items
                  .map((item, idx) => ({ item, idx }))
                  .filter(({ item }) =>
                    effectiveFilter === 'REVIEW'
                      ? Boolean(item.needsReview || item.mathMismatchReason)
                      : true,
                  );
              })().map(({ item, idx }, visualIdx) => {
                const matchedProd = item.matchedProductId
                  ? catalog.find((p) => p.id === item.matchedProductId) ?? null
                  : null;
                const isi = item.kemasanPreset === 'Eceran (1 pcs)' ? 1 : Math.max(1, item.isiPerKemasanPcs);
                const extraPcs = item.kemasanPreset === 'Eceran (1 pcs)' ? 0 : Math.max(0, item.extraLoosePcs || 0);
                const totalPcsItem = Math.max(1, item.jumlahKemasanDibeli) * isi + extraPcs;
                const unitCostCalc = computeModalPerPcsWithCore(
                  item.isCostUnknown ? null : item.isFreeBonus ? 0 : item.modalPerKemasan,
                  isi,
                  item.hargaJualPerPcs,
                );
                const packLabel = item.kemasanPreset === 'Eceran (1 pcs)'
                  ? 'pcs'
                  : (RECEIPT_PACKAGING_OPTIONS.find((opt) => opt.label === item.kemasanPreset)?.unit ?? 'Kemasan');
                const normalizedItemName = item.namaProduk.trim().toLowerCase();
                const isLinkedBonusRow =
                  item.isFreeBonus &&
                  Boolean(normalizedItemName) &&
                  draft.items.some(
                    (other, otherIdx) =>
                      otherIdx !== idx &&
                      !other.isFreeBonus &&
                      other.namaProduk.trim().toLowerCase() === normalizedItemName,
                  );
                const needsSellingPrice =
                  item.mode === 'NEW_PRODUCT' &&
                  !isLinkedBonusRow &&
                  (!item.hargaJualPerPcs || item.hargaJualPerPcs <= 0);
                const duplicateCatalogProd =
                  item.mode === 'NEW_PRODUCT' && normalizedItemName
                    ? catalog.find((p) => p.name.trim().toLowerCase() === normalizedItemName) ?? null
                    : null;
                const duplicateRowIdx =
                  item.mode === 'NEW_PRODUCT' && normalizedItemName && !isLinkedBonusRow
                    ? draft.items.findIndex(
                        (other, otherIdx) =>
                          otherIdx !== idx &&
                          other.mode === 'NEW_PRODUCT' &&
                          !other.isFreeBonus &&
                          other.namaProduk.trim().toLowerCase() === normalizedItemName,
                      )
                    : -1;
                const hasDuplicateName = Boolean(duplicateCatalogProd || duplicateRowIdx !== -1);

                const rowFlagged = Boolean(item.needsReview || item.mathMismatchReason);

                return (
                  <motion.article
                    key={item.id}
                    data-receipt-item-id={item.id}
                    layout={prefersReduced ? false : 'position'}
                    initial={{ opacity: 0, y: prefersReduced ? 0 : 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: prefersReduced ? 0 : -6, transition: getExitTransition(prefersReduced) }}
                    transition={getEnterTransition(prefersReduced, getStaggerDelay(visualIdx, 4))}
                    className={`receipt-item-card ${rowFlagged ? 'is-needs-review' : ''}`}
                  >
                    <div className="receipt-item-top">
                      <div className="receipt-item-top-left">
                        <span className="receipt-item-index tabular-nums">#{idx + 1}</span>
                        {item.isFreeBonus && (
                          <span className="receipt-bonus-badge">Barang Bonus / Gratis (Rp 0)</span>
                        )}
                        {item.mathMismatchReason ? (
                          <span className="receipt-sanity-badge" title={item.mathMismatchReason}>
                            <SolarDangerTriangleLinear size={13} />
                            <span>Periksa angka</span>
                          </span>
                        ) : item.needsReview ? (
                          <span className="receipt-sanity-badge">
                            <SolarDangerTriangleLinear size={13} />
                            <span>Perlu cek</span>
                          </span>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        className="receipt-delete-row-btn"
                        aria-label={`Hapus item #${idx + 1} (${item.namaProduk || 'kosong'})`}
                        onClick={() =>
                          setDraft((prev) =>
                            prev
                              ? { ...prev, items: prev.items.filter((row) => row.id !== item.id) }
                              : prev,
                          )
                        }
                      >
                        <InteractiveDeleteIcon size={16} />
                      </button>
                    </div>

                    {item.mathMismatchReason && (
                      <p className="receipt-sanity-note tabular-nums">{item.mathMismatchReason}</p>
                    )}

                    {item.needsThousandsSuggestion && !item.isFreeBonus && !item.isCostUnknown && (
                      <div className="receipt-shorthand-alert" role="status">
                        <span className="receipt-shorthand-text tabular-nums">
                          Angka nota terbaca kecil (Rp {fmtId(item.shorthandRawModal ?? item.modalPerKemasan ?? 0)}). Apakah maksudnya ribuan?
                        </span>
                        <button
                          type="button"
                          className="receipt-thousands-btn tabular-nums"
                          onClick={() =>
                            updateItem(item.id, (prev) => {
                              const rawVal = prev.shorthandRawModal ?? prev.modalPerKemasan ?? 0;
                              const scaled = Math.round(rawVal * 1000);
                              return {
                                ...prev,
                                modalPerKemasan: scaled > 0 ? scaled : null,
                                subtotalDariNota:
                                  scaled > 0 ? Math.max(1, prev.jumlahKemasanDibeli) * scaled : null,
                                needsThousandsSuggestion: false,
                                shorthandRawModal: null,
                                isCostUnknown: false,
                                isFreeBonus: false,
                              };
                            })
                          }
                        >
                          Kalikan × 1.000
                        </button>
                      </div>
                    )}

                    {/* Mode Switcher: Restock vs Produk Baru */}
                    <div className="receipt-mode-switch" role="group" aria-label={`Status barang #${idx + 1}`}>
                      <button
                        type="button"
                        className={`receipt-mode-btn ${item.mode === 'RESTOCK' ? 'active' : ''}`}
                        aria-pressed={item.mode === 'RESTOCK'}
                        onClick={() =>
                          updateItem(item.id, (prev) => {
                            const matchedId =
                              prev.matchedProductId ||
                              findBestCatalogMatch(prev.namaProduk, catalog) ||
                              activeCatalog[0]?.id ||
                              null;
                            const fallbackProd = matchedId ? catalog.find((p) => p.id === matchedId) ?? null : null;
                            if (fallbackProd) {
                              return syncItemWithCatalogProduct(prev, fallbackProd);
                            }
                            return {
                              ...prev,
                              mode: 'RESTOCK',
                              matchedProductId: null,
                              needsPackSizeCheck: false,
                            };
                          })
                        }
                      >
                        <Check size={14} aria-hidden="true" />
                        <span>Cocok Katalog (Restock)</span>
                      </button>
                      <button
                        type="button"
                        className={`receipt-mode-btn ${item.mode === 'NEW_PRODUCT' ? 'active' : ''}`}
                        aria-pressed={item.mode === 'NEW_PRODUCT'}
                        onClick={() =>
                          updateItem(item.id, (prev) => ({
                            ...prev,
                            mode: 'NEW_PRODUCT',
                            matchedProductId: null,
                          }))
                        }
                      >
                        <PackagePlus size={14} aria-hidden="true" />
                        <span>Produk Baru</span>
                      </button>
                    </div>

                    {item.mode === 'RESTOCK' ? (
                      <div className="field-group">
                        <label htmlFor={`rcpt-cat-${item.id}`} className="field-label" style={{ fontSize: '12px' }}>
                          Pilih Produk Katalog ({extractPackUnitLabel(matchedProd?.unit || 'Kemasan')})
                        </label>
                        <SearchableCombobox
                          id={`rcpt-cat-${item.id}`}
                          value={item.matchedProductId || ''}
                          options={catalogComboboxOptions}
                          placeholder="-- Pilih barang dari katalog --"
                          sheetTitle={`Pilih Produk Katalog (Baris #${idx + 1})`}
                          sheetDescription="Pilih produk agar kemasan, isi pcs, dan harga jual tersinkron otomatis."
                          searchPlaceholder="Cari nama atau kategori barang..."
                          emptyLabel="Barang tidak ditemukan di katalog aktif."
                          ariaLabel={`Pilih Produk Katalog baris ${idx + 1}`}
                          zIndex={12090}
                          onChange={(pickedId) => {
                            const picked = catalog.find((p) => p.id === pickedId);
                            if (!picked) return;
                            updateItem(item.id, (prev) => syncItemWithCatalogProduct(prev, picked));
                          }}
                        />
                      </div>
                    ) : (
                      <>
                        {/* Nama Produk Baru + Ikon Otomatis */}
                        <div className="receipt-newprod-head">
                          <div className="product-medallion" style={{ width: '42px', height: '42px', borderRadius: '12px', flexShrink: 0 }} aria-hidden="true">
                            <ProductSemanticIcon name={item.namaProduk || item.kategori} category={item.kategori} size={20} />
                          </div>
                          <div
                            className={`field-group ${hasDuplicateName ? 'receipt-field-danger' : ''}`}
                            style={{ flex: 1, minWidth: 0 }}
                          >
                            <label htmlFor={`rcpt-name-${item.id}`} className="field-label" style={{ fontSize: '12px' }}>
                              Nama Produk Baru *
                            </label>
                            <input
                              id={`rcpt-name-${item.id}`}
                              type="text"
                              data-vaul-no-drag="true"
                              className="field-input"
                              placeholder="Contoh: Mie Suksess Isi 2"
                              value={item.namaProduk}
                              onChange={(e) => updateItem(item.id, (prev) => ({ ...prev, namaProduk: e.target.value }))}
                            />
                          </div>
                        </div>

                        {hasDuplicateName && (
                          <div className="receipt-duplicate-alert" role="alert">
                            <div className="receipt-duplicate-alert-head">
                              <SolarDangerTriangleLinear size={16} />
                              <span>
                                {duplicateCatalogProd
                                  ? `Produk "${duplicateCatalogProd.name}" sudah ada di katalog${duplicateCatalogProd.active === false ? ' (Nonaktif)' : ''}. Ganti nama atau pakai mode Restock.`
                                  : `Nama "${item.namaProduk.trim()}" duplikat dengan item #${duplicateRowIdx + 1} di nota ini. Bedakan nama atau hapus salah satunya.`}
                              </span>
                            </div>
                            {duplicateCatalogProd && (
                              <button
                                type="button"
                                className="receipt-duplicate-action-btn"
                                onClick={() =>
                                  updateItem(item.id, (prev) => syncItemWithCatalogProduct(prev, duplicateCatalogProd))
                                }
                              >
                                <Check size={14} aria-hidden="true" />
                                <span>Pindah ke Restock ({duplicateCatalogProd.name})</span>
                              </button>
                            )}
                          </div>
                        )}

                        {/* 6 Kategori Baku */}
                        <div>
                          <span className="field-label" style={{ fontSize: '12px', display: 'block', marginBottom: '6px' }}>
                            Kategori (6 Opsi Baku)
                          </span>
                          <div className="receipt-mini-chip-row">
                            {PRODUCT_CATEGORIES.map((cat: ProductCategory) => {
                              const active = item.kategori === cat;
                              return (
                                <button
                                  key={cat}
                                  type="button"
                                  className={`receipt-mini-chip ${active ? 'active' : ''}`}
                                  aria-pressed={active}
                                  onClick={() =>
                                    updateItem(item.id, (prev) => ({
                                      ...prev,
                                      kategori: cat,
                                      ikonEmoji: getDefaultEmojiForCategory(cat),
                                    }))
                                  }
                                >
                                  <CategoryBadge25D category={cat} size={18} />
                                  <span>{cat}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </>
                    )}

                    {/* 7 Klasifikasi Kemasan */}
                    <div>
                      <span className="field-label" style={{ fontSize: '12px', display: 'block', marginBottom: '6px' }}>
                        Klasifikasi Kemasan (7 Opsi Baku)
                      </span>
                      <div className="receipt-mini-chip-row">
                        {RECEIPT_PACKAGING_OPTIONS.map((opt) => {
                          const active = item.kemasanPreset === opt.label;
                          return (
                            <button
                              key={opt.label}
                              type="button"
                              className={`receipt-mini-chip ${active ? 'active' : ''}`}
                              aria-pressed={active}
                                onClick={() =>
                                  updateItem(item.id, (prev) => ({
                                    ...prev,
                                    kemasanPreset: opt.label as ReceiptPackagingLabel,
                                    isiPerKemasanPcs:
                                      opt.label === 'Eceran (1 pcs)'
                                        ? 1
                                        : prev.isiPerKemasanPcs === 1 || RECEIPT_PACKAGING_OPTIONS.some((p) => p.defaultSize === prev.isiPerKemasanPcs)
                                          ? opt.defaultSize
                                          : prev.isiPerKemasanPcs,
                                    extraLoosePcs: opt.label === 'Eceran (1 pcs)' ? 0 : prev.extraLoosePcs,
                                    needsPackSizeCheck: opt.label === 'Eceran (1 pcs)' ? false : prev.needsPackSizeCheck,
                                  }))
                                }
                            >
                              <DuotonePackIcon packType={opt.unit} size={14} active={active} />
                              <span>{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Jumlah & Isi per Kemasan */}
                    <div className="form-row-pair">
                      <div className="field-group">
                        <label htmlFor={`rcpt-qty-${item.id}`} className="field-label" style={{ fontSize: '12px' }}>
                          Jumlah Kemasan Dibeli
                        </label>
                        <OdometerStepper
                          id={`rcpt-qty-${item.id}`}
                          value={item.jumlahKemasanDibeli}
                          min={1}
                          allowEmpty={false}
                          ariaLabel={`Jumlah kemasan dibeli baris ${idx + 1}`}
                          decrementAriaLabel="Kurangi jumlah kemasan"
                          incrementAriaLabel="Tambah jumlah kemasan"
                          onChange={(val) =>
                            updateItem(item.id, (prev) => ({
                              ...prev,
                              jumlahKemasanDibeli: Math.max(1, val ?? 1),
                            }))
                          }
                        />
                      </div>

                      <div className={`field-group ${item.needsPackSizeCheck ? 'receipt-field-attention' : ''}`}>
                        <label htmlFor={`rcpt-isi-${item.id}`} className="field-label" style={{ fontSize: '12px' }}>
                          Isi per Kemasan (pcs)
                        </label>
                        {item.kemasanPreset === 'Eceran (1 pcs)' ? (
                          <div id={`rcpt-isi-${item.id}`} className="receipt-readonly-price tabular-nums">
                            1 pcs (Eceran)
                          </div>
                        ) : (
                          <OdometerStepper
                            id={`rcpt-isi-${item.id}`}
                            value={isi}
                            min={1}
                            allowEmpty={false}
                            ariaLabel={`Isi per kemasan pcs baris ${idx + 1}`}
                            decrementAriaLabel="Kurangi isi per kemasan"
                            incrementAriaLabel="Tambah isi per kemasan"
                            onChange={(val) =>
                              updateItem(item.id, (prev) => ({
                                ...prev,
                                isiPerKemasanPcs: Math.max(1, val ?? 1),
                                needsPackSizeCheck: false,
                              }))
                            }
                          />
                        )}
                        {item.needsPackSizeCheck && (
                          <span className="receipt-attention-note">
                            Isi kemasan tidak tertulis di nota — cek angka ini
                          </span>
                        )}
                      </div>
                    </div>

                    {item.kemasanPreset !== 'Eceran (1 pcs)' && (
                      extraPcs > 0 || expandedExtraPcsIds[item.id] ? (
                        <div className="field-group">
                          <label htmlFor={`rcpt-extra-pcs-${item.id}`} className="field-label" style={{ fontSize: '12px' }}>
                            Pecahan ecer tambahan (+pcs)
                          </label>
                          <OdometerStepper
                            id={`rcpt-extra-pcs-${item.id}`}
                            value={extraPcs}
                            min={0}
                            allowEmpty={false}
                            ariaLabel={`Pecahan ecer tambahan pcs baris ${idx + 1}`}
                            decrementAriaLabel="Kurangi pecahan ecer"
                            incrementAriaLabel="Tambah pecahan ecer"
                            onChange={(val) =>
                              updateItem(item.id, (prev) => ({
                                ...prev,
                                extraLoosePcs: Math.max(0, val ?? 0),
                              }))
                            }
                          />
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="receipt-tool-btn"
                          onClick={() =>
                            setExpandedExtraPcsIds((prev) => ({ ...prev, [item.id]: true }))
                          }
                        >
                          <Plus size={14} aria-hidden="true" />
                          <span>Tambah Pecahan Ecer (+pcs)</span>
                        </button>
                      )
                    )}

                    {/* Modal Kemasan & Harga Jual */}
                    <div className="form-row-pair">
                      <div
                        className={`field-group ${
                          (item.needsReview || Boolean(item.mathMismatchReason)) &&
                          !item.isCostUnknown &&
                          !item.isFreeBonus
                            ? 'receipt-field-attention'
                            : ''
                        }`}
                      >
                        <label htmlFor={`rcpt-cost-${item.id}`} className="field-label" style={{ fontSize: '12px' }}>
                          Modal/{packLabel} (Rp)
                        </label>
                        <CurrencyInput
                          id={`rcpt-cost-${item.id}`}
                          disabled={item.isCostUnknown || item.isFreeBonus}
                          value={
                            item.isFreeBonus
                              ? '0'
                              : !item.isCostUnknown && item.modalPerKemasan
                                ? String(item.modalPerKemasan)
                                : ''
                          }
                          placeholder={
                            item.isFreeBonus
                              ? 'Gratis / Bonus (Rp 0)'
                              : item.isCostUnknown
                                ? 'Belum diketahui'
                                : 'Contoh: 72.000'
                          }
                          prefix={item.isCostUnknown ? '' : 'Rp '}
                          className="field-input tabular-nums"
                          onValueChange={(raw) => {
                            const val = Number(raw.replace(/\D/g, '')) || 0;
                            updateItem(item.id, (prev) => ({
                              ...prev,
                              modalPerKemasan: val > 0 ? val : null,
                              needsThousandsSuggestion: false,
                              shorthandRawModal: null,
                            }));
                          }}
                        />
                      </div>

                      {item.mode === 'NEW_PRODUCT' ? (
                        <div className={`field-group ${needsSellingPrice ? 'receipt-field-required' : ''}`}>
                          <label htmlFor={`rcpt-sell-${item.id}`} className="field-label" style={{ fontSize: '12px' }}>
                            Harga Jual (Rp/pcs) *
                          </label>
                          <CurrencyInput
                            id={`rcpt-sell-${item.id}`}
                            value={item.hargaJualPerPcs ? String(item.hargaJualPerPcs) : ''}
                            placeholder="Wajib isi kasir"
                            prefix="Rp "
                            className="field-input tabular-nums"
                            onValueChange={(raw) => {
                              const val = Number(raw.replace(/\D/g, '')) || 0;
                              updateItem(item.id, (prev) => ({
                                ...prev,
                                hargaJualPerPcs: val > 0 ? val : null,
                              }));
                            }}
                          />
                          {needsSellingPrice && (
                            <span className="receipt-required-hint">Isi harga jual eceran</span>
                          )}
                        </div>
                      ) : (
                        <div className="field-group">
                          <span className="field-label" style={{ fontSize: '12px' }}>
                            Harga Jual Katalog
                          </span>
                          <div className="receipt-readonly-price tabular-nums">
                            Rp {fmtId(item.hargaJualPerPcs || 0)}/pcs
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="receipt-cost-unknown-row">
                      <label className="receipt-checkbox-label">
                        <input
                          type="checkbox"
                          data-vaul-no-drag="true"
                          checked={item.isCostUnknown}
                          onChange={(e) =>
                            updateItem(item.id, (prev) => ({
                              ...prev,
                              isCostUnknown: e.target.checked,
                              isFreeBonus: e.target.checked ? false : prev.isFreeBonus,
                            }))
                          }
                        />
                        <span>Modal belum diketahui</span>
                      </label>
                      <label className="receipt-checkbox-label">
                        <input
                          type="checkbox"
                          data-vaul-no-drag="true"
                          checked={item.isFreeBonus}
                          onChange={(e) =>
                            updateItem(item.id, (prev) => ({
                              ...prev,
                              isFreeBonus: e.target.checked,
                              isCostUnknown: false,
                              modalPerKemasan: e.target.checked
                                ? 0
                                : prev.modalPerKemasan === 0
                                  ? null
                                  : prev.modalPerKemasan,
                              subtotalDariNota: e.target.checked ? 0 : null,
                              needsThousandsSuggestion: false,
                              shorthandRawModal: null,
                            }))
                          }
                        />
                        <span>Barang bonus / gratis (Rp 0)</span>
                      </label>
                      {!item.isCostUnknown && !item.isFreeBonus && item.modalPerKemasan && item.modalPerKemasan > 0 && (
                        <span className="tabular-nums receipt-subtotal-chip">
                          Subtotal: Rp {fmtId(
                            Math.max(1, item.jumlahKemasanDibeli) * item.modalPerKemasan +
                              (extraPcs > 0 ? Math.round((item.modalPerKemasan / isi) * extraPcs) : 0),
                          )}
                        </span>
                      )}
                    </div>

                    {/* Preview Stok + Modal per pcs + Estimasi Untung */}
                    <div className="new-prod-emerald-preview" style={{ margin: 0 }}>
                      <div className="new-prod-emerald-headline tabular-nums">
                        {item.jumlahKemasanDibeli} {packLabel} × {isi} pcs
                        {extraPcs > 0 ? ` + ${extraPcs} pcs` : ''} = +{fmtId(totalPcsItem)} pcs masuk stok
                      </div>
                      <div className="new-prod-emerald-row">
                        <span style={{ color: 'var(--muted)' }}>Modal per pcs</span>
                        <strong>
                          {item.isFreeBonus
                            ? 'Rp 0/pcs (Bonus)'
                            : unitCostCalc.modalPerPcs === null
                              ? (item.isCostUnknown ? 'Modal belum diketahui' : 'Isi modal kemasan')
                              : `Rp ${fmtId(unitCostCalc.modalPerPcs)}/pcs`}
                        </strong>
                      </div>
                      <div className="new-prod-emerald-row">
                        <span style={{ color: 'var(--muted)' }}>Estimasi untung</span>
                        <strong
                          style={{
                            color:
                              unitCostCalc.unitProfit === null
                                ? 'var(--muted)'
                                : unitCostCalc.unitProfit >= 0
                                  ? 'var(--green)'
                                  : 'var(--red)',
                          }}
                        >
                          {unitCostCalc.unitProfit !== null
                            ? `${unitCostCalc.unitProfit >= 0 ? '+' : '-'}Rp ${fmtId(Math.abs(unitCostCalc.unitProfit))}/pcs`
                            : 'Lengkapi harga jual & modal'}
                        </strong>
                      </div>
                    </div>

                    {/* Diskon Hari Tertentu Opsional untuk Produk Baru */}
                    {item.mode === 'NEW_PRODUCT' && (
                      <div className="receipt-discount-box">
                        <span className="field-label" style={{ fontSize: '12px', display: 'block', marginBottom: '6px' }}>
                          Diskon Hari Tertentu (Opsional)
                        </span>
                        <div className="form-row-pair discount-pair">
                          <select
                            aria-label={`Hari diskon ${item.namaProduk || idx + 1}`}
                            data-vaul-no-drag="true"
                            className="field-input"
                            value={item.discountDay ?? ''}
                            onChange={(e) => {
                              const day = (e.target.value || null) as ReceiptWeekday | null;
                              updateItem(item.id, (prev) => ({
                                ...prev,
                                discountDay: day,
                                discountPerUnit: day ? prev.discountPerUnit : null,
                              }));
                            }}
                          >
                            <option value="">Tanpa diskon</option>
                            {WEEKDAYS.map((day) => (
                              <option key={day} value={day}>Setiap {day}</option>
                            ))}
                          </select>
                          <CurrencyInput
                            ariaLabel={`Potongan diskon Rp/pcs ${item.namaProduk || idx + 1}`}
                            disabled={!item.discountDay}
                            value={item.discountPerUnit ? String(item.discountPerUnit) : ''}
                            placeholder={item.discountDay ? 'Potongan Rp/pcs' : 'Pilih hari dulu'}
                            className="field-input tabular-nums"
                            onValueChange={(raw) => {
                              const val = Number(raw.replace(/\D/g, '')) || 0;
                              updateItem(item.id, (prev) => ({
                                ...prev,
                                discountPerUnit: val > 0 ? val : null,
                              }));
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </motion.article>
                );
              })}
              </AnimatePresence>

              <button
                type="button"
                className="btn btn-paper receipt-add-row-btn"
                onClick={() =>
                  setDraft((prev) =>
                    prev
                      ? { ...prev, items: [...prev.items, createBlankReceiptDraftItem(prev.items.length)] }
                      : prev,
                  )
                }
              >
                <Plus size={16} aria-hidden="true" />
                <span>Tambah Item Manual</span>
              </button>
            </div>
          </>
        )}
      </div>
    </ResponsiveSheet>
  );
}
