import { useEffect, useId, useRef, useState } from 'react';
import {
  animate,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  type MotionValue,
} from 'motion/react';

export type SakalaMascotMood = 'idle' | 'curious' | 'celebrate' | 'calm' | 'nudge';
export type SakalaMascotLocomotion = 'settle' | 'patrol' | 'peek';

export interface SakalaLookTarget {
  x: number;
  y: number;
}

export interface SakalaClayMascotProps {
  className?: string;
  size?: number;
  paused?: boolean;
  reducedMotion?: boolean;
  mood?: SakalaMascotMood;
  /** Movement behavior: settled anchor, horizontal patrol walk-and-settle, or directional peek */
  locomotion?: SakalaMascotLocomotion;
  ariaLabel?: string;
  /** Pointer/touch horizontal look offset (-10..10) */
  gazeX?: MotionValue<number>;
  /** Pointer/touch vertical look offset (-7..7) */
  gazeY?: MotionValue<number>;
  /** Optional explicit directional look cue (e.g. step pill, CTA button, or speech bubble) */
  lookTarget?: SakalaLookTarget | null;
  /** Triggered whenever the speech bubble text changes so SAKA glances toward it */
  bubbleKey?: string | number;
  tapKey?: number;
  onTap?: () => void;
}

/**
 * Wide chubby rounded Axolotl head silhouette matching the 3D matte clay reference.
 */
const AXOLOTL_HEAD_PATH =
  'M53 74' +
  'C53 43 76 28 110 28' +
  'C144 28 167 43 167 74' +
  'C167 101 143 116 110 116' +
  'C77 116 53 101 53 74Z';

/**
 * Cozy coral-pink pullover hoodie torso & rounded bottom hem.
 */
const HOODIE_TORSO_PATH =
  'M63 116' +
  'C58 134 58 166 64 181' +
  'C68 186 88 189 110 189' +
  'C132 189 152 186 156 181' +
  'C162 166 162 134 157 116' +
  'C145 110 128 108 110 108' +
  'C92 108 75 110 63 116Z';

/**
 * Stubby grounded legs & softly flared chubby feet beneath the hoodie hem.
 */
const AXOLOTL_LEGS_PATH =
  'M71 177' +
  'L149 177' +
  'L148 198' +
  'C151 206 146 212 132 212' +
  'C120 212 117 207 117 199' +
  'C116 194 104 194 103 199' +
  'C103 207 100 212 88 212' +
  'C74 212 69 206 72 198Z';

type LookBeat = {
  x: number;
  y: number;
  holdMs: number;
};

const NATURAL_LOOK_BEATS: readonly LookBeat[] = [
  { x: 0.4, y: -0.6, holdMs: 1450 },
  { x: 8.4, y: -1.2, holdMs: 1600 },
  { x: -8.2, y: -4.4, holdMs: 1800 },
  { x: 0.2, y: -0.4, holdMs: 1550 },
  { x: 1.4, y: -5.8, holdMs: 1450 },
  { x: 8.8, y: -1.0, holdMs: 1650 },
  { x: -5.0, y: 3.4, holdMs: 1400 },
];

const CURIOUS_LOOK_BEATS: readonly LookBeat[] = [
  { x: -7.2, y: -2.0, holdMs: 1350 },
  { x: 8.0, y: -1.6, holdMs: 1450 },
  { x: -1.0, y: 3.2, holdMs: 1200 },
  { x: 4.5, y: -5.0, holdMs: 1500 },
  { x: 0.2, y: -0.5, holdMs: 1400 },
];

const CELEBRATE_LOOK_BEATS: readonly LookBeat[] = [
  { x: 0.0, y: -2.0, holdMs: 1250 },
  { x: 5.5, y: -3.8, holdMs: 1150 },
  { x: -5.5, y: -3.8, holdMs: 1150 },
  { x: 0.0, y: -1.0, holdMs: 1600 },
];

const CALM_LOOK_BEATS: readonly LookBeat[] = [
  { x: 0.0, y: -0.3, holdMs: 2200 },
  { x: 2.0, y: -0.8, holdMs: 1950 },
  { x: -2.0, y: -0.6, holdMs: 2050 },
  { x: 0.0, y: 0.2, holdMs: 2200 },
];

const NUDGE_LOOK_BEATS: readonly LookBeat[] = [
  { x: 5.0, y: 1.2, holdMs: 1450 },
  { x: 0.4, y: -0.8, holdMs: 1450 },
  { x: -4.6, y: -2.6, holdMs: 1350 },
  { x: 5.4, y: 1.8, holdMs: 1400 },
];

const BLINK_GAP_SEQUENCE_MS = [3100, 4400, 1850, 3800, 4700] as const;

function getBeatsForMood(mood: SakalaMascotMood): readonly LookBeat[] {
  switch (mood) {
    case 'curious':
      return CURIOUS_LOOK_BEATS;
    case 'celebrate':
      return CELEBRATE_LOOK_BEATS;
    case 'calm':
      return CALM_LOOK_BEATS;
    case 'nudge':
      return NUDGE_LOOK_BEATS;
    default:
      return NATURAL_LOOK_BEATS;
  }
}

function getBaseLidY(mood: SakalaMascotMood): number {
  return mood === 'calm' ? -24 : -36;
}

function getSmilePath(mood: SakalaMascotMood, happyEyesActive: boolean): string {
  if (happyEyesActive && mood === 'celebrate') {
    return 'M97.5 78.2 Q110 89.2 122.5 78.2';
  }
  switch (mood) {
    case 'curious':
      return 'M101.5 79.4 Q110 84.8 118.5 78.4';
    case 'calm':
      return 'M102 80.0 Q110 84.6 118 80.0';
    case 'nudge':
      return 'M101 79.2 Q110 85.4 119 79.2';
    default:
      return 'M100.5 78.8 Q110 86.2 119.5 78.8';
  }
}

/**
 * Custom 3D Matte-Clay Axolotl in Coral-Pink Hoodie Mascot ("SAKA")
 * Sculpted soft blush-peach skin, 3-pair feathery coral gills, cream drawstring
 * hoodie with hands tucked into the front kangaroo pocket, stubby grounded feet,
 * dorsal-finned tail, glossy black button eyes with crisp specular catchlights,
 * true top-down matching-skin eyelid blinking, and 5 expressive emotional moods.
 */
