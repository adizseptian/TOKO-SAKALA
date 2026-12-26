import { type CSSProperties, type FocusEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { Drawer } from 'vaul';
import { X } from 'lucide-react';
import { prefersReducedMotion } from '@/utils/motion';

export interface ResponsiveSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** Optional snap detents; ignored unless `multiSnap` is explicitly true so sheets dismiss in 1 swipe down. */
  snapPoints?: Array<number | string>;
  /** Opt-in for multi-stop sheets; defaults to false so standard modal sheets close with a single downward swipe. */
  multiSnap?: boolean;
  /** Width tier on tablet/desktop: default (520px), compact (460px), or workspace (820px for complex multi-item flows). */
  size?: 'compact' | 'default' | 'workspace';
  zIndex?: number;
  disableAnimation?: boolean;
  headerActions?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}

interface KeyboardViewportMetrics {
  maxHeightPx: number;
  bottomOffsetPx: number;
  isCompactViewport: boolean;
  isKeyboardOpen: boolean;
}

/**
 * Rim-lit Bento bottom sheet powered by Vaul with solid scrim (no backdrop blur).
 * Uses natural single-detent drawer dismissal (1 swipe down from handle, header,
 * or top-of-scroll body) with iOS spring deceleration and velocity dismiss.
 * Keeps header, focused inputs, and sticky footer visible even when mobile software keyboard opens.
 */
