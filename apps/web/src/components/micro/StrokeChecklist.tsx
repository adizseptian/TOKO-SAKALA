import { motion } from 'motion/react';
import { BadgeCheck } from 'lucide-react';

export interface StrokeChecklistProps {
  checked: boolean;
  label?: string;
  checkedLabel?: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}

/**
 * StrokeChecklist: Animated Lucide BadgeCheck toggle for status cek stok.
 */
export function StrokeChecklist({
  checked,
  label = 'Tandai pas',
  checkedLabel = 'Sudah dicek',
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
        <motion.span
          className="stroke-checklist-badge"
          aria-hidden="true"
          initial={{ scale: 0.84, opacity: 0.5 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 460, damping: 24 }}
        >
          <BadgeCheck size={16} strokeWidth={2.3} color="currentColor" aria-hidden />
        </motion.span>
      ) : (
        <BadgeCheck size={16} strokeWidth={1.75} color="currentColor" aria-hidden />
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
