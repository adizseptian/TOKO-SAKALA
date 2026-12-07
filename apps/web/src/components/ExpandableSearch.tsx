import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { SolarSearchIcon } from './icons/SolarIcons';

export interface ExpandableSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
}

/**
 * GoPay / DANA style thumb-friendly expandable search:
 * Starts as a compact 44x44 icon button and smoothly expands on GPU compositor when tapped.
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
          initial={{ opacity: 0, scale: 0.96, x: 6 }}
          animate={{ opacity: 1, scale: 1, x: 0 }}
          exit={{ opacity: 0, scale: 0.96, x: 6 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          style={{ transformOrigin: 'right center' }}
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
