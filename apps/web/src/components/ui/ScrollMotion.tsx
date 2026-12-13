import type { ReactNode } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';

const SCROLL_REVEAL_EASE = [0.22, 1, 0.36, 1] as const;

export interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  /** Slight vertical entrance distance in px (default 12px) */
  yOffset?: number;
  /** Optional stagger slot (capped cleanly to prevent lag) */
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
 * - Viewport amount 'some' prevents tall slabs from ever remaining hidden on 320px/390px viewports
 * - Respects prefers-reduced-motion automatically
 */
export function ScrollReveal({
  children,
  className,
  yOffset = 6,
  staggerIndex = 0,
  immediate = false,
  'data-lenis-prevent': dataLenisPrevent,
}: ScrollRevealProps) {
  const prefersReduced = useReducedMotion();
  const lenisAttr = dataLenisPrevent ? true : undefined;

  if (prefersReduced) {
    return (
      <div className={className} data-lenis-prevent={lenisAttr}>
        {children}
      </div>
    );
  }

  const delay = Math.min(Math.max(0, staggerIndex), 3) * 0.02;

  if (immediate) {
    return (
      <motion.div
        className={className}
        data-lenis-prevent={lenisAttr}
        initial={{ opacity: 0, y: yOffset }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.15, delay, ease: SCROLL_REVEAL_EASE }}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      className={className}
      data-lenis-prevent={lenisAttr}
      initial={{ opacity: 0, y: yOffset }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some', margin: '0px 0px -8px 0px' }}
      transition={{ duration: 0.16, delay, ease: SCROLL_REVEAL_EASE }}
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
      }}
    />
  );
}
