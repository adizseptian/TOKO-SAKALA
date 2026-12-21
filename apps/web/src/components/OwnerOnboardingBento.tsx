import { useEffect, useId, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { animate, AnimatePresence, motion, useMotionValue, useSpring } from 'motion/react';
import { useDrag } from '@use-gesture/react';
import {
  AlertTriangle,
  Boxes,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Coins,
  Eye,
  EyeOff,
  Lock,
  Package,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { SakalaBrandLogo } from '@/components/ui/SakalaBrandLogo';
import { SakalaClayMascot } from '@/components/ui/SakalaClayMascot';
import { prefersReducedMotion, SAKALA_EASE_OUT, SAKALA_SPRING } from '@/utils/motion';

export interface OwnerOnboardingBentoProps {
  theme: string;
  introPending?: boolean;
  sessionChecked: boolean;
  previewMode: boolean;
  keyInput: string;
  busy: boolean;
  errorMessage: string | null;
  defaultExpanded?: boolean;
  onKeyInputChange: (value: string) => void;
  onKeyInputFocus?: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

const ROTATING_PHRASES = [
  'tanpa ribet',
  'tiap hari',
  'lebih rapi',
  'dari HP-mu',
] as const;

const MASCOT_BUBBLES = [
  'Hai, aku SAKA! Yuk rapihin kasir & stok.',
  'Cek sisa rak, omzet langsung ketahuan.',
  'Setoran harian tinggal cocokin pelan-pelan.',
  'Ketuk aku kapan aja kalau butuh info toko.',
] as const;

const PHRASE_INTERVAL_MS = 2800;

type MosaicCardTone = 'paper' | 'hero' | 'pastel-1' | 'pastel-2' | 'pastel-3' | 'pastel-4';
type MosaicIconTint = 'tint-1' | 'tint-2' | 'tint-3' | 'tint-4';

type MosaicCardItem =
  | {
      id: string;
      kind: 'metric';
      tone: MosaicCardTone;
      icon: 'trending' | 'bag' | 'package' | 'boxes' | 'receipt' | 'clipboard' | 'coins' | 'shield' | 'wallet' | 'alert';
      tint?: MosaicIconTint;
      label: string;
      value: string;
    }
  | {
      id: string;
      kind: 'hero';
      label: string;
      value: string;
    }
  | {
      id: string;
      kind: 'bars';
      label: string;
      bars: number[];
    }
  | {
      id: string;
      kind: 'ring';
      label: string;
      value: string;
      dash: number;
    };

const COLUMN_A_CARDS: MosaicCardItem[] = [
  { id: 'a-sales', kind: 'metric', tone: 'pastel-1', icon: 'trending', tint: 'tint-1', label: 'Penjualan', value: '+Rp 940rb' },
  { id: 'a-kulakan', kind: 'metric', tone: 'paper', icon: 'bag', tint: 'tint-2', label: 'Kulakan', value: '\u2212Rp 485rb' },
  { id: 'a-modal', kind: 'metric', tone: 'pastel-3', icon: 'package', tint: 'tint-3', label: 'Modal / pcs', value: 'Rp 3.200' },
  { id: 'a-prive', kind: 'metric', tone: 'paper', icon: 'coins', tint: 'tint-4', label: 'Prive', value: 'Rp 300rb' },
];

const COLUMN_B_CARDS: MosaicCardItem[] = [
  { id: 'b-hero', kind: 'hero', label: 'Kas Bersih', value: 'Rp 1,85 jt' },
  { id: 'b-bars', kind: 'bars', label: 'Minggu ini', bars: [42, 68, 54, 92, 64] },
  { id: 'b-biaya', kind: 'metric', tone: 'pastel-2', icon: 'receipt', tint: 'tint-2', label: 'Biaya Laci', value: '\u2212Rp 45rb' },
  { id: 'b-laba', kind: 'metric', tone: 'paper', icon: 'trending', tint: 'tint-1', label: 'Laba Bersih', value: '+Rp 410rb' },
];

const COLUMN_C_CARDS: MosaicCardItem[] = [
  { id: 'c-stok', kind: 'metric', tone: 'pastel-4', icon: 'clipboard', tint: 'tint-4', label: 'Cek Stok', value: '24 Item' },
  { id: 'c-ring', kind: 'ring', label: 'Setoran', value: '72%', dash: 63 },
  { id: 'c-periode', kind: 'metric', tone: 'pastel-1', icon: 'shield', tint: 'tint-1', label: 'Periode', value: 'Tertutup' },
  { id: 'c-tunai', kind: 'metric', tone: 'paper', icon: 'wallet', tint: 'tint-4', label: 'Uang Tunai', value: 'Rp 2,14 jt' },
];

const COLUMN_D_CARDS: MosaicCardItem[] = [
  { id: 'd-tangan', kind: 'metric', tone: 'paper', icon: 'wallet', tint: 'tint-1', label: 'Di Tangan', value: 'Rp 2,14 jt' },
  { id: 'd-rusak', kind: 'metric', tone: 'pastel-2', icon: 'alert', tint: 'tint-2', label: 'Rusak', value: '\u2212Rp 18rb' },
  { id: 'd-lain', kind: 'metric', tone: 'paper', icon: 'coins', tint: 'tint-4', label: 'Lainnya', value: '+Rp 75rb' },
  { id: 'd-katalog', kind: 'metric', tone: 'pastel-3', icon: 'boxes', tint: 'tint-3', label: 'Katalog', value: '48 Item' },
];

const COLUMN_E_CARDS: MosaicCardItem[] = [
  { id: 'e-prive', kind: 'metric', tone: 'pastel-3', icon: 'coins', tint: 'tint-3', label: 'Prive', value: 'Rp 300rb' },
  { id: 'e-laba', kind: 'metric', tone: 'paper', icon: 'trending', tint: 'tint-1', label: 'Laba Bersih', value: '+Rp 410rb' },
  { id: 'e-katalog', kind: 'metric', tone: 'pastel-4', icon: 'package', tint: 'tint-4', label: 'Produk', value: '48 Aktif' },
  { id: 'e-setor', kind: 'metric', tone: 'paper', icon: 'wallet', tint: 'tint-1', label: 'Setoran', value: 'Rp 620rb' },
];

function renderCardIcon(icon: Extract<MosaicCardItem, { kind: 'metric' }>['icon']) {
  switch (icon) {
    case 'trending':
      return <TrendingUp size={15} strokeWidth={2.2} />;
    case 'bag':
      return <ShoppingBag size={15} strokeWidth={2.2} />;
    case 'package':
      return <Package size={15} strokeWidth={2.2} />;
    case 'boxes':
      return <Boxes size={15} strokeWidth={2.2} />;
    case 'receipt':
      return <Receipt size={15} strokeWidth={2.2} />;
    case 'clipboard':
      return <ClipboardCheck size={15} strokeWidth={2.2} />;
    case 'coins':
      return <Coins size={15} strokeWidth={2.2} />;
    case 'shield':
      return <ShieldCheck size={15} strokeWidth={2.2} />;
    case 'wallet':
      return <Wallet size={15} strokeWidth={2.2} />;
    case 'alert':
      return <AlertTriangle size={15} strokeWidth={2.2} />;
  }
}

function renderMosaicCard(card: MosaicCardItem, keyPrefix: string) {
  if (card.kind === 'hero') {
    return (
      <div key={`${keyPrefix}-${card.id}`} className="sakala-mosaic-card is-hero">
        <div className="sakala-mosaic-card-head">
          <span className="sakala-mosaic-hero-icon">
            <Wallet size={15} strokeWidth={2.1} />
          </span>
          <span className="sakala-mosaic-hero-label">{card.label}</span>
        </div>
        <div className="sakala-mosaic-hero-value">{card.value}</div>
      </div>
    );
  }

  if (card.kind === 'bars') {
    return (
      <div key={`${keyPrefix}-${card.id}`} className="sakala-mosaic-card is-paper">
        <div className="sakala-mosaic-card-head">
          <span className="sakala-mosaic-label">{card.label}</span>
        </div>
        <div className="sakala-mosaic-bars">
          {card.bars.map((height, idx) => (
            <span
              key={idx}
              className={idx === 3 ? 'is-active' : undefined}
              style={{ height: `${height}%` }}
            />
          ))}
        </div>
      </div>
    );
  }

  if (card.kind === 'ring') {
    return (
      <div key={`${keyPrefix}-${card.id}`} className="sakala-mosaic-card is-paper">
        <div className="sakala-mosaic-ring-row">
          <svg viewBox="0 0 36 36" className="sakala-mosaic-ring">
            <circle cx="18" cy="18" r="14" className="is-track" />
            <circle
              cx="18"
              cy="18"
              r="14"
              className="is-fill"
              strokeDasharray={`${card.dash} 88`}
              transform="rotate(-90 18 18)"
            />
          </svg>
          <div>
            <div className="sakala-mosaic-label">{card.label}</div>
            <div className="sakala-mosaic-value">{card.value}</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div key={`${keyPrefix}-${card.id}`} className={`sakala-mosaic-card is-${card.tone}`}>
      <div className="sakala-mosaic-card-head">
        <span className={`sakala-mosaic-icon is-${card.tint ?? 'tint-1'}`}>
          {renderCardIcon(card.icon)}
        </span>
        <span className="sakala-mosaic-label">{card.label}</span>
      </div>
      <div className="sakala-mosaic-value">{card.value}</div>
    </div>
  );
}

function MosaicStreamColumn({
  cards,
  direction,
  durationClass,
  columnClass,
}: {
  cards: MosaicCardItem[];
  direction: 'up' | 'down';
  durationClass: string;
  columnClass: string;
}) {
  return (
    <div className={`sakala-mosaic-col ${columnClass}`}>
      <div className={`sakala-mosaic-track is-${direction} ${durationClass}`}>
        {cards.map((card) => renderMosaicCard(card, 'a'))}
        {cards.map((card) => renderMosaicCard(card, 'b'))}
      </div>
    </div>
  );
}

export function OwnerOnboardingBento({
  theme,
  introPending = false,
  sessionChecked,
  previewMode,
  keyInput,
  busy,
  errorMessage,
  defaultExpanded = false,
  onKeyInputChange,
  onKeyInputFocus,
  onSubmit,
}: OwnerOnboardingBentoProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [sheetClosing, setSheetClosing] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [pageHidden, setPageHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.hidden : false,
  );
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [bubbleIndex, setBubbleIndex] = useState(0);
  const [mascotTapKey, setMascotTapKey] = useState(0);
  const [miniHintOpen, setMiniHintOpen] = useState(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => prefersReducedMotion());

  const peekY = useMotionValue(0);
  const sheetY = useMotionValue(0);
  const rawLookX = useMotionValue(0);
  const rawLookY = useMotionValue(0);
  const gazeX = useSpring(rawLookX, { stiffness: 180, damping: 22, mass: 0.55 });
  const gazeY = useSpring(rawLookY, { stiffness: 180, damping: 22, mass: 0.55 });

  const sheetScrollRef = useRef<HTMLFormElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const gazeIdleTimerRef = useRef<number | null>(null);
  const titleId = useId();
  const sheetId = useId();
  const inputId = useId();
  const statusId = useId();
  const errorId = useId();

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncVisibility = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', syncVisibility);
    return () => document.removeEventListener('visibilitychange', syncVisibility);
  }, []);

  useEffect(() => {
    if (reducedMotion || pageHidden || expanded) return;
    const timer = window.setInterval(() => {
      setPhraseIndex((prev) => (prev + 1) % ROTATING_PHRASES.length);
      setBubbleIndex((prev) => (prev + 1) % MASCOT_BUBBLES.length);
    }, PHRASE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [reducedMotion, pageHidden, expanded, mascotTapKey]);

  useEffect(() => {
    if (defaultExpanded) {
      setSheetClosing(false);
      setExpanded(true);
    }
  }, [defaultExpanded]);

  useEffect(() => {
    if (!expanded) return;
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, reducedMotion ? 20 : 240);
    return () => window.clearTimeout(focusTimer);
  }, [expanded, reducedMotion]);

  const openSheet = () => {
    peekY.set(0);
    sheetY.set(0);
    setPhraseIndex(0);
    setBubbleIndex(0);
    setMiniHintOpen(false);
    setSheetClosing(false);
    setExpanded(true);
    onKeyInputFocus?.();
  };

  const closeSheet = () => {
    setShowKey(false);
    setMiniHintOpen(false);
    setSheetClosing(true);
    setExpanded(false);
    window.setTimeout(() => {
      triggerRef.current?.focus();
    }, reducedMotion ? 40 : 260);
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    setShowKey(false);
    onSubmit(event);
  };

  useEffect(() => {
    return () => {
      if (gazeIdleTimerRef.current !== null) {
        window.clearTimeout(gazeIdleTimerRef.current);
      }
    };
  }, []);

  const handlePeekPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || expanded || typeof window === 'undefined') return;
    const vw = Math.max(320, window.innerWidth);
    const vh = Math.max(480, window.innerHeight);
    const nx = Math.max(-1, Math.min(1, (e.clientX - vw * 0.5) / (vw * 0.42)));
    const ny = Math.max(-1, Math.min(1, (e.clientY - vh * 0.34) / (vh * 0.32)));
    rawLookX.set(nx * 8.2);
    rawLookY.set(ny * 5.8);
    if (gazeIdleTimerRef.current !== null) {
      window.clearTimeout(gazeIdleTimerRef.current);
    }
    gazeIdleTimerRef.current = window.setTimeout(() => {
      rawLookX.set(0);
      rawLookY.set(0);
    }, 1500);
  };

  const handlePeekPointerLeave = () => {
    if (gazeIdleTimerRef.current !== null) {
      window.clearTimeout(gazeIdleTimerRef.current);
      gazeIdleTimerRef.current = null;
    }
    rawLookX.set(0);
    rawLookY.set(0);
  };

  const handleMascotTap = () => {
    setMascotTapKey((prev) => prev + 1);
    setBubbleIndex((prev) => (prev + 1) % MASCOT_BUBBLES.length);
  };

  const bindPeekDrag = useDrag(
    ({ movement: [, my], velocity: [, vy], down, cancel }) => {
      if (expanded || sheetClosing) {
        cancel();
        return;
      }
      if (down) {
        if (my < 0) {
          peekY.set(Math.max(my * 0.48, -72));
        }
        return;
      }
      if (my <= -36 || vy <= -0.32) {
        openSheet();
      } else {
        animate(peekY, 0, reducedMotion ? { duration: 0.05 } : SAKALA_SPRING.micro);
      }
    },
    {
      axis: 'y',
      filterTaps: true,
      pointer: { touch: true },
    },
  );

  const bindSheetDrag = useDrag(
    ({ movement: [, my], velocity: [, vy], down, target, cancel }) => {
      if (!expanded) {
        cancel();
        return;
      }
      const el = target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.closest('input, button'))) {
        return;
      }
      if ((sheetScrollRef.current?.scrollTop ?? 0) > 2 && my > 0) {
        return;
      }
      if (down) {
        if (my > 0) {
          sheetY.set(my);
        }
        return;
      }
      if (my >= 64 || vy >= 0.42) {
        closeSheet();
      } else {
        animate(sheetY, 0, reducedMotion ? { duration: 0.05 } : SAKALA_SPRING.sheet);
      }
    },
    {
      axis: 'y',
      filterTaps: true,
      pointer: { touch: true },
    },
  );

  const currentPhrase = ROTATING_PHRASES[phraseIndex];
  const currentBubble = MASCOT_BUBBLES[bubbleIndex];
  const peekHidden = expanded || sheetClosing || introPending;

  const statusText = !sessionChecked
    ? 'Memeriksa sesi keamanan...'
    : previewMode
    ? 'Mode pratinjau aktif: masukkan kunci apa saja untuk masuk.'
    : 'Masukkan kunci pemilik untuk membuka data toko.';

  const renderKineticHeadline = (compact: boolean) => (
    <div className={`sakala-onboarding-headline ${compact ? 'is-compact' : ''}`}>
      <span className="sakala-onboarding-headline-line">Catat kasir &amp; stok</span>
      <span className="sakala-onboarding-headline-slot">
        {reducedMotion ? (
          <span className="sakala-onboarding-headline-accent">{ROTATING_PHRASES[0]}</span>
        ) : (
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={currentPhrase}
              className="sakala-onboarding-headline-accent"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.24, ease: SAKALA_EASE_OUT }}
            >
              {currentPhrase}
            </motion.span>
          </AnimatePresence>
        )}
      </span>
    </div>
  );

  return (
    <div
      className={`sakala-onboarding-shell ${expanded ? 'is-expanded' : 'is-peek'} ${
        introPending ? 'is-intro-pending' : 'is-intro-ready'
      }`}
      data-theme={theme}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && expanded) {
          e.preventDefault();
          closeSheet();
        }
      }}
    >
      {/* Subtle Bento Mosaic kept faintly behind the 3D/clay mascot stage */}
      <div className="sakala-mosaic-stage" aria-hidden="true">
        <div className={`sakala-mosaic-tilt ${pageHidden || expanded ? 'is-paused' : ''}`}>
          <MosaicStreamColumn cards={COLUMN_A_CARDS} direction="up" durationClass="is-speed-1" columnClass="is-col-a" />
          <MosaicStreamColumn cards={COLUMN_B_CARDS} direction="down" durationClass="is-speed-2" columnClass="is-col-b" />
          <MosaicStreamColumn cards={COLUMN_C_CARDS} direction="up" durationClass="is-speed-3" columnClass="is-col-c" />
          <MosaicStreamColumn cards={COLUMN_D_CARDS} direction="down" durationClass="is-speed-4" columnClass="is-col-d" />
          <MosaicStreamColumn cards={COLUMN_E_CARDS} direction="up" durationClass="is-speed-5" columnClass="is-col-e" />
        </div>
      </div>

      {/* Video-inspired Bottom-Up Radial Theme Bloom + Solid Canvas Fade (Zero Blur) */}
      <div className="sakala-onboarding-bloom" aria-hidden="true" />
      <div className="sakala-onboarding-scrim" aria-hidden="true" />

      {/* Stage 1: Centered Mascot Stage + Editorial Copy + Single Pill CTA */}
      {!expanded && !sheetClosing && (
        <div
          className={`sakala-onboarding-peek ${peekHidden ? 'is-hidden' : ''}`}
          onPointerMove={handlePeekPointerMove}
          onPointerLeave={handlePeekPointerLeave}
          {...bindPeekDrag()}
        >
          <motion.div
            className="sakala-onboarding-peek-inner"
            style={{ y: peekY }}
            initial={reducedMotion ? false : { opacity: 0, y: 20 }}
            animate={introPending ? { opacity: 0, y: 20 } : { opacity: 1, y: 0 }}
            transition={
              reducedMotion
                ? { duration: 0.08 }
                : { duration: 0.36, ease: SAKALA_EASE_OUT }
            }
          >
            <div className="sakala-mascot-stage">
              <div className="sakala-mascot-bubble-slot" aria-live="polite">
                {reducedMotion ? (
                  <button
                    type="button"
                    className="sakala-mascot-bubble is-interactive"
                    onClick={handleMascotTap}
                  >
                    <span>{MASCOT_BUBBLES[bubbleIndex]}</span>
                    <svg
                      className="sakala-mascot-bubble-tail"
                      viewBox="0 0 24 14"
                      width="24"
                      height="14"
                      aria-hidden="true"
                    >
                      <path
                        d="M1 0 L21 0 C18 4.8 18 9.2 22.5 13 C13 11.8 6 7.2 1 0 Z"
                        className="sakala-bubble-tail-fill"
                      />
                      <path
                        d="M1.4 1.2 C6.2 7.2 12.8 11.5 22 12.7 C18.2 9 18.1 4.8 20.6 1.2"
                        fill="none"
                        className="sakala-bubble-tail-stroke"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                ) : (
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.button
                      key={currentBubble}
                      type="button"
                      className="sakala-mascot-bubble is-interactive"
                      onClick={handleMascotTap}
                      initial={{ opacity: 0, y: 8, scale: 0.94 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -5, scale: 0.95 }}
                      transition={{ duration: 0.24, ease: SAKALA_EASE_OUT }}
                    >
                      <span>{currentBubble}</span>
                      <svg
                        className="sakala-mascot-bubble-tail"
                        viewBox="0 0 24 14"
                        width="24"
                        height="14"
                        aria-hidden="true"
                      >
                        <path
                          d="M1 0 L21 0 C18 4.8 18 9.2 22.5 13 C13 11.8 6 7.2 1 0 Z"
                          className="sakala-bubble-tail-fill"
                        />
                        <path
                          d="M1.4 1.2 C6.2 7.2 12.8 11.5 22 12.7 C18.2 9 18.1 4.8 20.6 1.2"
                          fill="none"
                          className="sakala-bubble-tail-stroke"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </motion.button>
                  </AnimatePresence>
                )}
              </div>

              <motion.div
                className="sakala-mascot-entrance"
                initial={reducedMotion ? false : { opacity: 0, y: 235, scale: 0.42 }}
                animate={
                  introPending
                    ? { opacity: 0, y: 235, scale: 0.42 }
                    : reducedMotion
                    ? { opacity: 1, y: 0, scale: 1 }
                    : {
                        opacity: [0, 1, 1],
                        y: [235, -16, 0],
                        scale: [0.42, 1.03, 1],
                      }
                }
                transition={
                  reducedMotion
                    ? { duration: 0.08 }
                    : {
                        duration: 0.92,
                        times: [0, 0.56, 1],
                        ease: [0.22, 1, 0.36, 1],
                        delay: 0.04,
                      }
                }
              >
                <SakalaClayMascot
                  className="sakala-mascot-character"
                  size={196}
                  paused={pageHidden || expanded}
                  reducedMotion={reducedMotion}
                  gazeX={reducedMotion ? undefined : gazeX}
                  gazeY={reducedMotion ? undefined : gazeY}
                  bubbleKey={currentBubble}
                  tapKey={mascotTapKey}
                  onTap={handleMascotTap}
                />
              </motion.div>
            </div>

            <div className="sakala-onboarding-copy">
              <SakalaBrandLogo size="sm" className="sakala-onboarding-brand" />
              <h1 id={titleId} className="sakala-sr-only">
                TOKO SAKALA, catat kasir dan stok toko
              </h1>
              {renderKineticHeadline(false)}

              <button
                ref={triggerRef}
                type="button"
                className="sakala-onboarding-trigger"
                onClick={openSheet}
                aria-expanded={false}
                aria-controls={sheetId}
                aria-label="Geser ke atas untuk membuka akses pemilik TOKO SAKALA"
              >
                <ChevronUp size={17} strokeWidth={2.4} aria-hidden="true" />
                <span>Lanjut · Masuk Toko</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Stage 2: Expanded Swipe-Up Auth Sheet */}
      <AnimatePresence onExitComplete={() => setSheetClosing(false)}>
        {expanded && (
          <div className="sakala-onboarding-sheet-wrap" {...bindSheetDrag()}>
            <motion.div
              className="sakala-onboarding-sheet-motion"
              style={{ y: sheetY }}
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 112 }}
              animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 240 }}
              transition={
                reducedMotion
                  ? { duration: 0.09 }
                  : { duration: 0.32, ease: SAKALA_EASE_OUT }
              }
            >
              <form id={sheetId} ref={sheetScrollRef} className="sakala-onboarding-sheet" onSubmit={handleFormSubmit}>
                <div className="sakala-sheet-top-bar">
                  <span className="sakala-sheet-handle" aria-hidden="true" />
                  <button
                    type="button"
                    className="sakala-sheet-collapse"
                    onClick={closeSheet}
                    aria-label="Tutup panel masuk"
                  >
                    <ChevronDown size={18} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                </div>

                <div className="sakala-sheet-brand-row">
                  <SakalaBrandLogo size="sm" subtitle="Kasir & Stok Harian" />
                  <div className="sakala-sheet-mascot-peek">
                    {(errorMessage || miniHintOpen) && (
                      <div
                        className={`sakala-sheet-mascot-note ${errorMessage ? 'is-calm' : ''}`}
                        aria-live="polite"
                      >
                        <span>
                          {errorMessage
                            ? 'Pelan-pelan, cek lagi kuncinya ya'
                            : 'Kunci aman · nggak disimpan di HP'}
                        </span>
                        <svg
                          className="sakala-sheet-note-tail"
                          viewBox="0 0 11 16"
                          width="11"
                          height="16"
                          aria-hidden="true"
                        >
                          <path
                            d="M0 1 L0 14 C3.8 11.5 7 11.2 10 13.5 C7.5 8.5 4.2 3.8 0 1 Z"
                            className="sakala-sheet-note-tail-fill"
                          />
                          <path
                            d="M0.8 1.5 C4.4 4.2 7.5 8.5 9.8 13.2 C6.8 11.2 3.8 11.4 0.8 13.6"
                            fill="none"
                            className="sakala-sheet-note-tail-stroke"
                            strokeWidth="1.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </div>
                    )}
                    <SakalaClayMascot
                      size={48}
                      mood={errorMessage ? 'calm' : keyInput.trim() ? 'nudge' : 'curious'}
                      paused={pageHidden}
                      reducedMotion={reducedMotion}
                      lookTarget={keyInput.trim() && !errorMessage ? { x: -2.2, y: 5.2 } : null}
                      tapKey={mascotTapKey}
                      ariaLabel="Ketuk SAKA untuk melihat tips kunci"
                      onTap={() => {
                        setMascotTapKey((prev) => prev + 1);
                        setMiniHintOpen((prev) => !prev);
                      }}
                    />
                  </div>
                </div>

                <h1 id={titleId} className="sakala-sheet-heading">
                  Masuk sebagai Pemilik
                </h1>

                <p id={statusId} className="auth-desc sakala-sheet-desc">
                  {statusText}
                </p>

                <label htmlFor={inputId} className="auth-label">
                  Kunci akses pemilik
                </label>
                <div className="sakala-sheet-input-wrap">
                  <Lock size={16} strokeWidth={2.1} className="sakala-sheet-input-icon" aria-hidden="true" />
                  <input
                    ref={inputRef}
                    id={inputId}
                    type={showKey ? 'text' : 'password'}
                    autoComplete="current-password"
                    className="auth-input sakala-sheet-input"
                    value={keyInput}
                    onFocus={onKeyInputFocus}
                    onChange={(e) => onKeyInputChange(e.target.value)}
                    aria-describedby={`${statusId}${errorMessage ? ` ${errorId}` : ''}`}
                    aria-invalid={errorMessage ? true : undefined}
                    required
                    placeholder="Masukkan kunci akses"
                  />
                  <button
                    type="button"
                    className="sakala-sheet-toggle-pw"
                    onClick={() => setShowKey((prev) => !prev)}
                    aria-label={showKey ? 'Sembunyikan kunci akses' : 'Tampilkan kunci akses'}
                    aria-pressed={showKey}
                  >
                    {showKey ? (
                      <EyeOff size={17} strokeWidth={2} aria-hidden="true" />
                    ) : (
                      <Eye size={17} strokeWidth={2} aria-hidden="true" />
                    )}
                  </button>
                </div>

                <p
                  id={errorId}
                  role={errorMessage ? 'alert' : undefined}
                  aria-live="polite"
                  className="auth-error"
                >
                  {errorMessage ?? '\u00A0'}
                </p>

                <button
                  type="submit"
                  className="auth-submit sakala-sheet-submit"
                  disabled={!sessionChecked || busy || !keyInput.trim()}
                >
                  {busy ? 'Memverifikasi...' : 'Buka Kasir & Stok'}
                </button>

                <p className="sakala-sheet-trust">
                  Catatan toko tersimpan di server. Kunci akses tidak disimpan di perangkat.
                </p>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
