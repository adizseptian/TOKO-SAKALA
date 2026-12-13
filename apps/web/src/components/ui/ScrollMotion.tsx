import type { ReactNode } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import {
  getEnterTransition,
  getStaggerDelay,
  SAKALA_DURATIONS,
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
  /** Prevent Lenis smooth scroll hijacking inside internal scroll containers */
  'data-lenis-prevent'?: boolean;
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
  'data-lenis-prevent': dataLenisPrevent,
}: ScrollRevealProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const lenisAttr = dataLenisPrevent ? true : undefined;
  const delay = getStaggerDelay(staggerIndex, 4);
  const transition = getEnterTransition(prefersReduced, delay);
  const initialState = prefersReduced ? { opacity: 0 } : { opacity: 0, y: yOffset };
  const activeState = prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0 };

  if (immediate) {
    return (
      <motion.div
        className={className}
        data-lenis-prevent={lenisAttr}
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
      data-lenis-prevent={lenisAttr}
      initial={initialState}
      whileInView={activeState}
      viewport={{ once: true, amount: 'some', margin: '0px 0px -8px 0px' }}
      transition={transition}
    >
      {children}
    </motion.div>
  );
}

/**
 * ScrollProgressHairline:
 * Ultra-subtle 2px GPU-composited scroll progress cue pinned cleanly to top of viewport.
 * Fades in only once scrolled beyond 24px so scrollTop === 0 stays 100% minimal.
 */
export function ScrollProgressHairline() {
  const prefersReduced = useReducedMotion();
  const { scrollY, scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 340,
    damping: 36,
    restDelta: 0.001,
  });
  const opacity = useTransform(scrollY, [18, 64], [0, 1]);

  if (prefersReduced) {
    return null;
  }

  return (
    <motion.div
      className="scroll-progress-hairline no-print"
      aria-hidden="true"
      style={{
        scaleX,
        opacity,
        transition: `opacity ${SAKALA_DURATIONS.fade}s ease-out`,
      }}
    />
  );
}

