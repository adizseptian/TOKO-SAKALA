export type SakalaComicTailDirection = 'down-left' | 'left' | 'right-down' | 'up-right';

export interface SakalaComicTailProps {
  direction: SakalaComicTailDirection;
  className?: string;
}

/**
 * Hand-drawn curved comic speech tail modeled after the user's reference bubble:
 * - Sweeping horn silhouette with hard offset comic shadow
 * - Paper bridge seamlessly erases the parent bubble's border seam (no inner horns/gaps)
 * - Theme-aware colors driven entirely via CSS custom classes
 */
export function SakalaComicTail({ direction, className = '' }: SakalaComicTailProps) {
  if (direction === 'down-left') {
    return (
      <svg
        className={`sakala-comic-tail is-down-left ${className}`.trim()}
        viewBox="0 0 38 30"
        width="34"
        height="26"
        aria-hidden="true"
      >
        {/* Hard offset comic shadow behind tail */}
        <path
          className="sakala-comic-tail-shadow"
          d="M15.2 2 L15.2 5.2 C14.6 14.8 10 23.2 3.2 27.6 C15.2 26 25.8 18 28.8 5.2 L28.8 2 Z"
          transform="translate(2, 1.3)"
        />
        {/* Seamless paper bridge covering bubble bottom border */}
        <path
          className="sakala-comic-tail-fill"
          d="M15.2 -2.5 L28.2 -2.5 L28.2 4.8 C25.2 18 14.5 26 2.5 27.5 C9.5 23 14 14.4 14.5 4.8 L14.5 -2.5 Z"
        />
        {/* Bold tapered ink outline starting right at the outer border edge */}
        <path
          className="sakala-comic-tail-stroke"
          d="M14.6 3.2 C14 14 9.5 23 2.5 27.5 C14.8 26 25.5 18 28.3 3.2"
          fill="none"
          strokeWidth="2.8"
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
        viewBox="0 0 24 22"
        width="20"
        height="18"
        aria-hidden="true"
      >
        <path
          className="sakala-comic-tail-shadow"
          d="M21 4 C13 4.5 6 9 2.2 18.2 C9 15 15.5 13.8 21 13.8 Z"
          transform="translate(1.3, 1.4)"
        />
        <path
          className="sakala-comic-tail-fill"
          d="M26 3.9 C15.5 4.1 6.2 8.8 2.2 18.2 C9.5 14.8 16.5 13.8 26 13.8 Z"
        />
        <path
          className="sakala-comic-tail-stroke"
          d="M19.8 4 C13 4.5 6 9 2.2 18.2 C9.2 14.9 14.8 13.9 19.8 13.9"
          fill="none"
          strokeWidth="2.3"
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
        viewBox="0 0 24 22"
        width="18"
        height="16"
        aria-hidden="true"
      >
        <path
          className="sakala-comic-tail-shadow"
          d="M3 4 C11 4.5 18 9 21.8 18.2 C15 15 8.5 13.8 3 13.8 Z"
          transform="translate(1.2, 1.3)"
        />
        <path
          className="sakala-comic-tail-fill"
          d="M-2 3.9 C8.5 4.1 17.8 8.8 21.8 18.2 C14.5 14.8 7.5 13.8 -2 13.8 Z"
        />
        <path
          className="sakala-comic-tail-stroke"
          d="M4.2 4 C11 4.5 18 9 21.8 18.2 C14.8 14.9 9.2 13.9 4.2 13.9"
          fill="none"
          strokeWidth="2.2"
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
      viewBox="0 0 30 22"
      width="26"
      height="19"
      aria-hidden="true"
    >
      <path
        className="sakala-comic-tail-shadow"
        d="M5.5 19 C8.5 11.5 16 5 25.8 2.2 C21 8.5 19.2 13.8 19.2 19 Z"
        transform="translate(1.6, 1.1)"
      />
      <path
        className="sakala-comic-tail-fill"
        d="M4.8 25 C7.8 12.5 15.8 5 25.8 2.2 C20.8 8.8 19.4 15.5 19.4 25 Z"
      />
      <path
        className="sakala-comic-tail-stroke"
        d="M5.5 19 C8.5 11.5 16 5 25.8 2.2 C20.8 8.8 19.4 14 19.4 19"
        fill="none"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
