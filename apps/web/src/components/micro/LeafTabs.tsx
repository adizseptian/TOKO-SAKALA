import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { getSharedLayoutTransition, SAKALA_DURATIONS } from '@/utils/motion';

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
 * - Laporan sub-tabs & period filters
 * Uses spring shared-element indicator and switches to opacity fade under prefers-reduced-motion.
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
  const prefersReduced = Boolean(useReducedMotion());
  const isTime = variant === 'time-filter';

  return (
    <div
      className={`${isTime ? 'time-filter-bar leaf-tabs-time' : 'segmented-tabs-bar leaf-tabs-segmented'} ${className}`.trim()}
      role="tablist"
      aria-label={ariaLabel}
    >
      {options.map((opt) => {
        const isActive = value === opt.id;
        return (
          <motion.button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-pressed={isActive}
            className={`${isTime ? 'time-filter-btn' : 'segmented-tab-btn'} leaf-tab-btn ${isActive ? 'active' : ''}`}
            onClick={() => onChange(opt.id)}
            whileTap={prefersReduced ? undefined : { scale: 0.97 }}
            transition={{ duration: SAKALA_DURATIONS.tap }}
          >
            {isActive && (
              <motion.span
                layoutId={prefersReduced ? undefined : layoutId}
                className={`leaf-tab-indicator ${isTime ? 'is-time' : 'is-segmented'}`}
                initial={prefersReduced ? { opacity: 0 } : false}
                animate={{ opacity: 1 }}
                transition={getSharedLayoutTransition(prefersReduced)}
                aria-hidden="true"
              />
            )}
            <span className="leaf-tab-content">
              {opt.icon}
              <span>{opt.label}</span>
              {opt.badge !== undefined && Number(opt.badge) > 0 && (
                <span key={String(opt.badge)} className="tab-count-badge tabular-nums">
                  {opt.badge}
                </span>
              )}
            </span>
          </motion.button>
        );
      })}
    </div>
  );
}

