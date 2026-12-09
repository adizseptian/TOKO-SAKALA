import { useId } from 'react';

export interface SakalaMonogramMarkProps {
  size?: number;
  className?: string;
}

/**
 * Circular Precision Brand Emblem: Pure circle silhouette using theme-native
 * tokens (--brand-primary surface + --cta-fg asymmetric interlocking TS glyph).
 */
export function SakalaMonogramMark({ size = 40, className = '' }: SakalaMonogramMarkProps) {
  const uid = useId().replace(/:/g, '');
  const sheenId = `sk-sheen-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient
          id={sheenId}
          cx="0"
          cy="0"
          r="1"
          gradientUnits="userSpaceOnUse"
          gradientTransform="translate(36 28) rotate(45) scale(88)"
        >
          <stop offset="0%" stopColor="var(--cta-fg, #ffffff)" stopOpacity="0.14" />
          <stop offset="65%" stopColor="var(--cta-fg, #ffffff)" stopOpacity="0.02" />
          <stop offset="100%" stopColor="var(--cta-fg, #ffffff)" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Pure Circular Base */}
      <circle cx="60" cy="60" r="56" fill="var(--brand-primary, #064e3b)" />
      <circle cx="60" cy="60" r="56" fill={`url(#${sheenId})`} />

      {/* Precision Concentric Hairline Ring + Upper Asymmetric Arc */}
      <circle
        cx="60"
        cy="60"
        r="50"
        stroke="var(--cta-fg, #ffffff)"
        strokeOpacity="0.18"
        strokeWidth="1.4"
      />
      <path
        d="M 27 25 A 48 48 0 0 1 93 25"
        stroke="var(--cta-fg, #ffffff)"
        strokeOpacity="0.34"
        strokeWidth="1.75"
        strokeLinecap="round"
      />

      {/* Asymmetric Upper-Left T */}
      <path
        d="M27.5 32.5H56.5C58.4 32.5 60 34.1 60 36V38.2C60 40.1 58.4 41.7 56.5 41.7H47.6V73.5C47.6 75.4 46 77 44.1 77H40.9C39 77 37.4 75.4 37.4 73.5V41.7H27.5C25.6 41.7 24 40.1 24 38.2V36C24 34.1 25.6 32.5 27.5 32.5Z"
        fill="var(--cta-fg, #ffffff)"
      />
      {/* Quiet Asymmetric Balance Bar below T */}
      <rect
        x="29"
        y="83"
        width="18.5"
        height="3"
        rx="1.5"
        fill="var(--cta-fg, #ffffff)"
        fillOpacity="0.42"
      />

      {/* Stepped Lower-Right S */}
      <path
        d="M88.5 47.5C85 45.6 80.5 45 75.4 45C68.6 45 64.5 48.6 64.5 53.6C64.5 58.8 69 61.4 78 63.6C87.4 65.8 91.5 69.2 91.5 75.2C91.5 81.2 86.3 85.5 78.2 85.5C71.6 85.5 66.8 84 63.2 81.8"
        stroke="var(--cta-fg, #ffffff)"
        strokeOpacity="0.92"
        strokeWidth="9.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export interface SakalaBrandLogoProps {
  variant?: 'horizontal' | 'compact';
  size?: 'sm' | 'md' | 'lg';
  subtitle?: string;
  className?: string;
}

/**
 * Modern Asymmetric Brand Lockup: Circular Precision Emblem +
 * Frameless Stepped TS / Toko Sakala Wordmark colored purely from active theme tokens.
 */
export function SakalaBrandLogo({
  variant = 'horizontal',
  size = 'md',
  subtitle,
  className = '',
}: SakalaBrandLogoProps) {
  const iconSize = size === 'sm' ? 36 : size === 'lg' ? 46 : 40;

  return (
    <div className={`sakala-brand-lockup sakala-emblem is-${variant} is-${size} ${className}`.trim()}>
      <SakalaMonogramMark size={iconSize} className="sakala-brand-mascot sakala-emblem-crest" />
      <span className="sakala-emblem-divider" aria-hidden="true" />
      <div className="sakala-brand-wordmark">
        <span className="sakala-brand-kicker-row">
          <span className="sakala-brand-ts" aria-hidden="true">
            <span className="sakala-brand-ts-t">T</span>
            <span className="sakala-brand-ts-s">S</span>
          </span>
          <span className="sakala-brand-rule" aria-hidden="true" />
          <span className="sakala-brand-kicker">TOKO</span>
        </span>
        <span className="sakala-brand-title">SAKALA</span>
        {subtitle && <span className="sakala-brand-sub">{subtitle}</span>}
      </div>
    </div>
  );
}
