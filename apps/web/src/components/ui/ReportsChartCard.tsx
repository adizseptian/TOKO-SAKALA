import { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { calculatePeriodSummary, type CatalogProduct } from '@/engine/v1/engineBridge';
import type { TokoSakalaPayload } from '@/storage/types';
import { parseLocalDateKey } from '@/utils/localDate';
import { SAKALA_DURATIONS, SAKALA_SPRING } from '@/utils/motion';
import { MoneyDisplay } from './MoneyDisplay';

export interface ReportsChartCardProps {
  docPayload: TokoSakalaPayload;
  catalog: CatalogProduct[];
  anchorDateKey: string;
  period?: 'HARI' | 'MINGGU' | 'BULAN' | 'TAHUN';
  range?: { start: string; end: string };
  privacyHidden?: boolean;
}

interface ChartDatum {
  key: string;
  shortLabel: string;
  fullLabel: string;
  netRevenue: number;
  netCashProfit: number;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const SHORT_DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export function ReportsChartCard({
  docPayload,
  catalog,
  anchorDateKey,
  period = 'BULAN',
  range,
  privacyHidden = false,
}: ReportsChartCardProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const barTransition = prefersReduced
    ? { duration: SAKALA_DURATIONS.fade, ease: 'easeOut' as const }
    : SAKALA_SPRING.micro;

  const { chartData, chartTitle } = useMemo<{ chartData: ChartDatum[]; chartTitle: string }>(() => {
    const anchor = parseLocalDateKey(anchorDateKey) ?? new Date();
    const rangeStartMs = range ? Date.parse(range.start) : NaN;
    const rangeEndMs = range ? Date.parse(range.end) : NaN;
    const rows: ChartDatum[] = [];

    if (period === 'HARI') {
      const baseStart = Number.isFinite(rangeStartMs)
        ? new Date(rangeStartMs)
        : new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate(), 0, 0, 0, 0);
      const dayLabel = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(baseStart);
      const slots = [
        { hStart: 0, hEnd: 5, label: '00–06' },
        { hStart: 6, hEnd: 11, label: '06–12' },
        { hStart: 12, hEnd: 17, label: '12–18' },
        { hStart: 18, hEnd: 23, label: '18–24' },
      ];
      for (const slot of slots) {
        const s = new Date(baseStart.getFullYear(), baseStart.getMonth(), baseStart.getDate(), slot.hStart, 0, 0, 0);
        const e = new Date(baseStart.getFullYear(), baseStart.getMonth(), baseStart.getDate(), slot.hEnd, 59, 59, 999);
        const clampedStart = Number.isFinite(rangeStartMs) ? Math.max(rangeStartMs, s.getTime()) : s.getTime();
        const clampedEnd = Number.isFinite(rangeEndMs) ? Math.min(rangeEndMs, e.getTime()) : e.getTime();
        const summary = calculatePeriodSummary(
          docPayload,
          catalog,
          new Date(clampedStart).toISOString(),
          new Date(clampedEnd).toISOString()
        );
        rows.push({
          key: `hari-${slot.label}`,
          shortLabel: slot.label,
          fullLabel: `${dayLabel} · ${slot.label}`,
          netRevenue: summary.omzetBersih.min,
          netCashProfit: summary.saldoAkhirToko,
        });
      }
      return { chartData: rows, chartTitle: `Rincian ${dayLabel}` };
    }

    if (period === 'MINGGU') {
      const weekStart = Number.isFinite(rangeStartMs)
        ? new Date(rangeStartMs)
        : (() => {
            const d = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate(), 0, 0, 0, 0);
            const day = d.getDay();
            const diff = day === 0 ? -6 : 1 - day;
            d.setDate(d.getDate() + diff);
            return d;
          })();
      for (let i = 0; i < 7; i += 1) {
        const d = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + i);
        const s = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
        const e = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
        const clampedStart = Number.isFinite(rangeStartMs) ? Math.max(rangeStartMs, s.getTime()) : s.getTime();
        const clampedEnd = Number.isFinite(rangeEndMs) ? Math.min(rangeEndMs, e.getTime()) : e.getTime();
        const summary = calculatePeriodSummary(
          docPayload,
          catalog,
          new Date(clampedStart).toISOString(),
          new Date(clampedEnd).toISOString()
        );
        rows.push({
          key: `minggu-${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`,
          shortLabel: SHORT_DAYS[d.getDay()] ?? 'Hr',
          fullLabel: new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short' }).format(d),
          netRevenue: summary.omzetBersih.min,
          netCashProfit: summary.saldoAkhirToko,
        });
      }
      return { chartData: rows, chartTitle: '7 hari periode terpilih' };
    }

    if (period === 'BULAN') {
      const monthStart = Number.isFinite(rangeStartMs)
        ? new Date(rangeStartMs)
        : new Date(anchor.getFullYear(), anchor.getMonth(), 1, 0, 0, 0, 0);
      const monthEnd = Number.isFinite(rangeEndMs)
        ? new Date(rangeEndMs)
        : new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0, 23, 59, 59, 999);
      const y = monthStart.getFullYear();
      const m = monthStart.getMonth();
      const daysInMonth = monthEnd.getDate();
      let weekIdx = 1;
      for (let startDay = 1; startDay <= daysInMonth; startDay += 7) {
        const endDay = Math.min(daysInMonth, startDay + 6);
        const s = new Date(y, m, startDay, 0, 0, 0, 0);
        const e = new Date(y, m, endDay, 23, 59, 59, 999);
        const summary = calculatePeriodSummary(docPayload, catalog, s.toISOString(), e.toISOString());
        const monthShort = SHORT_MONTHS[m] ?? '';
        rows.push({
          key: `bulan-${y}-${m}-w${weekIdx}`,
          shortLabel: `Mg ${weekIdx}`,
          fullLabel: `${startDay}–${endDay} ${monthShort} ${y}`,
          netRevenue: summary.omzetBersih.min,
          netCashProfit: summary.saldoAkhirToko,
        });
        weekIdx += 1;
      }
      const monthFull = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(monthStart);
      return { chartData: rows, chartTitle: monthFull };
    }

    // TAHUN: 12 bulan strictly dalam tahun anchor
    const targetYear = Number.isFinite(rangeStartMs) ? new Date(rangeStartMs).getFullYear() : anchor.getFullYear();
    for (let m = 0; m < 12; m += 1) {
      const s = new Date(targetYear, m, 1, 0, 0, 0, 0);
      const e = new Date(targetYear, m + 1, 0, 23, 59, 59, 999);
      const summary = calculatePeriodSummary(docPayload, catalog, s.toISOString(), e.toISOString());
      rows.push({
        key: `tahun-${targetYear}-${m}`,
        shortLabel: SHORT_MONTHS[m] ?? 'Bln',
        fullLabel: new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(s),
        netRevenue: summary.omzetBersih.min,
        netCashProfit: summary.saldoAkhirToko,
      });
    }
    return { chartData: rows, chartTitle: `Tahun ${targetYear}` };
  }, [docPayload, catalog, anchorDateKey, period, range]);

  const [selectedIndex, setSelectedIndex] = useState<number>(Math.max(0, chartData.length - 1));
  useEffect(() => {
    let lastActiveIdx = -1;
    for (let i = chartData.length - 1; i >= 0; i -= 1) {
      if (chartData[i].netRevenue !== 0 || chartData[i].netCashProfit !== 0) {
        lastActiveIdx = i;
        break;
      }
    }
    setSelectedIndex(lastActiveIdx >= 0 ? lastActiveIdx : Math.max(0, chartData.length - 1));
  }, [period, anchorDateKey, chartData]);

  const safeIndex = Math.min(Math.max(0, selectedIndex), Math.max(0, chartData.length - 1));
  const activeDatum = chartData[safeIndex] ?? chartData[chartData.length - 1];
  const maxAbsVal = Math.max(
    1,
    ...chartData.map((d) => Math.max(Math.abs(d.netRevenue), Math.abs(d.netCashProfit)))
  );
  const hasAnyValues = chartData.some((d) => d.netRevenue !== 0 || d.netCashProfit !== 0);

  if (!hasAnyValues) {
    const cleanPeriodLabel = chartTitle.replace(/^Rincian\s+/i, '');
    return (
      <section className="reports-chart-card is-empty bento-card" aria-label={`Grafik ${chartTitle}`}>
        <span className="reports-chart-empty-dot" aria-hidden="true" />
        <span className="reports-chart-empty-strip-text">
          Belum ada transaksi pada {cleanPeriodLabel}.
        </span>
      </section>
    );
  }

  return (
    <section className="reports-chart-card is-compact bento-card" aria-label={`Grafik ${chartTitle}`}>
      <div className="reports-chart-head">
        <span className="reports-chart-title">{chartTitle}</span>
        {activeDatum && (
          <div className="reports-chart-readout-pill tabular-nums" aria-label={`${activeDatum.fullLabel}`}>
            <span className="reports-chart-readout-month">{activeDatum.shortLabel}</span>
            <span aria-hidden="true">·</span>
            <MoneyDisplay amount={activeDatum.netRevenue} size="sm" privacyHidden={privacyHidden} animate />
            <span
              className="reports-chart-profit-sub"
              style={activeDatum.netCashProfit < 0 ? { color: 'var(--red)' } : undefined}
              aria-label="Saldo Akhir Toko"
            >
              (Saldo <MoneyDisplay amount={activeDatum.netCashProfit} size="inline" privacyHidden={privacyHidden} animate />)
            </span>
          </div>
        )}
      </div>

      <div className="reports-chart-bars-area" role="group" aria-label="Perbandingan omzet bersih dan saldo akhir toko pada rentang waktu terpilih">
        <div
          className="reports-chart-columns"
          style={{ gridTemplateColumns: `repeat(${Math.max(1, chartData.length)}, minmax(0, 1fr))` }}
        >
          {chartData.map((datum, idx) => {
            const isSelected = idx === safeIndex;
            const revHeightPct = datum.netRevenue !== 0 ? Math.max(10, Math.round((Math.abs(datum.netRevenue) / maxAbsVal) * 100)) : 4;
            const profitHeightPct = datum.netCashProfit !== 0 ? Math.max(8, Math.round((Math.abs(datum.netCashProfit) / maxAbsVal) * 100)) : 4;
            const revScale = Math.max(0.04, Math.min(1, revHeightPct / 100));
            const profitScale = Math.max(0.04, Math.min(1, profitHeightPct / 100));

            return (
              <button
                key={datum.key}
                type="button"
                className={`reports-chart-col ${isSelected ? 'active' : ''}`}
                aria-pressed={isSelected}
                aria-label={`${datum.fullLabel}: Omzet Bersih Rp ${new Intl.NumberFormat('id-ID').format(datum.netRevenue)}, Saldo Akhir Toko Rp ${new Intl.NumberFormat('id-ID').format(datum.netCashProfit)}`}
                onClick={() => setSelectedIndex(idx)}
              >
                <div className="reports-chart-bar-pair">
                  <motion.span
                    className="reports-bar reports-bar-revenue"
                    initial={false}
                    animate={{ scaleY: revScale }}
                    transition={barTransition}
                    style={{
                      transformOrigin: 'bottom center',
                      ...(datum.netRevenue < 0 ? { background: 'var(--red)' } : undefined),
                    }}
                  />
                  <motion.span
                    className="reports-bar reports-bar-profit"
                    initial={false}
                    animate={{ scaleY: profitScale }}
                    transition={barTransition}
                    style={{
                      transformOrigin: 'bottom center',
                      ...(datum.netCashProfit < 0 ? { background: 'var(--red)' } : undefined),
                    }}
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
