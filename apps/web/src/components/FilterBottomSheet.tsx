import { SolarRestartLinear } from './icons/SolarFocusIcons';
import { Check } from 'lucide-react';
import { ResponsiveSheet } from './ResponsiveSheet';

export interface FilterOptionItem {
  key: string;
  label: string;
  count?: number;
}

export interface FilterBottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  statusTitle?: string;
  statusOptions?: FilterOptionItem[];
  selectedStatus?: string;
  onSelectStatus?: (key: string) => void;
  categoryOptions?: string[];
  selectedCategory?: string;
  onSelectCategory?: (cat: string) => void;
  sortOptions?: FilterOptionItem[];
  selectedSort?: string;
  onSelectSort?: (key: string) => void;
  zIndex?: number;
  snapPoints?: Array<number | string>;
  onReset: () => void;
}

export function FilterBottomSheet({
  open,
  onOpenChange,
  title = 'Filter & Urutkan',
  statusTitle = 'Status Barang',
  statusOptions,
  selectedStatus,
  onSelectStatus,
  categoryOptions,
  selectedCategory,
  onSelectCategory,
  sortOptions,
  selectedSort,
  onSelectSort,
  zIndex,
  snapPoints,
  onReset,
}: FilterBottomSheetProps) {
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description="Saring daftar menurut status, kategori barang, dan urutan tampilan."
      zIndex={zIndex}
      snapPoints={snapPoints}
    >
      <div className="filter-sheet-sections">
        {statusOptions && statusOptions.length > 0 && onSelectStatus && (
          <div className="filter-sheet-section">
            <div className="filter-sheet-label">{statusTitle}</div>
            <div className="filter-sheet-pills">
              {statusOptions.map((opt) => {
                const active = selectedStatus === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    className={`filter-sheet-pill ${active ? 'active' : ''}`}
                    aria-pressed={active}
                    onClick={() => onSelectStatus(opt.key)}
                  >
                    <span>{opt.label}</span>
                    {opt.count !== undefined && (
                      <span className="filter-pill-count tabular-nums">{opt.count}</span>
                    )}
                    {active && <Check size={13} strokeWidth={2.8} />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {categoryOptions && categoryOptions.length > 0 && onSelectCategory && (
          <div className="filter-sheet-section">
            <div className="filter-sheet-label">Kategori Produk</div>
            <div className="filter-sheet-pills">
              {categoryOptions.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    className={`filter-sheet-pill ${active ? 'active' : ''}`}
                    aria-pressed={active}
                    onClick={() => onSelectCategory(cat)}
                  >
                    <span>{cat}</span>
                    {active && <Check size={13} strokeWidth={2.8} />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {sortOptions && sortOptions.length > 0 && onSelectSort && (
          <div className="filter-sheet-section">
            <div className="filter-sheet-label">Urutan Daftar</div>
            <div className="filter-sheet-pills">
              {sortOptions.map((opt) => {
                const active = selectedSort === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    className={`filter-sheet-pill ${active ? 'active' : ''}`}
                    aria-pressed={active}
                    onClick={() => onSelectSort(opt.key)}
                  >
                    <span>{opt.label}</span>
                    {active && <Check size={13} strokeWidth={2.8} />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="filter-sheet-actions">
        <button
          type="button"
          className="btn btn-paper"
          onClick={() => {
            onReset();
            onOpenChange(false);
          }}
          style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', minHeight: '48px' }}
        >
          <SolarRestartLinear size={16} />
          <span>Reset Filter</span>
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => onOpenChange(false)}
          style={{ minHeight: '48px' }}
        >
          Terapkan
        </button>
      </div>
    </ResponsiveSheet>
  );
}
