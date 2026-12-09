import { useId } from 'react';
import type { BentoThemeId } from './ThemeSelectorPanel';

const CHIP_PALETTES: Record<
  BentoThemeId | 'dark',
  { baseA: string; baseB: string; baseC: string; stroke: string; trace: string }
> = {
  emerald: {
    baseA: '#f2ead4',
    baseB: '#d8be7d',
    baseC: '#b39043',
    stroke: '#fff7e0',
    trace: '#6f551e',
  },
  gold: {
    baseA: '#3f3422',
    baseB: '#261d0f',
    baseC: '#151007',
    stroke: 'rgba(255, 244, 214, 0.55)',
    trace: '#d8a84e',
  },
  amethyst: {
    baseA: '#f3f6fc',
    baseB: '#cfd8eb',
    baseC: '#9ca8c4',
    stroke: '#ffffff',
    trace: '#4d5875',
  },
  obsidian: {
    baseA: '#f6dfa4',
    baseB: '#d9a441',
    baseC: '#9d6f1d',
    stroke: '#fff2cc',
    trace: '#4a3106',
  },
  dark: {
    baseA: '#f6dfa4',
    baseB: '#d9a441',
    baseC: '#9d6f1d',
    stroke: '#fff2cc',
    trace: '#4a3106',
  },
};

export function PlatinumEmvChip({
  theme = 'emerald',
  className = '',
}: {
  theme?: BentoThemeId | 'dark' | string;
  className?: string;
}) {
  const gradId = useId();
  const resolved: BentoThemeId | 'dark' =
    theme === 'gold' || theme === 'amethyst' || theme === 'obsidian' || theme === 'dark'
      ? theme
      : 'emerald';
  const palette = CHIP_PALETTES[resolved];

  return (
    <svg
      width="34"
      height="25"
      viewBox="0 0 34 25"
      fill="none"
      className={`platinum-emv-chip ${className}`.trim()}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="34" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={palette.baseA} />
          <stop offset="52%" stopColor={palette.baseB} />
          <stop offset="100%" stopColor={palette.baseC} />
        </linearGradient>
      </defs>
      <rect
        x="0.75"
        y="0.75"
        width="32.5"
        height="23.5"
        rx="4.75"
        fill={`url(#${gradId})`}
        stroke={palette.stroke}
        strokeOpacity="0.6"
        strokeWidth="1"
      />
      {/* Internal EMV circuit contact paths */}
      <path
        d="M12.2 1.2V23.8M21.8 1.2V23.8M1.2 8.6H12.2M21.8 8.6H32.8M1.2 16.4H12.2M21.8 16.4H32.8M12.2 12.5H21.8"
        stroke={palette.trace}
        strokeOpacity="0.58"
        strokeWidth="1.05"
        strokeLinecap="round"
      />
      <rect
        x="12.2"
        y="7.4"
        width="9.6"
        height="10.2"
        rx="2"
        stroke={palette.trace}
        strokeOpacity="0.52"
        strokeWidth="1"
      />
    </svg>
  );
}

export function PlatinumContactlessMark({ className = '' }: { className?: string }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 20 20"
      fill="none"
      className={`platinum-nfc-wave ${className}`.trim()}
      aria-hidden="true"
    >
      <path
        d="M5.5 13.6C6.4 11.4 6.4 8.6 5.5 6.4"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <path
        d="M8.8 15.3C10.2 12.0 10.2 8.0 8.8 4.7"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <path
        d="M12.2 17.0C14.1 12.6 14.1 7.4 12.2 3.0"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
    </svg>
  );
}
