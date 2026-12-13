import React, { useEffect, useRef } from 'react';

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
 * - Mendukung Escape untuk menutup, scroll lock, dan pemulihan fokus otomatis
 */
export function ModalForm({
  isOpen,
  title,
  onClose,
  children,
  maxWidth = '440px',
  ariaLabelledBy = 'modal-form-title',
}: ModalFormProps) {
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

  if (!isOpen) return null;

  return (
    <div
      className="modal-backdrop"
      data-lenis-prevent
      role="dialog"
      aria-modal="true"
      aria-labelledby={ariaLabelledBy}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={modalRef}
        className="form-card modal-sheet-card"
        data-lenis-prevent
        style={{ maxWidth }}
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
      </div>
    </div>
  );
}
