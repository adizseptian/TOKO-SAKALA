import { type ReactNode } from 'react';
import { Drawer } from 'vaul';
import { X } from 'lucide-react';

export interface ResponsiveSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** Optional snap detents; ignored unless `multiSnap` is explicitly true so sheets dismiss in 1 swipe down. */
  snapPoints?: Array<number | string>;
  /** Opt-in for multi-stop sheets; defaults to false so standard modal sheets close with a single downward swipe. */
  multiSnap?: boolean;
  zIndex?: number;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Rim-lit Bento bottom sheet powered by Vaul with solid scrim (no backdrop blur).
 * Uses natural single-detent drawer dismissal (1 swipe down from handle, header,
 * or top-of-scroll body) with iOS spring deceleration and velocity dismiss.
 */
export function ResponsiveSheetImpl({
  open,
  onOpenChange,
  title,
  description,
  snapPoints,
  multiSnap = false,
  zIndex,
  children,
  footer,
}: ResponsiveSheetProps) {
  const overlayStyle = zIndex ? { zIndex } : undefined;
  const contentStyle = zIndex ? { zIndex: zIndex + 1 } : undefined;

  const snapProps =
    multiSnap && snapPoints && snapPoints.length > 1
      ? {
          snapPoints,
          fadeFromIndex: 0 as const,
        }
      : {};

  return (
    <Drawer.Root
      open={open}
      onOpenChange={onOpenChange}
      shouldScaleBackground={false}
      closeThreshold={0.22}
      scrollLockTimeout={140}
      {...snapProps}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="vaul-sheet-overlay" style={overlayStyle} />
        <Drawer.Content
          className="vaul-sheet-content"
          style={contentStyle}
          data-lenis-prevent
          onPointerDownOutside={(event) => {
            const target = event.target as HTMLElement | null;
            if (target?.closest('[data-sonner-toaster], [data-sonner-toast]')) {
              event.preventDefault();
            }
          }}
          onInteractOutside={(event) => {
            const target = event.target as HTMLElement | null;
            if (target?.closest('[data-sonner-toaster], [data-sonner-toast]')) {
              event.preventDefault();
            }
          }}
        >
          <div className="vaul-sheet-handle-hitbox" aria-hidden="true">
            <div className="vaul-sheet-handle" />
          </div>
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

          <div className="vaul-sheet-body" data-lenis-prevent>{children}</div>

          {footer && <div className="vaul-sheet-footer">{footer}</div>}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