export function ResponsiveSheetImpl({
  open,
  onOpenChange,
  title,
  description,
  snapPoints,
  multiSnap = false,
  size = 'default',
  zIndex,
  disableAnimation = false,
  headerActions,
  children,
  footer,
}: ResponsiveSheetProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const focusTimerRef = useRef<number | null>(null);
  const [kbMetrics, setKbMetrics] = useState<KeyboardViewportMetrics | null>(null);
  const [hasActiveInputFocus, setHasActiveInputFocus] = useState(false);

  useEffect(() => {
    if (!open || typeof window === 'undefined') {
      setKbMetrics(null);
      setHasActiveInputFocus(false);
      return;
    }

    let baselineHeight = window.innerHeight || document.documentElement.clientHeight || 0;
    let lastOrientation = window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';

    const updateMetrics = () => {
      const vv = window.visualViewport;
      const layoutHeight = window.innerHeight || document.documentElement.clientHeight || vv?.height || 0;
      const orientation = window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';
      if (orientation !== lastOrientation) {
        lastOrientation = orientation;
        baselineHeight = layoutHeight;
      } else if (layoutHeight > baselineHeight) {
        baselineHeight = layoutHeight;
      }

      const vvHeight = vv ? vv.height : layoutHeight;
      const vvOffsetTop = vv ? vv.offsetTop : 0;
      const overlayKeyboardHeight = Math.max(0, Math.round(layoutHeight - (vvHeight + vvOffsetTop)));
      const shrinkFromBaseline = Math.max(0, Math.round(baselineHeight - vvHeight));
      const rootKeyboardFlag = document.documentElement.getAttribute('data-keyboard-open') === 'true';
      const isKeyboardLikelyOpen =
        overlayKeyboardHeight > 90 || shrinkFromBaseline > 105 || rootKeyboardFlag;
      const isShortScreen = vvHeight < 640;

      if (!isKeyboardLikelyOpen && !isShortScreen) {
        setKbMetrics(null);
        return;
      }

      setKbMetrics({
        maxHeightPx: Math.max(240, Math.round(vvHeight - (isKeyboardLikelyOpen ? 6 : 20))),
        bottomOffsetPx: overlayKeyboardHeight > 90 ? overlayKeyboardHeight : 0,
        isCompactViewport: isKeyboardLikelyOpen || isShortScreen,
        isKeyboardOpen: isKeyboardLikelyOpen,
      });
    };

    updateMetrics();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', updateMetrics);
    vv?.addEventListener('scroll', updateMetrics);
    window.addEventListener('resize', updateMetrics);
    document.addEventListener('focusin', updateMetrics);
    document.addEventListener('focusout', updateMetrics);

    return () => {
      vv?.removeEventListener('resize', updateMetrics);
      vv?.removeEventListener('scroll', updateMetrics);
      window.removeEventListener('resize', updateMetrics);
      document.removeEventListener('focusin', updateMetrics);
      document.removeEventListener('focusout', updateMetrics);
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
        focusTimerRef.current = null;
      }
    };
  }, [open]);

  const handleDismissKeyboard = () => {
    const active = document.activeElement as HTMLElement | null;
    active?.blur?.();
    setHasActiveInputFocus(false);
  };

  const handleBodyFocusCapture = (event: FocusEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    if (!target || !target.matches('input, textarea, select')) return;
    setHasActiveInputFocus(true);

    const scrollTarget =
      target.closest<HTMLElement>('.catat-nominal-card, .catat-text-field-card, .catat-meta-field, .field-group') ??
      target;

    if (focusTimerRef.current !== null) {
      window.clearTimeout(focusTimerRef.current);
    }

    const scrollFocusedIntoView = () => {
      const container = bodyRef.current;
      if (!container || !document.contains(scrollTarget)) return;
      scrollTarget.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'center',
        inline: 'nearest',
      });
    };

    window.requestAnimationFrame(scrollFocusedIntoView);
    focusTimerRef.current = window.setTimeout(scrollFocusedIntoView, 200);
  };

  const handleBodyBlurCapture = () => {
    window.requestAnimationFrame(() => {
      const container = bodyRef.current;
      const active = document.activeElement as HTMLElement | null;
      const stillInInput = Boolean(
        container &&
          active &&
          container.contains(active) &&
          active.matches('input, textarea, select')
      );
      setHasActiveInputFocus(stillInInput);
    });
  };

  const isKeyboardMode = Boolean(kbMetrics?.isKeyboardOpen || (hasActiveInputFocus && kbMetrics?.isCompactViewport));
  const overlayStyle = zIndex ? { zIndex } : undefined;
  const contentStyle: CSSProperties | undefined = (() => {
    const next: CSSProperties = {};
    if (zIndex) next.zIndex = zIndex + 1;
    if (kbMetrics) {
      next.maxHeight = `${kbMetrics.maxHeightPx}px`;
      if (kbMetrics.bottomOffsetPx > 0) {
        next.bottom = `${kbMetrics.bottomOffsetPx}px`;
      }
    }
    return Object.keys(next).length > 0 ? next : undefined;
  })();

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
        <Drawer.Overlay
          className="vaul-sheet-overlay"
          style={overlayStyle}
          data-no-animation={disableAnimation ? 'true' : undefined}
        />
        <Drawer.Content
          className="vaul-sheet-content"
          style={contentStyle}
          data-sheet-size={size !== 'default' ? size : undefined}
          data-compact-viewport={kbMetrics?.isCompactViewport ? 'true' : undefined}
          data-keyboard-open={isKeyboardMode ? 'true' : undefined}
          data-no-animation={disableAnimation ? 'true' : undefined}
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
            <div className="vaul-sheet-header-copy">
              <Drawer.Title className="vaul-sheet-title">{title}</Drawer.Title>
              {description ? (
                <Drawer.Description className="vaul-sheet-desc">
                  {description}
                </Drawer.Description>
              ) : (
                <Drawer.Description className="sr-only">{title}</Drawer.Description>
              )}
            </div>
            <div className="vaul-sheet-header-actions">
              {isKeyboardMode && hasActiveInputFocus && (
                <button
                  type="button"
                  className="vaul-sheet-kb-done-btn"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleDismissKeyboard}
                  aria-label="Selesai mengetik dan tutup keyboard"
                >
                  Selesai
                </button>
              )}
              {headerActions}
              <button
                type="button"
                className="vaul-sheet-close"
                onClick={() => onOpenChange(false)}
                aria-label={`Tutup ${title}`}
              >
                <X size={18} strokeWidth={2.5} />
              </button>
            </div>
          </div>

          <div
            ref={bodyRef}
            className="vaul-sheet-body"
            data-vaul-no-drag={hasActiveInputFocus ? 'true' : undefined}
            onFocusCapture={handleBodyFocusCapture}
            onBlurCapture={handleBodyBlurCapture}
          >
            {children}
          </div>

          {footer && <div className="vaul-sheet-footer">{footer}</div>}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
