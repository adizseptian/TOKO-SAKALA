import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Drawer } from 'vaul';
import { X } from 'lucide-react';

export interface ResponsiveSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  snapPoints?: Array<number | string>;
  zIndex?: number;
  children: ReactNode;
  footer?: ReactNode;
}

function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
    return window.matchMedia('(max-width: 767px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  return isMobile;
}

/**
 * Rim-lit Bento bottom sheet powered by Vaul with solid scrim (no backdrop blur).
 * Mobile (<768px) uses interactive snap points and spring physics;
 * desktop (>=768px) renders cleanly centered without snap-point drag lock.
 */
export function ResponsiveSheetImpl({
  open,
  onOpenChange,
  title,
  description,
  snapPoints,
  zIndex,
  children,
  footer,
}: ResponsiveSheetProps) {
  const isMobile = useIsMobileViewport();
  const effectiveSnapPoints = useMemo(() => {
    if (!isMobile) return undefined;
    const raw = snapPoints && snapPoints.length > 0 ? snapPoints : [0.68, 1];
    const hasFullSnap = raw.some((point) => point === 1 || point === '100%');
    if (hasFullSnap) return raw;
    if (raw.length >= 2 && typeof raw[raw.length - 1] === 'number') {
      return [...raw.slice(0, -1), 1];
    }
    return [...raw, 1];
  }, [isMobile, snapPoints]);
  const defaultSnap = effectiveSnapPoints
    ? effectiveSnapPoints[effectiveSnapPoints.length - 1]
    : null;
  const [activeSnapPoint, setActiveSnapPoint] = useState<number | string | null>(defaultSnap);

  useEffect(() => {
    if (open) {
      setActiveSnapPoint(defaultSnap);
    }
  }, [open, defaultSnap]);

  const overlayStyle = zIndex ? { zIndex } : undefined;
  const contentStyle = zIndex ? { zIndex: zIndex + 1 } : undefined;

  const snapProps = effectiveSnapPoints
    ? {
        snapPoints: effectiveSnapPoints,
        activeSnapPoint,
        setActiveSnapPoint,
        fadeFromIndex: 0 as const,
      }
    : {};

  return (
    <Drawer.Root
      open={open}
      onOpenChange={onOpenChange}
      shouldScaleBackground={false}
      {...snapProps}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="vaul-sheet-overlay" style={overlayStyle} />
        <Drawer.Content className="vaul-sheet-content" style={contentStyle}>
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