export function SakalaClayMascot({
  className = '',
  size = 196,
  paused = false,
  reducedMotion = false,
  mood = 'idle',
  locomotion = 'settle',
  ariaLabel = 'Sapa SAKA, maskot TOKO SAKALA',
  gazeX,
  gazeY,
  lookTarget = null,
  bubbleKey,
  tapKey = 0,
  onTap,
}: SakalaClayMascotProps) {
  const uid = useId().replace(/:/g, '');
  const clipHeadId = `${uid}-head-clip`;
  const clipHoodieId = `${uid}-hoodie-clip`;
  const clipEyeLId = `${uid}-eye-l-clip`;
  const clipEyeRId = `${uid}-eye-r-clip`;

  const skinGradId = `${uid}-skin`;
  const crownGlowId = `${uid}-crown`;
  const chinShadeId = `${uid}-chin-shade`;
  const neckGradId = `${uid}-neck`;
  const gillLGradId = `${uid}-gill-l`;
  const gillRGradId = `${uid}-gill-r`;
  const hoodieGradId = `${uid}-hoodie`;
  const hoodieCollarGradId = `${uid}-collar`;
  const hoodiePocketGradId = `${uid}-pocket`;
  const hoodieSleeveLGradId = `${uid}-sleeve-l`;
  const hoodieSleeveRGradId = `${uid}-sleeve-r`;
  const cordGradId = `${uid}-cord`;
  const legsGradId = `${uid}-legs`;
  const tailSkinGradId = `${uid}-tail-skin`;
  const tailFinGradId = `${uid}-tail-fin`;
  const eyeSocketId = `${uid}-eye-socket`;
  const eyeOrbGradId = `${uid}-eye-orb`;
  const eyelidGradId = `${uid}-eyelid`;

  const widthPx = size;
  const heightPx = size;
  const isCompact = size <= 68;
  const shadowReservePx = isCompact ? 3 : 12;
  const compactEyeScale = isCompact ? 1.12 : 1;

  const [happyEyesActive, setHappyEyesActive] = useState(mood === 'celebrate');

  // Autonomous organic look targets (-10..10 X, -7..7 Y)
  const autoLookX = useMotionValue(mood === 'calm' ? 0 : 0.4);
  const autoLookY = useMotionValue(mood === 'calm' ? -0.3 : -0.6);
  const pointerFollowX = useMotionValue(0);
  const pointerFollowY = useMotionValue(0);

  // Eyes lead first (snappy settle without overshoot jitter)
  const fastEyeX = useSpring(autoLookX, { stiffness: 175, damping: 22, mass: 0.55 });
  const fastEyeY = useSpring(autoLookY, { stiffness: 175, damping: 22, mass: 0.55 });

  // Head & facial plane glide smoothly behind eyes
  const slowHeadX = useSpring(autoLookX, { stiffness: 74, damping: 16, mass: 1.0 });
  const slowHeadY = useSpring(autoLookY, { stiffness: 74, damping: 16, mass: 1.0 });

  // Body weight-shift & gills trail gently
  const bodyFollowX = useSpring(autoLookX, { stiffness: 48, damping: 15, mass: 1.35 });
  const bodyFollowY = useSpring(autoLookY, { stiffness: 48, damping: 15, mass: 1.35 });

  // Catchlight / iris parallax inside clipped black eye spheres
  const eyeGazeX = useTransform(
    [fastEyeX, pointerFollowX],
    ([ax, px]) => Math.max(-3.6, Math.min(3.6, (ax as number) * 0.24 + (px as number) * 0.34)),
  );
  const eyeGazeY = useTransform(
    [fastEyeY, pointerFollowY],
    ([ay, py]) => Math.max(-3.2, Math.min(3.2, (ay as number) * 0.26 + (py as number) * 0.34)),
  );

  // 3D facial plane shift across rounded blush head
  const faceTranslateX = useTransform(
    [slowHeadX, pointerFollowX],
    ([ax, px]) => (ax as number) * 0.72 + (px as number) * 0.64,
  );
  const faceTranslateY = useTransform(
    [slowHeadY, pointerFollowY],
    ([ay, py]) => (ay as number) * 0.64 + (py as number) * 0.56,
  );

  // Spherical 3D foreshortening on eye spheres when SAKA turns left or right
  const leftEyeScaleX = useTransform(faceTranslateX, (fx) =>
    Math.max(0.86, Math.min(1.04, 1 + fx * 0.012)),
  );
  const rightEyeScaleX = useTransform(faceTranslateX, (fx) =>
    Math.max(0.86, Math.min(1.04, 1 - fx * 0.012)),
  );
  const faceScaleY = useTransform(faceTranslateY, (fy) =>
    Math.max(0.93, Math.min(1.02, 1 - Math.abs(fy) * 0.008)),
  );

  // Subtle gill perk & head turn parallax
  const headShiftX = useTransform(faceTranslateX, (fx) => fx * 0.36);
  const headShiftY = useTransform(faceTranslateY, (fy) => fy * 0.34);
  const leftGillRotate = useTransform(faceTranslateY, (fy) =>
    (mood === 'celebrate' ? 3.2 : mood === 'calm' ? -2.2 : 0) - fy * 0.45,
  );
  const rightGillRotate = useTransform(faceTranslateY, (fy) =>
    (mood === 'celebrate' ? -3.2 : mood === 'calm' ? 2.2 : 0) + fy * 0.45,
  );

  // Body leans lightly with momentum + expressive mood posture bias
  const moodTiltBias = mood === 'curious' ? 2.2 : mood === 'nudge' ? -1.6 : 0;
  const bodyTranslateX = useTransform(
    [bodyFollowX, pointerFollowX],
    ([ax, px]) => (ax as number) * 0.3 + (px as number) * 0.32,
  );
  const bodyTranslateY = useTransform(
    [bodyFollowY, pointerFollowY],
    ([ay, py]) => (ay as number) * 0.28 + (py as number) * 0.28,
  );
  const bodyRotateDeg = useTransform(
    [bodyFollowX, pointerFollowX],
    ([ax, px]) => (ax as number) * 0.32 + (px as number) * 0.42 + moodTiltBias,
  );
  const bodySquashX = useTransform(
    bodyFollowY,
    (ay) => 1 + (ay > 0 ? ay * 0.004 : -Math.abs(ay) * 0.0025),
  );
  const bodySquashY = useTransform(
    bodyFollowY,
    (ay) => 1 - (ay > 0 ? ay * 0.004 : -Math.abs(ay) * 0.0025),
  );

  // True top-down upper eyelid curtain (0 = closed, -36 = wide open, -24 = calm hooded)
  const eyelidY = useMotionValue(getBaseLidY(mood));
  const tapScaleX = useMotionValue(1);
  const tapScaleY = useMotionValue(1);
  const tapOffsetY = useMotionValue(0);
  const tapRotateDeg = useMotionValue(0);
  const patrolX = useMotionValue(0);
  const tailWagDeg = useTransform(patrolX, (px) => Math.sin(px * 0.55) * 4.2);
  const [isHoveredOrFocused, setIsHoveredOrFocused] = useState(false);

  const beatIdxRef = useRef(0);
  const blinkIdxRef = useRef(0);
  const isInitialMountRef = useRef(true);
  const celebrateTimerRef = useRef<number | null>(null);

  useEffect(() => {
    eyelidY.set(getBaseLidY(mood));
    setHappyEyesActive(mood === 'celebrate');
    return () => {
      if (celebrateTimerRef.current !== null) {
        window.clearTimeout(celebrateTimerRef.current);
      }
    };
  }, [mood, eyelidY]);

  useEffect(() => {
    if (!gazeX || !gazeY || reducedMotion) {
      pointerFollowX.set(0);
      pointerFollowY.set(0);
      return;
    }
    const unsubX = gazeX.on('change', (v) => pointerFollowX.set(v));
    const unsubY = gazeY.on('change', (v) => pointerFollowY.set(v));
    return () => {
      unsubX();
      unsubY();
    };
  }, [gazeX, gazeY, reducedMotion, pointerFollowX, pointerFollowY]);

  // Explicit directional gaze override (e.g. step pill, action button, speech bubble)
  useEffect(() => {
    if (paused || reducedMotion || !lookTarget) return;
    autoLookX.set(lookTarget.x);
    autoLookY.set(lookTarget.y);
  }, [lookTarget, paused, reducedMotion, autoLookX, autoLookY]);

  // Arrival settle + calm organic look choreography per mood
  useEffect(() => {
    if (paused || reducedMotion) {
      autoLookX.set(0);
      autoLookY.set(0);
      return;
    }

    let timerId = 0;
    let initTimerId = 0;
    let cancelled = false;
    const beats = getBeatsForMood(mood);

    if (mood === 'idle') {
      autoLookX.set(1.2);
      autoLookY.set(-0.6);

      initTimerId = window.setTimeout(() => {
        if (cancelled) return;
        autoLookX.set(-7.4);
        autoLookY.set(-4.2);
      }, 960);
    } else if (mood === 'celebrate') {
      autoLookX.set(0);
      autoLookY.set(-2.2);
      setHappyEyesActive(true);
      animate(tapScaleX, [1, 1.09, 0.94, 1.025, 1], { duration: 0.48, ease: [0.22, 1, 0.36, 1] });
      animate(tapScaleY, [1, 0.9, 1.08, 0.975, 1], { duration: 0.48, ease: [0.22, 1, 0.36, 1] });
      animate(tapOffsetY, [0, 3.5, -8.5, 1, 0], { duration: 0.48, ease: [0.22, 1, 0.36, 1] });
      if (celebrateTimerRef.current !== null) window.clearTimeout(celebrateTimerRef.current);
      celebrateTimerRef.current = window.setTimeout(() => {
        if (!cancelled) setHappyEyesActive(false);
      }, 1500);
    } else if (mood === 'nudge') {
      autoLookX.set(4.6);
      autoLookY.set(1.4);
      animate(tapOffsetY, [0, -3, 1, 0], { duration: 0.38, ease: [0.22, 1, 0.36, 1] });
    } else {
      autoLookX.set(beats[0].x);
      autoLookY.set(beats[0].y);
    }

    const scheduleNext = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        const beat = beats[beatIdxRef.current % beats.length];
        beatIdxRef.current += 1;
        autoLookX.set(beat.x);
        autoLookY.set(beat.y);
        scheduleNext(beat.holdMs);
      }, delayMs);
    };

    scheduleNext(mood === 'idle' ? 2400 : 1350);

    return () => {
      cancelled = true;
      window.clearTimeout(initTimerId);
      window.clearTimeout(timerId);
    };
  }, [paused, reducedMotion, mood, autoLookX, autoLookY, tapScaleX, tapScaleY, tapOffsetY]);

  // Brief natural glance up toward the floating speech bubble when copy changes
  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }
    if (paused || reducedMotion || bubbleKey === undefined || bubbleKey === '' || lookTarget) return;
    autoLookX.set(mood === 'nudge' ? 4.8 : -7.0);
    autoLookY.set(-4.2);
  }, [bubbleKey, lookTarget, mood, paused, reducedMotion, autoLookX, autoLookY]);

  // Natural top-down eyelid curtain blinking + occasional soft double-blink
  useEffect(() => {
    if (paused || reducedMotion) {
      eyelidY.set(getBaseLidY(mood));
      return;
    }

    let timerId = 0;
    let cancelled = false;
    const openY = getBaseLidY(mood);

    const runSingleBlink = async (closeDuration = 0.068, openDuration = 0.13) => {
      if (cancelled) return;
      await animate(eyelidY, -1.0, { duration: closeDuration, ease: [0.4, 0, 1, 1] });
      if (cancelled) return;
      await animate(eyelidY, openY, { duration: openDuration, ease: [0.22, 1, 0.36, 1] });
    };

    const scheduleBlink = () => {
      const idx = blinkIdxRef.current;
      const waitMs = BLINK_GAP_SEQUENCE_MS[idx % BLINK_GAP_SEQUENCE_MS.length];
      const shouldDoubleBlink = idx % 4 === 2 && mood !== 'calm';
      blinkIdxRef.current += 1;

      timerId = window.setTimeout(async () => {
        await runSingleBlink();
        if (!cancelled && shouldDoubleBlink) {
          await new Promise<void>((res) => window.setTimeout(res, 95));
          if (!cancelled) await runSingleBlink(0.055, 0.11);
        }
        if (!cancelled) scheduleBlink();
      }, waitMs);
    };

    scheduleBlink();
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [paused, reducedMotion, mood, eyelidY]);

  // Soft clay squish & joyful peek on tap
  useEffect(() => {
    if (tapKey <= 0 || reducedMotion) return;
    const tiltDir = tapKey % 2 === 0 ? -4.2 : 4.2;
    const hopHeight = mood === 'celebrate' ? -10.5 : -8.0;
    const openY = getBaseLidY(mood);

    animate(tapScaleX, [1, 1.1, 0.94, 1.025, 1], { duration: 0.44, ease: [0.22, 1, 0.36, 1] });
    animate(tapScaleY, [1, 0.88, 1.07, 0.975, 1], { duration: 0.44, ease: [0.22, 1, 0.36, 1] });
    animate(tapOffsetY, [0, 4.5, hopHeight, 2, 0], { duration: 0.44, ease: [0.22, 1, 0.36, 1] });
    animate(tapRotateDeg, [0, tiltDir, -tiltDir * 0.35, 0], { duration: 0.44, ease: [0.22, 1, 0.36, 1] });

    if (mood === 'celebrate') {
      setHappyEyesActive(true);
      if (celebrateTimerRef.current !== null) window.clearTimeout(celebrateTimerRef.current);
      celebrateTimerRef.current = window.setTimeout(() => setHappyEyesActive(false), 1250);
    }

    if (!lookTarget) {
      autoLookX.set(mood === 'celebrate' ? 0 : -6.6);
      autoLookY.set(-4.4);
    }

    void (async () => {
      await animate(eyelidY, -1.0, { duration: 0.06, ease: 'easeIn' });
      await animate(eyelidY, openY, { duration: 0.13, ease: [0.22, 1, 0.36, 1] });
    })();
  }, [
    tapKey,
    mood,
    lookTarget,
    reducedMotion,
    tapScaleX,
    tapScaleY,
    tapOffsetY,
    tapRotateDeg,
    autoLookX,
    autoLookY,
    eyelidY,
  ]);

  // Organic walk-and-settle / directional peek locomotion (GPU compositor transform only)
  useEffect(() => {
    if (paused || reducedMotion || locomotion === 'settle' || isHoveredOrFocused) {
      animate(patrolX, 0, { duration: 0.24, ease: [0.22, 1, 0.36, 1] });
      return;
    }

    let cancelled = false;
    let timerId = 0;

    const runPatrolCycle = () => {
      if (cancelled) return;
      if (locomotion === 'peek') {
        animate(patrolX, [0, 3.0, 0], { duration: 0.9, ease: [0.22, 1, 0.36, 1] });
        animate(tapOffsetY, [0, -2.5, 0], { duration: 0.9, ease: [0.22, 1, 0.36, 1] });
        animate(tapRotateDeg, [0, 3.0, 0], { duration: 0.9, ease: [0.22, 1, 0.36, 1] });
        if (!lookTarget) {
          autoLookX.set(6.0);
          autoLookY.set(0.8);
        }
        timerId = window.setTimeout(runPatrolCycle, 4200);
        return;
      }

      // 'patrol': playful 3-step stroll forward, calm settle, then step back
      const strideSpan = isCompact ? 7.5 : 11.5;
      animate(patrolX, [0, strideSpan * 0.45, strideSpan, strideSpan, strideSpan * 0.5, 0], {
        duration: 2.3,
        times: [0, 0.22, 0.46, 0.66, 0.84, 1],
        ease: [0.22, 1, 0.36, 1],
      });
      animate(tapOffsetY, [0, -3.0, 0.5, -2.4, 0, -2.6, 0], {
        duration: 2.3,
        times: [0, 0.14, 0.32, 0.46, 0.68, 0.84, 1],
        ease: [0.22, 1, 0.36, 1],
      });
      animate(tapRotateDeg, [0, 3.2, -2.0, 0, -2.8, 1.6, 0], {
        duration: 2.3,
        times: [0, 0.18, 0.38, 0.56, 0.78, 0.9, 1],
        ease: [0.22, 1, 0.36, 1],
      });
      if (!lookTarget) {
        autoLookX.set(6.2);
        autoLookY.set(-0.4);
      }

      // Calm settle pause ("menetap") between patrol strolls
      timerId = window.setTimeout(runPatrolCycle, 5600);
    };

    const startDelay = locomotion === 'peek' ? 1400 : 1800;
    timerId = window.setTimeout(runPatrolCycle, startDelay);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [
    paused,
    reducedMotion,
    locomotion,
    isHoveredOrFocused,
    isCompact,
    lookTarget,
    patrolX,
    tapOffsetY,
    tapRotateDeg,
    autoLookX,
    autoLookY,
  ]);

  const handlePressDown = () => {
    if (reducedMotion || !onTap) return;
    animate(tapScaleX, 1.05, { duration: 0.08, ease: 'easeOut' });
    animate(tapScaleY, 0.94, { duration: 0.08, ease: 'easeOut' });
    animate(tapOffsetY, 2.5, { duration: 0.08, ease: 'easeOut' });
  };

  const handlePressReleaseWithoutClick = () => {
    if (reducedMotion || !onTap) return;
    animate(tapScaleX, 1, { duration: 0.18, ease: [0.22, 1, 0.36, 1] });
    animate(tapScaleY, 1, { duration: 0.18, ease: [0.22, 1, 0.36, 1] });
    animate(tapOffsetY, 0, { duration: 0.18, ease: [0.22, 1, 0.36, 1] });
  };

  const showHappySquint = happyEyesActive && mood === 'celebrate';
  const showRosyCheeks = mood === 'celebrate' || happyEyesActive;
  const smilePath = getSmilePath(mood, happyEyesActive);

  const svgContent = (
    <motion.div
      className="sakala-clay-mascot-tap"
      style={
        reducedMotion
          ? undefined
          : {
              x: patrolX,
              scaleX: tapScaleX,
              scaleY: tapScaleY,
              y: tapOffsetY,
              rotate: tapRotateDeg,
            }
      }
    >
      <div className="sakala-clay-mascot-float">
        <motion.div
          className="sakala-clay-mascot-body-rig"
          style={
            reducedMotion
              ? undefined
              : {
                  x: bodyTranslateX,
                  y: bodyTranslateY,
                  rotate: bodyRotateDeg,
                  scaleX: bodySquashX,
                  scaleY: bodySquashY,
                }
          }
        >
          <svg
            viewBox="0 0 220 220"
            width={widthPx}
            height={heightPx}
            className="sakala-clay-mascot-svg"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <clipPath id={clipHeadId}>
                <path d={AXOLOTL_HEAD_PATH} />
              </clipPath>
              <clipPath id={clipHoodieId}>
                <path d={HOODIE_TORSO_PATH} />
              </clipPath>
              <clipPath id={clipEyeLId}>
                <ellipse cx="82" cy="75.5" rx="11.4" ry="13.0" />
              </clipPath>
              <clipPath id={clipEyeRId}>
                <ellipse cx="138" cy="75.5" rx="11.4" ry="13.0" />
              </clipPath>

              {/* Warm blush-peach matte clay skin */}
              <radialGradient id={skinGradId} cx="42%" cy="28%" r="76%" fx="38%" fy="20%">
                <stop offset="0%" stopColor="#FFE9E5" />
                <stop offset="48%" stopColor="#FAD2CD" />
                <stop offset="84%" stopColor="#F1B7B1" />
                <stop offset="100%" stopColor="#E49F9A" />
              </radialGradient>

              {/* Upper dome soft porcelain clay crown light */}
              <radialGradient id={crownGlowId} cx="46%" cy="20%" r="52%">
                <stop offset="0%" stopColor="#FFF6F4" stopOpacity="0.88" />
                <stop offset="56%" stopColor="#FFE0DA" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#FAD2CD" stopOpacity="0" />
              </radialGradient>

              {/* Chin & underside ambient clay bounce */}
              <linearGradient id={chinShadeId} x1="50%" y1="68%" x2="50%" y2="100%">
                <stop offset="0%" stopColor="#D67C78" stopOpacity="0" />
                <stop offset="100%" stopColor="#BE6763" stopOpacity="0.32" />
              </linearGradient>

              {/* Neck shading nestled inside the hoodie collar */}
              <linearGradient id={neckGradId} x1="50%" y1="0%" x2="50%" y2="100%">
                <stop offset="0%" stopColor="#CC7E7A" />
                <stop offset="38%" stopColor="#F4C2BC" />
                <stop offset="100%" stopColor="#F9D5D0" />
              </linearGradient>

              {/* Left & right coral-pink external gill fronds */}
              <linearGradient id={gillLGradId} x1="18%" y1="12%" x2="88%" y2="92%">
                <stop offset="0%" stopColor="#FF9CA5" />
                <stop offset="48%" stopColor="#F4717F" />
                <stop offset="100%" stopColor="#DA5364" />
              </linearGradient>
              <linearGradient id={gillRGradId} x1="82%" y1="12%" x2="12%" y2="92%">
                <stop offset="0%" stopColor="#FF9CA5" />
                <stop offset="48%" stopColor="#F4717F" />
                <stop offset="100%" stopColor="#DA5364" />
              </linearGradient>

              {/* Cozy coral-pink matte hoodie torso */}
              <radialGradient id={hoodieGradId} cx="38%" cy="28%" r="76%">
                <stop offset="0%" stopColor="#FB949D" />
                <stop offset="52%" stopColor="#F17582" />
                <stop offset="88%" stopColor="#DF5E6E" />
                <stop offset="100%" stopColor="#CF4E5E" />
              </radialGradient>

              {/* Folded plush hood collar */}
              <linearGradient id={hoodieCollarGradId} x1="30%" y1="8%" x2="72%" y2="95%">
                <stop offset="0%" stopColor="#FA939C" />
                <stop offset="54%" stopColor="#EE707E" />
                <stop offset="100%" stopColor="#D75565" />
              </linearGradient>

              {/* Front kangaroo pocket gradient */}
              <linearGradient id={hoodiePocketGradId} x1="35%" y1="0%" x2="65%" y2="100%">
                <stop offset="0%" stopColor="#FA8C96" />
                <stop offset="65%" stopColor="#EE6E7C" />
                <stop offset="100%" stopColor="#D65363" />
              </linearGradient>

              {/* Curved left & right arms tucked into pocket */}
              <linearGradient id={hoodieSleeveLGradId} x1="20%" y1="10%" x2="85%" y2="90%">
                <stop offset="0%" stopColor="#FA959E" />
                <stop offset="56%" stopColor="#EE707E" />
                <stop offset="100%" stopColor="#D55262" />
              </linearGradient>
              <linearGradient id={hoodieSleeveRGradId} x1="80%" y1="10%" x2="15%" y2="90%">
                <stop offset="0%" stopColor="#FA959E" />
                <stop offset="56%" stopColor="#EE707E" />
                <stop offset="100%" stopColor="#D55262" />
              </linearGradient>

              {/* Cream-peach knotted hoodie drawstrings */}
              <linearGradient id={cordGradId} x1="15%" y1="0%" x2="85%" y2="100%">
                <stop offset="0%" stopColor="#FFF0EC" />
                <stop offset="58%" stopColor="#F9D1CA" />
                <stop offset="100%" stopColor="#E3A59E" />
              </linearGradient>

              {/* Grounded chubby blush-peach legs & feet */}
              <linearGradient id={legsGradId} x1="50%" y1="0%" x2="50%" y2="100%">
                <stop offset="0%" stopColor="#D18883" />
                <stop offset="22%" stopColor="#F7C7C1" />
                <stop offset="76%" stopColor="#FAD5D0" />
                <stop offset="100%" stopColor="#E8A9A3" />
              </linearGradient>

              {/* Tail underside blush clay & upper coral dorsal ridge */}
              <linearGradient id={tailSkinGradId} x1="20%" y1="15%" x2="85%" y2="88%">
                <stop offset="0%" stopColor="#F9D2CD" />
                <stop offset="68%" stopColor="#F5BEB8" />
                <stop offset="100%" stopColor="#E39E98" />
              </linearGradient>
              <linearGradient id={tailFinGradId} x1="18%" y1="0%" x2="88%" y2="100%">
                <stop offset="0%" stopColor="#FA8C96" />
                <stop offset="100%" stopColor="#DE5969" />
              </linearGradient>

              {/* Soft ambient shadow behind glossy black eye buttons */}
              <radialGradient id={eyeSocketId} cx="48%" cy="54%" r="54%">
                <stop offset="52%" stopColor="#B8625F" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#B8625F" stopOpacity="0" />
              </radialGradient>

              {/* Solid glossy black vinyl eyes */}
              <radialGradient id={eyeOrbGradId} cx="36%" cy="28%" r="74%">
                <stop offset="0%" stopColor="#352F36" />
                <stop offset="44%" stopColor="#141116" />
                <stop offset="100%" stopColor="#040406" />
              </radialGradient>

              {/* Matching blush-peach top-down upper eyelid curtain */}
              <linearGradient id={eyelidGradId} x1="30%" y1="0%" x2="70%" y2="100%">
                <stop offset="0%" stopColor="#FFE4DF" />
                <stop offset="62%" stopColor="#F9CECA" />
                <stop offset="100%" stopColor="#EEACA6" />
              </linearGradient>
            </defs>

            {/* 1. Axolotl Tail curving behind right hip & foot */}
            <motion.g
              style={
                reducedMotion
                  ? undefined
                  : {
                      rotate: tailWagDeg,
                      transformOrigin: '136px 176px',
                    }
              }
            >
              {/* Scalloped coral dorsal tail fin */}
              <path
                d="M140 151 C148 148 156 150 162 155 C169 154 176 156 182 160 C189 160 197 161 203 166 C198 174 185 180 142 174 Z"
                fill={`url(#${tailFinGradId})`}
              />
              {/* Smooth curved blush-peach tail blade */}
              <path
                d="M138 164 C156 164 186 166 205 166 C209 166 209 175 198 186 C183 199 156 201 136 196 Z"
                fill={`url(#${tailSkinGradId})`}
              />
              {/* Tail ridge soft highlight */}
              <path
                d="M150 191 C170 194 190 187 200 172"
                stroke="#FFF0EE"
                strokeWidth="2.4"
                strokeLinecap="round"
                opacity="0.52"
                fill="none"
              />
            </motion.g>

            {/* 2. Stubby Legs & Grounded Feet */}
            <g>
              <path d={AXOLOTL_LEGS_PATH} fill={`url(#${legsGradId})`} />
              {/* Subtle toe highlight & foot sole crease */}
              <ellipse cx="86" cy="204" rx="11" ry="4.2" fill="#FFF1EE" opacity="0.46" />
              <ellipse cx="134" cy="204" rx="11" ry="4.2" fill="#FFF1EE" opacity="0.46" />
              <path
                d="M72 208 Q88 212 100 207 M120 207 Q132 212 148 208"
                stroke="#C97F7A"
                strokeWidth="1.4"
                strokeLinecap="round"
                opacity="0.4"
                fill="none"
              />
            </g>

            {/* 3. Cozy Coral-Pink Pullover Hoodie */}
            <g>
              {/* Main hoodie body */}
              <g clipPath={`url(#${clipHoodieId})`}>
                <path d={HOODIE_TORSO_PATH} fill={`url(#${hoodieGradId})`} />
                {/* Soft shoulder & chest clay highlight */}
                <ellipse cx="96" cy="136" rx="46" ry="30" fill="#FFA4AD" opacity="0.34" />
                {/* Bottom ribbed hoodie hem shadow */}
                <path
                  d="M62 177 Q110 186 158 177"
                  stroke="#B83E4F"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  opacity="0.3"
                  fill="none"
                />
                {/* Soft cast shadow beneath folded collar */}
                <path
                  d="M66 124 Q110 144 154 124 L154 134 Q110 152 66 134 Z"
                  fill="#B83E4F"
                  opacity="0.22"
                />
              </g>

              {/* Soft blush-peach neck inside collar */}
              <path
                d="M91 105 L129 105 L125 129 Q110 137 95 129 Z"
                fill={`url(#${neckGradId})`}
              />

              {/* Folded cozy hoodie collar (left & right overlapping V-cowl) */}
              <path
                d="M63 114 C61 105 74 101 89 103 C93 112 98 122 108 131 C90 132 69 128 63 114 Z"
                fill={`url(#${hoodieCollarGradId})`}
              />
              <path
                d="M157 114 C159 105 146 101 131 103 C127 112 122 122 112 131 C130 132 151 128 157 114 Z"
                fill={`url(#${hoodieCollarGradId})`}
              />
              {/* Collar overlap fold rim */}
              <path
                d="M67 114 C75 123 91 126 108 130 M153 114 C145 123 129 126 112 130"
                stroke="#C14858"
                strokeWidth="1.6"
                strokeLinecap="round"
                opacity="0.45"
                fill="none"
              />
              <path
                d="M69 108 C79 106 87 109 94 118 M151 108 C141 106 133 109 126 118"
                stroke="#FFB2B9"
                strokeWidth="2.0"
                strokeLinecap="round"
                opacity="0.52"
                fill="none"
              />

              {/* Front Kangaroo Pocket */}
              <path
                d="M84 150 Q110 153 136 150 L144 173 C145 178 139 180 110 180 C81 180 75 178 76 173 Z"
                fill={`url(#${hoodiePocketGradId})`}
              />
              {/* Kangaroo pocket top seam & bottom lip shadow */}
              <path
                d="M85 151 Q110 154 135 151"
                stroke="#FFB2BA"
                strokeWidth="1.8"
                strokeLinecap="round"
                opacity="0.6"
                fill="none"
              />
              <path
                d="M77 174 C79 179 92 180 110 180 C128 180 141 179 143 174"
                stroke="#BA3F50"
                strokeWidth="2.0"
                strokeLinecap="round"
                opacity="0.42"
                fill="none"
              />

              {/* Left sleeve & cuff tucked into kangaroo pocket */}
              <path
                d="M66 121 C54 126 48 142 52 156 C55 166 67 171 79 170 L84 156 C76 153 71 146 70 135 Z"
                fill={`url(#${hoodieSleeveLGradId})`}
              />
              {/* Left ribbed cuff tucked into pocket slit */}
              <path
                d="M72 153 C77 151 83 153 86 157 L81 171 C75 171 70 168 68 162 Z"
                fill="#E86575"
              />
              <path
                d="M85 154 L79 172"
                stroke="#B53849"
                strokeWidth="2.2"
                strokeLinecap="round"
                opacity="0.58"
              />

              {/* Right sleeve & cuff tucked into kangaroo pocket */}
              <path
                d="M154 121 C166 126 172 142 168 156 C165 166 153 171 141 170 L136 156 C144 153 149 146 150 135 Z"
                fill={`url(#${hoodieSleeveRGradId})`}
              />
              {/* Right ribbed cuff tucked into pocket slit */}
              <path
                d="M148 153 C143 151 137 153 134 157 L139 171 C145 171 150 168 152 162 Z"
                fill="#E86575"
              />
              <path
                d="M135 154 L141 172"
                stroke="#B53849"
                strokeWidth="2.2"
                strokeLinecap="round"
                opacity="0.58"
              />

              {/* Twin Vertical Hoodie Drawstrings with Rounded Knot Bulbs */}
              <g>
                {/* Soft drop shadow on chest behind drawstrings */}
                <path
                  d="M91.5 123 L91.5 154 M130.5 123 L130.5 154"
                  stroke="#BA3E4F"
                  strokeWidth="6.4"
                  strokeLinecap="round"
                  opacity="0.22"
                />
                {/* Left drawstring cord + twin knot beads */}
                <rect x="88" y="121" width="5.6" height="27" rx="2.8" fill={`url(#${cordGradId})`} />
                <ellipse cx="90.8" cy="147.2" rx="3.9" ry="2.6" fill={`url(#${cordGradId})`} />
                <ellipse cx="90.8" cy="151.4" rx="3.4" ry="2.5" fill={`url(#${cordGradId})`} />

                {/* Right drawstring cord + twin knot beads */}
                <rect x="126.4" y="121" width="5.6" height="27" rx="2.8" fill={`url(#${cordGradId})`} />
                <ellipse cx="129.2" cy="147.2" rx="3.9" ry="2.6" fill={`url(#${cordGradId})`} />
                <ellipse cx="129.2" cy="151.4" rx="3.4" ry="2.5" fill={`url(#${cordGradId})`} />
              </g>
            </g>

            {/* 4. Wide Blush-Peach Head + 3 Pairs of Feathery Coral Gills */}
            <motion.g
              style={
                reducedMotion
                  ? undefined
                  : {
                      x: headShiftX,
                      y: headShiftY,
                    }
              }
            >
              {/* Left 3 Feathery Coral-Pink Gills */}
              <motion.g
                style={
                  reducedMotion
                    ? undefined
                    : {
                        rotate: leftGillRotate,
                        transformOrigin: '58px 68px',
                      }
                }
              >
                {/* Upper-left stalk */}
                <path
                  d="M64 49 C58 34 49 16 40 14 C35 13 33 21 37 31 C33 31 32 37 37 44 C35 47 40 54 55 58 Z"
                  fill={`url(#${gillLGradId})`}
                />
                {/* Middle-left stalk */}
                <path
                  d="M57 58 C46 47 29 36 20 38 C15 39 16 48 23 55 C20 57 22 63 30 66 C28 70 36 74 54 71 Z"
                  fill={`url(#${gillLGradId})`}
                />
                {/* Lower-left stalk */}
                <path
                  d="M55 72 C41 69 22 66 13 71 C9 74 13 83 22 86 C21 90 28 93 36 91 C38 96 47 96 59 87 Z"
                  fill={`url(#${gillLGradId})`}
                />
                {/* Subtle upper ridge sheen on left gills */}
                <path
                  d="M41 18 C46 25 51 35 55 45 M22 41 C31 44 41 50 49 58 M16 74 C26 73 37 74 48 77"
                  stroke="#FFB4BB"
                  strokeWidth="2.0"
                  strokeLinecap="round"
                  opacity="0.54"
                  fill="none"
                />
              </motion.g>

              {/* Right 3 Feathery Coral-Pink Gills */}
              <motion.g
                style={
                  reducedMotion
                    ? undefined
                    : {
                        rotate: rightGillRotate,
                        transformOrigin: '162px 68px',
                      }
                }
              >
                {/* Upper-right stalk */}
                <path
                  d="M156 49 C162 34 171 16 180 14 C185 13 187 21 183 31 C187 31 188 37 183 44 C185 47 180 54 165 58 Z"
                  fill={`url(#${gillRGradId})`}
                />
                {/* Middle-right stalk */}
                <path
                  d="M163 58 C174 47 191 36 200 38 C205 39 204 48 197 55 C200 57 198 63 190 66 C192 70 184 74 166 71 Z"
                  fill={`url(#${gillRGradId})`}
                />
                {/* Lower-right stalk */}
                <path
                  d="M165 72 C179 69 198 66 207 71 C211 74 207 83 198 86 C199 90 192 93 184 91 C182 96 173 96 161 87 Z"
                  fill={`url(#${gillRGradId})`}
                />
                {/* Subtle upper ridge sheen on right gills */}
                <path
                  d="M179 18 C174 25 169 35 165 45 M198 41 C189 44 179 50 171 58 M204 74 C194 73 183 74 172 77"
                  stroke="#FFB4BB"
                  strokeWidth="2.0"
                  strokeLinecap="round"
                  opacity="0.54"
                  fill="none"
                />
              </motion.g>

              {/* Soft ambient occlusion where gills join the sides of the head */}
              <ellipse cx="56" cy="70" rx="6" ry="18" fill="#CE646D" opacity="0.22" />
              <ellipse cx="164" cy="70" rx="6" ry="18" fill="#CE646D" opacity="0.22" />

              {/* Wide Squishy Blush-Peach Head */}
              <g clipPath={`url(#${clipHeadId})`}>
                <path d={AXOLOTL_HEAD_PATH} fill={`url(#${skinGradId})`} />
                <ellipse cx="106" cy="48" rx="46" ry="26" fill={`url(#${crownGlowId})`} />
                <path
                  d="M66 50 C76 34 94 31 112 31"
                  stroke="#FFF7F5"
                  strokeWidth="5.2"
                  strokeLinecap="round"
                  opacity="0.46"
                  fill="none"
                />
                <path d={AXOLOTL_HEAD_PATH} fill={`url(#${chinShadeId})`} />
              </g>

              {/* 5. 3D Facial Plane (Glossy Black Eyes, Catchlights, Blink Eyelids & Cute Smile) */}
              <motion.g
                className="sakala-saka-face-look"
                style={
                  reducedMotion
                    ? undefined
                    : {
                        x: faceTranslateX,
                        y: faceTranslateY,
                        scaleY: faceScaleY,
                        transformOrigin: '110px 76px',
                      }
                }
              >
                {/* Rosy coral cheek blushes during celebration bursts */}
                {showRosyCheeks && (
                  <>
                    <ellipse cx="69" cy="89" rx="9.5" ry="5.5" fill="#F67283" opacity="0.46" />
                    <ellipse cx="151" cy="89" rx="9.5" ry="5.5" fill="#F67283" opacity="0.46" />
                  </>
                )}

                {/* Subtle matte clay eye sockets */}
                <ellipse cx="82" cy="77.2" rx="13.2" ry="14.6" fill={`url(#${eyeSocketId})`} />
                <ellipse cx="138" cy="77.2" rx="13.2" ry="14.6" fill={`url(#${eyeSocketId})`} />

                {/* Expressive ^ ^ happy squint arcs during celebration bursts */}
                {showHappySquint && (
                  <g className="sakala-saka-happy-eyes">
                    <path
                      d="M71 79 C75.5 66, 88.5 66, 93 79"
                      stroke="#23191B"
                      strokeWidth="4.4"
                      strokeLinecap="round"
                      fill="none"
                    />
                    <path
                      d="M127 79 C131.5 66, 144.5 66, 149 79"
                      stroke="#23191B"
                      strokeWidth="4.4"
                      strokeLinecap="round"
                      fill="none"
                    />
                  </g>
                )}

                {/* Left Glossy Black Eye + Catchlight + Top-Down Eyelid Curtain */}
                <motion.g
                  style={
                    reducedMotion
                      ? {
                          scale: compactEyeScale,
                          opacity: showHappySquint ? 0 : 1,
                          transformOrigin: '82px 75.5px',
                        }
                      : {
                          scaleX: leftEyeScaleX,
                          scale: compactEyeScale,
                          opacity: showHappySquint ? 0 : 1,
                          transformOrigin: '82px 75.5px',
                        }
                  }
                >
                  <ellipse cx="82" cy="75.5" rx="11.4" ry="13.0" fill={`url(#${eyeOrbGradId})`} />
                  <g clipPath={`url(#${clipEyeLId})`}>
                    <motion.g
                      style={
                        reducedMotion
                          ? undefined
                          : { x: eyeGazeX, y: eyeGazeY }
                      }
                    >
                      {/* Crisp white specular catchlight matching the photo */}
                      <ellipse
                        cx="78.2"
                        cy="70.6"
                        rx="3.1"
                        ry="2.5"
                        transform="rotate(-18 78.2 70.6)"
                        fill="#FFFFFF"
                        opacity="0.98"
                      />
                      <ellipse
                        cx="85.2"
                        cy="82.4"
                        rx="3.8"
                        ry="1.7"
                        fill="#A9A2B0"
                        opacity="0.16"
                      />
                    </motion.g>

                    {/* True Top-Down Matching-Skin Upper Eyelid Curtain */}
                    <motion.g
                      className="sakala-clay-eyelid"
                      style={{ y: reducedMotion ? getBaseLidY(mood) : eyelidY }}
                    >
                      <path
                        d="M68 58 H96 V89 Q82 94 68 89 Z"
                        fill={`url(#${eyelidGradId})`}
                      />
                      <path
                        d="M69 88.6 Q82 93.4 95 88.6"
                        stroke="#CE7D78"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        fill="none"
                        opacity="0.86"
                      />
                    </motion.g>
                  </g>
                </motion.g>

                {/* Right Glossy Black Eye + Catchlight + Top-Down Eyelid Curtain */}
                <motion.g
                  style={
                    reducedMotion
                      ? {
                          scale: compactEyeScale,
                          opacity: showHappySquint ? 0 : 1,
                          transformOrigin: '138px 75.5px',
                        }
                      : {
                          scaleX: rightEyeScaleX,
                          scale: compactEyeScale,
                          opacity: showHappySquint ? 0 : 1,
                          transformOrigin: '138px 75.5px',
                        }
                  }
                >
                  <ellipse cx="138" cy="75.5" rx="11.4" ry="13.0" fill={`url(#${eyeOrbGradId})`} />
                  <g clipPath={`url(#${clipEyeRId})`}>
                    <motion.g
                      style={
                        reducedMotion
                          ? undefined
                          : { x: eyeGazeX, y: eyeGazeY }
                      }
                    >
                      <ellipse
                        cx="134.2"
                        cy="70.6"
                        rx="3.1"
                        ry="2.5"
                        transform="rotate(-18 134.2 70.6)"
                        fill="#FFFFFF"
                        opacity="0.98"
                      />
                      <ellipse
                        cx="141.2"
                        cy="82.4"
                        rx="3.8"
                        ry="1.7"
                        fill="#A9A2B0"
                        opacity="0.16"
                      />
                    </motion.g>

                    {/* True Top-Down Matching-Skin Upper Eyelid Curtain */}
                    <motion.g
                      className="sakala-clay-eyelid"
                      style={{ y: reducedMotion ? getBaseLidY(mood) : eyelidY }}
                    >
                      <path
                        d="M124 58 H152 V89 Q138 94 124 89 Z"
                        fill={`url(#${eyelidGradId})`}
                      />
                      <path
                        d="M125 88.6 Q138 93.4 151 88.6"
                        stroke="#CE7D78"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        fill="none"
                        opacity="0.86"
                      />
                    </motion.g>
                  </g>
                </motion.g>

                {/* Cute Minimal Centered Smile */}
                <path
                  d={smilePath}
                  stroke="#23191B"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              </motion.g>
            </motion.g>
          </svg>
        </motion.div>
      </div>
      <div className="sakala-clay-mascot-shadow" />
    </motion.div>
  );

  const stateClasses = [
    'sakala-clay-mascot-wrap',
    isCompact ? 'is-compact' : '',
    mood === 'calm' ? 'is-calm' : '',
    mood === 'celebrate' ? 'is-celebrate' : '',
    mood === 'nudge' ? 'is-nudge' : '',
    locomotion !== 'settle' && !isHoveredOrFocused ? `is-locomotion-${locomotion}` : '',
    paused ? 'is-paused' : '',
    reducedMotion ? 'is-reduced' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if (onTap) {
    return (
      <button
        type="button"
        data-mood={mood}
        data-locomotion={reducedMotion || paused || isHoveredOrFocused ? 'settle' : locomotion}
        className={`${stateClasses} is-interactive`}
        style={{
          width: Math.max(44, widthPx),
          height: Math.max(44, heightPx + shadowReservePx),
        }}
        aria-label={ariaLabel}
        onPointerEnter={() => setIsHoveredOrFocused(true)}
        onPointerLeave={() => {
          setIsHoveredOrFocused(false);
          handlePressReleaseWithoutClick();
        }}
        onPointerDown={handlePressDown}
        onPointerCancel={handlePressReleaseWithoutClick}
        onFocus={() => setIsHoveredOrFocused(true)}
        onBlur={() => setIsHoveredOrFocused(false)}
        onClick={onTap}
      >
        {svgContent}
      </button>
    );
  }

  return (
    <div
      data-mood={mood}
      data-locomotion={reducedMotion || paused ? 'settle' : locomotion}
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
