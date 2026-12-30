import { type PointerEvent as ReactPointerEvent, type ReactNode, useCallback, useEffect, useId, useRef } from 'react';
import type { BentoThemeId } from './ThemeSelectorPanel';

const CHIP_PALETTES: Record<
  BentoThemeId | 'dark',
  { baseA: string; baseB: string; baseC: string; stroke: string; trace: string }
> = {
  emerald: {
    baseA: '#F1F5F9',
    baseB: '#CBD5E1',
    baseC: '#94A3B8',
    stroke: 'rgba(255, 255, 255, 0.78)',
    trace: '#475569',
  },
  gold: {
    baseA: '#F1F5F9',
    baseB: '#CBD5E1',
    baseC: '#94A3B8',
    stroke: 'rgba(255, 255, 255, 0.78)',
    trace: '#475569',
  },
  amethyst: {
    baseA: '#F1F5F9',
    baseB: '#CBD5E1',
    baseC: '#94A3B8',
    stroke: 'rgba(255, 255, 255, 0.78)',
    trace: '#475569',
  },
  obsidian: {
    baseA: '#E2E8F0',
    baseB: '#94A3B8',
    baseC: '#64748B',
    stroke: 'rgba(248, 250, 252, 0.72)',
    trace: '#334155',
  },
  dark: {
    baseA: '#E2E8F0',
    baseB: '#94A3B8',
    baseC: '#64748B',
    stroke: 'rgba(248, 250, 252, 0.72)',
    trace: '#334155',
  },
};

export function SakalaCardMark({
  size = 24,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  const gradId = useId().replace(/:/g, '');
  return (
    <svg
      width={size}
      height={Math.round(size * 1.18)}
      viewBox="0 0 28 34"
      fill="none"
      className={`sakala-card-crest ${className}`.trim()}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`crest-${gradId}`} x1="2" y1="2" x2="26" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--hero-crest-hi, var(--hero-metal-hi, #a7f3d0))" />
          <stop offset="52%" stopColor="var(--hero-crest, var(--hero-metal, #34d399))" />
          <stop offset="100%" stopColor="var(--hero-crest-lo, var(--hero-metal-lo, #059669))" />
        </linearGradient>
      </defs>
      {/* Faceted geometric folded-ribbon S emblem */}
      <path
        d="M14 2.2L24.2 8.2V12.4L14 6.4L7.4 10.3L24.2 20V25.8L14 31.8L3.8 25.8V21.6L14 27.6L20.6 23.7L3.8 14V8.2L14 2.2Z"
        fill={`url(#crest-${gradId})`}
      />
      <path
        d="M14 7.8L21 11.9V15.1L14 11L10.2 13.2L17.8 17.6V22.1L14 24.3L7 20.2V17L14 21.1L17.8 18.9L10.2 14.5V10L14 7.8Z"
        fill={`url(#crest-${gradId})`}
        fillOpacity="0.65"
      />
    </svg>
  );
}

export function SakalaCardWaves({ className = '' }: { className?: string }) {
  const waveGradId = useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 400 220"
      fill="none"
      preserveAspectRatio="none"
      className={`sakala-card-waves ${className}`.trim()}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`wave-ribbon-a-${waveGradId}`} x1="0" y1="20" x2="400" y2="180" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0" />
          <stop offset="45%" stopColor="currentColor" stopOpacity="0.16" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.03" />
        </linearGradient>
        <linearGradient id={`wave-ribbon-b-${waveGradId}`} x1="40" y1="190" x2="400" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.02" />
          <stop offset="55%" stopColor="currentColor" stopOpacity="0.14" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        d="M-20 154C65 92 155 48 258 58C336 66 382 42 420 14L420 225L-20 225Z"
        fill={`url(#wave-ribbon-a-${waveGradId})`}
      />
      <path
        d="M-20 184C82 148 188 154 276 112C342 80 384 68 420 76L420 225L-20 225Z"
        fill={`url(#wave-ribbon-b-${waveGradId})`}
      />
      <path d="M110 -18C144 60 212 92 294 90C346 89 384 72 414 46" stroke="currentColor" strokeOpacity="0.22" strokeWidth="0.8" />
      <path d="M138 -20C172 52 234 84 312 82C360 81 394 66 420 42" stroke="currentColor" strokeOpacity="0.16" strokeWidth="0.7" />
      <path d="M168 214C218 152 274 114 348 106C382 102 406 108 420 120" stroke="currentColor" strokeOpacity="0.18" strokeWidth="0.75" />
    </svg>
  );
}

