import React from 'react';
import { OdometerCounter } from '../micro/OdometerStepper';

export interface MoneyDisplayProps {
  amount: number | null | undefined;
  privacyHidden?: boolean;
  size?: 'hero' | 'xl' | 'lg' | 'md' | 'sm' | 'inline';
  className?: string;
  showPlus?: boolean;
  fallbackText?: string;
  animate?: boolean;
}

const idFormatter = new Intl.NumberFormat('id-ID');

export function formatRupiahParts(amount: number, showPlus = false) {
  const isNegative = amount < 0;
  const abs = Math.round(Math.abs(amount));
  const sign = isNegative ? '\u2212' : showPlus && abs > 0 ? '+' : '';
  return {
    sign,
    digits: idFormatter.format(abs),
  };
}

export function MoneyDisplay({
  amount,
  privacyHidden = false,
  size = 'md',
  className = '',
  showPlus = false,
  fallbackText = 'Belum diisi',
  animate = false,
}: MoneyDisplayProps) {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return (
      <span className={`money-display money-display--${size} money-display--unknown ${className}`.trim()}>
        {fallbackText}
      </span>
    );
  }

  if (privacyHidden) {
    return (
      <span
        className={`money-display money-display--${size} money-display--masked ${className}`.trim()}
        aria-label="Nominal disembunyikan"
      >
        <span className="money-rp">Rp</span>
        <span className="money-mask-dots" aria-hidden="true">
          ••••••
        </span>
      </span>
    );
  }

  const abs = Math.round(Math.abs(amount));
  const { sign, digits } = formatRupiahParts(amount, showPlus);

  return (
    <span className={`money-display money-display--${size} ${className}`.trim()}>
      {sign ? <span className="money-sign">{sign}</span> : null}
      <span className="money-rp">Rp</span>
      {animate ? (
        <OdometerCounter value={abs} className="money-digits" />
      ) : (
        <span className="money-digits">{digits}</span>
      )}
    </span>
  );
}

