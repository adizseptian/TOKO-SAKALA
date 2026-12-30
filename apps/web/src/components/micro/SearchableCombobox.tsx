import { SolarMagnifierLinear, SolarRestartLinear } from '../icons/SolarFocusIcons';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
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
  onCreateFromQuery?: (query: string) => void;
  createFromQueryLabel?: (query: string) => string;
  renderTrigger?: (params: {
    openPicker: () => void;
    selectedOption: ComboboxOption | null;
    isOpen: boolean;
  }) => ReactNode;
}

/**
 * SearchableCombobox: Mobile-native replacement for long <select> dropdowns.
 * Opens a Vaul ResponsiveSheet with immediate search, category tabs when >= 2 categories exist,
 * semantic product medallions, unboxed tabular metrics, and >= 44px touch rows.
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
  onCreateFromQuery,
  createFromQueryLabel,
  renderTrigger,
}: SearchableComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('ALL');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const categories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const opt of options) {
      const cat = opt.category?.trim();
      if (cat && !seen.has(cat)) {
        seen.add(cat);
        list.push(cat);
      }
    }
    return list;
  }, [options]);

  const showCategoryTabs = categories.length >= 2;

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return options.filter((opt) => {
      if (showCategoryTabs && activeCategory !== 'ALL') {
        if ((opt.category?.trim() || '') !== activeCategory) return false;
      }
      if (!q) return true;
      return (
        opt.label.toLowerCase().includes(q) ||
        (opt.meta ? opt.meta.toLowerCase().includes(q) : false) ||
        (opt.category ? opt.category.toLowerCase().includes(q) : false)
      );
    });
  }, [options, query, showCategoryTabs, activeCategory]);

  const isFiltered = query.trim().length > 0 || (showCategoryTabs && activeCategory !== 'ALL');

  const handleOpen = () => {
    if (disabled) return;
    setQuery('');
    setActiveCategory('ALL');
    setOpen(true);
  };

  const handleResetFilters = () => {
    setQuery('');
    setActiveCategory('ALL');
    searchInputRef.current?.focus();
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
        snapPoints={[0.8, 0.96]}
        zIndex={zIndex}
      >
        <div className="searchable-combobox-sheet">
          <div className="searchable-combobox-search-wrap" data-vaul-no-drag="true">
            <span className="searchable-combobox-search-icon" aria-hidden="true">
              <SolarSearchIcon size={16} />
            </span>
            <input
              ref={searchInputRef}
              type="text"
              enterKeyHint="search"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              data-vaul-no-drag="true"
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

          {showCategoryTabs && (
            <div
              className="searchable-combobox-cats"
              role="group"
              aria-label="Filter kategori barang"
              data-vaul-no-drag="true"
            >
              <button
                type="button"
                className={`searchable-combobox-cat-btn ${activeCategory === 'ALL' ? 'active' : ''}`}
                aria-pressed={activeCategory === 'ALL'}
                onClick={() => setActiveCategory('ALL')}
              >
                Semua
              </button>
              {categories.map((cat) => {
                const active = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    className={`searchable-combobox-cat-btn ${active ? 'active' : ''}`}
                    aria-pressed={active}
                    onClick={() => setActiveCategory(cat)}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          )}

          {options.length > 0 && (
            <div className="searchable-combobox-summary tabular-nums">
              <span>
                {isFiltered
                  ? `Menampilkan ${filteredOptions.length} dari ${options.length} barang`
                  : `${options.length} barang di katalog`}
              </span>
              {isFiltered && (
                <button
                  type="button"
                  className="searchable-combobox-reset-link"
                  onClick={handleResetFilters}
                >
                  Reset
                </button>
              )}
            </div>
          )}

          <div className="searchable-combobox-list" role="listbox" aria-label={sheetTitle}>
            {filteredOptions.length === 0 ? (
              <div className="searchable-combobox-empty">
                <SolarMagnifierLinear size={18} strokeWidth={2} />
                <span>{emptyLabel}</span>
                {onCreateFromQuery && query.trim().length > 0 && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ minHeight: '44px' }}
                    onClick={() => {
                      const q = query.trim();
                      setOpen(false);
                      onCreateFromQuery(q);
                    }}
                  >
                    <span>{createFromQueryLabel ? createFromQueryLabel(query.trim()) : `Catat "${query.trim()}" di Form Baru`}</span>
                  </button>
                )}
                {isFiltered && (
                  <button
                    type="button"
                    className="searchable-combobox-empty-reset"
                    onClick={handleResetFilters}
                  >
                    <SolarRestartLinear size={14} strokeWidth={2.2} />
                    <span>Tampilkan semua barang</span>
                  </button>
                )}
              </div>
            ) : (
              <>
              {filteredOptions.map((option) => {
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
                        <span className={`searchable-combobox-stock-metric tabular-nums ${option.isOutOfStock ? 'is-zero' : ''}`}>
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
              })}
              {onCreateFromQuery && query.trim().length > 0 && (
                <button
                  type="button"
                  className="searchable-combobox-create-row"
                  onClick={() => {
                    const q = query.trim();
                    setOpen(false);
                    onCreateFromQuery(q);
                  }}
                >
                  <span>{createFromQueryLabel ? createFromQueryLabel(query.trim()) : `Buat / Belanja "${query.trim()}" baru`}</span>
                </button>
              )}
              </>
            )}
          </div>
        </div>
      </ResponsiveSheet>
    </>
  );
}
