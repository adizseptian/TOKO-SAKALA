import { Suspense, useState, type Dispatch, type SetStateAction } from 'react';
import { AlertTriangle, CheckSquare, History, ShieldCheck, SlidersHorizontal, Square } from 'lucide-react';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { BentoCardSkeleton } from '@/components/ui/BentoSkeleton';
import type { DepositCycleSummary } from '@/domain/deposit-cycles';
import type { ForensicAuditReport } from '@/domain/forensic-audit';
import type { HistoryCancellationTarget } from '@/domain/ledger-void';
import { ExpandableSearch } from '@/components/ExpandableSearch';
import { SwipeableItemCard } from '@/components/SwipeableItemCard';
import { ScrollReveal } from '@/components/ui/ScrollMotion';
import {
  handleRoleButtonKeyDown,
  type DetailModalState,
  type RiwayatFilter,
  type Screen,
  type SyncStatusState,
  type UnifiedHistoryItem,
} from '@/screens/appShared';

const DepositCyclesView = lazyWithRetry(() =>
  import('@/components/DepositCyclesView').then((m) => ({ default: m.DepositCyclesView }))
);

export interface RiwayatScreenProps {
  riwayatViewMode: 'siklus' | 'kartu' | 'tabel';
  setRiwayatViewMode: Dispatch<SetStateAction<'siklus' | 'kartu' | 'tabel'>>;
  depositCycles: DepositCycleSummary[];
  navigateToScreen: (nextScreen: Screen, options?: { replace?: boolean }) => void;
  riwayatFilter: RiwayatFilter;
  riwayatSort: 'terbaru' | 'terlama' | 'nominal';
  riwayatSearch: string;
  setRiwayatSearch: Dispatch<SetStateAction<string>>;
  setRiwayatPageSize: Dispatch<SetStateAction<number>>;
  riwayatPageSize: number;
  showRiwayatFilterSheet: boolean;
  setShowRiwayatFilterSheet: Dispatch<SetStateAction<boolean>>;
  filteredSortedHistory: UnifiedHistoryItem[];
  riwayatMultiSelect: boolean;
  setRiwayatMultiSelect: Dispatch<SetStateAction<boolean>>;
  selectedRiwayatIds: Set<string>;
  setSelectedRiwayatIds: Dispatch<SetStateAction<Set<string>>>;
  serverDataLoaded: boolean;
  syncStatus: SyncStatusState;
  privacyHidden: boolean;
  requestVoidHistoryTargets: (
    targets: HistoryCancellationTarget[],
    label?: string,
    instantUndo?: boolean
  ) => void;
  setDetailModal: Dispatch<SetStateAction<DetailModalState | null>>;
  forensicReport?: ForensicAuditReport;
}

