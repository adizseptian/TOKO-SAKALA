import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { getEnterTransition, getExitTransition } from '@/utils/motion';
import { SolarSearchIcon } from './icons/SolarIcons';

export interface ExpandableSearchProps {
  value: string;
  onChange: (value: string) => void;
  onExpandedChange?: (expanded: boolean) => void;
  placeholder?: string;
  ariaLabel?: string;
  debounceMs?: number;
}

/**
 * GoPay / DANA style thumb-friendly expandable search:
 * Starts as a compact 44x44 icon button and smoothly expands on GPU compositor when tapped.
 * Keeps keystrokes instantaneous locally while debouncing list filtering (~220ms).
 */
export function ExpandableSearch({
  value,
  onChange,
  onExpandedChange,
  placeholder = 'Cari barang...',
  ariaLabel = 'Cari barang',
  debounceMs = 220,
}: ExpandableSearchProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const [expanded, setExpanded] = useState(Boolean(value));
  const [localValue, setLocalValue] = useState(value);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const latestOnChangeRef = useRef(onChange);
  latestOnChangeRef.current = onChange;
  const latestOnExpandedChangeRef = useRef(onExpandedChange);
  latestOnExpandedChangeRef.current = onExpandedChange;

  useEffect(() => {
    setLocalValue(value);
    if (value && !expanded) {
      setExpanded(true);
      latestOnExpandedChangeRef.current?.(true);
    }
  }, [value, expanded]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const scheduleEmit = (nextValue: string, immediate = false) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (immediate || nextValue === '' || debounceMs <= 0) {
      latestOnChangeRef.current(nextValue);
      return;
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      latestOnChangeRef.current(nextValue);
    }, debounceMs);
  };

  const handleExpand = () => {
    setExpanded(true);
    latestOnExpandedChangeRef.current?.(true);
    setTimeout(() => {
      inputRef.current?.focus();
    }, 40);
  };

  const handleClose = () => {
    setLocalValue('');
    scheduleEmit('', true);
    setExpanded(false);
    latestOnExpandedChangeRef.current?.(false);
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
          initial={{ opacity: 0, scale: prefersReduced ? 1 : 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: prefersReduced ? 1 : 0.92, transition: getExitTransition(prefersReduced) }}
          transition={getEnterTransition(prefersReduced)}
        >
          <SolarSearchIcon size={18} />
        </motion.button>
      ) : (
        <motion.div
          key="search-bar"
          className="expandable-search-bar is-full"
          role="search"
          initial={{ opacity: 0, scale: prefersReduced ? 1 : 0.96, x: prefersReduced ? 0 : 6 }}
          animate={{ opacity: 1, scale: 1, x: 0 }}
          exit={{ opacity: 0, scale: prefersReduced ? 1 : 0.96, x: prefersReduced ? 0 : 6, transition: getExitTransition(prefersReduced) }}
          transition={getEnterTransition(prefersReduced)}
          style={{ transformOrigin: 'right center' }}
        >
          <span className="expandable-search-icon" aria-hidden="true">
            <SolarSearchIcon size={16} />
          </span>
          <input
            ref={inputRef}
            type="text"
            enterKeyHint="search"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="expandable-search-input"
            placeholder={placeholder}
            value={localValue}
            onChange={(e) => {
              const nextVal = e.target.value;
              setLocalValue(nextVal);
              scheduleEmit(nextVal);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                scheduleEmit(localValue, true);
              }
            }}
            aria-label={ariaLabel}
          />
          <button
            type="button"
            className="expandable-search-cancel"
            onClick={handleClose}
            aria-label={localValue ? 'Hapus dan tutup pencarian' : 'Batal pencarian'}
          >
            Batal
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
