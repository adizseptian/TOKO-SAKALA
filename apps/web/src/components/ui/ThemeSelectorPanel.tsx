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
    subtitle: 'Alabaster hangat & zamrud klasik',
    canvas: '#FAF8F5',
    card: '#FFFFFF',
    hero: 'linear-gradient(135deg, #064E3B 0%, #047857 100%)',
    accent: '#D99B26',
    pastels: ['#DFEFE6', '#F5E7DF', '#F5EBD2'],
  },
  {
    id: 'gold',
    name: 'Champagne Gold Luxury',
    subtitle: 'Emas champagne & aksen teal dalam',
    canvas: '#FDF9F1',
    card: '#FFFFFF',
    hero: 'linear-gradient(135deg, #F5BE4F 0%, #DF9B24 100%)',
    accent: '#0F4C4C',
    pastels: ['#F8E8C6', '#F4E4DC', '#DFECEC'],
  },
  {
    id: 'amethyst',
    name: 'Royal Amethyst Bento',
    subtitle: 'Lembayung modern cerah & berkarakter',
    canvas: '#F6F5FB',
    card: '#FFFFFF',
    hero: 'linear-gradient(135deg, #7454FF 0%, #5B38F5 100%)',
    accent: '#5B38F5',
    pastels: ['#E6E1FA', '#F7E3E7', '#DDF0E6'],
  },
  {
    id: 'obsidian',
    name: 'Obsidian Noir & Gold',
    subtitle: 'Mode gelap mewah beraksen emas hangat',
    canvas: '#0B0E14',
    card: '#131822',
    hero: 'linear-gradient(135deg, #16202E 0%, #0A2E26 100%)',
    accent: '#E5A93B',
    pastels: ['#162336', '#2A1922', '#122922'],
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
