import { SolarBanknote2Linear, SolarBoxLinear, SolarCartLarge2Linear } from './icons/SolarFocusIcons';
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { DepositCycleSummary } from '@/domain/deposit-cycles';
import { ProductSemanticIcon } from './ui/animated-icons';
import { SakalaCompanionSpot } from './ui/SakalaCompanionSpot';

interface DepositCyclesViewProps {
  cycles: DepositCycleSummary[];
  onStartPurchase?: () => void;
  onGoToSetoran?: () => void;
}

const fmt = (n: number): string => new Intl.NumberFormat('id-ID').format(Math.trunc(n));

function formatCycleDate(iso: string | null): string {
  if (!iso) return 'Awal toko';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function DepositCyclesView({
  cycles,
  onStartPurchase,
  onGoToSetoran,
}: DepositCyclesViewProps) {
  const [expandedCycleKey, setExpandedCycleKey] = useState<string | null>(() => {
    const active = cycles.find((c) => c.isCurrent);
    return active ? `cycle-${active.cycleNumber}` : null;
  });

  const meaningfulCycles = [...cycles].filter((c) => c.hasActivity).reverse();

  if (meaningfulCycles.length === 0) {
    return (
      <div className="form-card" style={{ textAlign: 'center', padding: '28px 16px' }}>
        <SakalaCompanionSpot
          variant="empty"
          mood="curious"
          size={76}
          tips={[
            'Belum ada siklus belanja & setoran nih.',
            'Catat belanja pertama buat mulai siklus baru.',
          ]}
          action={
            onStartPurchase ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={onStartPurchase}
                style={{ minHeight: '44px', padding: '0 16px', fontWeight: 600 }}
              >
                <SolarCartLarge2Linear size={16} />
                <span>Catat Belanja Pertama</span>
              </button>
            ) : undefined
          }
        />
      </div>
    );
  }

  return (
    <div className="cycle-card-list">
      {meaningfulCycles.map((cycle) => {
        const key = `cycle-${cycle.cycleNumber}`;
        const isExpanded = expandedCycleKey === key;
        const statusClass =
          cycle.depositStatus === 'COCOK'
            ? 'cycle-status-ok'
            : cycle.depositStatus === 'KURANG'
              ? 'cycle-status-short'
              : cycle.depositStatus === 'LEBIH'
                ? 'cycle-status-over'
                : 'cycle-status-active';

        const statusLabel =
          cycle.depositStatus === 'BERJALAN'
            ? 'Siklus Berjalan'
            : cycle.depositStatus === 'COCOK'
              ? 'Setoran Cocok'
              : cycle.depositStatus === 'KURANG'
                ? `Kurang Rp ${fmt(Math.abs(cycle.discrepancy ?? 0))}`
                : `Lebih Rp ${fmt(cycle.discrepancy ?? 0)}`;

        const detailCount =
          cycle.carryOverItems.length +
          cycle.purchases.length +
          cycle.expensesList.length +
          cycle.otherIncomesList.length +
          cycle.damagesList.length +
          cycle.endingStockItems.length;

        return (
          <section key={key} className="cycle-card" aria-label={`Siklus Setoran ke-${cycle.cycleNumber}`}>
            {/* Header Siklus */}
            <div className="cycle-card-head">
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <h2 className="cycle-card-title">
                    {cycle.isCurrent
                      ? `Siklus Berjalan · Setoran ke-${cycle.cycleNumber}`
                      : `Siklus Setoran ke-${cycle.cycleNumber}`}
                  </h2>
                </div>
                <span className="cycle-card-date">
                  {cycle.isCurrent
                    ? `Sejak ${formatCycleDate(cycle.startAt)}`
                    : `${formatCycleDate(cycle.startAt)} → ${formatCycleDate(cycle.endAt)}`}
                </span>
              </div>
              <span className={`cycle-status-badge ${statusClass}`}>{statusLabel}</span>
            </div>

            {/* Ringkasan Alur Siklus: Stok Bawaan -> Belanja/Refill -> Potensi Jual -> Hasil */}
            <div className="cycle-flow-grid">
              {(cycle.cycleNumber > 1 || cycle.openingUnits > 0) && (
                <div className="cycle-flow-row">
                  <span className="cycle-flow-label">Sisa stok awal siklus</span>
                  <strong className="cycle-flow-val">
                    {fmt(cycle.openingUnits)} pcs · Rp {fmt(cycle.openingRetailValue)}
                  </strong>
                </div>
              )}

              <div className="cycle-flow-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <span className="cycle-flow-label">
                    {cycle.cycleNumber === 1 ? 'Belanja barang' : 'Belanja / Refill'}
                  </span>
                  {cycle.newProductsCount > 0 && (
                    <span className="cycle-tag-new">{cycle.newProductsCount} Barang Baru</span>
                  )}
                  {cycle.refillProductsCount > 0 && (
                    <span className="cycle-tag-refill">{cycle.refillProductsCount} Restok</span>
                  )}
                </div>
                <strong className="cycle-flow-val">
                  +{fmt(cycle.totalPurchaseUnits)} pcs · Modal Rp {fmt(cycle.totalPurchaseCost)}
                </strong>
              </div>

              {cycle.openingStockCheckedUnits > 0 && (
                <div className="cycle-flow-row">
                  <span className="cycle-flow-label">Stok awal fisik dicatat</span>
                  <strong className="cycle-flow-val">
                    +{fmt(cycle.openingStockCheckedUnits)} pcs · Rp {fmt(cycle.openingStockCheckedRetailValue)}
                  </strong>
                </div>
              )}

              <div className="cycle-potential-bar">
                <span>Potensi jual siklus (jika terjual semua)</span>
                <strong>Rp {fmt(cycle.totalCycleRetailPotential)}</strong>
              </div>
            </div>

            {/* Penjualan, Potongan & Jasa */}
            <div className="cycle-ledger-rows">
              <div className="cycle-flow-row">
                <span className="cycle-flow-label">
                  Terjual terhitung ({cycle.stockChecksCount} cek stok)
                </span>
                <strong className="cycle-flow-val">
                  {fmt(cycle.soldUnits)} pcs · Rp {fmt(cycle.grossSales)}
                </strong>
              </div>

              {(cycle.discountTotal.min > 0 || cycle.discountTotal.max > 0) && (
                <div className="cycle-flow-row">
                  <span className="cycle-flow-label">Diskon hari tertentu</span>
                  <strong className="cycle-flow-val is-negative">
                    {cycle.discountTotal.min === cycle.discountTotal.max
                      ? `-Rp ${fmt(cycle.discountTotal.min)}`
                      : `-Rp ${fmt(cycle.discountTotal.min)} s/d ${fmt(cycle.discountTotal.max)}`}
                  </strong>
                </div>
              )}

              {cycle.damageUnits > 0 && (
                <div className="cycle-flow-row">
                  <span className="cycle-flow-label">Barang rusak (harga jual)</span>
                  <strong className="cycle-flow-val is-negative">
                    {fmt(cycle.damageUnits)} pcs · −Rp {fmt(cycle.damageLossRetail)}
                  </strong>
                </div>
              )}

              {cycle.expensesLaci > 0 && (
                <div className="cycle-flow-row">
                  <span className="cycle-flow-label">Pengeluaran dari laci kasir</span>
                  <strong className="cycle-flow-val is-negative">-Rp {fmt(cycle.expensesLaci)}</strong>
                </div>
              )}

              {cycle.expensesOther > 0 && (
                <div className="cycle-flow-row">
                  <span className="cycle-flow-label">Pengeluaran luar laci (info)</span>
                  <strong className="cycle-flow-val muted">Rp {fmt(cycle.expensesOther)}</strong>
                </div>
              )}

              {cycle.otherIncomeTotal > 0 && (
                <div className="cycle-flow-row">
                  <span className="cycle-flow-label">Keuntungan jasa / pemasukan lain</span>
                  <strong className="cycle-flow-val is-positive">+Rp {fmt(cycle.otherIncomeTotal)}</strong>
                </div>
              )}
              <div className="cycle-flow-row">
                <span className="cycle-flow-label">Omzet bersih / Setoran seharusnya</span>
                <strong className={`cycle-flow-val ${cycle.omzetBersih < 0 ? 'is-negative' : ''}`}>
                  {cycle.omzetBersih < 0 ? `−Rp ${fmt(Math.abs(cycle.omzetBersih))}` : `Rp ${fmt(cycle.omzetBersih)}`}
                </strong>
              </div>
            </div>

            {/* Footer Hasil Setoran & Sisa Stok */}
            <div className="cycle-result-box">
              {cycle.isCurrent ? (
                <>
                  <div className="cycle-result-row">
                    <span>Sisa setoran perlu diserahkan</span>
                    <strong style={{ color: cycle.expectedDeposit > 0 ? 'var(--amber)' : 'var(--green)' }}>
                      Rp {fmt(cycle.expectedDeposit)}
                    </strong>
                  </div>
                  <div className="cycle-result-row secondary">
                    <span>Saldo akhir toko berjalan</span>
                    <strong style={{ color: cycle.saldoAkhirToko < 0 ? 'var(--red)' : 'var(--green)' }}>
                      {cycle.saldoAkhirToko < 0 ? `−Rp ${fmt(Math.abs(cycle.saldoAkhirToko))}` : `Rp ${fmt(cycle.saldoAkhirToko)}`}
                    </strong>
                  </div>
                  <div className="cycle-result-row secondary">
                    <span>Stok di toko sekarang ({fmt(cycle.endingUnits)} pcs)</span>
                    <strong>Nilai jual Rp {fmt(cycle.endingRetailValue)}</strong>
                  </div>
                </>
              ) : (
                <>
                  <div className="cycle-result-row">
                    <span>Setoran mitra: diterima / seharusnya</span>
                    <strong>
                      Rp {fmt(cycle.receivedAmount ?? 0)} / Rp {fmt(cycle.expectedDeposit)}
                    </strong>
                  </div>
                  <div className="cycle-result-row secondary">
                    <span>Saldo akhir toko siklus</span>
                    <strong style={{ color: cycle.saldoAkhirToko < 0 ? 'var(--red)' : 'var(--green)' }}>
                      {cycle.saldoAkhirToko < 0 ? `−Rp ${fmt(Math.abs(cycle.saldoAkhirToko))}` : `Rp ${fmt(cycle.saldoAkhirToko)}`}
                    </strong>
                  </div>
                  {(cycle.discrepancy ?? 0) !== 0 && (
                    <div className="cycle-result-row secondary">
                      <span>{(cycle.discrepancy ?? 0) > 0 ? 'Kelebihan setor (informasional siklus ini)' : 'Kurang setor (informasional siklus ini)'}</span>
                      <strong style={{ color: (cycle.discrepancy ?? 0) > 0 ? 'var(--blue)' : 'var(--red)' }}>
                        {(cycle.discrepancy ?? 0) > 0 ? `+Rp ${fmt(cycle.discrepancy ?? 0)}` : `−Rp ${fmt(Math.abs(cycle.discrepancy ?? 0))}`}
                      </strong>
                    </div>
                  )}
                  <div className="cycle-result-row secondary">
                    <span>Sisa stok dibawa ke siklus berikutnya ({fmt(cycle.endingUnits)} pcs)</span>
                    <strong>Nilai jual Rp {fmt(cycle.endingRetailValue)}</strong>
                  </div>
                  {cycle.depositNotes && (
                    <div className="cycle-note-line">Catatan: {cycle.depositNotes}</div>
                  )}
                </>
              )}
            </div>

            {/* Tombol Rincian Barang & Aksi */}
            <div className="cycle-actions-row">
              <button
                type="button"
                className="btn btn-paper cycle-expand-btn"
                aria-expanded={isExpanded}
                onClick={() => setExpandedCycleKey(isExpanded ? null : key)}
              >
                <SolarBoxLinear size={14} />
                <span>
                  {isExpanded ? 'Tutup rincian barang' : `Lihat rincian barang (${detailCount})`}
                </span>
                <ChevronDown
                  size={15}
                  className={`accordion-chevron ${isExpanded ? 'is-open' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {cycle.isCurrent && cycle.expectedDeposit > 0 && onGoToSetoran && (
                <button
                  type="button"
                  className="btn btn-primary cycle-setoran-btn"
                  onClick={onGoToSetoran}
                >
                  <span>Setor</span>
                </button>
              )}
            </div>

            {/* Rincian Barang Expandable with Accordion Glide */}
            <div
              className={`accordion-glide ${isExpanded ? 'is-open' : ''}`}
              aria-hidden={!isExpanded}
              inert={!isExpanded || undefined}
            >
              <div className="accordion-glide-inner">
                <div className="cycle-expanded-body">
                {cycle.carryOverItems.length > 0 && (
                  <div className="cycle-detail-block">
                    <div className="cycle-detail-heading">Sisa stok bawaan awal siklus</div>
                    {cycle.carryOverItems.map((it) => (
                      <div key={`open-${it.productId}`} className="cycle-detail-item">
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <ProductSemanticIcon name={it.productName} size={14} />
                          <span>{it.productName}</span>
                        </span>
                        <span className="tabular-nums">
                          {fmt(it.units)} pcs · Rp {fmt(it.retailValue)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {cycle.purchases.length > 0 && (
                  <div className="cycle-detail-block">
                    <div className="cycle-detail-heading">Belanja &amp; barang baru masuk</div>
                    {cycle.purchases.map((p) => (
                      <div key={p.id} className="cycle-detail-item">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap', minWidth: 0 }}>
                          <ProductSemanticIcon name={p.productName} size={14} />
                          <span>{p.productName}</span>
                          {p.isNewProduct && <span className="cycle-tag-new">Barang Baru</span>}
                          {p.isRefill && <span className="cycle-tag-refill">Restok</span>}
                        </div>
                        <span className="tabular-nums">
                          +{fmt(p.totalUnits)} pcs · Nota Rp {fmt(p.totalCost)} · Jual Rp {fmt(p.retailValue)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {cycle.otherIncomesList.length > 0 && (
                  <div className="cycle-detail-block">
                    <div className="cycle-detail-heading">Pemasukan jasa / lainnya</div>
                    {cycle.otherIncomesList.map((inc) => (
                      <div key={inc.id} className="cycle-detail-item">
                        <span>
                          <SolarBanknote2Linear size={12} style={{ verticalAlign: 'middle', marginRight: '4px', color: 'var(--green)' }} />
                          {inc.name} ({inc.quantity}x)
                        </span>
                        <span className="tabular-nums is-positive">+Rp {fmt(inc.totalAmount)}</span>
                      </div>
                    ))}
                  </div>
                )}

                {cycle.expensesList.length > 0 && (
                  <div className="cycle-detail-block">
                    <div className="cycle-detail-heading">Pengeluaran toko</div>
                    {cycle.expensesList.map((exp) => (
                      <div key={exp.id} className="cycle-detail-item">
                        <span>
                          {exp.description} ({exp.sourceMoney === 'LACI' ? 'Laci' : 'Pribadi'})
                        </span>
                        <span className="tabular-nums is-negative">−Rp {fmt(exp.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}

                {cycle.damagesList.length > 0 && (
                  <div className="cycle-detail-block">
                    <div className="cycle-detail-heading">Barang rusak (harga jual)</div>
                    {cycle.damagesList.map((dmg) => (
                      <div key={dmg.id} className="cycle-detail-item">
                        <span>{dmg.productName}</span>
                        <span className="tabular-nums is-negative">
                          −{fmt(dmg.units)} pcs{dmg.retailValue > 0 ? ` · −Rp ${fmt(dmg.retailValue)}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {cycle.endingStockItems.length > 0 && (
                  <div className="cycle-detail-block">
                    <div className="cycle-detail-heading">
                      {cycle.isCurrent ? 'Stok tersisa di toko sekarang' : 'Stok akhir saat setoran'}
                    </div>
                    {cycle.endingStockItems.map((it) => (
                      <div key={`end-${it.productId}`} className="cycle-detail-item">
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <ProductSemanticIcon name={it.productName} size={14} />
                          <span>{it.productName}</span>
                        </span>
                        <span className="tabular-nums">
                          {fmt(it.units)} pcs · Rp {fmt(it.retailValue)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                </div>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
