import { motion } from 'motion/react';
import { VerifiedCheckIcon as VerifiedBold } from '@solar-icons/react/bold/verified-check';
import { VerifiedCheckIcon as VerifiedLinear } from '@solar-icons/react/linear/verified-check';

export interface StrokeChecklistProps {
  checked: boolean;
  label?: string;
  checkedLabel?: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}

/**
 * StrokeChecklist: Animated SVG check pathLength + Solar VerifiedCheck badge for Dicek ✓.
 */
export function StrokeChecklist({
  checked,
  label = 'Dicek ✓',
  checkedLabel = 'Sudah Dicek ✓',
  onClick,
  disabled = false,
  className = '',
}: StrokeChecklistProps) {
  return (
    <motion.button
      type="button"
      disabled={disabled}
      className={`dicek-toggle-btn ${checked ? 'checked' : ''} ${className}`.trim()}
      aria-pressed={checked}
      onClick={onClick}
      whileTap={{ scale: 0.96 }}
      transition={{ duration: 0.14 }}
    >
      {checked ? (
        <span className="stroke-checklist-badge" aria-hidden="true">
          <VerifiedBold size={16} color="currentColor" />
          <motion.svg
            width={16}
            height={16}
            viewBox="0 0 24 24"
            fill="none"
            className="stroke-checklist-overlay"
            initial={{ opacity: 0.4, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: 'spring', stiffness: 460, damping: 24 }}
          >
            <motion.path
              d="M7.5 12.2L10.6 15.2L16.8 9"
              pathLength={1}
              stroke="#FFFFFF"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            />
          </motion.svg>
        </span>
      ) : (
        <VerifiedLinear size={16} strokeWidth={1.75} color="currentColor" aria-hidden />
      )}
      <span>{checked ? checkedLabel : label}</span>
    </motion.button>
  );
}

export interface TideProgressProps {
  value: number;
  max: number;
  ariaLabel?: string;
  className?: string;
}

/**
 * TideProgress: Smooth GPU-composited Sovereign Emerald tide fill for stock audit completion.
 */
export function TideProgress({
  value,
  max,
  ariaLabel = 'Progres pemeriksaan sisa barang',
  className = '',
}: TideProgressProps) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;

  return (
    <div
      className={`audit-progress-track tide-progress-track ${className}`.trim()}
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
    >
      <motion.div
        className="audit-progress-fill tide-progress-fill"
        initial={false}
        animate={{ scaleX: ratio }}
        style={{ transformOrigin: 'left center', width: '100%' }}
        transition={{ type: 'spring', stiffness: 320, damping: 30 }}
      />
    </div>
  );
}
