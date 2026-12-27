import { useEffect, useId, useRef, useState } from 'react';
import {
  animate,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  type MotionValue,
} from 'motion/react';
import {
  BLINK_GAP_SEQUENCE_MS,
  FACE_SCREEN_PATH_FULL,
  FACE_SCREEN_PATH_MINI,
  SAKALA_BODY_PATH,
  getBaseLidRotate,
  getBaseLidY,
  getBaseLowerLidLift,
  getBeatsForMood,
  getBrowPose,
  getDefaultEmoteForMood,
  subscribeGlobalPointer,
  type SakalaLookTarget,
  type SakalaMascotEmote,
  type SakalaMascotMood,
  type SakalaPenguinAction,
} from './sakalaMascotEngine';

export type { SakalaLookTarget, SakalaMascotEmote, SakalaMascotMood };

export interface SakalaClayMascotProps {
  className?: string;
  size?: number;
  paused?: boolean;
  reducedMotion?: boolean;
  mood?: SakalaMascotMood;
  /** Optional explicit floating emote icon above SAKA's crown ('auto' derives from mood) */
  emote?: SakalaMascotEmote;
  ariaLabel?: string;
  /** Pointer/touch horizontal look offset (-10..10) */
  gazeX?: MotionValue<number>;
  /** Pointer/touch vertical look offset (-7..7) */
  gazeY?: MotionValue<number>;
  /** Optional explicit directional look cue */
  lookTarget?: SakalaLookTarget | null;
  /** Built-in throttled shared cursor & touch eye tracking relative to SAKA (default true) */
  trackPointer?: boolean;
  /** Triggered whenever the speech bubble text changes so SAKA glances toward it */
  bubbleKey?: string | number;
  tapKey?: number;
  onTap?: () => void;
}

/**
 * Official TOKO SAKALA 3D Soft-Touch Clay Baby Penguin Mascot ("SAKA")
 * - Matte charcoal-black baby penguin wearing a soft lime-olive hoodie with swaying drawstrings
 * - Big expressive emerald-green eyes with curved eyebrows, dual-lid blinking, wink & happy giggle arcs
 * - Plump 3D amber-golden beak with joyful open laugh mouth + coral tongue
 * - Motion choreography inspired by uploaded reference videos:
 *   - Gentle waddle sway + alternating 3-toed webbed foot steps
 *   - Curious lean-in peek with flipper reach
 *   - Joyful airborne hop/jump with squash-and-stretch landing & shadow response
 *   - Signature giggle wave (closed ^ ^ eyes, head tilt, raised waving right flipper)
 *   - Playful dance flap (flippers up beside cheeks, waddling feet, rosy blush)
 *   - Sweet glossy floating pink 3D heart emote on love/tap interaction
 */
