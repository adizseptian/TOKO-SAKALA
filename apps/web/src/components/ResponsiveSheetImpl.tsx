import { type CSSProperties, type FocusEvent, type ReactNode, useEffect, useRef, useState } from 'react';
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
  const bodyRef = useRef<HTMLDivElement>(null);
  const focusTimerRef = useRef<number | null>(null);
  const [viewportMetrics, setViewportMetrics] = useState<{
    height: number | null;
    bottomOffset: number;
    keyboardOpen: boolean;
  }>({ height: null, bottomOffset: 0, keyboardOpen: false });

  useEffect(() => {
    if (!open || typeof window === 'undefined') {
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
        focusTimerRef.current = null;
      }
      setViewportMetrics({ height: null, bottomOffset: 0, keyboardOpen: false });
      return;
    }

    const vv = window.visualViewport;
    if (!vv) return;

    const update = () => {
      const innerH = window.innerHeight;
      const vvH = Math.round(vv.height);
      const vvBottomGap = Math.max(0, Math.round(innerH - (vv.height + vv.offsetTop)));
      const keyboardOpen = innerH - vv.height > 110;
      setViewportMetrics({
        height: vvH > 0 ? vvH : null,
        bottomOffset: keyboardOpen ? vvBottomGap : 0,
        keyboardOpen,
      });
    };

    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, [open]);

  const scrollFocusedFieldIntoSheet = (target: EventTarget | null) => {
    const bodyEl = bodyRef.current;
    if (!bodyEl || !(target instanceof HTMLElement)) return;
    if (!target.matches('input, textarea, select')) return;

    const focusTarget =
      target.closest<HTMLElement>(
        '.catat-nominal-card, .catat-text-field-card, .catat-meta-field, .field-group'
      ) ?? target;

    const align = (smooth: boolean) => {
      const bodyRect = bodyEl.getBoundingClientRect();
      const targetRect = focusTarget.getBoundingClientRect();
      const margin = 14;
      const above = targetRect.top < bodyRect.top + margin;
      const below = targetRect.bottom > bodyRect.bottom - margin;
      if (!above && !below) return;

      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const targetCenterOffset =
        targetRect.top - bodyRect.top - (bodyRect.height - targetRect.height) / 2;
      bodyEl.scrollTo({
        top: Math.max(0, bodyEl.scrollTop + targetCenterOffset),
        behavior: smooth && !reduced ? 'smooth' : 'auto',
      });
    };

    if (focusTimerRef.current !== null) {
      window.clearTimeout(focusTimerRef.current);
    }
    requestAnimationFrame(() => align(true));
    focusTimerRef.current = window.setTimeout(() => {
      focusTimerRef.current = null;
      align(false);
    }, 220);
  };

  const handleBodyFocusCapture = (event: FocusEvent<HTMLDivElement>) => {
    scrollFocusedFieldIntoSheet(event.target);
  };

  const overlayStyle = zIndex ? { zIndex } : undefined;
  const contentStyle: CSSProperties & { '--vaul-vvh'?: string } = {
    ...(zIndex ? { zIndex: zIndex + 1 } : {}),
    ...(viewportMetrics.height ? { '--vaul-vvh': `${viewportMetrics.height}px` } : {}),
    ...(viewportMetrics.keyboardOpen && viewportMetrics.bottomOffset > 0
      ? { bottom: `${viewportMetrics.bottomOffset}px` }
      : {}),
  };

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
      repositionInputs={false}
      closeThreshold={0.22}
      scrollLockTimeout={140}
      {...snapProps}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="vaul-sheet-overlay" style={overlayStyle} />
        <Drawer.Content
          className="vaul-sheet-content"
          data-keyboard-open={viewportMetrics.keyboardOpen ? 'true' : 'false'}
          style={Object.keys(contentStyle).length > 0 ? contentStyle : undefined}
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

          <div
            ref={bodyRef}
            className="vaul-sheet-body"
            onFocusCapture={handleBodyFocusCapture}
          >
            {children}
          </div>

          {footer && <div className="vaul-sheet-footer">{footer}</div>}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
