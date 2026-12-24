import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  CheckCircle2,
  ChevronRight,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react';
import {
  SolarBillListBoldDuotone,
  SolarClipboardCheckLinear,
  SolarDangerTriangleLinear,
  SolarWalletMoneyBoldDuotone,
} from '@/components/icons/SolarFocusIcons';
import { SakalaClayMascot, type SakalaMascotEmote, type SakalaMascotMood } from '@/components/ui/SakalaClayMascot';
import { SAKALA_EASE_OUT } from '@/utils/motion';

export type TopbarSakaPointerTone = 'warning' | 'ready' | 'ok' | 'neutral';
export type TopbarSakaStatusTone = 'warning' | 'ready' | 'clear';

export interface TopbarSakaPointerItem {
  id: string;
  label: string;
  detail: string;
  tone: TopbarSakaPointerTone;
  ctaLabel?: string;
  onSelect: () => void;
}

export interface SakalaTopbarCompanionProps {
  context: 'laporan' | 'kelola' | 'riwayat' | 'biaya';
  mood: SakalaMascotMood;
  emote?: SakalaMascotEmote;
  headline: string;
  tips: readonly string[];
  pointers: readonly TopbarSakaPointerItem[];
  hasAttention: boolean;
  statusTone?: TopbarSakaStatusTone;
  ariaLabel?: string;
}

function getPointerIcon(tone: TopbarSakaPointerTone, id: string) {
  if (id.includes('offline')) return <WifiOff size={16} strokeWidth={2.1} aria-hidden="true" />;
  if (id.includes('stok')) return <SolarClipboardCheckLinear size={16} strokeWidth={1.95} />;
  if (id.includes('setoran')) return <SolarWalletMoneyBoldDuotone size={16} />;
  if (id.includes('audit') || id.includes('modal')) return <ShieldAlert size={16} strokeWidth={2.1} aria-hidden="true" />;
  if (id.includes('biaya')) return <SolarBillListBoldDuotone size={16} />;
  if (tone === 'warning') return <SolarDangerTriangleLinear size={16} strokeWidth={1.95} />;
  return <CheckCircle2 size={16} strokeWidth={2.1} aria-hidden="true" />;
}

function getDefaultContextLabel(context: SakalaTopbarCompanionProps['context']): string {
  switch (context) {
    case 'laporan':
      return 'Tanya info SAKA di Laporan';
    case 'kelola':
      return 'Tanya info SAKA di Kelola';
    case 'riwayat':
      return 'Tanya info SAKA di Riwayat';
    case 'biaya':
      return 'Tanya info SAKA di Biaya';
  }
}

/**
 * Interactive borderless SAKA button for screen Topbars.
 * Opens a single clean soft-bento popover clamped strictly within [12px, vw - 12px]
 * with a border-matched caret pointing straight at SAKA and a non-blurred click-away scrim.
 */