export function SakalaClayMascot({
  className = '',
  size = 196,
  paused = false,
  reducedMotion = false,
  mood = 'idle',
  emote = 'auto',
  ariaLabel = 'Sapa SAKA, maskot TOKO SAKALA',
  gazeX,
  gazeY,
  lookTarget = null,
  trackPointer = true,
  bubbleKey,
  tapKey = 0,
  onTap,
}: SakalaClayMascotProps) {
  const uid = useId().replace(/:/g, '');
  const rootRef = useRef<HTMLDivElement | HTMLButtonElement | null>(null);

  const clipBodyId = `${uid}-body-clip`;
  const clipEyeLId = `${uid}-eye-l-clip`;
  const clipEyeRId = `${uid}-eye-r-clip`;

  const bodyGradId = `${uid}-body`;
  const bodyHighlightId = `${uid}-body-hl`;
  const faceGradId = `${uid}-face`;
  const bellyGradId = `${uid}-belly`;
  const irisGradId = `${uid}-iris`;
  const beakTopGradId = `${uid}-beak-top`;
  const beakBotGradId = `${uid}-beak-bot`;
  const hoodieGradId = `${uid}-hoodie`;
  const hoodieHoodGradId = `${uid}-hood`;
  const hoodieHoodHighlightId = `${uid}-hood-hl`;
  const hoodieCollarAOId = `${uid}-collar-ao`;
  const hoodieHemGradId = `${uid}-hem`;
  const stringGradId = `${uid}-str`;
  const flipperGradId = `${uid}-flipper`;
  const footGradId = `${uid}-foot`;
  const blushGradId = `${uid}-blush`;
  const heartGradId = `${uid}-heart`;

  const widthPx = size;
  const heightPx = size;
  const isCompact = size <= 68;
  const isMiniTopbar = size <= 36;
  const shadowReservePx = isMiniTopbar ? 0 : isCompact ? 6 : 12;
  const faceMaskPath = isMiniTopbar ? FACE_SCREEN_PATH_MINI : FACE_SCREEN_PATH_FULL;

  const [happyEyesActive, setHappyEyesActive] = useState(mood === 'celebrate');
  const [winkSide, setWinkSide] = useState<'left' | 'right' | null>(null);
  const [tapMoodOverride, setTapMoodOverride] = useState<SakalaMascotMood | null>(null);
  const [activeAction, setActiveAction] = useState<SakalaPenguinAction>('idle');
  const [burstHeart, setBurstHeart] = useState(false);

  const effectiveMood: SakalaMascotMood = tapMoodOverride ?? mood;
  const enableSecondaryMotion = !isMiniTopbar && !paused && !reducedMotion;

  const resolvedEmote: Exclude<SakalaMascotEmote, 'auto'> = burstHeart
    ? 'heart'
    : emote === 'auto'
      ? getDefaultEmoteForMood(effectiveMood)
      : emote;

  // Eye gaze tracking & spring smoothing
  const internalGazeX = useMotionValue(0);
  const internalGazeY = useMotionValue(0);
  const smoothInternalX = useSpring(internalGazeX, { stiffness: 195, damping: 24, mass: 0.72 });
  const smoothInternalY = useSpring(internalGazeY, { stiffness: 195, damping: 24, mass: 0.72 });

  const activeGazeX = gazeX ?? smoothInternalX;
  const activeGazeY = gazeY ?? smoothInternalY;

  const pupilOffsetX = useTransform(activeGazeX, [-10, 10], [-4.8, 4.8]);
  const pupilOffsetY = useTransform(activeGazeY, [-7, 7], [-3.4, 3.4]);
  const headShiftX = useTransform(activeGazeX, [-10, 10], [-1.8, 1.8]);
  const headShiftY = useTransform(activeGazeY, [-7, 7], [-1.2, 1.2]);
  const bodyFollowRotate = useTransform(activeGazeX, [-10, 10], [-2.8, 2.8]);

  // Eyelid blinking & wink controls
  const baseLidY = getBaseLidY(effectiveMood);
  const leftLidY = useMotionValue(baseLidY);
  const rightLidY = useMotionValue(baseLidY);
  const leftLidRotate = useMotionValue(getBaseLidRotate(effectiveMood, 'left'));
  const rightLidRotate = useMotionValue(getBaseLidRotate(effectiveMood, 'right'));
  const leftLowerLidY = useMotionValue(getBaseLowerLidLift(effectiveMood, 'left'));
  const rightLowerLidY = useMotionValue(getBaseLowerLidLift(effectiveMood, 'right'));

  // Tap spring physics (squash/stretch, hop-jump, wiggle, flipper wave!)
  const tapScaleX = useMotionValue(1);
  const tapScaleY = useMotionValue(1);
  const tapY = useMotionValue(0);
  const tapRotate = useMotionValue(0);
  const waveLift = useMotionValue(0);
  const stringSway = useMotionValue(0);

  const eyeScale = isMiniTopbar ? 1.15 : isCompact ? 1.05 : 1;
  const isGiggleOpen =
    happyEyesActive || effectiveMood === 'celebrate' || activeAction === 'wave' || activeAction === 'dance';
  const isMouthOpen =
    effectiveMood !== 'calm' && effectiveMood !== 'sad' && effectiveMood !== 'angry';
  const showBlushStrong =
    isGiggleOpen || burstHeart || activeAction === 'heart';

  const leftBrow = getBrowPose(effectiveMood, 'left');
  const rightBrow = getBrowPose(effectiveMood, 'right');

  const isHoveringRef = useRef(false);
  const tapSeqRef = useRef(0);
  const isInitialTapEffect = useRef(true);
  const isInitialBubbleEffect = useRef(true);
  const actionTimeoutRef = useRef<number | null>(null);
  const tapMoodTimeoutRef = useRef<number | null>(null);
  const happyEyesTimeoutRef = useRef<number | null>(null);
  const heartTimeoutRef = useRef<number | null>(null);
  const lastLookAtRef = useRef(0);
  const gazeXRef = useRef(internalGazeX);
  const gazeYRef = useRef(internalGazeY);
  gazeXRef.current = internalGazeX;
  gazeYRef.current = internalGazeY;

  useEffect(() => {
    setHappyEyesActive(mood === 'celebrate');
  }, [mood]);

  // Sync eyelids when mood changes
  useEffect(() => {
    if (reducedMotion || paused) {
      leftLidY.set(getBaseLidY(effectiveMood, 'left'));
      rightLidY.set(getBaseLidY(effectiveMood, 'right'));
      leftLidRotate.set(getBaseLidRotate(effectiveMood, 'left'));
      rightLidRotate.set(getBaseLidRotate(effectiveMood, 'right'));
      leftLowerLidY.set(getBaseLowerLidLift(effectiveMood, 'left'));
      rightLowerLidY.set(getBaseLowerLidLift(effectiveMood, 'right'));
      return;
    }

    const dur = effectiveMood === 'surprised' ? 0.14 : 0.24;
    const ctrls = [
      animate(leftLidY, getBaseLidY(effectiveMood, 'left'), { duration: dur, ease: [0.22, 1, 0.36, 1] }),
      animate(rightLidY, getBaseLidY(effectiveMood, 'right'), { duration: dur, ease: [0.22, 1, 0.36, 1] }),
      animate(leftLidRotate, getBaseLidRotate(effectiveMood, 'left'), { duration: dur, ease: [0.22, 1, 0.36, 1] }),
      animate(rightLidRotate, getBaseLidRotate(effectiveMood, 'right'), { duration: dur, ease: [0.22, 1, 0.36, 1] }),
      animate(leftLowerLidY, getBaseLowerLidLift(effectiveMood, 'left'), { duration: dur, ease: [0.22, 1, 0.36, 1] }),
      animate(rightLowerLidY, getBaseLowerLidLift(effectiveMood, 'right'), { duration: dur, ease: [0.22, 1, 0.36, 1] }),
    ];
    return () => {
      for (const c of ctrls) c.stop();
    };
  }, [
    effectiveMood,
    leftLidRotate,
    leftLidY,
    leftLowerLidY,
    paused,
    reducedMotion,
    rightLidRotate,
    rightLidY,
    rightLowerLidY,
  ]);

  // Ambient penguin motion beat cycle (matches Video 1 wave/jump/peek & Video 2 happy dance!)
  useEffect(() => {
    if (isMiniTopbar || paused || reducedMotion || tapMoodOverride) {
      if (!tapMoodOverride) {
        setActiveAction('idle');
      }
      return;
    }

    const cycleByMood: SakalaPenguinAction[] =
      mood === 'celebrate'
        ? ['dance', 'wave', 'jump', 'heart']
        : mood === 'curious'
          ? ['peek', 'idle', 'peek']
          : mood === 'nudge'
            ? ['wave', 'peek', 'idle']
            : mood === 'idle'
              ? ['idle', 'wave', 'idle', 'peek', 'idle', 'jump']
              : ['idle'];

    if (cycleByMood.length <= 1) {
      setActiveAction(cycleByMood[0] ?? 'idle');
      return;
    }

    let idx = 0;
    let timer = 0;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      const next = cycleByMood[idx % cycleByMood.length] ?? 'idle';
      idx += 1;
      setActiveAction(next);
      const holdMs = next === 'idle' ? 4200 : next === 'jump' ? 1450 : 2400;
      timer = window.setTimeout(tick, holdMs);
    };

    timer = window.setTimeout(tick, mood === 'celebrate' ? 600 : 2800);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isMiniTopbar, mood, paused, reducedMotion, tapMoodOverride]);

  // Natural dual-lid blinking loop
  useEffect(() => {
    if (paused || reducedMotion || happyEyesActive) return;

    let cancelled = false;
    let timer = 0;
    let beat = 0;

    const runBlink = () => {
      if (cancelled) return;
      const closedY = -2;
      const openY = getBaseLidY(effectiveMood);
      const doDouble = beat % 4 === 2;
      beat += 1;

      const closeL = animate(leftLidY, closedY, { duration: 0.085, ease: [0.4, 0, 1, 1] });
      const closeR = animate(rightLidY, closedY, { duration: 0.085, ease: [0.4, 0, 1, 1] });

      Promise.all([closeL, closeR]).then(() => {
        if (cancelled) return;
        const openL = animate(leftLidY, openY, { duration: 0.14, ease: [0.22, 1, 0.36, 1] });
        const openR = animate(rightLidY, openY, { duration: 0.14, ease: [0.22, 1, 0.36, 1] });
        if (doDouble) {
          Promise.all([openL, openR]).then(() => {
            if (cancelled) return;
            timer = window.setTimeout(() => {
              if (cancelled) return;
              const c2L = animate(leftLidY, closedY, { duration: 0.075, ease: [0.4, 0, 1, 1] });
              const c2R = animate(rightLidY, closedY, { duration: 0.075, ease: [0.4, 0, 1, 1] });
              Promise.all([c2L, c2R]).then(() => {
                if (cancelled) return;
                animate(leftLidY, openY, { duration: 0.12, ease: [0.22, 1, 0.36, 1] });
                animate(rightLidY, openY, { duration: 0.12, ease: [0.22, 1, 0.36, 1] });
              });
            }, 95);
          });
        }
      });

      const gap = BLINK_GAP_SEQUENCE_MS[beat % BLINK_GAP_SEQUENCE_MS.length] ?? 3200;
      timer = window.setTimeout(runBlink, gap);
    };

    timer = window.setTimeout(runBlink, 1900);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [effectiveMood, happyEyesActive, leftLidY, paused, reducedMotion, rightLidY]);

  // Ambient gaze beats when pointer isn't steering eyes
  useEffect(() => {
    if (paused || reducedMotion || gazeX || gazeY) return;
    if (lookTarget) {
      gazeXRef.current.set(Math.max(-10, Math.min(10, lookTarget.x)));
      gazeYRef.current.set(Math.max(-7, Math.min(7, lookTarget.y)));
      return;
    }

    const beats = getBeatsForMood(effectiveMood);
    let idx = 0;
    let timer = 0;
    let cancelled = false;

    const run = () => {
      if (cancelled) return;
      const sincePointer = Date.now() - lastLookAtRef.current;
      if (sincePointer > 2200) {
        const beat = beats[idx % beats.length];
        idx += 1;
        if (beat) {
          gazeXRef.current.set(beat.x);
          gazeYRef.current.set(beat.y);
        }
      }
      const nextHold = beats[idx % beats.length]?.holdMs ?? 1500;
      timer = window.setTimeout(run, nextHold);
    };

    timer = window.setTimeout(run, 650);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [effectiveMood, gazeX, gazeY, lookTarget, paused, reducedMotion]);

  // Shared pointer tracking
  useEffect(() => {
    if (!trackPointer || paused || reducedMotion || gazeX || gazeY) return;
    return subscribeGlobalPointer(
      (clientX, clientY) => {
        const node = rootRef.current;
        if (!node) return;
        const rect = node.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = clientX - cx;
        const dy = clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > 520) return;

        lastLookAtRef.current = Date.now();
        const maxX = Math.max(90, rect.width * 1.4);
        const maxY = Math.max(90, rect.height * 1.4);
        gazeXRef.current.set(Math.max(-9.5, Math.min(9.5, (dx / maxX) * 9.5)));
        gazeYRef.current.set(Math.max(-6.5, Math.min(6.5, (dy / maxY) * 6.5)));
      },
      () => {
        isHoveringRef.current = false;
      },
    );
  }, [gazeX, gazeY, paused, reducedMotion, trackPointer]);

  // Glance toward speech bubble text updates
  useEffect(() => {
    if (isInitialBubbleEffect.current) {
      isInitialBubbleEffect.current = false;
      return;
    }
    if (paused || reducedMotion || gazeX || gazeY || bubbleKey === undefined) return;
    lastLookAtRef.current = Date.now();
    gazeXRef.current.set(-2.5);
    gazeYRef.current.set(-4.5);
  }, [bubbleKey, gazeX, gazeY, paused, reducedMotion]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (actionTimeoutRef.current) window.clearTimeout(actionTimeoutRef.current);
      if (tapMoodTimeoutRef.current) window.clearTimeout(tapMoodTimeoutRef.current);
      if (happyEyesTimeoutRef.current) window.clearTimeout(happyEyesTimeoutRef.current);
      if (heartTimeoutRef.current) window.clearTimeout(heartTimeoutRef.current);
    };
  }, []);

  // Signature tap reaction cycling through the uploaded video motions:
  // 0: Joyful hop-jump + squash/stretch landing (Video 1 @ 00:05)
  // 1: Sweet floating pink heart + blush + giggle wave (Video 1 @ 00:07–00:08)
  // 2: Playful happy waddle-dance + wing flap (Video 2 @ 00:00–00:04)
  // 3: Cheeky wink + head tilt!
  useEffect(() => {
    if (isInitialTapEffect.current) {
      isInitialTapEffect.current = false;
      return;
    }
    if (!tapKey || reducedMotion) return;

    const seq = tapSeqRef.current;
    tapSeqRef.current += 1;
    const mode = seq % 4;

    if (actionTimeoutRef.current) window.clearTimeout(actionTimeoutRef.current);
    if (tapMoodTimeoutRef.current) window.clearTimeout(tapMoodTimeoutRef.current);
    if (happyEyesTimeoutRef.current) window.clearTimeout(happyEyesTimeoutRef.current);
    if (heartTimeoutRef.current) window.clearTimeout(heartTimeoutRef.current);

    if (mode === 0) {
      // Hop-jump with squash & stretch landing
      setActiveAction('jump');
      setTapMoodOverride('surprised');
      animate(tapScaleX, [1, 1.14, 0.9, 1.08, 0.97, 1], { duration: 0.72, ease: [0.22, 1, 0.36, 1] });
      animate(tapScaleY, [1, 0.86, 1.14, 0.93, 1.04, 1], { duration: 0.72, ease: [0.22, 1, 0.36, 1] });
      animate(tapY, [0, 5, isMiniTopbar ? -5 : -19, 2, -5, 0], { duration: 0.72, ease: [0.22, 1, 0.36, 1] });
      animate(tapRotate, [0, -2, 4, -3, 1, 0], { duration: 0.72, ease: [0.22, 1, 0.36, 1] });
      animate(stringSway, [0, -9, 11, -7, 4, 0], { duration: 0.85, ease: [0.22, 1, 0.36, 1] });
      tapMoodTimeoutRef.current = window.setTimeout(() => setTapMoodOverride(null), 950);
      actionTimeoutRef.current = window.setTimeout(() => setActiveAction('idle'), 1150);
    } else if (mode === 1) {
      // Signature giggle wave + glossy pink floating heart!
      setActiveAction('wave');
      setHappyEyesActive(true);
      setBurstHeart(true);
      setTapMoodOverride('celebrate');
      animate(tapScaleX, [1, 1.08, 0.96, 1.04, 1], { duration: 0.62, ease: [0.22, 1, 0.36, 1] });
      animate(tapScaleY, [1, 0.93, 1.05, 0.97, 1], { duration: 0.62, ease: [0.22, 1, 0.36, 1] });
      animate(tapRotate, [0, -5, 6, -4, 2, 0], { duration: 0.85, ease: [0.22, 1, 0.36, 1] });
      animate(waveLift, [0, -1, 0], { duration: 0.9, ease: [0.22, 1, 0.36, 1] });
      animate(stringSway, [0, 10, -8, 5, 0], { duration: 0.9, ease: [0.22, 1, 0.36, 1] });
      happyEyesTimeoutRef.current = window.setTimeout(() => setHappyEyesActive(mood === 'celebrate'), 1650);
      heartTimeoutRef.current = window.setTimeout(() => setBurstHeart(false), 1850);
      tapMoodTimeoutRef.current = window.setTimeout(() => setTapMoodOverride(null), 1650);
      actionTimeoutRef.current = window.setTimeout(() => setActiveAction('idle'), 1950);
    } else if (mode === 2) {
      // Happy penguin waddle dance!
      setActiveAction('dance');
      setHappyEyesActive(true);
      setTapMoodOverride('celebrate');
      animate(tapRotate, [0, -9, 9, -8, 8, -4, 0], { duration: 1.05, ease: 'easeInOut' });
      animate(tapY, [0, -5, 1, -6, 1, -3, 0], { duration: 1.05, ease: 'easeInOut' });
      animate(tapScaleX, [1, 1.07, 0.95, 1.07, 0.96, 1], { duration: 1.05, ease: 'easeInOut' });
      animate(tapScaleY, [1, 0.94, 1.06, 0.94, 1.05, 1], { duration: 1.05, ease: 'easeInOut' });
      animate(stringSway, [0, 12, -12, 10, -10, 4, 0], { duration: 1.15, ease: 'easeInOut' });
      happyEyesTimeoutRef.current = window.setTimeout(() => setHappyEyesActive(mood === 'celebrate'), 1550);
      tapMoodTimeoutRef.current = window.setTimeout(() => setTapMoodOverride(null), 1550);
      actionTimeoutRef.current = window.setTimeout(() => setActiveAction('idle'), 1750);
    } else {
      // Playful wink + lean-in curious peek
      setActiveAction('peek');
      setWinkSide('right');
      animate(tapScaleX, [1, 1.09, 0.98, 1], { duration: 0.52, ease: [0.22, 1, 0.36, 1] });
      animate(tapScaleY, [1, 0.94, 1.04, 1], { duration: 0.52, ease: [0.22, 1, 0.36, 1] });
      animate(tapRotate, [0, 6, -2, 0], { duration: 0.58, ease: [0.22, 1, 0.36, 1] });
      animate(stringSway, [0, -8, 6, 0], { duration: 0.65, ease: [0.22, 1, 0.36, 1] });
      happyEyesTimeoutRef.current = window.setTimeout(() => setWinkSide(null), 850);
      actionTimeoutRef.current = window.setTimeout(() => setActiveAction('idle'), 1250);
    }
  }, [mood, isMiniTopbar, reducedMotion, stringSway, tapKey, tapRotate, tapScaleX, tapScaleY, tapY, waveLift]);

  const handlePressDown = () => {
    if (reducedMotion || paused) return;
    animate(tapScaleX, 1.09, { duration: 0.08, ease: 'easeOut' });
    animate(tapScaleY, 0.91, { duration: 0.08, ease: 'easeOut' });
    animate(tapY, 3, { duration: 0.08, ease: 'easeOut' });
  };

  const handlePressReleaseWithoutClick = () => {
    if (reducedMotion || paused) return;
    animate(tapScaleX, 1, { duration: 0.22, ease: [0.22, 1, 0.36, 1] });
    animate(tapScaleY, 1, { duration: 0.22, ease: [0.22, 1, 0.36, 1] });
    animate(tapY, 0, { duration: 0.22, ease: [0.22, 1, 0.36, 1] });
  };

  const actionClass = activeAction !== 'idle' ? `is-action-${activeAction}` : '';

  const svgContent = (
    <motion.div
      className="sakala-clay-mascot-tap"
      style={
        reducedMotion
          ? undefined
          : {
              scaleX: tapScaleX,
              scaleY: tapScaleY,
              y: tapY,
              rotate: tapRotate,
            }
      }
    >
      <div className="sakala-clay-mascot-float">
        <motion.div
          className="sakala-clay-mascot-body-rig"
          style={
            reducedMotion || isMiniTopbar
              ? undefined
              : {
                  rotate: bodyFollowRotate,
                  x: headShiftX,
                  y: headShiftY,
                }
          }
        >
          <svg
            viewBox="0 0 220 220"
            width={widthPx}
            height={heightPx}
            className="sakala-clay-mascot-svg"
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              {/* Soft-touch matte charcoal penguin body (warm natural tone matching photo) */}
              <radialGradient id={bodyGradId} cx="38%" cy="20%" r="78%">
                <stop offset="0%" stopColor="#4A4945" />
                <stop offset="44%" stopColor="#2B2B2C" />
                <stop offset="84%" stopColor="#1B1D1F" />
                <stop offset="100%" stopColor="#111214" />
              </radialGradient>

              <linearGradient id={bodyHighlightId} x1="0%" y1="0%" x2="80%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
                <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.03" />
                <stop offset="100%" stopColor="#000000" stopOpacity="0" />
              </linearGradient>

              {/* Soft warm cream porcelain face mask matching photo (#F0E9DF shadow edge) */}
              <radialGradient id={faceGradId} cx="50%" cy="38%" r="68%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="68%" stopColor="#F5F2EC" />
                <stop offset="100%" stopColor="#E1DBD0" />
              </radialGradient>

              {/* Lower belly porcelain peek under hoodie */}
              <radialGradient id={bellyGradId} cx="50%" cy="22%" r="72%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="68%" stopColor="#ECE7DC" />
                <stop offset="100%" stopColor="#CFC9BA" />
              </radialGradient>

              {/* Natural lush emerald-olive iris matching photo (#4A960A glow) */}
              <radialGradient id={irisGradId} cx="48%" cy="66%" r="54%">
                <stop offset="0%" stopColor="#58C40D" />
                <stop offset="46%" stopColor="#2C8208" />
                <stop offset="82%" stopColor="#0D3C06" />
                <stop offset="100%" stopColor="#051703" />
              </radialGradient>

              {/* Plump golden-amber beak */}
              <linearGradient id={beakTopGradId} x1="25%" y1="0%" x2="75%" y2="100%">
                <stop offset="0%" stopColor="#FFE14C" />
                <stop offset="56%" stopColor="#FBB918" />
                <stop offset="100%" stopColor="#E08904" />
              </linearGradient>
              <linearGradient id={beakBotGradId} x1="50%" y1="0%" x2="50%" y2="100%">
                <stop offset="0%" stopColor="#F5A712" />
                <stop offset="100%" stopColor="#D47400" />
              </linearGradient>

              {/* Exact lime-olive 3D matte sleeveless hoodie colors sampled from photo */}
              <radialGradient id={hoodieGradId} cx="50%" cy="44%" r="64%">
                <stop offset="0%" stopColor="#B8D23E" />
                <stop offset="48%" stopColor="#A0BF2A" />
                <stop offset="82%" stopColor="#83A31C" />
                <stop offset="100%" stopColor="#658211" />
              </radialGradient>
              <linearGradient id={hoodieHoodGradId} x1="50%" y1="0%" x2="50%" y2="100%">
                <stop offset="0%" stopColor="#BDD746" />
                <stop offset="45%" stopColor="#9AB928" />
                <stop offset="84%" stopColor="#7A9A18" />
                <stop offset="100%" stopColor="#617D10" />
              </linearGradient>
              <linearGradient id={hoodieHoodHighlightId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#DCED7A" stopOpacity="0.58" />
                <stop offset="55%" stopColor="#BBD545" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#7C9B18" stopOpacity="0" />
              </linearGradient>
              <linearGradient id={hoodieCollarAOId} x1="50%" y1="0%" x2="50%" y2="100%">
                <stop offset="0%" stopColor="#465E0B" stopOpacity="0.46" />
                <stop offset="55%" stopColor="#5C7A12" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#84A41E" stopOpacity="0" />
              </linearGradient>
              <linearGradient id={hoodieHemGradId} x1="50%" y1="0%" x2="50%" y2="100%">
                <stop offset="0%" stopColor="#9EB92A" />
                <stop offset="48%" stopColor="#8FAF22" />
                <stop offset="100%" stopColor="#6C8914" />
              </linearGradient>
              <linearGradient id={stringGradId} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#6A8814" />
                <stop offset="42%" stopColor="#C4DD4A" />
                <stop offset="76%" stopColor="#9AB928" />
                <stop offset="100%" stopColor="#6D8D16" />
              </linearGradient>

              {/* Flippers */}
              <radialGradient id={flipperGradId} cx="36%" cy="28%" r="74%">
                <stop offset="0%" stopColor="#454542" />
                <stop offset="52%" stopColor="#222325" />
                <stop offset="100%" stopColor="#101214" />
              </radialGradient>

              {/* Plump 3-toed amber webbed feet */}
              <linearGradient id={footGradId} x1="35%" y1="0%" x2="65%" y2="100%">
                <stop offset="0%" stopColor="#FFD236" />
                <stop offset="58%" stopColor="#F09A04" />
                <stop offset="100%" stopColor="#CD6B00" />
              </linearGradient>

              {/* Soft rosy blush cheeks */}
              <radialGradient id={blushGradId} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#F6ADA3" stopOpacity={showBlushStrong ? '0.68' : '0.46'} />
                <stop offset="100%" stopColor="#F6ADA3" stopOpacity="0" />
              </radialGradient>

              {/* Glossy pink 3D heart emote */}
              <radialGradient id={heartGradId} cx="36%" cy="28%" r="72%">
                <stop offset="0%" stopColor="#FFD3E6" />
                <stop offset="38%" stopColor="#FF6AA8" />
                <stop offset="100%" stopColor="#E11D6D" />
              </radialGradient>

              <clipPath id={clipBodyId}>
                <path d={SAKALA_BODY_PATH} />
              </clipPath>
              <clipPath id={clipEyeLId}>
                <ellipse cx="81" cy="86" rx={17 * eyeScale} ry={20 * eyeScale} />
              </clipPath>
              <clipPath id={clipEyeRId}>
                <ellipse cx="139" cy="86" rx={17 * eyeScale} ry={20 * eyeScale} />
              </clipPath>
            </defs>

            {/* ================= 3-TOED AMBER WEBBED FEET (wider, lower like photo) ================= */}
            <g className="sakala-penguin-foot is-left" style={{ transformOrigin: '72px 202px' }}>
              <path
                d="M52 208 C52 199 60 197 67 200 C70 195 79 195 83 200 C89 198 95 202 93 210 C88 218 55 218 52 208Z"
                fill={`url(#${footGradId})`}
              />
              {!isMiniTopbar && (
                <>
                  <path d="M63 202 C64 207 64 211 64 214" stroke="#B85C00" strokeWidth="1.9" strokeLinecap="round" opacity="0.45" />
                  <path d="M79 202 C78 207 78 211 78 214" stroke="#B85C00" strokeWidth="1.9" strokeLinecap="round" opacity="0.45" />
                  <ellipse cx="71" cy="202" rx="11" ry="2.8" fill="#FFF3A1" opacity="0.34" />
                </>
              )}
            </g>
            <g className="sakala-penguin-foot is-right" style={{ transformOrigin: '148px 202px' }}>
              <path
                d="M127 210 C125 202 131 198 137 200 C141 195 150 195 153 200 C160 197 168 199 168 208 C165 218 132 218 127 210Z"
                fill={`url(#${footGradId})`}
              />
              {!isMiniTopbar && (
                <>
                  <path d="M141 202 C142 207 142 211 142 214" stroke="#B85C00" strokeWidth="1.9" strokeLinecap="round" opacity="0.45" />
                  <path d="M157 202 C156 207 156 211 156 214" stroke="#B85C00" strokeWidth="1.9" strokeLinecap="round" opacity="0.45" />
                  <ellipse cx="149" cy="202" rx="11" ry="2.8" fill="#FFF3A1" opacity="0.34" />
                </>
              )}
            </g>

            {/* ================= PENGUIN FLIPPERS / ARMS (curved outside sleeveless vest!) ================= */}
            <g className="sakala-penguin-flipper is-left" style={{ transformOrigin: '48px 128px' }}>
              <path
                d="M51 122 C29 126 17 151 20 169 C22 178 31 181 37 174 C45 165 49 148 53 130Z"
                fill={`url(#${flipperGradId})`}
              />
              {!isMiniTopbar && (
                <ellipse
                  cx="31"
                  cy="148"
                  rx="5.4"
                  ry="13"
                  transform="rotate(22 31 148)"
                  fill="#FFFFFF"
                  opacity="0.11"
                />
              )}
            </g>
            <g className="sakala-penguin-flipper is-right" style={{ transformOrigin: '172px 128px' }}>
              <path
                d="M169 122 C191 126 203 151 200 169 C198 178 189 181 183 174 C175 165 171 148 167 130Z"
                fill={`url(#${flipperGradId})`}
              />
              {!isMiniTopbar && (
                <ellipse
                  cx="189"
                  cy="148"
                  rx="5.4"
                  ry="13"
                  transform="rotate(-22 189 148)"
                  fill="#FFFFFF"
                  opacity="0.1"
                />
              )}
            </g>

            {/* ================= HAIR TUFT ON CROWN (taller & fuller like photo!) ================= */}
            <g
              className={`sakala-penguin-tuft ${enableSecondaryMotion ? 'sakala-clay-lobe-puff is-crown' : ''}`}
              style={{ transformOrigin: '110px 26px' }}
            >
              <path
                d="M90 28 C96 13 111 3 121 5 C117 11 116 15 119 19 C123 15 127 14 130 16 C126 21 124 25 124 28 Z"
                fill="#262627"
              />
              {!isMiniTopbar && (
                <path d="M98 23 C103 14 111 7 117 8" stroke="#5A5A56" strokeWidth="2.4" strokeLinecap="round" opacity="0.45" fill="none" />
              )}
            </g>

            {/* ================= MAIN PENGUIN BODY ================= */}
            <path d={SAKALA_BODY_PATH} fill={`url(#${bodyGradId})`} />
            {!isMiniTopbar && (
              <ellipse
                cx="82"
                cy="56"
                rx="34"
                ry="18"
                transform="rotate(-24 82 56)"
                fill={`url(#${bodyHighlightId})`}
                clipPath={`url(#${clipBodyId})`}
              />
            )}

            {/* White rounded belly peeking cleanly beneath the plush hoodie hem */}
            <ellipse cx="110" cy="184" rx="53" ry="24" fill={`url(#${bellyGradId})`} clipPath={`url(#${clipBodyId})`} />
            {!isMiniTopbar && (
              <path
                d="M56 182 C75 190 92 193 110 193 C128 193 145 190 164 182"
                fill="none"
                stroke="#8F8A7E"
                strokeWidth="4.5"
                opacity="0.22"
                strokeLinecap="round"
                clipPath={`url(#${clipBodyId})`}
              />
            )}

            {/* ================= BACK HOOD RIM (compact rounded cowl sitting snugly at lower cheeks) ================= */}
            <path
              d="M44 103 C37 109 35 120 39 128 C41 132 46 134 52 135 L57 115 L44 103Z"
              fill={`url(#${hoodieHoodGradId})`}
            />
            <path
              d="M176 103 C183 109 185 120 181 128 C179 132 174 134 168 135 L163 115 L176 103Z"
              fill={`url(#${hoodieHoodGradId})`}
            />
            {!isMiniTopbar && (
              <>
                <path
                  d="M43 106 C39 112 38 121 42 127"
                  fill="none"
                  stroke="#D9EA72"
                  strokeWidth="2.2"
                  opacity="0.45"
                  strokeLinecap="round"
                />
                <path
                  d="M177 106 C181 112 182 121 178 127"
                  fill="none"
                  stroke="#D9EA72"
                  strokeWidth="2.2"
                  opacity="0.45"
                  strokeLinecap="round"
                />
              </>
            )}

            {/* ================= FACE MASK (Twin Heart Arches) ================= */}
            <path
              d={faceMaskPath}
              fill={`url(#${faceGradId})`}
              className={enableSecondaryMotion ? 'sakala-clay-lobe-puff is-left' : undefined}
              style={{ transformOrigin: '110px 96px' }}
            />

            {/* Subtle soft cheek blush spots matching photo */}
            <ellipse
              cx="60"
              cy="108"
              rx={showBlushStrong ? 11 : 8.8}
              ry={showBlushStrong ? 6.2 : 5}
              fill={`url(#${blushGradId})`}
              className={enableSecondaryMotion ? 'sakala-clay-lobe-puff is-left-belly' : undefined}
              style={{ transformOrigin: '60px 108px' }}
            />
            <ellipse
              cx="160"
              cy="108"
              rx={showBlushStrong ? 11 : 8.8}
              ry={showBlushStrong ? 6.2 : 5}
              fill={`url(#${blushGradId})`}
              className={enableSecondaryMotion ? 'sakala-clay-lobe-puff is-right' : undefined}
              style={{ transformOrigin: '160px 108px' }}
            />

            {/* ================= EYES (Sweeter emerald-green proportions + happy arcs) ================= */}

            {/* Left Eye */}
            {isGiggleOpen || winkSide === 'left' ? (
              <path
                d="M66 89 Q81 73 96 89"
                fill="none"
                stroke="#181818"
                strokeWidth={isMiniTopbar ? 7.6 : 6.8}
                strokeLinecap="round"
              />
            ) : (
              <g clipPath={`url(#${clipEyeLId})`}>
                <ellipse cx="81" cy="86" rx={17 * eyeScale} ry={20 * eyeScale} fill="#FFFFFF" />
                <motion.g
                  style={
                    reducedMotion
                      ? undefined
                      : { x: pupilOffsetX, y: pupilOffsetY }
                  }
                >
                  <circle cx="83.5" cy="87.5" r={13.4 * eyeScale} fill={`url(#${irisGradId})`} />
                  <circle cx="84" cy="87" r={8.8 * eyeScale} fill="#060806" />
                  <circle cx="77.5" cy="80" r={4.2 * eyeScale} fill="#FFFFFF" />
                  {!isMiniTopbar && <circle cx="89" cy="94" r="1.9" fill="#FFFFFF" opacity="0.85" />}
                </motion.g>
              </g>
            )}
            {/* Right Eye */}
            {isGiggleOpen || winkSide === 'right' ? (
              <path
                d="M124 89 Q139 73 154 89"
                fill="none"
                stroke="#181818"
                strokeWidth={isMiniTopbar ? 7.6 : 6.8}
                strokeLinecap="round"
              />
            ) : (
              <g clipPath={`url(#${clipEyeRId})`}>
                <ellipse cx="139" cy="86" rx={17 * eyeScale} ry={20 * eyeScale} fill="#FFFFFF" />
                <motion.g
                  style={
                    reducedMotion
                      ? undefined
                      : { x: pupilOffsetX, y: pupilOffsetY }
                  }
                >
                  <circle cx="136.5" cy="87.5" r={13.4 * eyeScale} fill={`url(#${irisGradId})`} />
                  <circle cx="136" cy="87" r={8.8 * eyeScale} fill="#060806" />
                  <circle cx="130.5" cy="80" r={4.2 * eyeScale} fill="#FFFFFF" />
                  {!isMiniTopbar && <circle cx="142" cy="94" r="1.9" fill="#FFFFFF" opacity="0.85" />}
                </motion.g>
              </g>
            )}

            {/* Animated dual eyelids (preserved class `.sakala-clay-eyelid` × 2) */}
            <g clipPath={`url(#${clipEyeLId})`}>
              <motion.rect
                className="sakala-clay-eyelid"
                x="58"
                y="58"
                width="46"
                height="54"
                rx="14"
                fill={isGiggleOpen || winkSide === 'left' ? 'transparent' : `url(#${faceGradId})`}
                style={{
                  y: leftLidY,
                  rotate: leftLidRotate,
                  transformOrigin: '81px 86px',
                  opacity: isGiggleOpen || winkSide === 'left' ? 0 : 1,
                }}
              />
            </g>
            <g clipPath={`url(#${clipEyeRId})`}>
              <motion.rect
                className="sakala-clay-eyelid"
                x="116"
                y="58"
                width="46"
                height="54"
                rx="14"
                fill={isGiggleOpen || winkSide === 'right' ? 'transparent' : `url(#${faceGradId})`}
                style={{
                  y: rightLidY,
                  rotate: rightLidRotate,
                  transformOrigin: '139px 86px',
                  opacity: isGiggleOpen || winkSide === 'right' ? 0 : 1,
                }}
              />
            </g>

            {/* ================= EXPRESSIVE EYEBROWS (above eyes in z-order, local pivot so both stay symmetric!) ================= */}
            <g transform="translate(80, 58)">
              <motion.path
                d="M-7.5 1.8 Q0 -3 7.5 0.6"
                fill="none"
                stroke="#1A1A1A"
                strokeWidth={isMiniTopbar ? 5.6 : 5}
                strokeLinecap="round"
                animate={{
                  y: reducedMotion ? 0 : leftBrow.y,
                  rotate: reducedMotion ? 0 : leftBrow.rotate,
                }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
              />
            </g>
            <g transform="translate(140, 58)">
              <motion.path
                d="M-7.5 0.6 Q0 -3 7.5 1.8"
                fill="none"
                stroke="#1A1A1A"
                strokeWidth={isMiniTopbar ? 5.6 : 5}
                strokeLinecap="round"
                animate={{
                  y: reducedMotion ? 0 : rightBrow.y,
                  rotate: reducedMotion ? 0 : rightBrow.rotate,
                }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
              />
            </g>

            {/* ================= AMBER-GOLDEN 3D BEAK & OPEN JOYFUL SMILE ================= */}
            <g transform="translate(0, 1)">
              {isMouthOpen ? (
                <>
                  {/* Open laughing mouth cavity + deep black interior + warm orange-coral tongue */}
                  <path
                    d="M96 98 C100 113 105 117 110 117 C115 117 120 113 124 98 Z"
                    fill={`url(#${beakBotGradId})`}
                  />
                  <path
                    d="M99 99 C102 110 106 113 110 113 C114 113 118 110 121 99 Z"
                    fill="#0D0605"
                  />
                  <ellipse cx="110" cy="110" rx="5.8" ry="3.6" fill="#E05C28" />
                </>
              ) : (
                <path
                  d="M97 101 C103 109 117 109 123 101 C117 105 103 105 97 101Z"
                  fill={`url(#${beakBotGradId})`}
                />
              )}
              {/* Plump upper golden beak */}
              <path
                d="M95 98 C99 88 105 85 110 85 C115 85 121 88 125 98 C121 102 115 103 110 101.5 C105 103 99 102 95 98Z"
                fill={`url(#${beakTopGradId})`}
              />
              {!isMiniTopbar && (
                <ellipse cx="106" cy="91.5" rx="5" ry="2.2" transform="rotate(-14 106 91.5)" fill="#FFF7BA" opacity="0.54" />
              )}
            </g>

            {/* ================= SIGNATURE LIME-OLIVE 3D SLEEVELESS HOODIE ================= */}
            {/* Main wide bell-shaped sleeveless torso curving neatly between the flippers */}
            <path
              d="M49 122 C46 139 42 157 40 173 C59 185 83 190 110 190 C137 190 161 185 180 173 C178 157 174 139 171 122 C152 130 130 139 110 140 C90 139 68 130 49 122Z"
              fill={`url(#${hoodieGradId})`}
              className={enableSecondaryMotion ? 'sakala-clay-lobe-puff is-belly' : undefined}
              style={{ transformOrigin: '110px 158px' }}
            />

            {/* Soft armhole rim creases framing the sleeveless openings */}
            {!isMiniTopbar && (
              <>
                <path
                  d="M50 124 C45 140 43 157 42 170"
                  fill="none"
                  stroke="#4B660B"
                  strokeWidth="3.2"
                  opacity="0.34"
                  strokeLinecap="round"
                />
                <path
                  d="M170 124 C175 140 177 157 178 170"
                  fill="none"
                  stroke="#4B660B"
                  strokeWidth="3.2"
                  opacity="0.34"
                  strokeLinecap="round"
                />
                {/* Soft ambient occlusion cast downward by the thick rolled hood collar */}
                <path
                  d="M47 124 C67 134 89 141 110 142 C131 141 153 134 173 124 L173 139 C153 148 131 153 110 153 C89 153 67 148 47 139 Z"
                  fill={`url(#${hoodieCollarAOId})`}
                />
                {/* Subtle plush highlight across mid-chest */}
                <ellipse
                  cx="110"
                  cy="158"
                  rx="36"
                  ry="16"
                  fill="#DDF06E"
                  opacity="0.16"
                />
              </>
            )}

            {/* Thick stitched ribbed bottom hem band (deep smiley U-curve matching photo!) */}
            <path
              d="M41 168 C61 178 85 182 110 182 C135 182 159 178 179 168 L178 177 C158 187 135 190 110 190 C85 190 62 187 42 177 Z"
              fill={`url(#${hoodieHemGradId})`}
            />
            {!isMiniTopbar && (
              <>
                {/* Crisp horizontal recessed hem groove */}
                <path
                  d="M41 168 C61 178 85 182 110 182 C135 182 159 178 179 168"
                  fill="none"
                  stroke="#5E7B10"
                  strokeWidth="1.9"
                  opacity="0.7"
                />
                <path
                  d="M42 170 C61 180 85 184 110 184 C135 184 159 180 178 170"
                  fill="none"
                  stroke="#CBE258"
                  strokeWidth="1.2"
                  opacity="0.38"
                />
                {/* Even delicate vertical knit ribbing */}
                <path
                  d="M48 172 V179 M55 175 V182 M62 177 V184 M69 178 V186 M76 180 V187 M83 181 V188 M90 182 V189 M97 182 V189 M104 182 V190 M111 182 V190 M118 182 V189 M125 182 V189 M132 181 V188 M139 180 V187 M146 178 V186 M153 177 V184 M160 175 V182 M167 172 V179"
                  stroke="#536F0E"
                  strokeWidth="1"
                  opacity="0.22"
                />
              </>
            )}

            {/* Shortened plush rounded hood collar sitting snugly below the cheeks into overlapping V-fold */}
            {/* Left compact collar roll */}
            <path
              d="M39 111 C35 120 39 128 51 132 C69 139 91 143 112 140 C100 135 77 129 59 120 C51 116 46 112 44 107 C42 108 40 109 39 111Z"
              fill={`url(#${hoodieHoodGradId})`}
            />
            {/* Right compact collar roll overlapping gracefully at center */}
            <path
              d="M181 111 C185 120 181 128 169 132 C151 139 129 143 108 140 C120 135 143 129 161 120 C169 116 174 112 176 107 C178 108 180 109 181 111Z"
              fill={`url(#${hoodieHoodGradId})`}
            />
            {/* Soft 3D rounded cushion sheen along upper faces of both shortened collar rolls */}
            {!isMiniTopbar && (
              <>
                <path
                  d="M44 114 C42 120 46 125 56 129 C72 135 91 139 109 139.5"
                  fill="none"
                  stroke={`url(#${hoodieHoodHighlightId})`}
                  strokeWidth="3.6"
                  strokeLinecap="round"
                />
                <path
                  d="M176 114 C178 120 174 125 164 129 C148 135 129 139 111 139.5"
                  fill="none"
                  stroke={`url(#${hoodieHoodHighlightId})`}
                  strokeWidth="3.6"
                  strokeLinecap="round"
                />
                {/* Crisp soft crease along bottom rolled edge of collar */}
                <path
                  d="M49 131 C68 138 90 142 110 140.5 C130 142 152 138 171 131"
                  fill="none"
                  stroke="#536E0E"
                  strokeWidth="2"
                  opacity="0.4"
                  strokeLinecap="round"
                />
              </>
            )}

            {/* Chunky two-tone white + bright green "S" chest emblem (SAKA signature replacing photo's Z!) */}
            {!isMiniTopbar && (
              <g transform="translate(110, 161)">
                <path
                  d="M4.2 -4.2 C3.8 -5.8 2.2 -6.6 0 -6.6 C-2.4 -6.6 -4.1 -5.4 -4.1 -3.6 C-4.1 -1.5 -1.9 -0.8 0.2 -0.2 C2.3 0.4 4.3 1.2 4.3 3.4 C4.3 5.4 2.4 6.6 -0.2 6.6 C-2.7 6.6 -4.3 5.6 -4.6 3.9"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="3.6"
                  strokeLinecap="round"
                  opacity="0.97"
                />
                <path
                  d="M-0.4 -0.4 C1.9 0.3 4.3 1.2 4.3 3.4 C4.3 5.4 2.4 6.6 -0.2 6.6 C-2.7 6.6 -4.3 5.6 -4.6 3.9"
                  fill="none"
                  stroke="#2FA804"
                  strokeWidth="2.9"
                  strokeLinecap="round"
                />
              </g>
            )}

            {/* Twin 3D swaying hoodie drawstrings tucked directly into collar ridge (x=82 & x=138 + double-bead knots!) */}
            <motion.g
              className="sakala-penguin-string is-left"
              style={
                reducedMotion
                  ? { transformOrigin: '82px 131px' }
                  : { rotate: stringSway, transformOrigin: '82px 131px' }
              }
            >
              {/* Soft tucked collar slit shadow */}
              <ellipse cx="82" cy="131.5" rx="3.4" ry="2.2" fill="#465E0B" opacity="0.72" />
              {/* Cast cord shadow falling softly onto chest */}
              <line x1="82" y1="132" x2="82" y2="155" stroke="#536E0E" strokeWidth="5.8" strokeLinecap="round" opacity="0.28" transform="translate(-1.2, 1.4)" />
              <line x1="82" y1="131.5" x2="82" y2="155" stroke={`url(#${stringGradId})`} strokeWidth="4.4" strokeLinecap="round" />
              {/* Double-bead knot tip matching photo */}
              <ellipse cx="82" cy="154.4" rx="3.8" ry="2.3" fill="#82A21C" />
              <circle cx="82" cy="158.6" r="4.1" fill="#8EAD22" />
              <circle cx="80.9" cy="157.5" r="1.4" fill="#E6F49B" opacity="0.78" />
            </motion.g>
            <motion.g
              className="sakala-penguin-string is-right"
              style={
                reducedMotion
                  ? { transformOrigin: '138px 131px' }
                  : { rotate: stringSway, transformOrigin: '138px 131px' }
              }
            >
              <ellipse cx="138" cy="131.5" rx="3.4" ry="2.2" fill="#465E0B" opacity="0.72" />
              <line x1="138" y1="132" x2="138" y2="155" stroke="#536E0E" strokeWidth="5.8" strokeLinecap="round" opacity="0.28" transform="translate(1.2, 1.4)" />
              <line x1="138" y1="131.5" x2="138" y2="155" stroke={`url(#${stringGradId})`} strokeWidth="4.4" strokeLinecap="round" />
              <ellipse cx="138" cy="154.4" rx="3.8" ry="2.3" fill="#82A21C" />
              <circle cx="138" cy="158.6" r="4.1" fill="#8EAD22" />
              <circle cx="136.9" cy="157.5" r="1.4" fill="#E6F49B" opacity="0.78" />
            </motion.g>

            {/* ================= MOOD / VIDEO EMOTES LAYER (preserved class `.sakala-clay-emote-layer`) ================= */}
            {resolvedEmote !== 'none' && !isMiniTopbar && (
              <g className="sakala-clay-emote-layer">
                {resolvedEmote === 'heart' && (
                  <g transform="translate(154, 42)" className="sakala-emote-pop">
                    <path
                      d="M0 10 C0 2 -12 -6 -12 -14 C-12 -20 -6 -24 -1 -20 C1 -18 2 -16 0 -14 C2 -16 3 -18 5 -20 C10 -24 16 -20 16 -14 C16 -6 4 2 0 10 Z"
                      fill={`url(#${heartGradId})`}
                      transform="scale(1.18)"
                    />
                    <ellipse cx="-5" cy="-18" rx="3.2" ry="1.8" transform="rotate(-28 -5 -18)" fill="#FFFFFF" opacity="0.72" />
                  </g>
                )}

                {resolvedEmote === 'sparkle' && (
                  <g transform="translate(168, 36)" className="sakala-emote-twinkle">
                    <path
                      d="M0 -14 Q1.5 -1.5 14 0 Q1.5 1.5 0 14 Q-1.5 1.5 -14 0 Q-1.5 -1.5 0 -14 Z"
                      fill="#FACC15"
                      stroke="#FFFDF5"
                      strokeWidth="1.6"
                    />
                    <circle cx="-18" cy="-12" r="3.4" fill="#4ADE80" />
                  </g>
                )}

                {resolvedEmote === 'question' && (
                  <g transform="translate(166, 38)" className="sakala-emote-curious">
                    <text
                      x="0"
                      y="0"
                      textAnchor="middle"
                      fill="#059669"
                      stroke="#FFFDF5"
                      strokeWidth="3.8"
                      paintOrder="stroke"
                      fontSize="26"
                      fontWeight="900"
                    >
                      ?
                    </text>
                  </g>
                )}

                {resolvedEmote === 'exclaim' && (
                  <g transform="translate(166, 38)" className="sakala-emote-pop">
                    <text
                      x="0"
                      y="0"
                      textAnchor="middle"
                      fill="#D97706"
                      stroke="#FFFDF5"
                      strokeWidth="3.8"
                      paintOrder="stroke"
                      fontSize="28"
                      fontWeight="900"
                    >
                      !
                    </text>
                  </g>
                )}

                {(resolvedEmote === 'steam' || resolvedEmote === 'angry') && (
                  <g transform="translate(166, 40)" className="sakala-emote-steam">
                    <circle cx="0" cy="0" r="8" fill="#FFFFFF" stroke="#FCA5A5" strokeWidth="1.4" className="sakala-steam-puff p1" />
                    <circle cx="-10" cy="-10" r="6" fill="#FEE2E2" className="sakala-steam-puff p2" />
                    <circle cx="6" cy="-14" r="5" fill="#FFFFFF" className="sakala-steam-puff p3" />
                  </g>
                )}

                {resolvedEmote === 'tear' && (
                  <g className="sakala-sad-tremble">
                    <path
                      d="M66 102 C62 110 62 116 66 116 C70 116 70 110 66 102 Z"
                      fill="#60A5FA"
                      stroke="#FFFFFF"
                      strokeWidth="1.1"
                    />
                    <path
                      d="M154 102 C150 110 150 116 154 116 C158 116 158 110 154 102 Z"
                      fill="#60A5FA"
                      stroke="#FFFFFF"
                      strokeWidth="1.1"
                    />
                  </g>
                )}

                {resolvedEmote === 'sleep' && (
                  <g transform="translate(162, 40)" className="sakala-emote-pop">
                    <text
                      x="0"
                      y="0"
                      fill="#16A34A"
                      stroke="#FFFDF5"
                      strokeWidth="3"
                      paintOrder="stroke"
                      fontSize="20"
                      fontWeight="900"
                    >
                      Z
                    </text>
                    <text
                      x="15"
                      y="-10"
                      fill="#22C55E"
                      stroke="#FFFDF5"
                      strokeWidth="2.4"
                      paintOrder="stroke"
                      fontSize="14"
                      fontWeight="900"
                    >
                      z
                    </text>
                  </g>
                )}
              </g>
            )}
          </svg>
        </motion.div>
      </div>
      {!isMiniTopbar && <div className="sakala-clay-mascot-shadow" />}
    </motion.div>
  );

  const stateClasses = [
    'sakala-clay-mascot-wrap',
    isCompact ? 'is-compact' : '',
    isMiniTopbar ? 'is-mini-topbar' : '',
    effectiveMood === 'calm' ? 'is-calm' : '',
    effectiveMood === 'curious' ? 'is-curious' : '',
    effectiveMood === 'celebrate' ? 'is-celebrate' : '',
    effectiveMood === 'nudge' ? 'is-nudge' : '',
    effectiveMood === 'angry' ? 'is-angry' : '',
    effectiveMood === 'sad' ? 'is-sad' : '',
    effectiveMood === 'surprised' ? 'is-surprised' : '',
    actionClass,
    paused ? 'is-paused' : '',
    reducedMotion ? 'is-reduced' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if (onTap) {
    return (
      <button
        ref={(node) => {
          rootRef.current = node;
        }}
        type="button"
        data-mood={mood}
        data-effective-mood={effectiveMood}
        data-action={activeAction}
        className={`${stateClasses} is-interactive`}
        style={{
          width: Math.max(44, widthPx),
          height: Math.max(44, heightPx + shadowReservePx),
        }}
        aria-label={ariaLabel}
        onPointerDown={handlePressDown}
        onPointerLeave={handlePressReleaseWithoutClick}
        onPointerCancel={handlePressReleaseWithoutClick}
        onClick={onTap}
      >
        {svgContent}
      </button>
    );
  }

  return (
    <div
      ref={(node) => {
        rootRef.current = node;
      }}
      data-mood={mood}
      data-effective-mood={effectiveMood}
      data-action={activeAction}
      className={stateClasses}
      style={{
        width: widthPx,
        height: heightPx + shadowReservePx,
      }}
      aria-hidden="true"
    >
      {svgContent}
    </div>
  );
}