export function PlatinumEmvChip({
  theme = 'emerald',
  className = '',
}: {
  theme?: BentoThemeId | 'dark' | string;
  className?: string;
}) {
  const gradId = useId().replace(/:/g, '');
  const resolved: BentoThemeId | 'dark' =
    theme === 'gold' || theme === 'amethyst' || theme === 'obsidian' || theme === 'dark'
      ? theme
      : 'emerald';
  const palette = CHIP_PALETTES[resolved];

  return (
    <svg
      width="36"
      height="26"
      viewBox="0 0 44 32"
      fill="none"
      className={`platinum-emv-chip ${className}`.trim()}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`chip-${gradId}`} x1="0" y1="0" x2="44" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={palette.baseA} />
          <stop offset="50%" stopColor={palette.baseB} />
          <stop offset="100%" stopColor={palette.baseC} />
        </linearGradient>
      </defs>
      <rect
        x="0.75"
        y="0.75"
        width="42.5"
        height="30.5"
        rx="6"
        fill={`url(#chip-${gradId})`}
        stroke={palette.stroke}
        strokeOpacity="0.68"
        strokeWidth="1"
      />
      {/* Internal EMV circuit contact paths */}
      <path
        d="M15.5 1.5V30.5M28.5 1.5V30.5M1.5 11H15.5M28.5 11H42.5M1.5 21H15.5M28.5 21H42.5M15.5 16H28.5"
        stroke={palette.trace}
        strokeOpacity="0.58"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <rect
        x="15.5"
        y="9.5"
        width="13"
        height="13"
        rx="2.6"
        stroke={palette.trace}
        strokeOpacity="0.54"
        strokeWidth="1.05"
      />
    </svg>
  );
}