export function SakalaTopbarCompanion({
  context,
  mood,
  headline,
  tips,
  pointers,
  hasAttention,
  statusTone,
  ariaLabel,
}: SakalaTopbarCompanionProps) {
  const [open, setOpen] = useState(false);
  const [tipIdx, setTipIdx] = useState(0);
  const [tapKey, setTapKey] = useState(0);
  const [popoverCoords, setPopoverCoords] = useState<{
    top: number;
    left: number;
    width: number;
    caretLeft: number;
  } | null>(null);
  const reducedMotion = Boolean(useReducedMotion());
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverId = useId();

  useEffect(() => {
    setOpen(false);
  }, [context]);

  useLayoutEffect(() => {
    if (!open) {
      setPopoverCoords(null);
      return;
    }

    const updatePosition = () => {
      const anchorEl = containerRef.current;
      if (!anchorEl) return;
      const rect = anchorEl.getBoundingClientRect();
      const vw = window.innerWidth;
      const width = Math.min(366, vw - 24);
      const idealLeft = rect.right - width;
      const left = Math.max(12, Math.min(idealLeft, vw - 12 - width));
      const top = Math.max(12, rect.bottom + 8);
      const anchorCenterX = rect.left + rect.width / 2;
      const caretLeft = Math.max(20, Math.min(anchorCenterX - left - 6, width - 32));
      setPopoverCoords({ top, left, width, caretLeft });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, { passive: true });
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (ev: PointerEvent) => {
      if (!containerRef.current?.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const activeTip = tips.length > 0 ? tips[tipIdx % tips.length] : headline;
  const visiblePointers = pointers.slice(0, 3);
  const resolvedDotTone: TopbarSakaStatusTone =
    statusTone ?? (hasAttention ? 'warning' : 'clear');

  return (
    <div ref={containerRef} className="topbar-saka-anchor">
      <button
        type="button"
        className={`topbar-saka-btn ${hasAttention ? 'has-attention' : 'is-clear'} ${open ? 'is-open' : ''}`}
        aria-expanded={open}
        aria-controls={popoverId}
        aria-label={ariaLabel ?? getDefaultContextLabel(context)}
        onClick={() => {
          setTapKey((k) => k + 1);
          setOpen((prev) => !prev);
        }}
      >
        <SakalaClayMascot
          size={32}
          mood={mood}
          emote="none"
          paused={open}
          reducedMotion={reducedMotion}
          tapKey={tapKey}
        />
        {resolvedDotTone !== 'clear' && (
          <span
            className={`topbar-saka-status-dot ${resolvedDotTone === 'warning' ? 'is-warning' : 'is-ready'}`}
            aria-hidden="true"
          />
        )}
      </button>

      <AnimatePresence>
        {open && popoverCoords && (
          <>
            <motion.div
              className="topbar-saka-scrim"
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={reducedMotion ? { duration: 0.06 } : { duration: 0.16, ease: SAKALA_EASE_OUT }}
              onClick={() => setOpen(false)}
            />
            <motion.div
              id={popoverId}
              role="dialog"
              aria-label={headline}
              className="topbar-saka-popover"
              style={{
                top: `${popoverCoords.top}px`,
                left: `${popoverCoords.left}px`,
                width: `${popoverCoords.width}px`,
              }}
              initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: -6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
              transition={reducedMotion ? { duration: 0.08 } : { duration: 0.18, ease: SAKALA_EASE_OUT }}
            >
              <span
                className="topbar-saka-popover-caret"
                style={{ left: `${popoverCoords.caretLeft}px` }}
                aria-hidden="true"
              />

              <div className="topbar-saka-pop-head">
                <div className="topbar-saka-pop-copy" aria-live="polite">
                  <div className="topbar-saka-pop-kicker-row">
                    <span className="topbar-saka-pop-kicker">SAKA</span>
                    {tips.length > 1 && (
                      <span className="topbar-saka-pop-step tabular-nums">
                        {(tipIdx % tips.length) + 1}/{tips.length}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="topbar-saka-tip-trigger"
                    onClick={() => {
                      setTapKey((k) => k + 1);
                      if (tips.length > 1) {
                        setTipIdx((idx) => (idx + 1) % tips.length);
                      }
                    }}
                  >
                    {activeTip}
                  </button>
                </div>
                <button
                  type="button"
                  className="topbar-saka-close"
                  aria-label="Tutup SAKA"
                  onClick={() => setOpen(false)}
                >
                  <X size={16} strokeWidth={2.2} aria-hidden="true" />
                </button>
              </div>

              {visiblePointers.length > 0 && (
                <div className="topbar-saka-pointers" role="list" aria-label="Pintasan cepat">
                  {visiblePointers.map((ptr) => (
                    <button
                      key={ptr.id}
                      type="button"
                      role="listitem"
                      className={`topbar-saka-pointer-row is-${ptr.tone}`}
                      onClick={() => {
                        setOpen(false);
                        ptr.onSelect();
                      }}
                    >
                      <span className={`topbar-saka-pointer-icon is-${ptr.tone}`}>
                        {getPointerIcon(ptr.tone, ptr.id)}
                      </span>
                      <span className="topbar-saka-pointer-copy">
                        <span className="topbar-saka-pointer-label">{ptr.label}</span>
                        <span className="topbar-saka-pointer-detail">{ptr.detail}</span>
                      </span>
                      <span className="topbar-saka-pointer-cta">
                        {ptr.ctaLabel ? <span>{ptr.ctaLabel}</span> : null}
                        <ChevronRight size={14} strokeWidth={2.4} aria-hidden="true" />
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
