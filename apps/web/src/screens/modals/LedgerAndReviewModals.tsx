import { SolarCalendarLinear, SolarPen2Linear } from '../../components/icons/SolarFocusIcons';
import { ArrowRight } from 'lucide-react';
import { ResponsiveSheet } from '@/components/ResponsiveSheet';
import { SwipeableItemCard } from '@/components/SwipeableItemCard';
import { AnimatedSaveButton } from '@/components/ui/AnimatedSaveButton';
import { InteractiveDeleteIcon, InteractiveSaveIcon } from '@/components/icons/SolarIcons';
import { HoldToConfirm } from '@/components/micro/HoldToConfirm';
import {
  findClosedPeriodForDate,
  findTargetRecord,
  formatCorrectionFieldValue,
  getCorrectionFieldName,
  getCorrectionTypeLabel,
  getCorrectionValueLabel,
} from '@/domain/correction-helpers';
import { findActiveCorrectionSourceEvent } from '@/domain/correction-source';
import { toLocalDateKey } from '@/utils/localDate';
import { prefersReducedMotion } from '@/utils/motion';
import { extractPackUnitLabel } from '@/utils/catalogUnits';
import type { AppModalsProps } from './modalTypes';

export function LedgerAndReviewModals({
  docPayload,
  catalogList,
  ledgerEvents,
  stockIntelligence,
  serverDataLoaded,
  syncStatus,
  bentoPeekBucket,
  setBentoPeekBucket,
  setStockIntelBucket,
  setStokPage,
  setKatalogPage,
  setShowPurchaseDateModal,
  purchaseDateKey,
  setCustomPurchaseDateInput,
  purchaseDateShortLabel,
  saveResultModal,
  setSaveResultModal,
  detailModal,
  setDetailModal,
  showItemsBreakdownModal,
  setShowItemsBreakdownModal,
  onInspectHistoryItem,
  openDirectCorrection,
  directCorrectionTarget,
  setDirectCorrectionTarget,
  directCorrectionValue,
  setDirectCorrectionValue,
  directCorrectionSecondaryValue,
  setDirectCorrectionSecondaryValue,
  directCorrectionReason,
  setDirectCorrectionReason,
  directCorrectionError,
  setDirectCorrectionError,
  handleSaveDirectCorrection,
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
  confirmActionSheet,
  setConfirmActionSheet,
}: AppModalsProps) {
  return (
    <>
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
                <p className="sakala-prose-note sakala-prose-note--lead sakala-prose-note--pad-y">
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
                  <span style={{ fontWeight: 600 }}>Estimasi laba kotor:</span>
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
              <p className="sakala-prose-note sakala-prose-note--mb">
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
                <SolarPen2Linear size={16} />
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
                <InteractiveDeleteIcon size={15} />
                <span>{detailModal.cancelEntryAction.label}</span>
              </button>
            )}

            {detailModal.actionLink && (
              <button
                type="button"
                className="btn btn-paper"
                onClick={() => detailModal.actionLink?.onTrigger()}
                style={{ width: '100%', minHeight: '44px', marginBottom: '8px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontWeight: 700 }}
              >
                <span>{detailModal.actionLink.label}</span>
                <ArrowRight size={15} />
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
                <div
                  key={idx}
                  className="summary-box-row"
                  style={{
                    alignItems: 'center',
                    gap: '10px',
                    minHeight: '44px',
                    padding: '6px 0',
                    borderBottom: idx < showItemsBreakdownModal.length - 1 ? '1px solid var(--border-hairline)' : 'none',
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: '12.5px' }}>{item.name}</div>
                    <div style={{ fontSize: '12px', color: 'var(--muted)' }}>{item.calculation}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                    <strong style={{ fontSize: '12.5px', fontVariantNumeric: 'tabular-nums' }}>{item.total}</strong>
                    {onInspectHistoryItem && (
                      <button
                        type="button"
                        className="btn btn-paper"
                        aria-label={`Lihat riwayat ${item.name}`}
                        onClick={() => onInspectHistoryItem(item.name)}
                        style={{
                          minHeight: '44px',
                          padding: '0 10px',
                          fontSize: '12px',
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        Riwayat
                      </button>
                    )}
                  </div>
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

      {/* Sheet: Koreksi Nilai Catatan Langsung dari Riwayat */}
      {(() => {
        const record = directCorrectionTarget
          ? findTargetRecord(docPayload, directCorrectionTarget.type, directCorrectionTarget.targetId)
          : undefined;
        const isPurchase = directCorrectionTarget?.type === 'PURCHASE';
        const fieldName = directCorrectionTarget
          ? getCorrectionFieldName(directCorrectionTarget.type, isPurchase ? 'packs' : 'totalCost')
          : 'amount';
        const currentValue = record?.[fieldName];
        const purchaseUnitsPerPack = Math.max(1, Number(record?.unitsPerPack || 1));
        const purchaseTotalCost = record?.totalCost;
        const parsedPacksPreview = isPurchase ? Math.max(0, Number(directCorrectionValue) || 0) : 0;
        const parsedTotalCostPreview = isPurchase ? Math.max(0, Number(directCorrectionSecondaryValue) || 0) : 0;
        const previewTotalPcs = parsedPacksPreview * purchaseUnitsPerPack;
        const previewUnitCost = previewTotalPcs > 0 && parsedTotalCostPreview > 0
          ? Math.round(parsedTotalCostPreview / previewTotalPcs)
          : null;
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
                      {isPurchase
                        ? `${formatCorrectionFieldValue('PURCHASE', currentValue, 'packs', purchaseUnitsPerPack)} · ${formatCorrectionFieldValue('PURCHASE', purchaseTotalCost)}`
                        : formatCorrectionFieldValue(directCorrectionTarget.type, currentValue)}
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
                      {isPurchase
                        ? purchaseUnitsPerPack > 1
                          ? `Jumlah kemasan baru (@${purchaseUnitsPerPack} pcs)`
                          : 'Jumlah barang baru (pcs)'
                        : getCorrectionValueLabel(directCorrectionTarget.type)}
                    </label>
                    <input
                      id="dc-val"
                      type="number"
                      min={directCorrectionTarget.type === 'STOCK_COUNT' || directCorrectionTarget.type === 'DEPOSIT' ? '0' : '1'}
                      step="1"
                      inputMode="numeric"
                      enterKeyHint="next"
                      className="field-input tabular-nums"
                      value={directCorrectionValue}
                      onChange={(e) => {
                        setDirectCorrectionValue(e.target.value);
                        setDirectCorrectionError(null);
                      }}
                      onFocus={(e) => e.target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })}
                      required
                    />
                    {isPurchase && previewTotalPcs > 0 && (
                      <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '4px' }}>
                        Total masuk stok: <strong className="tabular-nums">{new Intl.NumberFormat('id-ID').format(previewTotalPcs)} pcs</strong>
                        {previewUnitCost !== null ? ` · Modal ~Rp ${new Intl.NumberFormat('id-ID').format(previewUnitCost)}/pcs` : ''}
                      </div>
                    )}
                  </div>

                  {isPurchase && (
                    <div className="field-group">
                      <label className="field-label" htmlFor="dc-sec-val">
                        Total nota belanja baru (Rp)
                      </label>
                      <input
                        id="dc-sec-val"
                        type="number"
                        min="1"
                        step="1"
                        inputMode="numeric"
                        enterKeyHint="next"
                        className="field-input tabular-nums"
                        value={directCorrectionSecondaryValue}
                        onChange={(e) => {
                          setDirectCorrectionSecondaryValue(e.target.value);
                          setDirectCorrectionError(null);
                        }}
                        onFocus={(e) => e.target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })}
                        required
                      />
                    </div>
                  )}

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
                      enterKeyHint="done"
                      className="field-input"
                      placeholder="Tulis alasan singkat perubahan..."
                      value={directCorrectionReason}
                      onChange={(e) => {
                        setDirectCorrectionReason(e.target.value);
                        setDirectCorrectionError(null);
                      }}
                      onFocus={(e) => e.target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })}
                      required
                      style={{ height: 'auto', paddingTop: '8px', paddingBottom: '8px' }}
                    />
                  </div>

                  {(directCorrectionError || !sourceEvent) && (
                    <div
                      role="alert"
                      aria-live="assertive"
                      style={{ padding: '8px 10px', borderRadius: '8px', background: 'var(--red-pale)', color: 'var(--red)', border: '1px solid var(--red)', fontSize: '12px', fontWeight: 700 }}
                    >
                      {directCorrectionError || 'Referensi catatan sumber belum ditemukan. Muat ulang data toko terlebih dahulu.'}
                    </div>
                  )}

                  <div style={{ display: 'grid', gap: '8px' }}>
                    {(() => {
                      const canEditCorrection = serverDataLoaded && syncStatus.isOnline && Boolean(sourceEvent);
                      const missingVal = !directCorrectionValue.trim();
                      const missingSec = isPurchase && !directCorrectionSecondaryValue.trim();
                      const shortReason = directCorrectionReason.trim().length < 3;
                      const isDcInvalid = canEditCorrection && !syncStatus.isSyncing && (missingVal || missingSec || shortReason);
                      const dcInvalidLabel =
                        missingVal || missingSec
                          ? 'Belum lengkap · Isi nominal baru'
                          : shortReason
                            ? 'Belum lengkap · Isi alasan perubahan'
                            : null;
                      return (
                        <AnimatedSaveButton
                          type="submit"
                          isInvalid={isDcInvalid}
                          invalidLabel={dcInvalidLabel}
                          validLabel="Simpan Koreksi"
                          isSyncing={syncStatus.isSyncing}
                          disabled={!canEditCorrection || syncStatus.isSyncing}
                          onClick={() => {
                            if (isDcInvalid) {
                              const targetEl = document.getElementById(
                                missingVal ? 'dc-val' : missingSec ? 'dc-sec-val' : 'dc-reason',
                              ) as HTMLElement | null;
                              targetEl?.focus();
                              targetEl?.scrollIntoView({
                                behavior: prefersReducedMotion() ? 'auto' : 'smooth',
                                block: 'center',
                              });
                            }
                          }}
                        />
                      );
                    })()}
                    <button
                      type="button"
                      className="btn btn-paper"
                      onClick={() => setDirectCorrectionTarget(null)}
                      style={{ minHeight: '44px', width: '100%' }}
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
            style={{ minHeight: '44px', background: 'var(--red)', borderColor: 'var(--red)', color: 'var(--cta-fg)' }}
          >
            {syncStatus.isSyncing ? 'Menghapus...' : 'Ya, Hapus Contoh'}
          </button>
        </div>
      </ResponsiveSheet>

      {/* Cart Bottom Sheet Modal */}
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
                  minHeight: '44px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: '12px',
                  fontWeight: 600,
                  color: 'var(--ink)',
                  cursor: 'pointer',
                }}
              >
                <SolarCalendarLinear size={13}  style={{ color: "var(--blue)" }}/>
                <span>{purchaseDateShortLabel}</span>
                <span style={{ color: 'var(--blue)', fontWeight: 600 }}>· Ubah</span>
              </button>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '13.5px', fontWeight: 600 }}>Total nota ({cartSummary.totalUnits} pcs)</span>
              <span style={{ fontSize: '15.5px', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                Rp{new Intl.NumberFormat('id-ID').format(cartTotalCost)}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', fontSize: '12.5px', fontVariantNumeric: 'tabular-nums' }}>
              <span style={{ color: 'var(--muted)', fontWeight: 500 }}>Jika terjual semua</span>
              <strong style={{ color: 'var(--green)', fontWeight: 700 }}>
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
                  style={{ height: '48px', padding: '0 14px', fontSize: '13px', fontWeight: 600, color: 'var(--red)', borderColor: 'var(--red)', flexShrink: 0 }}
                >
                  Hapus Semua
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleSaveAllCartPurchases}
                disabled={!serverDataLoaded || !syncStatus.isOnline || syncStatus.isSyncing}
                style={{ flex: 1, height: '48px', fontSize: '14px', fontWeight: 600, background: 'var(--cta-accent)', color: 'var(--cta-fg)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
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
                      <span style={{ color: 'var(--green)', fontWeight: 700 }}>Jual Rp{new Intl.NumberFormat('id-ID').format(itemRetail)}</span>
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
                      style={{ minHeight: '44px', padding: '4px 10px', fontSize: '12px', fontWeight: 600 }}
                    >
                      Ubah
                    </button>
                    <button
                      type="button"
                      className="btn btn-paper"
                      onClick={() => requestRemoveCartItems([c.productId], prod?.name)}
                      aria-label={`Hapus ${prod?.name || c.productId} dari keranjang`}
                      style={{ minHeight: '44px', padding: '4px 10px', fontSize: '12px', fontWeight: 600, color: 'var(--red)', borderColor: 'var(--red)' }}
                    >
                      <InteractiveDeleteIcon size={14} />
                    </button>
                  </div>
                </div>
              </SwipeableItemCard>
            );
          })}
        </div>
      </ResponsiveSheet>

      {/* Confirmation Sheet for Safe Single/Bulk Deletion & Archiving */}
      <ResponsiveSheet
        open={Boolean(confirmActionSheet)}
        onOpenChange={(open) => {
          if (!open) setConfirmActionSheet(null);
        }}
        title={confirmActionSheet?.title || 'Konfirmasi'}
      >
        <p className="sakala-prose-note sakala-prose-note--lead">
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
    </>
  );
}
