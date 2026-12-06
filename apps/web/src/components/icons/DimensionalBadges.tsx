import { useId } from 'react';

export interface DimensionalBadgeProps {
  size?: number;
  className?: string;
}

/**
 * Shared 48x48 rounded-2xl squircle frame with 3-tone harmonious gradient,
 * subtle inner drop shadow, and top-left specular sheen (Tier 2 GoPay/Jago 2.5D art).
 */
function SquircleBase({
  size = 48,
  className = '',
  stops,
  glowColor,
  children,
}: {
  size?: number;
  className?: string;
  stops: [string, string, string];
  glowColor: string;
  children: React.ReactNode;
}) {
  const uid = useId().replace(/:/g, '');
  const gradId = `sq-grad-${uid}`;
  const sheenId = `sq-sheen-${uid}`;
  const shadowId = `sq-shadow-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={`dimensional-badge-25d ${className}`.trim()}
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="2" x2="44" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={stops[0]} />
          <stop offset="52%" stopColor={stops[1]} />
          <stop offset="100%" stopColor={stops[2]} />
        </linearGradient>
        <radialGradient id={sheenId} cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(12 10) rotate(48) scale(28)">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.48" />
          <stop offset="60%" stopColor="#FFFFFF" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
        <filter id={shadowId} x="0" y="0" width="48" height="48" filterUnits="userSpaceOnUse">
          <feDropShadow dx="0" dy="2.5" stdDeviation="1.6" floodColor={glowColor} floodOpacity="0.34" />
        </filter>
      </defs>

      {/* 3-Tone Harmonic Squircle */}
      <rect x="2" y="2" width="44" height="44" rx="14" fill={`url(#${gradId})`} />
      {/* Top-left Specular Sheen */}
      <rect x="2" y="2" width="44" height="44" rx="14" fill={`url(#${sheenId})`} />
      {/* Top Rim Bevel Highlight */}
      <rect
        x="2.75"
        y="2.75"
        width="42.5"
        height="42.5"
        rx="13.25"
        stroke="#FFFFFF"
        strokeOpacity="0.32"
        strokeWidth="1.2"
      />
      {/* Layered 2.5D Vector Emblem */}
      <g filter={`url(#${shadowId})`}>{children}</g>
    </svg>
  );
}

/* ================================================================ */
/* 4 AKSI CEPAT BERANDA (48x48 2.5D Squircle Badges)                */
/* ================================================================ */

export function QuickActionBelanjaBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <SquircleBase size={size} className={className} stops={['#34D399', '#059669', '#047857']} glowColor="#064E3B">
      {/* Back Crate Layer */}
      <rect x="12" y="16" width="22" height="17" rx="4.5" fill="#ECFDF5" fillOpacity="0.38" />
      {/* Front Shopping Tote / Box */}
      <rect x="14" y="18" width="20" height="17" rx="4.5" fill="#FFFFFF" />
      <path d="M19.5 18V15.5C19.5 13.01 21.51 11 24 11C26.49 11 28.5 13.01 28.5 15.5V18" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
      {/* + Emerald Dimensional Pill */}
      <circle cx="32.5" cy="31.5" r="6.5" fill="#064E3B" />
      <circle cx="32.5" cy="31.5" r="5.3" fill="#10B981" />
      <path d="M32.5 29V34M30 31.5H35" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
    </SquircleBase>
  );
}

export function QuickActionCekStokBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <SquircleBase size={size} className={className} stops={['#60A5FA', '#2563EB', '#1D4ED8']} glowColor="#1E3A8A">
      {/* Back Clipboard Layer */}
      <rect x="13" y="13" width="22" height="24" rx="4.5" fill="#DBEAFE" fillOpacity="0.45" />
      {/* Foreground Sheet */}
      <rect x="15" y="15" width="18" height="21" rx="3.5" fill="#FFFFFF" />
      <rect x="19.5" y="11" width="9" height="4.5" rx="2" fill="#EFF6FF" />
      <rect x="18.5" y="20" width="11" height="2.4" rx="1.2" fill="#93C5FD" />
      <rect x="18.5" y="25" width="7.5" height="2.4" rx="1.2" fill="#BFDBFE" />
      {/* Emerald Verified Check Stamp */}
      <circle cx="32.5" cy="31.5" r="6.5" fill="#065F46" />
      <circle cx="32.5" cy="31.5" r="5.3" fill="#059669" />
      <path d="M29.8 31.6L31.6 33.4L35.2 29.6" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </SquircleBase>
  );
}

