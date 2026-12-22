import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Receipt,
  ShieldAlert,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import {
  SakalaClayMascot,
  type SakalaMascotEmote,
  type SakalaMascotMood,
} from '@/components/ui/SakalaClayMascot';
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
  if (id.includes('offline')) return <WifiOff size={15} strokeWidth={2.2} aria-hidden="true" />;
  if (id.includes('stok')) return <ClipboardCheck size={15} strokeWidth={2.2} aria-hidden="true" />;
  if (id.includes('setoran')) return <Wallet size={15} strokeWidth={2.2} aria-hidden="true" />;
  if (id.includes('audit') || id.includes('modal')) return <ShieldAlert size={15} strokeWidth={2.2} aria-hidden="true" />;
  if (id.includes('biaya')) return <Receipt size={15} strokeWidth={2.2} aria-hidden="true" />;
  if (tone === 'warning') return <AlertTriangle size={15} strokeWidth={2.2} aria-hidden="true" />;
  return <CheckCircle2 size={15} strokeWidth={2.2} aria-hidden="true" />;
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
 * Clamps anchored speech-bubble popover strictly within viewport margins [12px, vw - 12px]
 * with a dynamic tail pointing straight at SAKA so it never clips on mobile viewports.
 */
export function SakalaTopbarCompanion({
  context,
  mood,
  emote = 'auto',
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
    tailLeft: number;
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
      const width = Math.min(308, vw - 24);
      const idealLeft = rect.right - width + 6;
      const left = Math.max(12, Math.min(idealLeft, vw - 12 - width));
      const top = Math.max(12, rect.bottom + 1);
      const anchorCenterX = rect.left + rect.width / 2;
      const tailLeft = Math.max(18, Math.min(anchorCenterX - left - 12, width - 40));
      setPopoverCoords({ top, left, width, tailLeft });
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
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.96 }}
            transition={reducedMotion ? { duration: 0.08 } : { duration: 0.18, ease: SAKALA_EASE_OUT }}
          >
            <svg
              className="topbar-saka-popover-tail"
              style={{ left: `${popoverCoords.tailLeft}px`, right: 'auto' }}
              viewBox="0 0 24 18"
              width="24"
              height="18"
              aria-hidden="true"
            >
              <circle
                cx="14.5"
                cy="4.2"
                r="2.4"
                className="topbar-saka-tail-fill topbar-saka-tail-stroke"
                strokeWidth="1.2"
              />
              <circle
                cx="9.5"
                cy="12"
                r="3.8"
                className="topbar-saka-tail-fill topbar-saka-tail-stroke"
                strokeWidth="1.3"
              />
            </svg>

            <div className="topbar-saka-pop-head">
              <SakalaClayMascot
                size={46}
                mood={mood}
                emote={emote}
                reducedMotion={reducedMotion}
                tapKey={tapKey}
                ariaLabel="Ketuk SAKA buat lihat info lain"
                onTap={() => {
                  setTapKey((k) => k + 1);
                  if (tips.length > 1) {
                    setTipIdx((idx) => (idx + 1) % tips.length);
                  }
                }}
              />
              <div className="topbar-saka-pop-bubble" aria-live="polite">
                <svg
                  className="topbar-saka-inner-tail"
                  viewBox="0 0 14 14"
                  width="14"
                  height="14"
                  aria-hidden="true"
                >
                  <circle
                    cx="9.5"
                    cy="6.5"
                    r="2.5"
                    className="topbar-saka-tail-fill topbar-saka-tail-stroke"
                    strokeWidth="1.15"
                  />
                  <circle
                    cx="3"
                    cy="10"
                    r="1.7"
                    className="topbar-saka-tail-fill topbar-saka-tail-stroke"
                    strokeWidth="1.05"
                  />
                </svg>
                <div className="topbar-saka-pop-kicker-row">
                  <span className="topbar-saka-pop-kicker">SAKA</span>
                  {tips.length > 1 && (
                    <span className="sakala-companion-step tabular-nums">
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
                      <ChevronRight size={15} aria-hidden="true" />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
