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
    hero: 'linear-gradient(142deg, #063528 0%, #0d523d 100%)',
    accent: '#DFC179',
    pastels: ['#DFEFE6', '#F5E7DF', '#F5EBD2'],
  },
  {
    id: 'gold',
    name: 'Champagne Gold Luxury',
    subtitle: 'Espresso bronze & champagne platinum',
    canvas: '#FDF9F1',
    card: '#FFFFFF',
    hero: 'linear-gradient(150deg, #1f160d 0%, #342618 100%)',
    accent: '#ECD39C',
    pastels: ['#F8E8C6', '#F4E4DC', '#DFECEC'],
  },
  {
    id: 'amethyst',
    name: 'Royal Amethyst Bento',
    subtitle: 'Lembayung modern & plum gelap elegan',
    canvas: '#F6F5FB',
    card: '#FFFFFF',
    hero: 'linear-gradient(150deg, #180f29 0%, #2b1d45 100%)',
    accent: '#5B38F5',
    pastels: ['#E6E1FA', '#F7E3E7', '#DDF0E6'],
  },
  {
    id: 'obsidian',
    name: 'Obsidian Noir & Gold',
    subtitle: 'Noir titanium beraksen emas hangat',
    canvas: '#0B0E14',
    card: '#131822',
    hero: 'linear-gradient(150deg, #0d1118 0%, #1a212e 100%)',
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
