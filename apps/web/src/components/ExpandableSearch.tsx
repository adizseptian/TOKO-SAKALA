import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { SolarSearchIcon } from './icons/SolarIcons';

export interface ExpandableSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
}

/**
 * GoPay / DANA style thumb-friendly expandable search:
 * Starts as a compact 44x44 icon button and smoothly expands when tapped.
 */
export function ExpandableSearch({
  value,
  onChange,
  placeholder = 'Cari barang...',
  ariaLabel = 'Cari barang',
}: ExpandableSearchProps) {
  const [expanded, setExpanded] = useState(Boolean(value));
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (value && !expanded) {
      setExpanded(true);
    }
  }, [value, expanded]);

  const handleExpand = () => {
    setExpanded(true);
    setTimeout(() => {
      inputRef.current?.focus();
    }, 40);
  };

  const handleClose = () => {
    onChange('');
    setExpanded(false);
  };

  if (!expanded) {
    return (
      <button
        type="button"
        className="expandable-search-trigger"
        onClick={handleExpand}
        aria-label={ariaLabel}
        title={ariaLabel}
      >
        <SolarSearchIcon size={18} />
      </button>
    );
  }

  return (
    <div className="expandable-search-bar" role="search">
      <span className="expandable-search-icon" aria-hidden="true">
        <SolarSearchIcon size={17} />
      </span>
      <input
        ref={inputRef}
        type="text"
        className="expandable-search-input"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={ariaLabel}
      />
      <button
        type="button"
        className="expandable-search-clear"
        onClick={handleClose}
        aria-label={value ? 'Hapus dan tutup pencarian' : 'Tutup pencarian'}
      >
        <X size={16} strokeWidth={2.5} />
      </button>
    </div>
  );
}
