import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { ResponsiveSheet } from '../ResponsiveSheet';
import { SolarSearchIcon } from '../icons/SolarIcons';
import { ProductSemanticIcon } from '../ui/animated-icons';

export interface ComboboxOption {
  value: string;
  label: string;
  meta?: string;
  category?: string;
  iconName?: string;
  rightMeta?: string;
  isOutOfStock?: boolean;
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
  showProductIcons?: boolean;
  renderTrigger?: (params: {
    openPicker: () => void;
    selectedOption: ComboboxOption | null;
    isOpen: boolean;
  }) => ReactNode;
}

/**
 * SearchableCombobox: Mobile-native replacement for long <select> dropdowns.
 * Opens a Vaul ResponsiveSheet with an immediate search bar, semantic product medallions,
 * hairline Luxury Bento grouping, and >=44px touch rows.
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
  showProductIcons = true,
  renderTrigger,
}: SearchableComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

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
        (opt.meta ? opt.meta.toLowerCase().includes(q) : false) ||
        (opt.category ? opt.category.toLowerCase().includes(q) : false)
    );
  }, [options, query]);

  const handleOpen = () => {
    if (disabled) return;
    setQuery('');
    setOpen(true);
  };

  return (
    <>
      {renderTrigger ? (
        renderTrigger({ openPicker: handleOpen, selectedOption, isOpen: open })
      ) : (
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
          {showProductIcons && selectedOption && (selectedOption.category || selectedOption.iconName) && (
            <span className="searchable-combobox-trigger-icon" aria-hidden="true">
              <ProductSemanticIcon
                name={selectedOption.iconName || selectedOption.label}
                category={selectedOption.category}
                size={18}
              />
            </span>
          )}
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
      )}

      <ResponsiveSheet
        open={open}
        onOpenChange={setOpen}
        title={sheetTitle}
        description={sheetDescription}
        snapPoints={[0.76, 1]}
        zIndex={zIndex}
      >
        <div className="searchable-combobox-sheet">
          <div className="searchable-combobox-search-wrap">
            <span className="searchable-combobox-search-icon" aria-hidden="true">
              <SolarSearchIcon size={17} />
            </span>
            <input
              ref={searchInputRef}
              type="text"
              className="searchable-combobox-search-input"
              placeholder={searchPlaceholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={searchPlaceholder}
              autoFocus
            />
            {query.length > 0 && (
              <button
                type="button"
                className="searchable-combobox-search-clear"
                aria-label="Hapus pencarian"
                onClick={() => {
                  setQuery('');
                  searchInputRef.current?.focus();
                }}
              >
                <X size={16} strokeWidth={2.3} />
              </button>
            )}
          </div>

          <div className="searchable-combobox-list" data-lenis-prevent role="listbox" aria-label={sheetTitle}>
            {filteredOptions.length === 0 ? (
              <div className="searchable-combobox-empty">
                <Search size={18} strokeWidth={2} aria-hidden="true" />
                <span>{emptyLabel}</span>
              </div>
            ) : (
              filteredOptions.map((option) => {
                const isSelected = option.value === value;
                const hasIcon = showProductIcons && (option.category || option.iconName);
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`searchable-combobox-option ${isSelected ? 'active' : ''} ${option.isOutOfStock ? 'is-empty-stock' : ''}`}
                    onClick={() => {
                      onChange(option.value);
                      setOpen(false);
                    }}
                  >
                    {hasIcon && (
                      <span className="searchable-combobox-option-icon" aria-hidden="true">
                        <ProductSemanticIcon
                          name={option.iconName || option.label}
                          category={option.category}
                          size={18}
                        />
                      </span>
                    )}
                    <span className="searchable-combobox-option-copy">
                      <span className="searchable-combobox-option-label">{option.label}</span>
                      {option.meta && (
                        <span className="searchable-combobox-option-meta">{option.meta}</span>
                      )}
                    </span>
                    <span className="searchable-combobox-option-right">
                      {option.rightMeta && (
                        <span className={`searchable-combobox-stock-pill tabular-nums ${option.isOutOfStock ? 'is-zero' : ''}`}>
                          {option.rightMeta}
                        </span>
                      )}
                      {isSelected && (
                        <span className="searchable-combobox-option-check" aria-hidden="true">
                          <Check size={16} strokeWidth={2.5} />
                        </span>
                      )}
                    </span>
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

