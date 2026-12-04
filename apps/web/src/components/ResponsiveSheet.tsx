import type { ReactNode } from 'react';
import { Drawer } from 'vaul';
import { X } from 'lucide-react';

export interface ResponsiveSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  snapPoints?: Array<number | string>;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Figma-grade native gesture bottom sheet using Vaul.
 * Supports natural spring physics, drag-to-dismiss, and accessible Drawer primitives.
 */
export function ResponsiveSheet({
  open,
  onOpenChange,
  title,
  description,
  snapPoints,
  children,
  footer,
}: ResponsiveSheetProps) {
  return (
    <Drawer.Root
      open={open}
      onOpenChange={onOpenChange}
      snapPoints={snapPoints}
      shouldScaleBackground={false}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="vaul-sheet-overlay" />
        <Drawer.Content className="vaul-sheet-content">
          <div className="vaul-sheet-handle" aria-hidden="true" />
          <div className="vaul-sheet-header">
            <div style={{ minWidth: 0, flex: 1 }}>
              <Drawer.Title className="vaul-sheet-title">{title}</Drawer.Title>
              {description ? (
                <Drawer.Description className="vaul-sheet-desc">
                  {description}
                </Drawer.Description>
              ) : (
                <Drawer.Description className="sr-only">{title}</Drawer.Description>
              )}
            </div>
            <button
              type="button"
              className="vaul-sheet-close"
              onClick={() => onOpenChange(false)}
              aria-label={`Tutup ${title}`}
            >
              <X size={18} strokeWidth={2.5} />
            </button>
          </div>

          <div className="vaul-sheet-body">{children}</div>

          {footer && <div className="vaul-sheet-footer">{footer}</div>}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
