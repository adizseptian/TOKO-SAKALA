import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useWindowVirtualizer } from '@tanstack/react-virtual';

export interface VirtualizedCardStackProps<T> {
  items: T[];
  getKey: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  estimateSize?: number;
  overscan?: number;
  gap?: number;
  className?: string;
  'data-lenis-prevent'?: boolean;
}

/**
 * VirtualizedCardStack: Powered by @tanstack/react-virtual useWindowVirtualizer.
 * Tracks live container offsetTop via ResizeObserver so dynamic toolbars/headers
 * above the list never cause scroll drift.
 */
export function VirtualizedCardStack<T>({
  items,
  getKey,
  renderItem,
  estimateSize = 112,
  overscan = 8,
  gap = 10,
  className = '',
  'data-lenis-prevent': dataLenisPrevent,
}: VirtualizedCardStackProps<T>) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const [scrollMargin, setScrollMargin] = useState(0);

  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;

    const measureMargin = () => {
      const nextMargin = el.getBoundingClientRect().top + window.scrollY;
      setScrollMargin((prev) => (Math.abs(prev - nextMargin) > 1 ? nextMargin : prev));
    };

    measureMargin();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measureMargin);
    observer.observe(el);
    return () => observer.disconnect();
  }, [items.length]);

  const virtualizer = useWindowVirtualizer({
    count: items.length,
    estimateSize: () => estimateSize + gap,
    overscan,
    scrollMargin,
  });

  const virtualRows = virtualizer.getVirtualItems();

  return (
    <div ref={listRef} className={className} data-lenis-prevent={dataLenisPrevent ? true : undefined}>
      <div
        style={{
          height: `${virtualizer.getTotalSize()}px`,
          width: '100%',
          position: 'relative',
        }}
      >
        {virtualRows.map((virtualRow) => {
          const item = items[virtualRow.index];
          if (!item) return null;
          return (
            <div
              key={getKey(item)}
              data-index={virtualRow.index}
              ref={virtualizer.measureElement}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                transform: `translateY(${virtualRow.start - virtualizer.options.scrollMargin}px)`,
                paddingBottom: `${gap}px`,
              }}
            >
              {renderItem(item)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
