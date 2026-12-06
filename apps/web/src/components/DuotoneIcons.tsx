import type { SVGProps } from 'react';

export interface DuotoneIconProps extends SVGProps<SVGSVGElement> {
  size?: number;
  active?: boolean;
}

const DEFAULT_SVG_PROPS = {
  viewBox: '0 0 24 24',
  fill: 'none',
  xmlns: 'http://www.w3.org/2000/svg',
  'aria-hidden': true as const,
};

export function DuotoneBerandaIcon({ size = 20, active = false, className, ...props }: DuotoneIconProps) {
  return (
    <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
      <rect
        x="3"
        y="3"
        width="8"
        height="8"
        rx="2.5"
        fill="var(--duotone-sapphire, #1d4ed8)"
        fillOpacity={active ? 0.28 : 0.18}
      />
      <rect
        x="13"
        y="13"
        width="8"
        height="8"
        rx="2.5"
        fill="var(--duotone-emerald, #059669)"
        fillOpacity={active ? 0.34 : 0.22}
      />
      <rect x="3" y="3" width="8" height="8" rx="2.5" stroke="currentColor" strokeWidth="1.85" />
      <rect x="13" y="3" width="8" height="8" rx="2.5" stroke="currentColor" strokeWidth="1.85" />
      <rect x="3" y="13" width="8" height="8" rx="2.5" stroke="currentColor" strokeWidth="1.85" />
      <rect x="13" y="13" width="8" height="8" rx="2.5" stroke="currentColor" strokeWidth="1.85" />
    </svg>
  );
}

