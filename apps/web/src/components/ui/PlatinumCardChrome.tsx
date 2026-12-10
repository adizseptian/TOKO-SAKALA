import { useId } from 'react';
import type { BentoThemeId } from './ThemeSelectorPanel';

const CHIP_PALETTES: Record<
  BentoThemeId | 'dark',
  { baseA: string; baseB: string; baseC: string; stroke: string; trace: string }
> = {
  emerald: {
    baseA: '#f4e8c4',
    baseB: '#dcc07a',
    baseC: '#b38e42',
    stroke: '#fff7de',
    trace: '#5e4515',
  },
  gold: {
    baseA: '#f7ebc8',
    baseB: '#dfc17c',
    baseC: '#b59045',
    stroke: 'rgba(255, 246, 224, 0.78)',
    trace: '#5c4314',
  },
  amethyst: {
    baseA: '#f3e9cb',
    baseB: '#d9c080',
    baseC: '#ad8b46',
    stroke: '#fff6df',
    trace: '#513c15',
  },
  obsidian: {
    baseA: '#f6e1a7',
    baseB: '#dba846',
    baseC: '#9e701e',
    stroke: '#fff2cc',
    trace: '#4a3106',
  },
  dark: {
    baseA: '#f6e1a7',
    baseB: '#dba846',
    baseC: '#9e701e',
    stroke: '#fff2cc',
    trace: '#4a3106',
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
      height={Math.round(size * 1.2)}
      viewBox="0 0 28 34"
      fill="none"
      className={`sakala-card-crest ${className}`.trim()}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`crest-${gradId}`} x1="2" y1="2" x2="26" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--hero-metal-hi, #f5e2ae)" />
          <stop offset="55%" stopColor="var(--hero-metal, #dfc078)" />
          <stop offset="100%" stopColor="var(--hero-metal-lo, #b38e42)" />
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
        fillOpacity="0.62"
      />
    </svg>
  );
}

export function SakalaCardWaves({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 360 220"
      fill="none"
      preserveAspectRatio="xMaxYMin slice"
      className={`sakala-card-waves ${className}`.trim()}
      aria-hidden="true"
    >
      <path d="M110 -18C138 58 200 90 278 92C330 93 368 78 396 54" stroke="currentColor" strokeWidth="0.75" />
      <path d="M128 -20C156 52 214 84 288 86C338 87 374 74 400 50" stroke="currentColor" strokeWidth="0.7" />
      <path d="M146 -22C174 46 228 78 298 80C346 81 380 70 402 46" stroke="currentColor" strokeWidth="0.7" />
      <path d="M164 -24C192 40 242 72 308 74C354 75 386 66 404 42" stroke="currentColor" strokeWidth="0.65" />
      <path d="M182 -26C210 34 256 66 318 68C362 69 392 62 406 38" stroke="currentColor" strokeWidth="0.65" />
      <path d="M200 -28C228 28 270 60 328 62C370 63 398 58 408 34" stroke="currentColor" strokeWidth="0.6" />
      <path d="M174 208C218 150 268 114 338 108C370 105 394 110 408 122" stroke="currentColor" strokeWidth="0.7" />
      <path d="M190 212C232 156 280 122 346 116C376 113 398 118 410 130" stroke="currentColor" strokeWidth="0.65" />
      <path d="M206 216C246 162 292 130 354 124C382 121 402 126 412 138" stroke="currentColor" strokeWidth="0.6" />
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
