import { useMemo, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { ResponsiveSheet } from '../ResponsiveSheet';
import { SolarSearchIcon } from '../icons/SolarIcons';

export interface ComboboxOption {
  value: string;
  label: string;
  meta?: string;
}

export interface SearchableComboboxProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: ComboboxOption[];
  placeholder?: string;
  sheetTitle?: string;
  sheetDescription?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  ariaLabel?: string;
  disabled?: boolean;
  zIndex?: number;
}

/**
 * SearchableCombobox: Mobile-native replacement for long <select> dropdowns.
 * Opens a Vaul ResponsiveSheet with an immediate search bar and >=44px touch rows.
 */
export function SearchableCombobox({
  id,
  value,
  onChange,
  options,
  placeholder = 'Pilih item...',
  sheetTitle = 'Pilih Barang',
  sheetDescription,
  searchPlaceholder = 'Cari nama barang...',
  emptyLabel = 'Tidak ada barang yang cocok.',
  ariaLabel,
  disabled = false,
  zIndex = 12050,
}: SearchableComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.meta ? opt.meta.toLowerCase().includes(q) : false)
    );
  }, [options, query]);

  const handleOpen = () => {
    if (disabled) return;
    setQuery('');
    setOpen(true);
  };

  return (
    <>
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={handleOpen}
        aria-label={ariaLabel || sheetTitle}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`searchable-combobox-trigger ${selectedOption ? 'has-value' : ''}`}
      >
        <span className="searchable-combobox-trigger-text">
          <span className="searchable-combobox-value">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          {selectedOption?.meta && (
            <span className="searchable-combobox-meta">{selectedOption.meta}</span>
          )}
        </span>
        <ChevronDown size={18} strokeWidth={2.2} className="searchable-combobox-chevron" aria-hidden="true" />
      </button>

      <ResponsiveSheet
        open={open}
        onOpenChange={setOpen}
        title={sheetTitle}
        description={sheetDescription}
        snapPoints={[0.72, 1]}
        zIndex={zIndex}
      >
        <div className="searchable-combobox-sheet">
          <div className="searchable-combobox-search-wrap">
            <span className="searchable-combobox-search-icon" aria-hidden="true">
              <SolarSearchIcon size={17} />
            </span>
            <input
              type="text"
              className="searchable-combobox-search-input"
              placeholder={searchPlaceholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={searchPlaceholder}
              autoFocus
            />
          </div>

          <div className="searchable-combobox-list" role="listbox" aria-label={sheetTitle}>
            {filteredOptions.length === 0 ? (
              <div className="searchable-combobox-empty">
                <Search size={18} strokeWidth={2} aria-hidden="true" />
                <span>{emptyLabel}</span>
              </div>
            ) : (
              filteredOptions.map((option) => {
                const isSelected = option.value === value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`searchable-combobox-option ${isSelected ? 'active' : ''}`}
                    onClick={() => {
                      onChange(option.value);
                      setOpen(false);
                    }}
                  >
                    <span className="searchable-combobox-option-copy">
                      <span className="searchable-combobox-option-label">{option.label}</span>
                      {option.meta && (
                        <span className="searchable-combobox-option-meta">{option.meta}</span>
                      )}
                    </span>
                    {isSelected && (
                      <span className="searchable-combobox-option-check" aria-hidden="true">
                        <Check size={16} strokeWidth={2.8} />
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </ResponsiveSheet>
    </>
  );
}
