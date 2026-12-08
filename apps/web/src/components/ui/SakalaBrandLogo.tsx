import { useId } from 'react';

export interface SakalaMonogramMarkProps {
  size?: number;
  className?: string;
}

/**
 * TS Monogram Crest: Modern fintech architectural emblem in
 * Deep Forest Emerald (#064E3B -> #0D9488), Crisp White T, and Champagne Gold S (#FBBF24).
 */
export function SakalaMonogramMark({ size = 40, className = '' }: SakalaMonogramMarkProps) {
  const uid = useId().replace(/:/g, '');
  const bgId = `sk-bg-${uid}`;
  const glowId = `sk-glow-${uid}`;
  const rimId = `sk-rim-${uid}`;
  const goldId = `sk-gold-${uid}`;
  const barId = `sk-bar-${uid}`;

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
        <linearGradient id={bgId} x1="10" y1="6" x2="112" y2="116" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0D9488" />
          <stop offset="52%" stopColor="#064E3B" />
          <stop offset="100%" stopColor="#022C22" />
        </linearGradient>
        <radialGradient
          id={glowId}
          cx="0"
          cy="0"
          r="1"
          gradientUnits="userSpaceOnUse"
          gradientTransform="translate(28 24) rotate(45) scale(76)"
        >
          <stop offset="0%" stopColor="#6EE7B7" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#064E3B" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={rimId} x1="8" y1="8" x2="112" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.78" />
          <stop offset="50%" stopColor="#34D399" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.65" />
        </linearGradient>
        <linearGradient id={goldId} x1="64" y1="34" x2="96" y2="88" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF3C7" />
          <stop offset="48%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
        <linearGradient id={barId} x1="34" y1="97" x2="86" y2="97" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="55%" stopColor="#6EE7B7" />
          <stop offset="100%" stopColor="#FBBF24" />
        </linearGradient>
      </defs>

      <rect x="4" y="4" width="112" height="112" rx="28" fill={`url(#${bgId})`} />
      <rect x="4" y="4" width="112" height="112" rx="28" fill={`url(#${glowId})`} />
      <path d="M54 4H88C103.5 4 116 16.5 116 32V66L54 4Z" fill="#A7F3D0" fillOpacity="0.08" />
      <rect x="5" y="5" width="110" height="110" rx="27" stroke={`url(#${rimId})`} strokeWidth="2" />

      {/* Architectural T */}
      <path
        d="M25.5 33.5H55.5L59.5 37.5V41C59.5 43.2 57.7 45 55.5 45H46.5V82.5C46.5 84.7 44.7 86.5 42.5 86.5H38.5C36.3 86.5 34.5 84.7 34.5 82.5V45H25.5C23.3 45 21.5 43.2 21.5 41V37.5C21.5 35.3 23.3 33.5 25.5 33.5Z"
        fill="#FFFFFF"
      />

      {/* Sculpted Champagne Gold S */}
      <path
        d="M91.5 41.2C87.8 39.2 83 38.8 77.2 38.8C70.2 38.8 66 42.6 66 47.8C66 53.2 70.5 56 80 58.2C90.2 60.5 94.5 64 94.5 70.2C94.5 76.6 89.2 81.2 80.5 81.2C73.4 81.2 68.4 79.8 64.5 77.5"
        stroke={`url(#${goldId})`}
        strokeWidth="11"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Precision Fintech Ledger Bar */}
      <rect x="34" y="95" width="52" height="3.5" rx="1.75" fill={`url(#${barId})`} />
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
 * Unified Fintech Brand Emblem: TS Monogram Crest + TOKO SAKALA Wordmark
 * enclosed inside a single precision-framed architectural emblem.
 * Zero external icon/motion imports so OwnerAuthShell stays lightweight.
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
          <span className="sakala-brand-kicker">TOKO</span>
          <span className="sakala-brand-dot" aria-hidden="true" />
        </span>
        <span className="sakala-brand-title">SAKALA</span>
        {subtitle && <span className="sakala-brand-sub">{subtitle}</span>}
      </div>
    </div>
  );
}