export function RiwayatScreen({
  riwayatViewMode,
  setRiwayatViewMode,
  depositCycles,
  navigateToScreen,
  riwayatFilter,
  riwayatSort,
  riwayatSearch,
  setRiwayatSearch,
  setRiwayatPageSize,
  riwayatPageSize,
  showRiwayatFilterSheet,
  setShowRiwayatFilterSheet,
  filteredSortedHistory,
  riwayatMultiSelect,
  setRiwayatMultiSelect,
  selectedRiwayatIds,
  setSelectedRiwayatIds,
  serverDataLoaded,
  syncStatus,
  privacyHidden,
  requestVoidHistoryTargets,
  setDetailModal,
  forensicReport,
}: RiwayatScreenProps) {
  const [showForensicDetails, setShowForensicDetails] = useState(false);
  const paginatedItems = filteredSortedHistory.slice(0, riwayatPageSize);
  const hasMore = filteredSortedHistory.length > riwayatPageSize;
  const riwayatFilterCount =
    (riwayatFilter !== 'semua' ? 1 : 0) +
    (riwayatSort !== 'terbaru' ? 1 : 0);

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
        <ScrollReveal yOffset={10}>
          <Suspense fallback={<BentoCardSkeleton minHeight={180} lines={4} />}>
            <DepositCyclesView
              cycles={depositCycles}
              onStartPurchase={() => navigateToScreen('catat')}
              onGoToSetoran={() => navigateToScreen('setoran')}
            />
          </Suspense>
        </ScrollReveal>
      ) : (
        <>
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

          {forensicReport && forensicReport.findings.length > 0 && (
            <div
              className="form-card"
              style={{
                padding: '10px 14px',
                marginBottom: '10px',
                borderColor: forensicReport.criticalCount > 0 ? 'var(--red)' : 'var(--amber)',
              }}
            >
              <button
                type="button"
                onClick={() => setShowForensicDetails((prev) => !prev)}
                aria-expanded={showForensicDetails}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  background: 'transparent',
                  border: 0,
                  padding: 0,
                  textAlign: 'left',
                  cursor: 'pointer',
                  color: 'var(--ink)',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', fontWeight: 700 }}>
                  <AlertTriangle size={15} color={forensicReport.criticalCount > 0 ? 'var(--red)' : 'var(--amber)'} aria-hidden="true" />
                  <span>
                    Audit Forensik: {forensicReport.findings.length} temuan
                    {forensicReport.quarantinedCount > 0 ? ` (${forensicReport.quarantinedCount} dikarantina)` : ''}
                  </span>
                </span>
                <span style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 700 }}>
                  {showForensicDetails ? 'Tutup' : 'Lihat'}
                </span>
              </button>
              {showForensicDetails && (
                <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {forensicReport.findings.slice(0, 6).map((f) => (
                    <div
                      key={f.id}
                      style={{
                        fontSize: '12px',
                        lineHeight: 1.35,
                        padding: '6px 8px',
                        borderRadius: '8px',
                        background: 'var(--surface-subtle)',
                      }}
                    >
                      <strong style={{ color: f.severity === 'CRITICAL' ? 'var(--red)' : 'var(--ink)' }}>
                        [{f.severity === 'CRITICAL' ? 'Kritis' : f.severity === 'WARNING' ? 'Peringatan' : 'Info'}] {f.title}
                      </strong>
                      <div style={{ color: 'var(--muted)', marginTop: '2px' }}>{f.message}</div>
                    </div>
                  ))}
                  {forensicReport.findings.length > 6 && (
                    <div style={{ fontSize: '12px', color: 'var(--muted)' }}>
                      +{forensicReport.findings.length - 6} temuan lainnya tersedia di menu Laporan.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {forensicReport && forensicReport.findings.length === 0 && forensicReport.totalRecordsChecked > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--muted)', marginBottom: '8px', padding: '0 2px' }}>
              <ShieldCheck size={14} color="var(--green)" aria-hidden="true" />
              <span>Audit forensik bersih ({forensicReport.totalRecordsChecked} catatan diperiksa)</span>
            </div>
          )}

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
            <ScrollReveal className="home-activity-card riwayat-unified-list" yOffset={10}>
              {paginatedItems.map((item) => {
                const isLockedByPeriod = Boolean(item.isLockedByPeriod);
                const voidTarget: HistoryCancellationTarget | null =
                  !isLockedByPeriod && item.rawId && item.recordType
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
                          {isLockedByPeriod && (
                            <span
                              className="tag-chip-contoh"
                              style={{
                                fontSize: '12px',
                                fontWeight: 700,
                                padding: '2px 7px',
                                borderRadius: '6px',
                                border: '1px solid var(--border-hairline)',
                                color: 'var(--muted)',
                              }}
                            >
                              Terkunci
                            </span>
                          )}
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
                          {item.forensicFlag && (
                            <span
                              style={{
                                fontSize: '12px',
                                fontWeight: 700,
                                padding: '2px 7px',
                                borderRadius: '6px',
                                background: item.forensicFlag.severity === 'CRITICAL' ? 'rgba(220, 38, 38, 0.12)' : 'rgba(217, 119, 6, 0.14)',
                                color: item.forensicFlag.severity === 'CRITICAL' ? 'var(--red)' : 'var(--amber)',
                              }}
                              title={item.forensicFlag.message}
                            >
                              {item.forensicFlag.quarantined ? 'Dikarantina' : 'Perlu Audit'}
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
                          const isDuplicateType =
                            item.nominalText.trim().toLowerCase() === item.typeLabel.trim().toLowerCase();
                          return (
                            <>
                              {!isDuplicateType && (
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
                              )}
                              <span style={{ fontSize: '12px', color: 'var(--muted)', display: 'block', marginTop: isDuplicateType ? '0px' : '2px' }}>
                                Detail →
                              </span>
                            </>
                          );
                        })()}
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
            </ScrollReveal>
          ) : (
            <ScrollReveal yOffset={10}>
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
                      <th style={{ textAlign: 'right', fontWeight: 700 }}>Nilai</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedItems.map((item) => {
                      const timeDate = new Date(item.time);
                      const dateStr = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(timeDate);
                      const clockStr = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(timeDate);
                      const isDuplicateType =
                        item.nominalText.trim().toLowerCase() === item.typeLabel.trim().toLowerCase();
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
                              {item.forensicFlag && (
                                <span
                                  style={{
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    padding: '1px 6px',
                                    borderRadius: '6px',
                                    background: item.forensicFlag.severity === 'CRITICAL' ? 'rgba(220, 38, 38, 0.12)' : 'rgba(217, 119, 6, 0.14)',
                                    color: item.forensicFlag.severity === 'CRITICAL' ? 'var(--red)' : 'var(--amber)',
                                  }}
                                >
                                  {item.forensicFlag.quarantined ? 'Karantina' : 'Audit'}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="riwayat-table-cell-summary">
                            {item.summary}
                          </td>
                          <td style={{
                            textAlign: 'right',
                            fontWeight: 700,
                            fontVariantNumeric: 'tabular-nums',
                            whiteSpace: 'nowrap',
                            color: isDuplicateType
                              ? 'var(--muted)'
                              : item.nominalText.startsWith('+')
                              ? 'var(--green)'
                              : item.nominalText.startsWith('-')
                              ? 'var(--red)'
                              : 'var(--ink)',
                          }}>
                            {(() => {
                              if (!isDuplicateType) {
                                return privacyHidden && item.nominalText.includes('Rp')
                                  ? 'Rp ••••••'
                                  : item.nominalText;
                              }
                              const pcsMatch = item.summary.match(/(\d+\s*pcs)/i);
                              return pcsMatch ? pcsMatch[1] : 'Detail →';
                            })()}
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
            </ScrollReveal>
          )}
        </>
      )}
    </div>
  );
}
