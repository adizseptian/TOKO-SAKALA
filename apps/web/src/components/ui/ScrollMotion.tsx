import type { ReactNode } from 'react';
import {
  motion,
  useReducedMotion,
} from 'motion/react';
import {
  getEnterTransition,
  getStaggerDelay,
} from '@/utils/motion';

export interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  /** Slight vertical entrance distance in px (default 6px) */
  yOffset?: number;
  /** Optional stagger slot (35ms per slot, capped cleanly to prevent lag) */
  staggerIndex?: number;
  /** Force immediate reveal without waiting on intersection (for above-the-fold blocks) */
  immediate?: boolean;
}

/**
 * ScrollReveal:
 * - Zero scrollY polling — uses IntersectionObserver via Motion's whileInView
 * - Strictly compositor-only properties (opacity + transform translate3d)
 * - 35ms stagger cadence (capped at 4 slots) with ease-out entrance
 * - Reduced motion falls back to a clean 130ms opacity fade with zero spatial shift
 */
export function ScrollReveal({
  children,
  className,
  yOffset = 6,
  staggerIndex = 0,
  immediate = false,
}: ScrollRevealProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const delay = getStaggerDelay(staggerIndex, 4);
  const transition = getEnterTransition(prefersReduced, delay);
  const initialState = prefersReduced ? { opacity: 0 } : { opacity: 0, y: yOffset };
  const activeState = prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0 };

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  if (immediate) {
    return (
      <motion.div
        className={className}
        initial={initialState}
        animate={activeState}
        transition={transition}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      className={className}
      initial={initialState}
      whileInView={activeState}
      viewport={{ once: true, amount: 'some', margin: '0px 0px -8px 0px' }}
      transition={transition}
    >
      {children}
    </motion.div>
  );
}
