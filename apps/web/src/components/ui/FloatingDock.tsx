import type { ReactNode } from 'react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { BarChart3, Boxes, Check, Home, LayoutGrid, Undo2 } from 'lucide-react';
import {
  getEnterTransition,
  getExitTransition,
  getSharedLayoutTransition,
} from '@/utils/motion';
import { AnimatedTrash } from './animated-icons';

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

const LEFT_TABS: Array<{ id: PrimaryDockTab; label: string; Icon: typeof Home }> = [
  { id: 'beranda', label: 'Beranda', Icon: Home },
  { id: 'stok', label: 'Stok', Icon: Boxes },
];

const RIGHT_TABS: Array<{ id: PrimaryDockTab; label: string; Icon: typeof Home }> = [
  { id: 'laporan', label: 'Laporan', Icon: BarChart3 },
  { id: 'lainnya', label: 'Kelola', Icon: LayoutGrid },
];

export function FloatingDock({
  activeTab,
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

  const renderTab = ({ id, label, Icon }: { id: PrimaryDockTab; label: string; Icon: typeof Home }) => {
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
            <Icon size={20} strokeWidth={isActive ? 2.25 : 1.85} aria-hidden="true" />
          </span>
          {isActive && <span className="dock-item-label">{label}</span>}
        </span>
      </motion.button>
    );
  };

  return (
    <>
      <nav
        className={`dock-wrapper ${multiSelectActive ? 'is-dock-hidden' : ''}`}
        aria-label="Navigasi Bawah"
        aria-hidden={multiSelectActive}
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
