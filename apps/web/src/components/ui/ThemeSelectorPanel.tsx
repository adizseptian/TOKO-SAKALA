import React from 'react';
import { AnimatedCheck } from './animated-icons';

export type BentoThemeId = 'emerald' | 'gold' | 'amethyst' | 'obsidian';

export interface ThemeOptionSpec {
  id: BentoThemeId;
  name: string;
  subtitle: string;
  canvas: string;
  card: string;
  hero: string;
  accent: string;
  pastels: [string, string, string];
  isDark?: boolean;
}

export const BENTO_THEMES: ThemeOptionSpec[] = [
  {
    id: 'emerald',
    name: 'Sovereign Emerald',
    subtitle: 'Zamrud klasik yang tenang & berwibawa',
    canvas: '#F6F8F7',
    card: '#FFFFFF',
    hero: 'linear-gradient(135deg, #022C22 0%, #065F46 55%, #0D9488 100%)',
    accent: '#059669',
    pastels: ['#EBF7F1', '#FCEFEB', '#ECF5FD'],
  },
  {
    id: 'gold',
    name: 'Champagne Gold Luxury',
    subtitle: 'Emas champagne hangat & eksklusif',
    canvas: '#FAF7F2',
    card: '#FFFFFF',
    hero: 'linear-gradient(135deg, #C68A1E 0%, #EAB338 58%, #D99B26 100%)',
    accent: '#9A6712',
    pastels: ['#FBF3DE', '#FCEFEA', '#F5EFE6'],
  },
  {
    id: 'amethyst',
    name: 'Royal Amethyst Bento',
    subtitle: 'Lembayung modern cerah & berkarakter',
    canvas: '#F7F6FB',
    card: '#FFFFFF',
    hero: 'linear-gradient(135deg, #5630F0 0%, #7C5CFF 58%, #957BFF 100%)',
    accent: '#6D4AFF',
    pastels: ['#EFEAFF', '#FDEFF3', '#EEF4FF'],
  },
  {
    id: 'obsidian',
    name: 'Obsidian Noir & Gold',
    subtitle: 'Mode gelap mewah beraksen emas hangat',
    canvas: '#0B0F17',
    card: '#131926',
    hero: 'linear-gradient(135deg, #1E2536 0%, #111827 55%, #3B2D14 100%)',
    accent: '#E5A93B',
    pastels: ['#1B2232', '#261E24', '#182436'],
    isDark: true,
  },
];

export function ThemeSelectorPanel({
  activeTheme,
  onSelectTheme,
}: {
  activeTheme: BentoThemeId;
  onSelectTheme: (theme: BentoThemeId) => void;
}) {
  return (
    <div className="theme-selector-grid" role="group" aria-label="Pilihan tema tampilan toko">
      {BENTO_THEMES.map((item) => {
        const isSelected = activeTheme === item.id;
        return (
          <button
            key={item.id}
            type="button"
            className={`theme-swatch-card ${isSelected ? 'active' : ''}`}
            aria-pressed={isSelected}
            onClick={() => onSelectTheme(item.id)}
          >
            <div
              className="theme-swatch-preview"
              style={{
                background: item.canvas,
                borderColor: isSelected ? item.accent : undefined,
              }}
              aria-hidden="true"
            >
              <div className="theme-swatch-hero" style={{ background: item.hero }}>
                <span className="theme-swatch-hero-line" />
                <span className="theme-swatch-hero-pill" style={{ background: item.accent }} />
              </div>
              <div className="theme-swatch-bento-row">
                <span className="theme-swatch-tile" style={{ background: item.pastels[0] }} />
                <span className="theme-swatch-tile" style={{ background: item.pastels[1] }} />
                <span className="theme-swatch-tile" style={{ background: item.pastels[2] }} />
              </div>
            </div>
            <div className="theme-swatch-copy">
              <div className="theme-swatch-title-row">
                <span className="theme-swatch-name">{item.name}</span>
                {isSelected ? (
                  <span className="theme-swatch-check" aria-hidden="true">
                    <AnimatedCheck checked size={14} strokeWidth={2.6} />
                  </span>
                ) : null}
              </div>
              <span className="theme-swatch-sub">{item.subtitle}</span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
