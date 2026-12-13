import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { calculatePeriodSummary, type CatalogProduct } from '@/engine/v1/engineBridge';
import type { TokoSakalaPayload } from '@/storage/types';
import { SAKALA_DURATIONS, SAKALA_SPRING } from '@/utils/motion';
import { MoneyDisplay } from './MoneyDisplay';

export interface ReportsChartCardProps {
  docPayload: TokoSakalaPayload;
  catalog: CatalogProduct[];
  anchorDateKey: string;
  privacyHidden?: boolean;
}

interface MonthChartDatum {
  key: string;
  shortLabel: string;
  fullLabel: string;
  netRevenue: number;
  netCashProfit: number;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function ReportsChartCard({
  docPayload,
  catalog,
  anchorDateKey,
  privacyHidden = false,
}: ReportsChartCardProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const barTransition = prefersReduced
    ? { duration: SAKALA_DURATIONS.fade, ease: 'easeOut' as const }
    : SAKALA_SPRING.micro;
  const monthsData = useMemo<MonthChartDatum[]>(() => {
    const parts = anchorDateKey.split('-');
    const baseYear = Number(parts[0]) || new Date().getFullYear();
    const baseMonth = (Number(parts[1]) || 1) - 1;
    const rows: MonthChartDatum[] = [];

    for (let offset = 5; offset >= 0; offset -= 1) {
      const d = new Date(baseYear, baseMonth - offset, 1);
      const y = d.getFullYear();
      const m = d.getMonth();
      const startIso = new Date(y, m, 1, 0, 0, 0, 0).toISOString();
      const endIso = new Date(y, m + 1, 0, 23, 59, 59, 999).toISOString();
      const summary = calculatePeriodSummary(docPayload, catalog, startIso, endIso);
      rows.push({
        key: `${y}-${m}`,
        shortLabel: SHORT_MONTHS[m] ?? 'Bln',
        fullLabel: new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(d),
        netRevenue: Math.max(0, summary.untungKotor.min),
        netCashProfit: Math.max(0, summary.untungBersih?.min ?? 0),
      });
    }
    return rows;
  }, [docPayload, catalog, anchorDateKey]);

  const [selectedIndex, setSelectedIndex] = useState<number>(monthsData.length - 1);
  const safeIndex = Math.min(Math.max(0, selectedIndex), Math.max(0, monthsData.length - 1));
  const activeDatum = monthsData[safeIndex] ?? monthsData[monthsData.length - 1];
  const maxVal = Math.max(
    1,
    ...monthsData.map((d) => Math.max(d.netRevenue, d.netCashProfit))
  );
  const hasAnyValues = monthsData.some((d) => d.netRevenue > 0 || d.netCashProfit > 0);

  return (
    <section className="reports-chart-card bento-card" aria-label="Grafik 6 bulan terakhir">
      <div className="reports-chart-head">
        <span className="reports-chart-title">6 bulan terakhir</span>
        {activeDatum && (
          <div className="reports-chart-readout-pill tabular-nums" aria-label={`${activeDatum.fullLabel}`}>
            <span className="reports-chart-readout-month">{activeDatum.shortLabel}</span>
            <span aria-hidden="true">·</span>
            <MoneyDisplay amount={activeDatum.netRevenue} size="sm" privacyHidden={privacyHidden} animate />
            <span className="reports-chart-profit-sub" aria-label="Saldo Akhir Toko">
              (Saldo <MoneyDisplay amount={activeDatum.netCashProfit} size="inline" privacyHidden={privacyHidden} animate />)
            </span>
          </div>
        )}
      </div>

      {!hasAnyValues ? (
        <div className="reports-chart-empty-hint">
          Grafik otomatis terisi saat penjualan &amp; kas tercatat
        </div>
      ) : null}

      <div className="reports-chart-bars-area" role="group" aria-label="Perbandingan omzet bersih dan saldo akhir toko per bulan">
        <div className="reports-chart-columns">
          {monthsData.map((datum, idx) => {
            const isSelected = idx === safeIndex;
            const revHeightPct = datum.netRevenue > 0 ? Math.max(10, Math.round((datum.netRevenue / maxVal) * 100)) : 4;
            const profitHeightPct = datum.netCashProfit > 0 ? Math.max(8, Math.round((datum.netCashProfit / maxVal) * 100)) : 4;
            const revScale = Math.max(0.04, Math.min(1, revHeightPct / 100));
            const profitScale = Math.max(0.04, Math.min(1, profitHeightPct / 100));

            return (
              <button
                key={datum.key}
                type="button"
                className={`reports-chart-col ${isSelected ? 'active' : ''}`}
                aria-pressed={isSelected}
                aria-label={`${datum.fullLabel}: Omzet Rp ${new Intl.NumberFormat('id-ID').format(datum.netRevenue)}, Saldo Akhir Toko Rp ${new Intl.NumberFormat('id-ID').format(datum.netCashProfit)}`}
                onClick={() => setSelectedIndex(idx)}
              >
                <div className="reports-chart-bar-pair">
                  <motion.span
                    className="reports-bar reports-bar-revenue"
                    initial={false}
                    animate={{ scaleY: revScale }}
                    transition={barTransition}
                    style={{ transformOrigin: 'bottom center' }}
                  />
                  <motion.span
                    className="reports-bar reports-bar-profit"
                    initial={false}
                    animate={{ scaleY: profitScale }}
                    transition={barTransition}
                    style={{ transformOrigin: 'bottom center' }}
                  />
                </div>
                <span className="reports-chart-month-label">{datum.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="reports-chart-legend">
        <span className="reports-legend-item">
          <span className="reports-legend-dot revenue" aria-hidden="true" />
          <span>Omzet bersih</span>
        </span>
        <span className="reports-legend-item">
          <span className="reports-legend-dot profit" aria-hidden="true" />
          <span>Saldo akhir toko</span>
        </span>
      </div>
    </section>
  );
}
