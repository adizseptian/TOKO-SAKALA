import { SolarCalendarLinear, SolarClockCircleLinear, SolarRestartLinear } from './icons/SolarFocusIcons';
import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { showSakalaToast } from './ui/SakalaToast';
import { ResponsiveSheet } from './ResponsiveSheet';
import { useNativeGestures } from '@/hooks/useNativeGestures';

export interface TemporalHeadlineBarProps {
  /** Null indicates real-time LIVE mode; otherwise ISO timestamp for historical point in time */
  selectedAsOfIso: string | null;
  onChangeAsOfIso: (nextIso: string | null) => void;
  /** Optional label prefix, e.g., "Posisi Data" or "Tanggal Nota" */
  contextLabel?: string;
  /** Optional fallback live clock timestamp; when omitted, TemporalHeadlineBar ticks internally */
  liveNowIso?: string;
  /** Optional compact layout modifier */
  compact?: boolean;
}

function formatWibDateParts(iso: string): {
  fullDateLabel: string;
  timeWibLabel: string;
  dateKey: string;
  timeInputVal: string;
} {
  const parsed = new Date(iso);
  const target = Number.isNaN(parsed.getTime()) ? new Date() : parsed;

  const weekday = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    timeZone: 'Asia/Jakarta',
  }).format(target);
  const day = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(target);
  const month = new Intl.DateTimeFormat('id-ID', {
    month: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(target);
  const year = new Intl.DateTimeFormat('id-ID', {
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(target);
  const hhmm = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  })
    .format(target)
    .replace('.', ':');

  // Jakarta date key YYYY-MM-DD and HH:MM
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  }).formatToParts(target);

  const getPart = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  const dateKey = `${getPart('year')}-${getPart('month')}-${getPart('day')}`;
  const hourVal = getPart('hour') === '24' ? '00' : getPart('hour');
  const timeInputVal = `${hourVal}:${getPart('minute')}`;

  return {
    fullDateLabel: `${weekday}, ${day} ${month} ${year}`,
    timeWibLabel: `${hhmm} WIB`,
    dateKey,
    timeInputVal,
  };
}

function buildWibIso(dateKey: string, timeHHMM: string): string | null {
  const cleanTime = /^\d{2}:\d{2}$/.test(timeHHMM) ? timeHHMM : '23:59';
  const parsedMs = Date.parse(`${dateKey}T${cleanTime}:00+07:00`);
  if (!Number.isFinite(parsedMs)) return null;
  return new Date(parsedMs).toISOString();
}

