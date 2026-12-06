import type { ReactNode } from 'react';
import { SwipeRow } from './micro/SwipeRow';

export interface SwipeableItemCardProps {
  children: ReactNode;
  onSwipeRight?: () => void;
  rightLabel?: string;
  onQuickEdit?: () => void;
  editLabel?: string;
  onQuickDelete?: () => void;
  deleteLabel?: string;
  /** Optional direct swipe-left action (e.g., instant remove with Undo toast) instead of revealing action tray */
  onDirectSwipeLeft?: () => void;
  leftHintLabel?: string;
  /** Fired on 420ms stationary long-press (e.g., enter multi-select mode) */
  onHold?: () => void;
  disabled?: boolean;
}

/**
 * Mobile touch/pointer swipe & hold wrapper powered by @use-gesture/react (SwipeRow).
 * Preserves full SwipeableItemCardProps API for existing callers.
 */
export function SwipeableItemCard(props: SwipeableItemCardProps) {
  return <SwipeRow {...props} />;
}
