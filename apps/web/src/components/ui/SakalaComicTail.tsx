export type SakalaComicTailDirection = 'down-left' | 'down-right' | 'left' | 'right-down' | 'up-right';

export interface SakalaComicTailProps {
  direction: SakalaComicTailDirection;
  className?: string;
}

/**
 * Sleek curved speech bubble tail for SAKA dialogs:
 * - Compact organic silhouette sweeping toward SAKA's head
 * - Extended paper bridge seals curved 1px border seams (zero gap or double line)
 * - Theme-aware colors driven entirely via CSS custom classes
 */
export function SakalaComicTail({ direction, className = '' }: SakalaComicTailProps) {
  if (direction === 'down-left') {
    return (
      <svg
        className={`sakala-comic-tail is-down-left ${className}`.trim()}
        viewBox="0 0 22 18"
        width="18"
        height="14"
        aria-hidden="true"
      >
        <path
          className="sakala-comic-tail-shadow"
          d="M7 1 C6.6 7.5 4.2 12.6 1.5 15.8 C8.5 14.2 14.2 9.4 16.5 1 Z"
          transform="translate(1, 0.8)"
        />
        <path
          className="sakala-comic-tail-fill"
          d="M6.8 -3 L17.2 -3 L16.8 1.4 C14.5 9.6 8.6 14.2 1.5 15.8 C4.2 12.6 6.6 7.4 6.8 1.4 Z"
        />
        <path
          className="sakala-comic-tail-stroke"
          d="M7 0.5 C6.6 7.4 4.2 12.6 1.5 15.8 C8.6 14.2 14.5 9.6 16.7 0.5"
          fill="none"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (direction === 'down-right') {
    return (
      <svg
        className={`sakala-comic-tail is-down-right ${className}`.trim()}
        viewBox="0 0 24 18"
        width="20"
        height="15"
        aria-hidden="true"
      >
        <path
          className="sakala-comic-tail-shadow"
          d="M5.5 1 C7.8 9.2 13.8 14 21.2 15.8 C18.2 12.4 16 7.4 15.6 1 Z"
          transform="translate(0.9, 0.8)"
        />
        <path
          className="sakala-comic-tail-fill"
          d="M4.2 -5 L16.4 -5 L15.8 1.6 C16.2 7.6 18.4 12.6 21.2 15.8 C13.6 14.1 7.6 9.4 5.2 1.6 Z"
        />
        <path
          className="sakala-comic-tail-stroke"
          d="M5.4 0.8 C7.7 9.1 13.6 14.1 21.2 15.8 C18.2 12.5 16 7.5 15.6 0.8"
          fill="none"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (direction === 'left') {
    return (
      <svg
        className={`sakala-comic-tail is-left ${className}`.trim()}
        viewBox="0 0 14 16"
        width="12"
        height="14"
        aria-hidden="true"
      >
        <path
          className="sakala-comic-tail-shadow"
          d="M12.5 2.4 C8.2 3.2 4.2 5.4 1.4 8.6 C4.8 10.6 8.6 12.1 12.5 12.8 Z"
          transform="translate(0.9, 0.9)"
        />
        <path
          className="sakala-comic-tail-fill"
          d="M15 2.1 C9.6 2.8 4.6 5.2 1.4 8.6 C5.2 10.8 9.8 12.4 15 13 Z"
        />
        <path
          className="sakala-comic-tail-stroke"
          d="M12.6 2.4 C8.2 3.2 4.2 5.4 1.4 8.6 C4.8 10.6 8.6 12.1 12.6 12.8"
          fill="none"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (direction === 'right-down') {
    return (
      <svg
        className={`sakala-comic-tail is-right-down ${className}`.trim()}
        viewBox="0 0 22 18"
        width="18"
        height="15"
        aria-hidden="true"
      >
        <path
          className="sakala-comic-tail-shadow"
          d="M6.5 2.4 C11.8 3.2 16.5 5.6 19.8 9.8 C15.2 12.2 10.6 13.4 6.5 13.8 Z"
          transform="translate(0.9, 0.8)"
        />
        <path
          className="sakala-comic-tail-fill"
          d="M-3 1.4 L6.5 2 C11.8 3 16.5 5.5 19.8 9.8 C15.1 12.3 10.4 13.4 6.2 13.8 L-3 14.4 Z"
        />
        <path
          className="sakala-comic-tail-stroke"
          d="M6.2 2.1 C11.7 3.1 16.5 5.5 19.8 9.8 C15.2 12.3 10.4 13.4 6.0 13.8"
          fill="none"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // 'up-right' (for Topbar SAKA popover pointing up to the topbar SAKA icon)
  return (
    <svg
      className={`sakala-comic-tail is-up-right ${className}`.trim()}
      viewBox="0 0 20 16"
      width="18"
      height="14"
      aria-hidden="true"
    >
      <path
        className="sakala-comic-tail-shadow"
        d="M3.5 14.5 C6 8.4 11 3.8 17.5 1.8 C14.5 6.8 13.5 10.8 13.5 14.5 Z"
        transform="translate(1, 0.8)"
      />
      <path
        className="sakala-comic-tail-fill"
        d="M2.8 17.5 C5.4 8.8 10.8 3.8 17.5 1.8 C14.4 6.9 13.6 11.4 13.6 17.5 Z"
      />
      <path
        className="sakala-comic-tail-stroke"
        d="M3.5 14.5 C6 8.4 11 3.8 17.5 1.8 C14.4 6.9 13.5 10.8 13.5 14.5"
        fill="none"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
