import { NumericFormat } from 'react-number-format';

export interface CurrencyInputProps {
  id?: string;
  value: string | number;
  onValueChange: (rawDigits: string, numericValue: number | undefined) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
  prefix?: string;
  onFocus?: React.FocusEventHandler<HTMLInputElement>;
}

/**
 * CurrencyInput: Built on react-number-format NumericFormat for flicker-free
 * Indonesian Rupiah formatting (Rp 180.000) without cursor jumps on mobile keyboards.
 */
export function CurrencyInput({
  id,
  value,
  onValueChange,
  placeholder = 'Rp 0',
  disabled = false,
  className = 'field-input tabular-nums',
  ariaLabel,
  prefix = 'Rp ',
  onFocus,
}: CurrencyInputProps) {
  return (
    <NumericFormat
      id={id}
      data-vaul-no-drag="true"
      value={value}
      thousandSeparator="."
      decimalSeparator=","
      decimalScale={0}
      allowNegative={false}
      prefix={prefix}
      inputMode="numeric"
      disabled={disabled}
      placeholder={placeholder}
      aria-label={ariaLabel}
      className={className}
      onFocus={onFocus}
      onValueChange={(values) => {
        onValueChange(values.value, values.floatValue);
      }}
    />
  );
}
