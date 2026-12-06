import { useRef, type ReactNode } from 'react';
import { useWindowVirtualizer } from '@tanstack/react-virtual';

export interface VirtualizedCardStackProps<T> {
  items: T[];
  getKey: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  estimateSize?: number;
  overscan?: number;
  gap?: number;
  className?: string;
}

/**
 * VirtualizedCardStack: Powered by @tanstack/react-virtual useWindowVirtualizer.
 * Renders long product/stock lists (>24 items) smoothly at 60FPS while keeping
 * natural document scrolling and zero horizontal overflow.
 */
export function VirtualizedCardStack<T>({
  items,
  getKey,
  renderItem,
  estimateSize = 112,
  overscan = 6,
  gap = 10,
  className = '',
}: VirtualizedCardStackProps<T>) {
  const listRef = useRef<HTMLDivElement | null>(null);

  const virtualizer = useWindowVirtualizer({
    count: items.length,
    estimateSize: () => estimateSize + gap,
    overscan,
    scrollMargin: listRef.current?.offsetTop ?? 0,
  });

  const virtualRows = virtualizer.getVirtualItems();

  return (
    <div ref={listRef} className={className}>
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
