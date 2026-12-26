import { type ReactNode, useEffect, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { Check, Undo2 } from 'lucide-react';
import {
  getEnterTransition,
  getExitTransition,
  getSharedLayoutTransition,
} from '@/utils/motion';
import { AnimatedTrash } from './animated-icons';
import { SolarDockIcon } from '../icons/SolarFocusIcons';

export type PrimaryDockTab = 'beranda' | 'stok' | 'laporan' | 'lainnya';

export interface FloatingDockProps {
  activeTab: PrimaryDockTab | null;
  catatOpen: boolean;
  multiSelectActive: boolean;
  selectedCount: number;
  allSelected?: boolean;
  canCheckAction?: boolean;
  canUndoAction?: boolean;
  onNavigate: (tab: PrimaryDockTab) => void;
  centerButton: ReactNode;
  onToggleSelectAll?: () => void;
  onBulkCheck?: () => void;
  onBulkUndo?: () => void;
  onBulkDelete?: () => void;
  onCancelMultiSelect: () => void;
}

const LEFT_TABS: Array<{ id: PrimaryDockTab; label: string }> = [
  { id: 'beranda', label: 'Beranda' },
  { id: 'stok', label: 'Stok' },
];

const RIGHT_TABS: Array<{ id: PrimaryDockTab; label: string }> = [
  { id: 'laporan', label: 'Laporan' },
  { id: 'lainnya', label: 'Kelola' },
];

export function FloatingDock({
  activeTab,
  catatOpen,
  multiSelectActive,
  selectedCount,
  allSelected = false,
  canCheckAction = false,
  canUndoAction = false,
  onNavigate,
  centerButton,
  onToggleSelectAll,
  onBulkCheck,
  onBulkUndo,
  onBulkDelete,
  onCancelMultiSelect,
}: FloatingDockProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const sharedTransition = getSharedLayoutTransition(prefersReduced);
  const [scrollHidden, setScrollHidden] = useState(false);
  const lastScrollYRef = useRef(0);
  const deltaAccumRef = useRef(0);
  const rafRef = useRef(0);

  // Always reveal dock when changing tabs, opening/closing sheets, or toggling multi-select
  useEffect(() => {
    setScrollHidden(false);
    deltaAccumRef.current = 0;
    if (typeof window !== 'undefined') {
      lastScrollYRef.current = window.scrollY || 0;
    }
  }, [activeTab, catatOpen, multiSelectActive]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    lastScrollYRef.current = Math.max(0, window.scrollY || 0);

    const handleScrollUpdate = () => {
      rafRef.current = 0;
      if (catatOpen || multiSelectActive) {
        setScrollHidden(false);
        return;
      }

      const currentY = Math.max(0, window.scrollY || 0);
      const doc = document.documentElement;
      const maxScroll = Math.max(0, doc.scrollHeight - window.innerHeight);
      const delta = currentY - lastScrollYRef.current;
      lastScrollYRef.current = currentY;

      // Always visible near very top or at the very bottom of the page
      if (currentY <= 48 || (maxScroll > 140 && currentY >= maxScroll - 64)) {
        deltaAccumRef.current = 0;
        setScrollHidden(false);
        return;
      }

      // Accumulate directional movement to prevent micro-jitter toggling
      if ((delta > 0 && deltaAccumRef.current < 0) || (delta < 0 && deltaAccumRef.current > 0)) {
        deltaAccumRef.current = 0;
      }
      deltaAccumRef.current += delta;

      if (deltaAccumRef.current >= 14 && currentY > 72) {
        deltaAccumRef.current = 0;
        setScrollHidden(true);
      } else if (deltaAccumRef.current <= -8) {
        deltaAccumRef.current = 0;
        setScrollHidden(false);
      }
    };

    const onScroll = () => {
      if (rafRef.current) return;
      rafRef.current = window.requestAnimationFrame(handleScrollUpdate);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [catatOpen, multiSelectActive]);

  const isDockHidden = multiSelectActive || scrollHidden;

  const renderTab = ({ id, label }: { id: PrimaryDockTab; label: string }) => {
    const isActive = activeTab === id;
    return (
      <motion.button
        key={id}
        type="button"
        layout={prefersReduced ? false : 'position'}
        transition={sharedTransition}
        whileTap={prefersReduced ? undefined : { scale: 0.96 }}
        className={`dock-item group ${isActive ? 'active' : ''}`}
        onClick={() => onNavigate(id)}
        aria-label={label}
        aria-current={isActive ? 'page' : undefined}
      >
        {isActive && (
          <motion.span
            layoutId={prefersReduced ? undefined : 'bento-dock-active-pill'}
            className="dock-active-pill"
            initial={prefersReduced ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            transition={sharedTransition}
            aria-hidden="true"
          />
        )}
        <span className="dock-item-inner">
          <span
            data-hover-motion="hop"
            data-motion={isActive ? 'hop' : undefined}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <SolarDockIcon name={id} active={isActive} size={20} />
          </span>
          {isActive && <span className="dock-item-label">{label}</span>}
        </span>
      </motion.button>
    );
  };

  return (
    <>
      <nav
        className={`dock-wrapper ${isDockHidden ? 'is-dock-hidden' : ''}`}
        data-dock-scroll-hidden={scrollHidden && !multiSelectActive ? 'true' : undefined}
        aria-label="Navigasi Bawah"
        aria-hidden={isDockHidden}
        onFocusCapture={() => {
          if (scrollHidden) setScrollHidden(false);
        }}
      >
        <LayoutGroup id="bento-floating-dock">
          <div className="floating-dock">
            <div className="dock-wing dock-wing-left">{LEFT_TABS.map(renderTab)}</div>
            <div className="dock-center-slot">{centerButton}</div>
            <div className="dock-wing dock-wing-right">{RIGHT_TABS.map(renderTab)}</div>
          </div>
        </LayoutGroup>
      </nav>

      <AnimatePresence>
        {multiSelectActive && (
          <motion.div
            key="contextual-bulk-dock"
            className="contextual-bulk-dock"
            role="region"
            aria-label="Aksi pilihan massal"
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.98 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              transition: getEnterTransition(prefersReduced),
            }}
            exit={
              prefersReduced
                ? { opacity: 0, transition: getExitTransition(true) }
                : { opacity: 0, y: 12, scale: 0.985, transition: getExitTransition(false) }
            }
          >
            <div className="contextual-bulk-left">
              {onToggleSelectAll && (
                <button
                  type="button"
                  className={`contextual-select-all-btn ${allSelected ? 'active' : ''}`}
                  onClick={onToggleSelectAll}
                  aria-pressed={allSelected}
                >
                  <span className={`contextual-check-box ${allSelected ? 'checked' : ''}`} aria-hidden="true">
                    {allSelected ? <Check size={12} strokeWidth={3} /> : null}
                  </span>
                  <span>Pilih Semua</span>
                </button>
              )}
              <span className="contextual-bulk-count tabular-nums">{selectedCount} dipilih</span>
            </div>

            <div className="contextual-bulk-actions">
              {canCheckAction && onBulkCheck && (
                <button
                  type="button"
                  className="contextual-bulk-btn is-check"
                  onClick={onBulkCheck}
                  disabled={selectedCount === 0}
                >
                  <Check size={15} strokeWidth={2.5} aria-hidden="true" />
                  <span>Dicek</span>
                </button>
              )}
              {canUndoAction && onBulkUndo && (
                <button
                  type="button"
                  className="contextual-bulk-btn is-danger"
                  onClick={onBulkUndo}
                  disabled={selectedCount === 0}
                >
                  <span data-motion="undo" style={{ display: 'inline-flex', alignItems: 'center' }}>
                    <Undo2 size={15} strokeWidth={2.2} aria-hidden="true" />
                  </span>
                  <span>Batalkan</span>
                </button>
              )}
              {onBulkDelete && (
                <button
                  type="button"
                  className="contextual-bulk-btn is-danger"
                  onClick={onBulkDelete}
                  disabled={selectedCount === 0}
                >
                  <AnimatedTrash size={15} />
                  <span>Hapus</span>
                </button>
              )}
              <button type="button" className="contextual-bulk-cancel" onClick={onCancelMultiSelect}>
                Batal
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