export function TemporalHeadlineBar({
  selectedAsOfIso,
  onChangeAsOfIso,
  contextLabel,
  liveNowIso,
  compact = false,
}: TemporalHeadlineBarProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [internalNowIso, setInternalNowIso] = useState<string>(() => new Date().toISOString());
  const isLive = selectedAsOfIso === null;

  useEffect(() => {
    if (!isLive || liveNowIso !== undefined) return;
    const id = window.setInterval(() => {
      setInternalNowIso(new Date().toISOString());
    }, 30_000);
    return () => window.clearInterval(id);
  }, [isLive, liveNowIso]);

  const activeLiveIso = liveNowIso ?? internalNowIso;
  const effectiveIso = selectedAsOfIso ?? activeLiveIso;
  const formatted = formatWibDateParts(effectiveIso);
  const todayWibKey = formatWibDateParts(activeLiveIso).dateKey;

  const [draftDate, setDraftDate] = useState(formatted.dateKey);
  const [draftTime, setDraftTime] = useState(formatted.timeInputVal);

  const openPickerSheet = () => {
    setDraftDate(formatted.dateKey);
    setDraftTime(formatted.timeInputVal);
    setSheetOpen(true);
  };

  const shiftDays = (deltaDays: number) => {
    const baseMs = Date.parse(effectiveIso);
    const safeMs = Number.isFinite(baseMs) ? baseMs : Date.now();
    const targetParts = formatWibDateParts(new Date(safeMs + deltaDays * 86_400_000).toISOString());

    // When stepping back from LIVE, default to 23:59 WIB so the complete snapshot of that day is shown
    const targetTime = deltaDays < 0 && isLive ? '23:59' : formatted.timeInputVal;
    const candidateIso = buildWibIso(targetParts.dateKey, targetTime);
    if (!candidateIso) return;

    const nowMs = Date.now();
    if (deltaDays > 0 && (Date.parse(candidateIso) >= nowMs - 60_000 || targetParts.dateKey >= todayWibKey)) {
      onChangeAsOfIso(null);
      return;
    }
    onChangeAsOfIso(candidateIso);
  };

  const applyDraft = () => {
    const cleanDate = draftDate || todayWibKey;
    const candidateIso = buildWibIso(cleanDate, draftTime);
    if (!candidateIso) {
      setSheetOpen(false);
      return;
    }
    const nowMs = Date.now();
    if (Date.parse(candidateIso) >= nowMs - 30_000) {
      onChangeAsOfIso(null);
    } else {
      onChangeAsOfIso(candidateIso);
    }
    setSheetOpen(false);
  };

  const { isPressed, isHolding, gestureProps } = useNativeGestures({
    swipeThresholdPx: 48,
    onSwipeRight: () => {
      shiftDays(-1);
    },
    onSwipeLeft: () => {
      if (!isLive) {
        shiftDays(1);
      }
    },
    onHold: () => {
      if (!isLive) {
        onChangeAsOfIso(null);
        showSakalaToast('Kembali ke waktu LIVE (Sekarang)', { tone: 'info' });
      } else {
        showSakalaToast('Sudah di waktu LIVE (Sekarang)', { tone: 'info' });
      }
    },
  });

  const shortDateLabel = formatted.fullDateLabel.replace(/^[^,]+,\s*/, '');

  return (
    <>
      <section
        className={`temporal-headline-bar native-touch-surface ${isLive ? 'is-live' : 'is-history'} ${compact ? 'is-compact' : ''} ${isPressed ? 'is-pressing' : ''} ${isHolding ? 'is-holding' : ''}`}
        aria-label={contextLabel ? `${contextLabel}: ${formatted.fullDateLabel}` : 'Waktu data toko'}
        {...gestureProps}
      >
        <div className="temporal-headline-single-row">
          <span className={`temporal-status-pill ${isLive ? 'live' : 'history'}`}>
            <span className="temporal-status-dot" aria-hidden="true" />
            <span>{isLive ? 'LIVE' : 'RIWAYAT'}</span>
          </span>

          <div className="temporal-headline-main">
            <button
              type="button"
              className="temporal-nav-btn"
              onClick={() => shiftDays(-1)}
              aria-label="Mundur 1 hari"
            >
              <ChevronLeft size={16} strokeWidth={2.4} />
            </button>

            <button
              type="button"
              className="temporal-date-trigger"
              onClick={openPickerSheet}
              aria-label={`Ubah tanggal dan jam (${formatted.fullDateLabel} ${formatted.timeWibLabel})`}
            >
              <span className="temporal-date-text tabular-nums">{shortDateLabel}</span>
              <span className="temporal-date-sep" aria-hidden="true">·</span>
              <span className="temporal-time-chip tabular-nums">{formatted.timeWibLabel.replace(' WIB', '')}</span>
            </button>

            <button
              type="button"
              className="temporal-nav-btn"
              onClick={() => shiftDays(1)}
              disabled={isLive}
              aria-label="Maju 1 hari"
            >
              <ChevronRight size={16} strokeWidth={2.4} />
            </button>
          </div>

          {!isLive && (
            <button
              type="button"
              className="temporal-reset-live-btn"
              onClick={() => onChangeAsOfIso(null)}
              aria-label="Kembali ke waktu LIVE"
              title="Kembali ke waktu LIVE"
            >
              <span data-motion="undo" style={{ display: 'inline-flex', alignItems: 'center' }}>
                <SolarRestartLinear size={13} />
              </span>
              <span>Live</span>
            </button>
          )}
        </div>
      </section>

      <ResponsiveSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title="Pilih Waktu Data (Time-Travel)"
        description="Lihat kondisi stok, belanja, dan riwayat toko pada tanggal serta jam tertentu."
      >
        <div className="temporal-sheet-presets">
          <button
            type="button"
            className={`temporal-preset-btn ${isLive ? 'active' : ''}`}
            aria-pressed={isLive}
            onClick={() => {
              onChangeAsOfIso(null);
              setSheetOpen(false);
            }}
          >
            <span className="temporal-preset-title">Sekarang · LIVE</span>
            <span className="temporal-preset-sub">Data paling baru real-time</span>
          </button>

          <button
            type="button"
            className="temporal-preset-btn"
            onClick={() => {
              const yesterdayWibKey = formatWibDateParts(
                new Date(Date.now() - 86_400_000).toISOString(),
              ).dateKey;
              const yesterdayIso = buildWibIso(yesterdayWibKey, '23:59');
              if (yesterdayIso) {
                onChangeAsOfIso(yesterdayIso);
              }
              setSheetOpen(false);
            }}
          >
            <span className="temporal-preset-title">Akhir Kemarin</span>
            <span className="temporal-preset-sub">Posisi pukul 23:59 WIB</span>
          </button>
        </div>

        <div className="temporal-sheet-inputs">
          <div className="field-group">
            <label htmlFor="temporal-date-input" className="field-label">
              <SolarCalendarLinear size={13} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
              Tanggal
            </label>
            <input
              id="temporal-date-input"
              type="date"
              max={todayWibKey}
              className="field-input tabular-nums"
              value={draftDate}
              onChange={(e) => setDraftDate(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label htmlFor="temporal-time-input" className="field-label">
              <SolarClockCircleLinear size={13} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
              Jam (WIB)
            </label>
            <input
              id="temporal-time-input"
              type="time"
              className="field-input tabular-nums"
              value={draftTime}
              onChange={(e) => setDraftTime(e.target.value)}
            />
          </div>
        </div>

        <div className="temporal-sheet-actions">
          <button type="button" className="btn btn-primary" onClick={applyDraft}>
            Terapkan Waktu Ini
          </button>
          <button type="button" className="btn btn-paper" onClick={() => setSheetOpen(false)}>
            Batal
          </button>
        </div>
      </ResponsiveSheet>
    </>
  );
}
