import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BarChart3, Boxes, Home, LayoutGrid, Check } from 'lucide-react';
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
  const renderTab = ({ id, label, Icon }: { id: PrimaryDockTab; label: string; Icon: typeof Home }) => {
    const isActive = activeTab === id;
    return (
      <button
        key={id}
        type="button"
        className={`dock-item ${isActive ? 'active' : ''}`}
        onClick={() => onNavigate(id)}
        aria-label={label}
        aria-current={isActive ? 'page' : undefined}
      >
        <span className="dock-active-pill" aria-hidden="true" />
        <span className="dock-item-inner">
          <Icon size={18} strokeWidth={isActive ? 2.25 : 1.9} aria-hidden="true" />
          <span className="dock-item-label">{label}</span>
        </span>
      </button>
    );
  };

  return (
    <>
      <nav
        className={`dock-wrapper ${multiSelectActive ? 'is-dock-hidden' : ''}`}
        aria-label="Navigasi Bawah"
        aria-hidden={multiSelectActive}
      >
        <div className="floating-dock">
          <div className="dock-wing is-left">{LEFT_TABS.map(renderTab)}</div>
          <div className="dock-center-slot">{centerButton}</div>
          <div className="dock-wing is-right">{RIGHT_TABS.map(renderTab)}</div>
        </div>
      </nav>

      <AnimatePresence>
        {multiSelectActive && (
          <motion.div
            key="contextual-bulk-dock"
            className="contextual-bulk-dock"
            role="region"
            aria-label="Aksi pilihan massal"
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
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
              {canCheckAction && selectedCount > 0 && onBulkCheck && (
                <button type="button" className="bulk-bar-btn primary" onClick={onBulkCheck}>
                  <Check size={14} strokeWidth={2.4} aria-hidden="true" />
                  <span>Sudah dicek</span>
                </button>
              )}
              {canUndoAction && selectedCount > 0 && onBulkUndo && (
                <button type="button" className="bulk-bar-btn" onClick={onBulkUndo}>
                  <span>Urungkan</span>
                </button>
              )}
              {selectedCount > 0 && onBulkDelete && (
                <button type="button" className="bulk-bar-btn danger" onClick={onBulkDelete}>
                  <AnimatedTrash size={14} isOpen />
                  <span>Hapus</span>
                </button>
              )}
              <button
                type="button"
                className="bulk-bar-btn"
                onClick={onCancelMultiSelect}
                aria-label="Selesai mode pilih"
              >
                <span>Selesai</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
