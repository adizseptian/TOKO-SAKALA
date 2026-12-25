import { SolarDangerTriangleLinear } from '../icons/SolarFocusIcons';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Loader2 } from 'lucide-react';
import { InteractiveSaveIcon } from '@/components/icons/SolarIcons';
import { SAKALA_DURATIONS, SAKALA_EASE_OUT } from '@/utils/motion';

export interface AnimatedSaveButtonProps {
  isInvalid: boolean;
  invalidLabel?: string | null;
  validLabel: string;
  syncingLabel?: string;
  isSyncing: boolean;
  disabled?: boolean;
  type?: 'button' | 'submit';
  className?: string;
  onClick?: () => void;
  ariaLabel?: string;
}

export function AnimatedSaveButton({
  isInvalid,
  invalidLabel,
  validLabel,
  syncingLabel = 'Menyimpan...',
  isSyncing,
  disabled = false,
  type = 'button',
  className = '',
  onClick,
  ariaLabel,
}: AnimatedSaveButtonProps) {
  const prefersReduced = useReducedMotion();
  const [shakeCount, setShakeCount] = useState(0);
  const [justUnlocked, setJustUnlocked] = useState(false);
  const prevInvalidRef = useRef(isInvalid);

  useEffect(() => {
    const wasInvalid = prevInvalidRef.current;
    prevInvalidRef.current = isInvalid;
    if (wasInvalid && !isInvalid && !isSyncing) {
      setJustUnlocked(true);
      const timer = window.setTimeout(() => setJustUnlocked(false), 580);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [isInvalid, isSyncing]);

  const activeInvalidText = invalidLabel || 'Lengkapi isian wajib';
  const activeValidText = isSyncing ? syncingLabel : validLabel;
  const contentKey = isSyncing
    ? 'syncing'
    : isInvalid
      ? `invalid-${activeInvalidText}`
      : `ready-${activeValidText}`;

  const handlePress = () => {
    if (disabled) return;
    if (isInvalid && !isSyncing) {
      setShakeCount((prev) => prev + 1);
    }
    onClick?.();
  };

  return (
    <motion.button
      type={type}
      className={`btn sakala-animated-save-btn ${
        isInvalid
          ? 'btn-danger is-invalid-required is-incomplete'
          : `btn-primary ${justUnlocked ? 'is-just-unlocked' : ''}`
      } ${className}`.trim()}
      aria-busy={isSyncing}
      aria-disabled={disabled || undefined}
      aria-label={ariaLabel}
      data-shake-count={shakeCount}
      data-incomplete={isInvalid && !isSyncing ? 'true' : undefined}
      data-save-state={isSyncing ? 'syncing' : isInvalid ? 'invalid' : 'ready'}
      disabled={disabled}
      onClick={handlePress}
      animate={
        prefersReduced
          ? undefined
          : justUnlocked
            ? { scale: [0.975, 1.022, 1] }
            : { scale: 1 }
      }
      transition={
        prefersReduced
          ? { duration: 0 }
          : { duration: 0.28, ease: SAKALA_EASE_OUT }
      }
      whileHover={!disabled && !prefersReduced ? { scale: 1.008 } : undefined}
      whileTap={!disabled && !prefersReduced ? { scale: 0.97 } : undefined}
    >
      {!prefersReduced && !isInvalid && !isSyncing && (
        <span className="sakala-save-sheen" aria-hidden="true" />
      )}
      <motion.span
        key={shakeCount > 0 && isInvalid ? `shake-${shakeCount}` : 'stable'}
        className="sakala-animated-save-shake-wrap"
        initial={shakeCount > 0 && isInvalid && !prefersReduced ? { x: 0 } : false}
        animate={
          shakeCount > 0 && isInvalid && !prefersReduced
            ? { x: [0, -8, 8, -6, 5, -2, 0] }
            : { x: 0 }
        }
        transition={
          prefersReduced
            ? { duration: 0 }
            : { duration: 0.4, ease: [0.36, 0.07, 0.19, 0.97] }
        }
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={contentKey}
            className="sakala-animated-save-inner"
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 5 }}
            animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -5 }}
            transition={{ duration: prefersReduced ? 0.08 : SAKALA_DURATIONS.fade, ease: SAKALA_EASE_OUT }}
          >
            {isInvalid ? (
              <>
                <motion.span
                  key={`warn-icon-${shakeCount}-${activeInvalidText}`}
                  className="sakala-warning-icon-wrap"
                  aria-hidden="true"
                  initial={false}
                  animate={
                    prefersReduced
                      ? undefined
                      : shakeCount > 0
                        ? { rotate: [0, -12, 12, -8, 6, 0], scale: [1, 1.16, 1] }
                        : { scale: [1, 1.1, 1] }
                  }
                  transition={
                    prefersReduced
                      ? { duration: 0 }
                      : { duration: 0.38, ease: SAKALA_EASE_OUT }
                  }
                >
                  <SolarDangerTriangleLinear size={16} strokeWidth={2.25} />
                </motion.span>
                <span>{activeInvalidText}</span>
              </>
            ) : isSyncing ? (
              <>
                <Loader2 size={17} strokeWidth={2.2} className="sakala-spin-loader" aria-hidden="true" />
                <span>{syncingLabel}</span>
              </>
            ) : (
              <>
                <InteractiveSaveIcon size={17} active={justUnlocked} />
                <span>{validLabel}</span>
              </>
            )}
          </motion.span>
        </AnimatePresence>
      </motion.span>
    </motion.button>
  );
}