export function QuickActionSetoranBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <SquircleBase size={size} className={className} stops={['#2DD4BF', '#0D9488', '#047857']} glowColor="#115E59">
      {/* Back Banknote Stack */}
      <rect x="11" y="14" width="25" height="16" rx="4" fill="#CCFBF1" fillOpacity="0.42" transform="rotate(-6 23 22)" />
      {/* Front Wallet Body */}
      <rect x="12" y="17" width="24" height="18" rx="5" fill="#FFFFFF" />
      {/* Clasp & Coin */}
      <rect x="26" y="22.5" width="11" height="7" rx="3.5" fill="#047857" />
      <circle cx="29.5" cy="26" r="1.9" fill="#A7F3D0" />
      <rect x="16" y="21.5" width="7" height="2.4" rx="1.2" fill="#99F6E4" />
    </SquircleBase>
  );
}

export function QuickActionBiayaBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <SquircleBase size={size} className={className} stops={['#FBBF24', '#D97706', '#B45309']} glowColor="#78350F">
      {/* Back Slip Layer */}
      <rect x="14" y="12" width="20" height="24" rx="4" fill="#FEF3C7" fillOpacity="0.45" />
      {/* Receipt Card */}
      <path
        d="M15.5 14C15.5 12.62 16.62 11.5 18 11.5H30C31.38 11.5 32.5 12.62 32.5 14V34.8L29.5 32.8L26.75 34.8L24 32.8L21.25 34.8L18.5 32.8L15.5 34.8V14Z"
        fill="#FFFFFF"
      />
      <rect x="19" y="17" width="10" height="2.4" rx="1.2" fill="#F59E0B" />
      <rect x="19" y="22" width="8" height="2.4" rx="1.2" fill="#FCD34D" />
      <rect x="19" y="27" width="6" height="2.4" rx="1.2" fill="#FDE68A" />
    </SquircleBase>
  );
}

/* ================================================================ */
/* 6 KATEGORI PRODUK (2.5D Vector Badges)                           */
/* ================================================================ */

export function CategoryMakananBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <SquircleBase size={size} className={className} stops={['#FCD34D', '#D97706', '#92400E']} glowColor="#78350F">
      {/* Steam arcs */}
      <path d="M19 13.5C19 11.5 21 11.5 21 9.5M24 13.5C24 11.5 26 11.5 26 9.5M29 13.5C29 11.5 31 11.5 31 9.5" stroke="#FEF3C7" strokeWidth="1.9" strokeLinecap="round" />
      {/* Bowl Rim + Body */}
      <ellipse cx="24" cy="21" rx="12" ry="3.2" fill="#FEF3C7" />
      <path d="M12 21C12 29.28 17.37 35 24 35C30.63 35 36 29.28 36 21H12Z" fill="#FFFFFF" />
      <rect x="19" y="34.5" width="10" height="2.4" rx="1.2" fill="#FDE68A" />
    </SquircleBase>
  );
}

export function CategoryMinumanBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <SquircleBase size={size} className={className} stops={['#38BDF8', '#2563EB', '#1E40AF']} glowColor="#1E3A8A">
      {/* Bottle cap & neck */}
      <rect x="20.5" y="10" width="7" height="3.5" rx="1.4" fill="#BAE6FD" />
      <path d="M21 13.5H27L29.5 18.5V34C29.5 35.66 28.16 37 26.5 37H21.5C19.84 37 18.5 35.66 18.5 34V18.5L21 13.5Z" fill="#FFFFFF" />
      <rect x="18.5" y="23" width="11" height="6.5" fill="#93C5FD" fillOpacity="0.6" />
      <circle cx="24" cy="26.2" r="2" fill="#FFFFFF" />
    </SquircleBase>
  );
}

