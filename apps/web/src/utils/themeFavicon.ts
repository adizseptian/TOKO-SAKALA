import type { BentoThemeId } from '@/components/ui/ThemeSelectorPanel';

export interface ThemeFaviconPalette {
  bagTop: string;
  bagBottom: string;
  bagRim: string;
  handleStroke: string;
  eyeletFill: string;
  tFill: string;
  sStroke: string;
  accentBar: string;
}

export const THEME_FAVICON_PALETTES: Record<BentoThemeId, ThemeFaviconPalette> = {
  emerald: {
    bagTop: '#08634B',
    bagBottom: '#04392B',
    bagRim: '#34D399',
    handleStroke: '#D99B26',
    eyeletFill: '#FDE68A',
    tFill: '#FFFFFF',
    sStroke: '#FDE68A',
    accentBar: '#D99B26',
  },
  gold: {
    bagTop: '#3B2A18',
    bagBottom: '#1F150B',
    bagRim: '#F5BE4F',
    handleStroke: '#DF9B24',
    eyeletFill: '#FAF0CF',
    tFill: '#FBF4E4',
    sStroke: '#F5BE4F',
    accentBar: '#DF9B24',
  },
  amethyst: {
    bagTop: '#6A48FF',
    bagBottom: '#4320D4',
    bagRim: '#A78BFA',
    handleStroke: '#10B981',
    eyeletFill: '#A7F3D0',
    tFill: '#FFFFFF',
    sStroke: '#D1FAE5',
    accentBar: '#10B981',
  },
  obsidian: {
    bagTop: '#1D2534',
    bagBottom: '#0E131C',
    bagRim: '#E5A93B',
    handleStroke: '#E5A93B',
    eyeletFill: '#FDE68A',
    tFill: '#F8FAFC',
    sStroke: '#E5A93B',
    accentBar: '#10B981',
  },
};

export function buildMarketplaceTsFaviconSvg(
  theme: BentoThemeId,
  options?: { fullBleedBg?: string; scaleInside?: number },
): string {
  const palette = THEME_FAVICON_PALETTES[theme] ?? THEME_FAVICON_PALETTES.emerald;
  const fullBleedBg = options?.fullBleedBg;
  const scaleInside = options?.scaleInside ?? 1;
  const offset = (120 * (1 - scaleInside)) / 2;
  const innerTransform =
    scaleInside !== 1 ? ` transform="translate(${offset} ${offset}) scale(${scaleInside})"` : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none">
  <defs>
    <linearGradient id="ts-bag-grad" x1="16" y1="28" x2="104" y2="114" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${palette.bagTop}" />
      <stop offset="100%" stop-color="${palette.bagBottom}" />
    </linearGradient>
  </defs>${fullBleedBg ? `\n  <rect width="120" height="120" fill="${fullBleedBg}" />` : ''}
  <g${innerTransform}>
    <!-- Marketplace Shopping Bag Handle -->
    <path
      d="M41 35V22.5C41 13.4 49.2 8 60 8C70.8 8 79 13.4 79 22.5V35"
      stroke="${palette.handleStroke}"
      stroke-width="9.5"
      stroke-linecap="round"
    />
    <!-- Marketplace Shopping Bag Body -->
    <rect x="13" y="28" width="94" height="84" rx="22" fill="url(#ts-bag-grad)" />
    <rect
      x="14.2"
      y="29.2"
      width="91.6"
      height="81.6"
      rx="20.8"
      stroke="${palette.bagRim}"
      stroke-opacity="0.32"
      stroke-width="2.4"
    />
    <!-- Bag Handle Eyelets -->
    <circle cx="41" cy="38.5" r="3.6" fill="${palette.eyeletFill}" fill-opacity="0.94" />
    <circle cx="79" cy="38.5" r="3.6" fill="${palette.eyeletFill}" fill-opacity="0.94" />
    <!-- Bold Marketplace Geometric Wordmark: T (cap y=48, base y=91) -->
    <path
      d="M25.5 48H55.5C57.4 48 59 49.6 59 51.5V54.8C59 56.7 57.4 58.3 55.5 58.3H46.8V87.5C46.8 89.4 45.2 91 43.3 91H37.7C35.8 91 34.2 89.4 34.2 87.5V58.3H25.5C23.6 58.3 22 56.7 22 54.8V51.5C22 49.6 23.6 48 25.5 48Z"
      fill="${palette.tFill}"
    />
    <!-- Bold Marketplace Geometric Wordmark: S (matched cap y=48, base y=91) -->
    <path
      d="M89.8 56.4C86.9 54 82.6 53.1 77.6 53.1C70.2 53.1 65.4 56.8 65.4 61.9C65.4 67.2 70.5 69.5 78.6 71.2C86.8 73 91.2 75.7 91.2 80.5C91.2 84.6 85.8 85.9 77.6 85.9C71.6 85.9 66.9 84.4 64 82"
      stroke="${palette.sStroke}"
      stroke-width="10.2"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <!-- Marketplace Commerce Smile Accent -->
    <path
      d="M39 99.5Q60 105.5 81 99.5"
      stroke="${palette.accentBar}"
      stroke-width="4.2"
      stroke-linecap="round"
    />
  </g>
</svg>`;
}

export function applyThemeFavicon(theme: BentoThemeId): void {
  if (typeof document === 'undefined') return;
  const svg = buildMarketplaceTsFaviconSvg(theme);
  const href = `data:image/svg+xml,${encodeURIComponent(svg)}`;

  let themeLink = document.querySelector<HTMLLinkElement>('link[data-sakala-theme-favicon="true"]');
  if (!themeLink) {
    themeLink = document.createElement('link');
    themeLink.rel = 'icon';
    themeLink.type = 'image/svg+xml';
    themeLink.setAttribute('data-sakala-theme-favicon', 'true');
    const staticSvgLink = document.querySelector('link[rel="icon"][type="image/svg+xml"]');
    if (staticSvgLink && staticSvgLink.parentNode) {
      staticSvgLink.replaceWith(themeLink);
    } else {
      document.head.appendChild(themeLink);
    }
  }
  themeLink.href = href;
}
