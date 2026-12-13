import { Check } from 'lucide-react';
import { DuotonePackIcon } from './DuotoneIcons';
import { ResponsiveSheet } from './ResponsiveSheet';

export interface PackTypeOption {
  label: string;
  defaultUnitsPerPack: number;
  hint: string;
}

export const PACK_TYPE_OPTIONS: PackTypeOption[] = [
  { label: 'Dus', defaultUnitsPerPack: 24, hint: 'Umumnya 24 atau 40 pcs' },
  { label: 'Pack', defaultUnitsPerPack: 10, hint: 'Umumnya 10–12 pcs' },
  { label: 'Toples', defaultUnitsPerPack: 20, hint: 'Umumnya 20–50 pcs' },
  { label: 'Renceng', defaultUnitsPerPack: 10, hint: 'Umumnya 10–12 sachet' },
  { label: 'Ball', defaultUnitsPerPack: 20, hint: 'Umumnya 10–25 bungkus' },
  { label: 'Karton', defaultUnitsPerPack: 40, hint: 'Umumnya 24–48 pcs' },
  { label: 'Lusin', defaultUnitsPerPack: 12, hint: 'Pas 12 pcs' },
  { label: 'Pcs', defaultUnitsPerPack: 1, hint: 'Satuan eceran (1 pcs)' },
];

export interface PackTypePickerSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedPackType: string;
  productDefaultLabel?: string;
  productDefaultUnitsPerPack?: number;
  onSelect: (packType: string, suggestedUnitsPerPack: number) => void;
}

export function PackTypePickerSheet({
  open,
  onOpenChange,
  selectedPackType,
  productDefaultLabel,
  productDefaultUnitsPerPack,
  onSelect,
}: PackTypePickerSheetProps) {
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Pilih Jenis Kemasan"
      description="Pilih kemasan nota belanja, lalu sesuaikan jumlah isi per kemasannya."
    >
      <div className="pack-picker-grid" data-lenis-prevent>
        {PACK_TYPE_OPTIONS.map((opt) => {
          const isSelected = selectedPackType.toLowerCase() === opt.label.toLowerCase();
          const units =
            productDefaultLabel &&
            productDefaultLabel.toLowerCase() === opt.label.toLowerCase() &&
            productDefaultUnitsPerPack &&
            productDefaultUnitsPerPack > 0
              ? productDefaultUnitsPerPack
              : opt.defaultUnitsPerPack;

          return (
            <button
              key={opt.label}
              type="button"
              className={`pack-picker-item ${isSelected ? 'active' : ''}`}
              aria-pressed={isSelected}
              onClick={() => {
                onSelect(opt.label, units);
                onOpenChange(false);
              }}
            >
              <div className="pack-picker-top">
                <span className="pack-picker-title-row">
                  <span className="pack-type-badge">
                    <DuotonePackIcon packType={opt.label} size={16} />
                  </span>
                  <strong>{opt.label}</strong>
                </span>
                {isSelected && <Check size={15} strokeWidth={2.8} />}
              </div>
              <span className="pack-picker-sub tabular-nums">
                {units === 1 ? '1 pcs / satuan' : `Default ${units} pcs`}
              </span>
              <span className="pack-picker-hint">{opt.hint}</span>
            </button>
          );
        })}
      </div>
    </ResponsiveSheet>
  );
}
