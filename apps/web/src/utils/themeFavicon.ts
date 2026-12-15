import type { BentoThemeId } from '@/components/ui/ThemeSelectorPanel';

const THEME_FAVICON_PALETTES: Record<
  BentoThemeId,
  { bg: string; accent: string; fg: string }
> = {
  emerald: { bg: '#064E3B', accent: '#34D399', fg: '#FFFFFF' },
  gold: { bg: '#0F4C4C', accent: '#F5BE4F', fg: '#FFFFFF' },
  amethyst: { bg: '#5B38F5', accent: '#10B981', fg: '#FFFFFF' },
  obsidian: { bg: '#131822', accent: '#E5A93B', fg: '#F8FAFC' },
};

function resolveThemeId(theme: string): BentoThemeId {
  if (theme === 'dark' || theme === 'obsidian') return 'obsidian';
  if (theme === 'gold' || theme === 'amethyst') return theme;
  return 'emerald';
}

export function applyThemeFavicon(theme: string): void {
  if (typeof document === 'undefined') return;
  const resolved = resolveThemeId(theme);
  const palette = THEME_FAVICON_PALETTES[resolved];

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
    <circle cx="32" cy="32" r="30" fill="${palette.bg}" />
    <circle cx="32" cy="32" r="26.5" stroke="${palette.accent}" stroke-opacity="0.6" stroke-width="1.5" />
    <path d="M16 20H31V24.5H26V44H21V24.5H16V20Z" fill="${palette.fg}" />
    <path d="M47 26C45 24.8 42.5 24.4 39.8 24.4C36 24.4 33.8 26.3 33.8 29.1C33.8 32 36.2 33.4 41.2 34.6C46.2 35.8 48.5 37.6 48.5 41C48.5 44.3 45.7 46.7 41.2 46.7C37.8 46.7 35 45.9 33 44.6" stroke="${palette.accent}" stroke-width="4.6" stroke-linecap="round" />
  </svg>`;

  const href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"][type="image/svg+xml"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    link.type = 'image/svg+xml';
    document.head.appendChild(link);
  }
  link.href = href;
}
