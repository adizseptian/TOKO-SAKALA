import { Check, Minus } from 'lucide-react';

export interface TriStateCheckboxProps {
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
  ariaLabel: string;
  label?: string;
  className?: string;
  disabled?: boolean;
}

/**
 * TriStateCheckbox: Supports unchecked, partial (indeterminate), and all-selected states
 * with >= 44px touch target hitbox and Royal Cobalt active styling.
 */
export function TriStateCheckbox({
  checked,
  indeterminate = false,
  onChange,
  ariaLabel,
  label,
  className = '',
  disabled = false,
}: TriStateCheckboxProps) {
  const ariaChecked: boolean | 'mixed' = indeterminate ? 'mixed' : checked;

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={ariaChecked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onChange}
      className={`tristate-checkbox-btn ${checked || indeterminate ? 'active' : ''} ${className}`.trim()}
    >
      <span className={`tristate-box ${checked || indeterminate ? 'active' : ''}`} aria-hidden="true">
        {indeterminate ? (
          <Minus size={14} strokeWidth={3} />
        ) : checked ? (
          <Check size={14} strokeWidth={3} />
        ) : null}
      </span>
      {label && <span className="tristate-label">{label}</span>}
    </button>
  );
}