export function PlatinumContactlessMark({ className = '' }: { className?: string }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      className={`platinum-nfc-wave ${className}`.trim()}
      aria-hidden="true"
    >
      <path
        d="M5.5 13.6C6.4 11.4 6.4 8.6 5.5 6.4"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M8.8 15.3C10.2 12.0 10.2 8.0 8.8 4.7"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M12.2 17.0C14.1 12.6 14.1 7.4 12.2 3.0"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function HeroCardSheenLayer() {
  return (
    <>
      <span className="hero-card-sheen" aria-hidden="true" />
      <span className="hero-card-sweep" aria-hidden="true" />
    </>
  );
}

export function HeroBankCardShell({
  statusClass,
  ariaLabelledBy,
  prefersReduced,
  children,
}: {
  statusClass: string;
  ariaLabelledBy: string;
  prefersReduced: boolean;
  children: ReactNode;
}) {
  const cardRef = useRef<HTMLElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const glintTimerRef = useRef<number | null>(null);
  const pendingRef = useRef<{ rx: number; ry: number; px: number; py: number; mx: number; my: number; glare: number } | null>(null);

  const flushFrame = useCallback(() => {
    rafRef.current = null;
    const el = cardRef.current;
    const next = pendingRef.current;
    if (!el || !next) return;
    el.style.setProperty('--hero-rx', `${next.rx.toFixed(2)}deg`);
    el.style.setProperty('--hero-ry', `${next.ry.toFixed(2)}deg`);
    el.style.setProperty('--hero-px', `${next.px.toFixed(2)}px`);
    el.style.setProperty('--hero-py', `${next.py.toFixed(2)}px`);
    el.style.setProperty('--hero-mx', `${next.mx.toFixed(1)}%`);
    el.style.setProperty('--hero-my', `${next.my.toFixed(1)}%`);
    el.style.setProperty('--hero-glare', `${next.glare}`);
  }, []);

  const scheduleVars = useCallback(
    (vars: { rx: number; ry: number; px: number; py: number; mx: number; my: number; glare: number }) => {
      pendingRef.current = vars;
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(flushFrame);
      }
    },
    [flushFrame],
  );

  const resetCard = useCallback(() => {
    const el = cardRef.current;
    if (el) {
      delete el.dataset.tilting;
      delete el.dataset.pressed;
    }
    scheduleVars({ rx: 0, ry: 0, px: 0, py: 0, mx: 50, my: 50, glare: 0 });
  }, [scheduleVars]);

  const updateFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const el = cardRef.current;
      if (!el || prefersReduced) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width) * 2 - 1));
      const ny = Math.max(-1, Math.min(1, ((clientY - rect.top) / rect.height) * 2 - 1));
      el.dataset.tilting = 'true';
      scheduleVars({
        rx: -ny * 4.0,
        ry: nx * 5.2,
        px: nx * 6.0,
        py: ny * 4.5,
        mx: ((nx + 1) / 2) * 100,
        my: ((ny + 1) / 2) * 100,
        glare: 1,
      });
    },
    [prefersReduced, scheduleVars],
  );

  const triggerGlint = useCallback(() => {
    const el = cardRef.current;
    if (!el || prefersReduced) return;
    if (glintTimerRef.current !== null) {
      window.clearTimeout(glintTimerRef.current);
    }
    delete el.dataset.glint;
    // Force reflow so rapid taps replay the metallic sweep cleanly
    void el.offsetWidth;
    el.dataset.glint = 'true';
    glintTimerRef.current = window.setTimeout(() => {
      if (cardRef.current) {
        delete cardRef.current.dataset.glint;
      }
      glintTimerRef.current = null;
    }, 950);
  }, [prefersReduced]);

  const isInteractiveTarget = (target: EventTarget | null) =>
    target instanceof Element && Boolean(target.closest('button, a, [role="button"], input, select, textarea'));

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (prefersReduced) return;
      // On touch screens, only tilt while finger is actively sliding across card
      if (e.pointerType === 'touch' && e.buttons === 0) return;
      updateFromClient(e.clientX, e.clientY);
    },
    [prefersReduced, updateFromClient],
  );

  const handlePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (prefersReduced) return;
      const el = cardRef.current;
      if (!el || isInteractiveTarget(e.target)) return;
      el.dataset.pressed = 'true';
      updateFromClient(e.clientX, e.clientY);
      triggerGlint();
    },
    [prefersReduced, triggerGlint, updateFromClient],
  );

  const handlePointerUp = useCallback(() => {
    const el = cardRef.current;
    if (el) delete el.dataset.pressed;
    resetCard();
  }, [resetCard]);

  useEffect(() => {
    if (prefersReduced && cardRef.current) {
      const el = cardRef.current;
      delete el.dataset.tilting;
      delete el.dataset.pressed;
      delete el.dataset.glint;
      el.style.removeProperty('--hero-rx');
      el.style.removeProperty('--hero-ry');
      el.style.removeProperty('--hero-px');
      el.style.removeProperty('--hero-py');
      el.style.removeProperty('--hero-mx');
      el.style.removeProperty('--hero-my');
      el.style.removeProperty('--hero-glare');
    }
  }, [prefersReduced]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      if (glintTimerRef.current !== null) window.clearTimeout(glintTimerRef.current);
    };
  }, []);

  return (
    <section
      ref={cardRef}
      className={`home-priority-panel platinum-bank-card hero-card-interactive ${statusClass}`}
      aria-labelledby={ariaLabelledBy}
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerLeave={resetCard}
      onPointerCancel={resetCard}
    >
      <HeroCardSheenLayer />
      {children}
    </section>
  );
}

