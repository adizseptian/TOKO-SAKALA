import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { SolarSearchIcon } from './icons/SolarIcons';

export interface ExpandableSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  onExpandedChange?: (expanded: boolean) => void;
}

/**
 * GoPay / DANA style thumb-friendly expandable search:
 * Starts as a compact 44x44 icon button and smoothly expands to full toolbar width when tapped.
 */
export function ExpandableSearch({
  value,
  onChange,
  placeholder = 'Cari barang...',
  ariaLabel = 'Cari barang',
  onExpandedChange,
}: ExpandableSearchProps) {
  const [expanded, setExpanded] = useState(Boolean(value));
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (value && !expanded) {
      setExpanded(true);
    }
  }, [value, expanded]);

  useEffect(() => {
    onExpandedChange?.(expanded);
  }, [expanded, onExpandedChange]);

  const handleExpand = () => {
    setExpanded(true);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    });
  };

  const handleClose = () => {
    onChange('');
    setExpanded(false);
  };

  return (
    <AnimatePresence mode="wait" initial={false}>
      {!expanded ? (
        <motion.button
          key="search-trigger"
          type="button"
          className="expandable-search-trigger"
          onClick={handleExpand}
          aria-label={ariaLabel}
          title={ariaLabel}
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.92 }}
          transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
        >
          <SolarSearchIcon size={18} />
        </motion.button>
      ) : (
        <motion.div
          key="search-bar"
          className="expandable-search-bar is-full"
          role="search"
          initial={{ opacity: 0, scale: 0.97, x: 4 }}
          animate={{ opacity: 1, scale: 1, x: 0 }}
          exit={{ opacity: 0, scale: 0.97, x: 4 }}
          transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
          style={{ transformOrigin: 'left center' }}
        >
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
          {value.length > 0 && (
            <button
              type="button"
              className="expandable-search-clear"
              onClick={() => {
                onChange('');
                inputRef.current?.focus();
              }}
              aria-label="Hapus kata kunci pencarian"
            >
              <X size={15} strokeWidth={2.4} />
            </button>
          )}
          <button
            type="button"
            className="expandable-search-cancel"
            onClick={handleClose}
            aria-label={value ? 'Hapus dan tutup pencarian' : 'Batal pencarian'}
          >
            Batal
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
