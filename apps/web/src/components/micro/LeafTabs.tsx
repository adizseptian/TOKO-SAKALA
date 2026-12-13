import type { ReactNode } from 'react';
import { motion } from 'motion/react';

export interface LeafTabOption<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
  badge?: number | string;
}

export interface LeafTabsProps<T extends string> {
  options: LeafTabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  layoutId: string;
  ariaLabel: string;
  variant?: 'segmented' | 'time-filter';
  className?: string;
}

/**
 * LeafTabs: Organic shared-layout animated switcher for:
 * - Beranda period filter (Hari | Minggu | Bulan | Tahun)
 * - Stok hub tabs (Katalog | Cek Sisa Stok)
 */
export function LeafTabs<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  ariaLabel,
  variant = 'segmented',
  className = '',
}: LeafTabsProps<T>) {
  const isTime = variant === 'time-filter';

  return (
    <div
      className={`${isTime ? 'time-filter-bar leaf-tabs-time' : 'segmented-tabs-bar leaf-tabs-segmented'} ${className}`.trim()}
      data-lenis-prevent-horizontal
      role="tablist"
      aria-label={ariaLabel}
    >
      {options.map((opt) => {
        const isActive = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-pressed={isActive}
            className={`${isTime ? 'time-filter-btn' : 'segmented-tab-btn'} leaf-tab-btn ${isActive ? 'active' : ''}`}
            onClick={() => onChange(opt.id)}
          >
            {isActive && (
                <motion.span
                  layoutId={layoutId}
                  className={`leaf-tab-indicator ${isTime ? 'is-time' : 'is-segmented'}`}
                  transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.75 }}
                  aria-hidden="true"
                />
            )}
            <span className="leaf-tab-content">
              {opt.icon}
              <span>{opt.label}</span>
              {opt.badge !== undefined && Number(opt.badge) > 0 && (
                <span className="tab-count-badge tabular-nums">{opt.badge}</span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
