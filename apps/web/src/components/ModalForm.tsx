import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  getEnterTransition,
  getExitTransition,
  SAKALA_EASE_EXIT,
  SAKALA_SPRING,
} from '@/utils/motion';

export interface ModalFormProps {
  isOpen: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
  ariaLabelledBy?: string;
}

/**
 * ModalForm: Komponen dialog/bottom-sheet standar TOKO SAKALA.
 * - Mobile (< 760px): tampil sebagai bottom sheet dengan safe-area padding
 * - Desktop (>= 760px): dialog terpusat
 * - Mendukung spring enter, exit lebih cepat, fade pada prefers-reduced-motion, Escape, scroll lock, dan pemulihan fokus otomatis
 */
export function ModalForm({
  isOpen,
  title,
  onClose,
  children,
  maxWidth = '440px',
  ariaLabelledBy = 'modal-form-title',
}: ModalFormProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const modalRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    const timeoutId = setTimeout(() => {
      if (modalRef.current) {
        const focusable = modalRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length > 0) {
          focusable[0].focus();
        }
      }
    }, 40);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      clearTimeout(timeoutId);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus();
    };
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="modal-form-backdrop"
          className="modal-backdrop"
          data-lenis-prevent
          role="dialog"
          aria-modal="true"
          aria-labelledby={ariaLabelledBy}
          initial={{ opacity: 0 }}
          animate={{
            opacity: 1,
            transition: getEnterTransition(prefersReduced),
          }}
          exit={{
            opacity: 0,
            transition: getExitTransition(prefersReduced),
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              onClose();
            }
          }}
        >
          <motion.div
            ref={modalRef}
            className="form-card modal-sheet-card"
            data-lenis-prevent
            style={{ maxWidth }}
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.985 }}
            animate={
              prefersReduced
                ? { opacity: 1, transition: getEnterTransition(true) }
                : { opacity: 1, y: 0, scale: 1, transition: SAKALA_SPRING.sheet }
            }
            exit={
              prefersReduced
                ? { opacity: 0, transition: getExitTransition(true) }
                : { opacity: 0, y: 10, scale: 0.99, transition: { duration: 0.12, ease: SAKALA_EASE_EXIT } }
            }
          >
            <div className="sheet-handle modal-mobile-handle" aria-hidden="true" />
            <div className="modal-sheet-header">
              <h3 id={ariaLabelledBy} className="form-card-title" style={{ margin: 0 }}>
                {title}
              </h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={onClose}
                aria-label="Tutup dialog"
              >
                ✕
              </button>
            </div>

            <div>{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