export function DuotoneStokIcon({ size = 20, active = false, className, ...props }: DuotoneIconProps) {
  return (
    <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
      <path
        d="M12 2.75L20 7.25V16.75L12 21.25L4 16.75V7.25L12 2.75Z"
        fill="var(--duotone-sapphire, #1e40af)"
        fillOpacity={active ? 0.25 : 0.16}
      />
      <path
        d="M12 12L20 7.25V16.75L12 21.25V12Z"
        fill="var(--duotone-emerald, #0d9488)"
        fillOpacity={active ? 0.28 : 0.18}
      />
      <path
        d="M12 2.75L20 7.25V16.75L12 21.25L4 16.75V7.25L12 2.75Z"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinejoin="round"
      />
      <path d="M4 7.25L12 12L20 7.25" stroke="currentColor" strokeWidth="1.85" strokeLinejoin="round" />
      <path d="M12 12V21.25" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" />
      <path d="M8 5L16 9.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function DuotoneCatatIcon({ size = 21, className, ...props }: DuotoneIconProps) {
  return (
    <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
      <rect
        x="4"
        y="3"
        width="16"
        height="18"
        rx="4"
        fill="var(--duotone-emerald, #0d9488)"
        fillOpacity="0.22"
      />
      <path
        d="M8.5 3H15.5V6.2C15.5 6.9 14.9 7.5 14.2 7.5H9.8C9.1 7.5 8.5 6.9 8.5 6.2V3Z"
        fill="var(--duotone-sapphire, #1e40af)"
        fillOpacity="0.28"
      />
      <path d="M12 9.5V16.5" stroke="currentColor" strokeWidth="2.35" strokeLinecap="round" />
      <path d="M8.5 13H15.5" stroke="currentColor" strokeWidth="2.35" strokeLinecap="round" />
    </svg>
  );
}

export function DuotoneSetoranIcon({ size = 20, active = false, className, ...props }: DuotoneIconProps) {
  return (
    <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
      <rect
        x="3"
        y="5"
        width="18"
        height="14"
        rx="3.5"
        fill="var(--duotone-sapphire, #1e40af)"
        fillOpacity={active ? 0.24 : 0.15}
      />
      <path
        d="M14 10H21V14H14C12.9 14 12 13.1 12 12C12 10.9 12.9 10 14 10Z"
        fill="var(--duotone-emerald, #0d9488)"
        fillOpacity={active ? 0.36 : 0.24}
      />
      <rect x="3" y="5" width="18" height="14" rx="3.5" stroke="currentColor" strokeWidth="1.85" />
      <path
        d="M14.5 10H21V14H14.5C13.4 14 12.5 13.1 12.5 12C12.5 10.9 13.4 10 14.5 10Z"
        stroke="currentColor"
        strokeWidth="1.85"
      />
      <circle cx="15.5" cy="12" r="0.9" fill="currentColor" />
      <path d="M6.5 8.5H10.5" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
    </svg>
  );
}

export function DuotoneLainnyaIcon({ size = 20, active = false, className, ...props }: DuotoneIconProps) {
  return (
    <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
      <circle
        cx="8"
        cy="7"
        r="3"
        fill="var(--duotone-sapphire, #1e40af)"
        fillOpacity={active ? 0.32 : 0.2}
      />
      <circle
        cx="16"
        cy="17"
        r="3"
        fill="var(--duotone-emerald, #0d9488)"
        fillOpacity={active ? 0.34 : 0.22}
      />
      <path d="M4 7H5M11 7H20" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" />
      <circle cx="8" cy="7" r="2.75" stroke="currentColor" strokeWidth="1.85" />
      <path d="M4 17H13M19 17H20" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" />
      <circle cx="16" cy="17" r="2.75" stroke="currentColor" strokeWidth="1.85" />
    </svg>
  );
}

export function DuotoneRestokIcon({ size = 16, className, ...props }: DuotoneIconProps) {
  return (
    <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
      <rect
        x="3.5"
        y="6"
        width="13.5"
        height="14"
        rx="3"
        fill="var(--duotone-emerald, #0d9488)"
        fillOpacity="0.24"
      />
      <circle
        cx="17.5"
        cy="7"
        r="4"
        fill="var(--duotone-sapphire, #1e40af)"
        fillOpacity="0.22"
      />
      <path
        d="M13 6H6C4.6 6 3.5 7.1 3.5 8.5V17.5C3.5 18.9 4.6 20 6 20H14.5C15.9 20 17 18.9 17 17.5V12.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path d="M17.5 4.5V9.5M15 7H20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M7.5 11.5H12.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}

export function DuotoneLatestStockIcon({ size = 16, className, ...props }: DuotoneIconProps) {
  return (
    <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
      <path
        d="M12 3.5L20.5 8L12 12.5L3.5 8L12 3.5Z"
        fill="var(--duotone-sapphire, #1e40af)"
        fillOpacity="0.24"
      />
      <path
        d="M3.5 16L12 20.5L20.5 16"
        fill="var(--duotone-emerald, #0d9488)"
        fillOpacity="0.18"
      />
      <path d="M12 3.5L20.5 8L12 12.5L3.5 8L12 3.5Z" stroke="currentColor" strokeWidth="1.85" strokeLinejoin="round" />
      <path d="M3.5 12L12 16.5L20.5 12" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3.5 16L12 20.5L20.5 16" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function DuotoneUnsoldIcon({ size = 16, className, ...props }: DuotoneIconProps) {
  return (
    <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
      <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.16" />
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.9" />
      <path d="M12 8V12.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      <circle cx="12" cy="15.8" r="1.1" fill="currentColor" />
    </svg>
  );
}

export function DuotoneLeastSoldIcon({ size = 16, className, ...props }: DuotoneIconProps) {
  return (
    <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
      <path d="M3 7L9.5 13.5L13.5 9.5L20 16V18.5H3V7Z" fill="currentColor" fillOpacity="0.16" />
      <path d="M3.5 7.5L9.5 13.5L13.5 9.5L20.5 16.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M15.5 16.5H20.5V11.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function DuotoneCheckBadgeIcon({ size = 16, className, ...props }: DuotoneIconProps) {
  return (
    <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
      <circle cx="12" cy="12" r="9" fill="var(--duotone-emerald, #0d9488)" fillOpacity="0.22" />
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.85" />
      <path d="M8.5 12.2L10.8 14.5L15.8 9.5" stroke="currentColor" strokeWidth="2.05" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export type PackUnitType =
  | 'Dus'
  | 'Pack'
  | 'Toples'
  | 'Renceng'
  | 'Ball'
  | 'Karton'
  | 'Lusin'
  | 'Pcs'
  | string;

export function DuotonePackIcon({
  packType,
  size = 18,
  className,
  ...props
}: DuotoneIconProps & { packType: PackUnitType }) {
  const key = packType.trim().toLowerCase();

  if (key.includes('toples')) {
    return (
      <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
        <rect x="6" y="7" width="12" height="13.5" rx="3.5" fill="var(--duotone-emerald, #0d9488)" fillOpacity="0.22" />
        <rect x="7" y="3.5" width="10" height="3.5" rx="1.2" fill="var(--duotone-sapphire, #1e40af)" fillOpacity="0.24" />
        <rect x="6" y="7" width="12" height="13.5" rx="3.5" stroke="currentColor" strokeWidth="1.8" />
        <rect x="7" y="3.5" width="10" height="3.5" rx="1.2" stroke="currentColor" strokeWidth="1.8" />
        <path d="M9.5 12.5H14.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }

  if (key.includes('renceng')) {
    return (
      <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
        <rect x="7" y="3" width="10" height="5.5" rx="1.5" fill="var(--duotone-sapphire, #1e40af)" fillOpacity="0.22" />
        <rect x="7" y="9.25" width="10" height="5.5" rx="1.5" fill="var(--duotone-emerald, #0d9488)" fillOpacity="0.24" />
        <rect x="7" y="15.5" width="10" height="5.5" rx="1.5" fill="var(--duotone-sapphire, #1e40af)" fillOpacity="0.22" />
        <rect x="7" y="3" width="10" height="5.5" rx="1.5" stroke="currentColor" strokeWidth="1.75" />
        <rect x="7" y="9.25" width="10" height="5.5" rx="1.5" stroke="currentColor" strokeWidth="1.75" />
        <rect x="7" y="15.5" width="10" height="5.5" rx="1.5" stroke="currentColor" strokeWidth="1.75" />
      </svg>
    );
  }

  if (key.includes('pack')) {
    return (
      <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
        <path d="M6.5 6.5H17.5L19 20H5L6.5 6.5Z" fill="var(--duotone-emerald, #0d9488)" fillOpacity="0.22" />
        <rect x="7" y="3.5" width="10" height="3" rx="1" fill="var(--duotone-sapphire, #1e40af)" fillOpacity="0.25" />
        <path d="M6.5 6.5H17.5L19 20H5L6.5 6.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M7 3.5H17V6.5H7V3.5Z" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
        <path d="M9.5 12H14.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      </svg>
    );
  }

  if (key.includes('ball')) {
    return (
      <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
        <rect x="3.5" y="6.5" width="17" height="13.5" rx="4.5" fill="var(--duotone-sapphire, #1e40af)" fillOpacity="0.22" />
        <rect x="9.5" y="6.5" width="5" height="13.5" fill="var(--duotone-emerald, #0d9488)" fillOpacity="0.28" />
        <rect x="3.5" y="6.5" width="17" height="13.5" rx="4.5" stroke="currentColor" strokeWidth="1.8" />
        <path d="M9.5 6.5V20M14.5 6.5V20" stroke="currentColor" strokeWidth="1.65" />
        <path d="M9 4L12 6.5L15 4" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (key.includes('karton')) {
    return (
      <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
        <rect x="3" y="5" width="18" height="14.5" rx="2.5" fill="var(--duotone-sapphire, #1e40af)" fillOpacity="0.2" />
        <rect x="9" y="5" width="6" height="5" fill="var(--duotone-emerald, #0d9488)" fillOpacity="0.3" />
        <rect x="3" y="5" width="18" height="14.5" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
        <path d="M3 10H21" stroke="currentColor" strokeWidth="1.75" />
        <path d="M9 5V10M15 5V10" stroke="currentColor" strokeWidth="1.75" />
        <path d="M7.5 14.5H12.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    );
  }

  if (key.includes('lusin')) {
    return (
      <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
        <rect x="3.5" y="4.5" width="17" height="15" rx="3" fill="var(--duotone-emerald, #0d9488)" fillOpacity="0.2" />
        <rect x="3.5" y="4.5" width="17" height="15" rx="3" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="8" cy="9.2" r="1.35" fill="currentColor" />
        <circle cx="12" cy="9.2" r="1.35" fill="currentColor" />
        <circle cx="16" cy="9.2" r="1.35" fill="currentColor" />
        <circle cx="8" cy="14.8" r="1.35" fill="currentColor" />
        <circle cx="12" cy="14.8" r="1.35" fill="currentColor" />
        <circle cx="16" cy="14.8" r="1.35" fill="currentColor" />
      </svg>
    );
  }

  if (key === 'pcs' || key.includes('satuan') || key.includes('ecer')) {
    return (
      <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
        <circle cx="12" cy="12" r="7.5" fill="var(--duotone-emerald, #0d9488)" fillOpacity="0.24" />
        <circle cx="12" cy="12" r="7.5" stroke="currentColor" strokeWidth="1.85" />
        <path d="M12 8.5V15.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
        <path d="M9.8 10.5L12 8.5L14.2 10.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  // Default: Dus
  return <DuotoneStokIcon size={size} className={className} {...props} />;
}

export function DuotoneBelanjaIcon({ size = 20, active = false, className, ...props }: DuotoneIconProps) {
  return (
    <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
      <path
        d="M5.5 7.5H19.5L18.2 16.5C18 17.9 16.8 19 15.4 19H8.8C7.4 19 6.2 17.9 6 16.5L4.8 4.5H3"
        fill="var(--duotone-sapphire, #1d4ed8)"
        fillOpacity={active ? 0.26 : 0.16}
      />
      <circle cx="9.2" cy="20.5" r="1.4" fill="var(--duotone-emerald, #059669)" />
      <circle cx="16.2" cy="20.5" r="1.4" fill="var(--duotone-emerald, #059669)" />
      <path
        d="M3 4.5H5L6.2 16C6.4 17.4 7.5 18.5 8.9 18.5H16.2C17.6 18.5 18.7 17.5 18.9 16.1L19.8 8H5.6"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="9.2" cy="20.7" r="1.2" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="16.2" cy="20.7" r="1.2" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export function DuotoneBiayaIcon({ size = 20, active = false, className, ...props }: DuotoneIconProps) {
  return (
    <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
      <path
        d="M5.5 3.5H18.5V20.5L15.5 18.7L12 20.5L8.5 18.7L5.5 20.5V3.5Z"
        fill="var(--duotone-sapphire, #1d4ed8)"
        fillOpacity={active ? 0.25 : 0.15}
      />
      <rect
        x="8.5"
        y="7.5"
        width="7"
        height="3.2"
        rx="1.2"
        fill="var(--duotone-emerald, #059669)"
        fillOpacity={active ? 0.34 : 0.22}
      />
      <path
        d="M5.5 3.5H18.5V20.5L15.5 18.7L12 20.5L8.5 18.7L5.5 20.5V3.5Z"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinejoin="round"
      />
      <path d="M8.5 9H15.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      <path d="M8.5 13H13.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}

export function DuotonePemasukanIcon({ size = 20, active = false, className, ...props }: DuotoneIconProps) {
  return (
    <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
      <rect
        x="3.5"
        y="5.5"
        width="17"
        height="13"
        rx="3.5"
        fill="var(--duotone-emerald, #059669)"
        fillOpacity={active ? 0.28 : 0.18}
      />
      <circle
        cx="12"
        cy="12"
        r="3.2"
        fill="var(--duotone-sapphire, #1d4ed8)"
        fillOpacity={active ? 0.3 : 0.2}
      />
      <rect x="3.5" y="5.5" width="17" height="13" rx="3.5" stroke="currentColor" strokeWidth="1.85" />
      <path d="M12 9.2V14.8M9.2 12H14.8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

export function DuotoneLaporanIcon({ size = 20, active = false, className, ...props }: DuotoneIconProps) {
  return (
    <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
      <rect
        x="4"
        y="12"
        width="4"
        height="8"
        rx="1.5"
        fill="var(--duotone-sapphire, #1d4ed8)"
        fillOpacity={active ? 0.32 : 0.2}
      />
      <rect
        x="10"
        y="5"
        width="4"
        height="15"
        rx="1.5"
        fill="var(--duotone-emerald, #059669)"
        fillOpacity={active ? 0.34 : 0.22}
      />
      <rect
        x="16"
        y="9"
        width="4"
        height="11"
        rx="1.5"
        fill="var(--duotone-sapphire, #1d4ed8)"
        fillOpacity={active ? 0.32 : 0.2}
      />
      <rect x="4" y="12" width="4" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
      <rect x="10" y="5" width="4" height="15" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
      <rect x="16" y="9" width="4" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

export function DuotoneRiwayatIcon({ size = 20, active = false, className, ...props }: DuotoneIconProps) {
  return (
    <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
      <circle
        cx="12"
        cy="12"
        r="8.5"
        fill="var(--duotone-sapphire, #1d4ed8)"
        fillOpacity={active ? 0.26 : 0.16}
      />
      <path
        d="M12 7.5V12.5L15.5 14.5"
        stroke="var(--duotone-emerald, #059669)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4.2 9.5C5.2 6.1 8.3 3.5 12 3.5C16.7 3.5 20.5 7.3 20.5 12C20.5 16.7 16.7 20.5 12 20.5C8.1 20.5 4.8 17.8 3.8 14.2"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
      />
      <path d="M3.5 5.5V9.5H7.5" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 7.5V12.5L15.2 14.3" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function DuotoneRusakIcon({ size = 20, active = false, className, ...props }: DuotoneIconProps) {
  return (
    <svg width={size} height={size} className={className} {...DEFAULT_SVG_PROPS} {...props}>
      <path
        d="M12 3.2L20.8 19H3.2L12 3.2Z"
        fill="currentColor"
        fillOpacity={active ? 0.26 : 0.16}
      />
      <path
        d="M12 3.2L20.8 19H3.2L12 3.2Z"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinejoin="round"
      />
      <path d="M12 9.2V13.8" stroke="currentColor" strokeWidth="2.05" strokeLinecap="round" />
      <circle cx="12" cy="16.5" r="1.05" fill="currentColor" />
    </svg>
  );
}

export function InteractiveSaveIcon({
  size = 18,
  active = false,
  className = '',
  ...props
}: DuotoneIconProps) {
  return (
    <svg
      width={size}
      height={size}
      className={`sakala-interactive-save ${active ? 'is-active' : ''} ${className}`.trim()}
      {...DEFAULT_SVG_PROPS}
      {...props}
    >
      <circle cx="12" cy="12" r="9.25" fill="currentColor" fillOpacity="0.18" />
      <circle cx="12" cy="12" r="9.25" stroke="currentColor" strokeWidth="1.85" />
      <path
        className="sakala-save-check"
        d="M8.3 12.2L10.9 14.8L16.1 9.5"
        pathLength={1}
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function InteractiveDeleteIcon({
  size = 17,
  active = false,
  className = '',
  ...props
}: DuotoneIconProps) {
  return (
    <svg
      width={size}
      height={size}
      className={`sakala-interactive-delete ${active ? 'is-active' : ''} ${className}`.trim()}
      {...DEFAULT_SVG_PROPS}
      {...props}
    >
      <g className="sakala-trash-lid">
        <path
          d="M4.5 7H19.5"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <path
          d="M9 7V4.8C9 4.2 9.45 3.75 10.05 3.75H13.95C14.55 3.75 15 4.2 15 4.8V7"
          stroke="currentColor"
          strokeWidth="1.85"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <path
        d="M6.5 7.5H17.5L16.75 18.6C16.65 19.65 15.8 20.5 14.75 20.5H9.25C8.2 20.5 7.35 19.65 7.25 18.6L6.5 7.5Z"
        fill="currentColor"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinejoin="round"
      />
      <path d="M10.2 11V16.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M13.8 11V16.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}