export function CategorySnackBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <SquircleBase size={size} className={className} stops={['#A78BFA', '#6366F1', '#4338CA']} glowColor="#312E81">
      {/* Foil Snack Bag */}
      <path d="M15 13L18 11H30L33 13L31.5 35L29 37H19L16.5 35L15 13Z" fill="#FFFFFF" />
      <rect x="16.5" y="18.5" width="15" height="9" rx="2.5" fill="#C7D2FE" />
      <circle cx="24" cy="23" r="3" fill="#6366F1" />
      <path d="M16 14.5H32M17 33.5H31" stroke="#DDD6FE" strokeWidth="1.6" strokeLinecap="round" />
    </SquircleBase>
  );
}

export function CategorySeduhanBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <SquircleBase size={size} className={className} stops={['#34D399', '#059669', '#065F46']} glowColor="#064E3B">
      {/* Mug Handle */}
      <path d="M31 20.5H33.5C35.16 20.5 36.5 21.84 36.5 23.5V26.5C36.5 28.16 35.16 29.5 33.5 29.5H31" stroke="#D1FAE5" strokeWidth="2.6" strokeLinecap="round" />
      {/* Mug Body */}
      <rect x="13" y="17.5" width="18.5" height="17" rx="4.5" fill="#FFFFFF" />
      <path d="M18.5 13.5C18.5 11.5 20.5 11.5 20.5 9.5M24.5 13.5C24.5 11.5 26.5 11.5 26.5 9.5" stroke="#D1FAE5" strokeWidth="2" strokeLinecap="round" />
      <rect x="16.5" y="23.5" width="11.5" height="4.5" rx="2" fill="#A7F3D0" />
    </SquircleBase>
  );
}

export function CategoryRokokBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <SquircleBase size={size} className={className} stops={['#64748B', '#334155', '#0F172A']} glowColor="#020617">
      {/* Pack Silhouette */}
      <rect x="15.5" y="12" width="17" height="25" rx="3.5" fill="#FFFFFF" />
      {/* Flip Top Accent */}
      <path d="M15.5 15.5C15.5 13.57 17.07 12 19 12H29C30.93 12 32.5 13.57 32.5 15.5V20.5H15.5V15.5Z" fill="#E11D48" />
      <rect x="19" y="24.5" width="10" height="2.4" rx="1.2" fill="#CBD5E1" />
      <rect x="20.5" y="29" width="7" height="2.4" rx="1.2" fill="#E2E8F0" />
    </SquircleBase>
  );
}

export function CategoryLainnyaBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <SquircleBase size={size} className={className} stops={['#60A5FA', '#1D4ED8', '#1E3A8A']} glowColor="#172554">
      {/* 2.5D Isometric Box */}
      <path d="M24 11L35 17V30.5L24 36.5L13 30.5V17L24 11Z" fill="#FFFFFF" />
      <path d="M24 11L35 17L24 23L13 17L24 11Z" fill="#DBEAFE" />
      <path d="M24 23V36.5L35 30.5V17L24 23Z" fill="#BFDBFE" />
      <path d="M18.5 14L29.5 20" stroke="#1D4ED8" strokeWidth="2" strokeLinecap="round" />
    </SquircleBase>
  );
}

export function CategoryBadge25D({
  category,
  size = 48,
  className,
}: DimensionalBadgeProps & { category: string }) {
  switch (category) {
    case 'Makanan':
      return <CategoryMakananBadge size={size} className={className} />;
    case 'Minuman':
      return <CategoryMinumanBadge size={size} className={className} />;
    case 'Snack':
      return <CategorySnackBadge size={size} className={className} />;
    case 'Seduhan':
      return <CategorySeduhanBadge size={size} className={className} />;
    case 'Rokok':
      return <CategoryRokokBadge size={size} className={className} />;
    default:
      return <CategoryLainnyaBadge size={size} className={className} />;
  }
}
