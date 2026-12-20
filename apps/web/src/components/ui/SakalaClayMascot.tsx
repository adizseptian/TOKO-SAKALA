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
 * Pixel-accurate 5-lobe cloud perimeter sampled from the 3D clay mascot,
 * preserving all 5 distinct indentations/valleys, left cheek protrusion,
 * steep asymmetric crown, and dual lower pillows.
 */
const CLOUD_BODY_PATH =
  'M104 10' +
  'C126 10 144 21 156 36.5' +
  'C182 40 210 61 210 91' +
  'C210 107 204 120 195.5 128.5' +
  'C202 152 190 197 152 197' +
  'C132 197 121 189.5 112 189.5' +
  'C102 189.5 92 197.5 76 197.5' +
  'C40 197.5 23 166 24 139' +
  'C14 130 10 119 10 107' +
  'C10 85 22 69 41 58' +
  'C47 29 74 10 104 10Z';

type LookBeat = {
  x: number;
  y: number;
  holdMs: number;
};

const NATURAL_LOOK_BEATS: readonly LookBeat[] = [
  { x: 0.4, y: -0.6, holdMs: 1450 },  // Calm eye contact with user
  { x: 8.8, y: -1.2, holdMs: 1600 },  // Smooth curious turn right
  { x: -8.6, y: -4.8, holdMs: 1800 }, // Wide sweep up-left toward bubble
  { x: 0.2, y: -0.4, holdMs: 1550 },  // Settle back center
  { x: 1.6, y: -6.2, holdMs: 1450 },  // Gentle upward look
  { x: 9.2, y: -1.0, holdMs: 1650 },  // Deep right glance
  { x: -5.2, y: 3.6, holdMs: 1400 },  // Gentle peek down-left
];

const CURIOUS_LOOK_BEATS: readonly LookBeat[] = [
  { x: -7.4, y: -2.0, holdMs: 1350 },
  { x: 8.4, y: -1.6, holdMs: 1450 },
  { x: -1.0, y: 3.4, holdMs: 1200 },
  { x: 4.5, y: -5.4, holdMs: 1500 },
  { x: 0.2, y: -0.5, holdMs: 1400 },
];

const CELEBRATE_LOOK_BEATS: readonly LookBeat[] = [
  { x: 0.0, y: -2.2, holdMs: 1250 },
  { x: 5.8, y: -4.2, holdMs: 1150 },
  { x: -5.8, y: -4.2, holdMs: 1150 },
  { x: 0.0, y: -1.2, holdMs: 1600 },
];

const CALM_LOOK_BEATS: readonly LookBeat[] = [
  { x: 0.0, y: -0.3, holdMs: 2200 },
  { x: 2.0, y: -0.9, holdMs: 1950 },
  { x: -2.0, y: -0.7, holdMs: 2050 },
  { x: 0.0, y: 0.2, holdMs: 2200 },
];

const NUDGE_LOOK_BEATS: readonly LookBeat[] = [
  { x: 5.0, y: 1.2, holdMs: 1450 },
  { x: 0.4, y: -0.8, holdMs: 1450 },
  { x: -4.6, y: -2.8, holdMs: 1350 },
  { x: 5.4, y: 2.0, holdMs: 1400 },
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
  return mood === 'calm' ? -39.5 : -53;
}

/**
 * Custom 3D Soft-Touch Clay Cloud Mascot ("SAKA")
 * Sculpted 5-lobe cloud shading, spherical 3D foreshortening, true top-down
 * upper eyelid curtain blinking (including occasional double-blinks),
 * and distinct live facial expressions across all 5 emotional states.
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
  const clipBodyId = `${uid}-cloud-clip`;
  const clipEyeLId = `${uid}-eye-l-clip`;
  const clipEyeRId = `${uid}-eye-r-clip`;

  const baseGradId = `${uid}-base`;
  const crownGlowId = `${uid}-crown`;
  const specularRimId = `${uid}-spec-rim`;
  const leftPuffGlowId = `${uid}-left-puff`;
  const rightShoulderGlowId = `${uid}-right-shoulder`;
  const pinkBellyGlowId = `${uid}-pink-belly`;
  const leftBellyLavenderId = `${uid}-left-belly`;
  const ambientShadeId = `${uid}-ambient-shade`;
  const softCreaseId = `${uid}-soft-crease`;
  const eyeContactId = `${uid}-eye-contact`;
  const scleraGradId = `${uid}-sclera`;
  const pupilGradId = `${uid}-pupil`;
  const pupilLowerGlossId = `${uid}-pupil-gloss`;
  const eyelidGradId = `${uid}-eyelid`;

  const widthPx = size;
  const heightPx = Math.round((size * 210) / 220);
  const isCompact = size <= 68;
  const shadowReservePx = isCompact ? 8 : 14;
  const compactEyeScale = isCompact ? 1.07 : 1;
  const pupilMoodScale = mood === 'curious' ? 1.07 : mood === 'calm' ? 0.96 : 1;

  const [happyEyesActive, setHappyEyesActive] = useState(mood === 'celebrate');

  // Autonomous organic look targets (-10..10 X, -7..7 Y)
  const autoLookX = useMotionValue(mood === 'calm' ? 0 : 0.4);
  const autoLookY = useMotionValue(mood === 'calm' ? -0.3 : -0.6);
  const pointerFollowX = useMotionValue(0);
  const pointerFollowY = useMotionValue(0);

  // Eyes lead first (snappy settle without overshoot jitter)
  const fastEyeX = useSpring(autoLookX, { stiffness: 175, damping: 22, mass: 0.55 });
  const fastEyeY = useSpring(autoLookY, { stiffness: 175, damping: 22, mass: 0.55 });

  // Head/face plane glides smoothly ~140ms after eyes like a 3D ball turn
  const slowHeadX = useSpring(autoLookX, { stiffness: 70, damping: 16, mass: 1.05 });
  const slowHeadY = useSpring(autoLookY, { stiffness: 70, damping: 16, mass: 1.05 });

  // Cloud body weight-shift trails gently behind head turn
  const bodyFollowX = useSpring(autoLookX, { stiffness: 48, damping: 15, mass: 1.38 });
  const bodyFollowY = useSpring(autoLookY, { stiffness: 48, damping: 15, mass: 1.38 });

  // Pupils travel freely inside curved sclera domes
  const pupilTranslateX = useTransform(
    [fastEyeX, pointerFollowX],
    ([ax, px]) => (ax as number) * 0.42 + (px as number) * 0.65,
  );
  const pupilTranslateY = useTransform(
    [fastEyeY, pointerFollowY],
    ([ay, py]) => (ay as number) * 0.44 + (py as number) * 0.62,
  );

  // 3D face plane shifts wide across the sculpted cloud dome
  const faceTranslateX = useTransform(
    [slowHeadX, pointerFollowX],
    ([ax, px]) => (ax as number) * 1.15 + (px as number) * 0.95,
  );
  const faceTranslateY = useTransform(
    [slowHeadY, pointerFollowY],
    ([ay, py]) => (ay as number) * 1.02 + (py as number) * 0.8,
  );

  // Spherical 3D foreshortening on eyeballs when SAKA turns left or right
  const leftEyeScaleX = useTransform(faceTranslateX, (fx) =>
    Math.max(0.84, Math.min(1.04, 1 + fx * 0.012)),
  );
  const rightEyeScaleX = useTransform(faceTranslateX, (fx) =>
    Math.max(0.84, Math.min(1.04, 1 - fx * 0.012)),
  );
  const faceScaleY = useTransform(faceTranslateY, (fy) =>
    Math.max(0.92, Math.min(1.02, 1 - Math.abs(fy) * 0.009)),
  );

  // Body leans lightly with momentum + expressive mood posture bias
  const moodTiltBias = mood === 'curious' ? 2.4 : mood === 'nudge' ? -1.8 : 0;
  const bodyTranslateX = useTransform(
    [bodyFollowX, pointerFollowX],
    ([ax, px]) => (ax as number) * 0.36 + (px as number) * 0.38,
  );
  const bodyTranslateY = useTransform(
    [bodyFollowY, pointerFollowY],
    ([ay, py]) => (ay as number) * 0.34 + (py as number) * 0.34,
  );
  const bodyRotateDeg = useTransform(
    [bodyFollowX, pointerFollowX],
    ([ax, px]) => (ax as number) * 0.38 + (px as number) * 0.48 + moodTiltBias,
  );
  const bodySquashX = useTransform(bodyFollowY, (ay) => 1 + (ay > 0 ? ay * 0.0045 : -Math.abs(ay) * 0.003));
  const bodySquashY = useTransform(bodyFollowY, (ay) => 1 - (ay > 0 ? ay * 0.0045 : -Math.abs(ay) * 0.003));

  // True top-down upper eyelid curtain (0 = closed, -53 = wide open, -39.5 = calm hooded)
  const eyelidY = useMotionValue(getBaseLidY(mood));
  const tapScaleX = useMotionValue(1);
  const tapScaleY = useMotionValue(1);
  const tapOffsetY = useMotionValue(0);
  const tapRotateDeg = useMotionValue(0);
  const patrolX = useMotionValue(0);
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
      // Hold attentive center-front gaze through arrival landing, then glance toward bubble
      autoLookX.set(1.2);
      autoLookY.set(-0.6);

      initTimerId = window.setTimeout(() => {
        if (cancelled) return;
        autoLookX.set(-7.6);
        autoLookY.set(-4.6);
      }, 960);
    } else if (mood === 'celebrate') {
      autoLookX.set(0);
      autoLookY.set(-2.6);
      setHappyEyesActive(true);
      animate(tapScaleX, [1, 1.1, 0.93, 1.03, 1], { duration: 0.48, ease: [0.22, 1, 0.36, 1] });
      animate(tapScaleY, [1, 0.89, 1.09, 0.97, 1], { duration: 0.48, ease: [0.22, 1, 0.36, 1] });
      animate(tapOffsetY, [0, 4, -9, 1, 0], { duration: 0.48, ease: [0.22, 1, 0.36, 1] });
      if (celebrateTimerRef.current !== null) window.clearTimeout(celebrateTimerRef.current);
      celebrateTimerRef.current = window.setTimeout(() => {
        if (!cancelled) setHappyEyesActive(false);
      }, 1500);
    } else if (mood === 'nudge') {
      autoLookX.set(4.8);
      autoLookY.set(1.6);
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
    autoLookX.set(mood === 'nudge' ? 5.0 : -7.2);
    autoLookY.set(-4.5);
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
      await animate(eyelidY, -1.5, { duration: closeDuration, ease: [0.4, 0, 1, 1] });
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
    const tiltDir = tapKey % 2 === 0 ? -4.5 : 4.5;
    const hopHeight = mood === 'celebrate' ? -11 : -8.5;
    const openY = getBaseLidY(mood);

    animate(tapScaleX, [1, 1.11, 0.93, 1.025, 1], { duration: 0.44, ease: [0.22, 1, 0.36, 1] });
    animate(tapScaleY, [1, 0.87, 1.08, 0.975, 1], { duration: 0.44, ease: [0.22, 1, 0.36, 1] });
    animate(tapOffsetY, [0, 5, hopHeight, 2, 0], { duration: 0.44, ease: [0.22, 1, 0.36, 1] });
    animate(tapRotateDeg, [0, tiltDir, -tiltDir * 0.35, 0], { duration: 0.44, ease: [0.22, 1, 0.36, 1] });

    if (mood === 'celebrate') {
      setHappyEyesActive(true);
      if (celebrateTimerRef.current !== null) window.clearTimeout(celebrateTimerRef.current);
      celebrateTimerRef.current = window.setTimeout(() => setHappyEyesActive(false), 1250);
    }

    if (!lookTarget) {
      autoLookX.set(mood === 'celebrate' ? 0 : -6.8);
      autoLookY.set(-4.6);
    }

    void (async () => {
      await animate(eyelidY, -1.5, { duration: 0.06, ease: 'easeIn' });
      await animate(eyelidY, openY, { duration: 0.13, ease: [0.22, 1, 0.36, 1] });
    })();
  }, [tapKey, mood, lookTarget, reducedMotion, tapScaleX, tapScaleY, tapOffsetY, tapRotateDeg, autoLookX, autoLookY, eyelidY]);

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
        animate(patrolX, [0, 3.2, 0], { duration: 0.9, ease: [0.22, 1, 0.36, 1] });
        animate(tapOffsetY, [0, -2.5, 0], { duration: 0.9, ease: [0.22, 1, 0.36, 1] });
        animate(tapRotateDeg, [0, 3.2, 0], { duration: 0.9, ease: [0.22, 1, 0.36, 1] });
        if (!lookTarget) {
          autoLookX.set(6.2);
          autoLookY.set(0.8);
        }
        timerId = window.setTimeout(runPatrolCycle, 4200);
        return;
      }

      // 'patrol': playful 3-step stroll forward, settle calmly, then step back
      const strideSpan = isCompact ? 8 : 12;
      animate(patrolX, [0, strideSpan * 0.45, strideSpan, strideSpan, strideSpan * 0.5, 0], {
        duration: 2.3,
        times: [0, 0.22, 0.46, 0.66, 0.84, 1],
        ease: [0.22, 1, 0.36, 1],
      });
      animate(tapOffsetY, [0, -3.2, 0.6, -2.6, 0, -2.8, 0], {
        duration: 2.3,
        times: [0, 0.14, 0.32, 0.46, 0.68, 0.84, 1],
        ease: [0.22, 1, 0.36, 1],
      });
      animate(tapRotateDeg, [0, 3.4, -2.2, 0, -3.0, 1.8, 0], {
        duration: 2.3,
        times: [0, 0.18, 0.38, 0.56, 0.78, 0.9, 1],
        ease: [0.22, 1, 0.36, 1],
      });
      if (!lookTarget) {
        autoLookX.set(6.4);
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

  const showRosyCheeks = mood === 'celebrate' || happyEyesActive;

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
            viewBox="0 0 220 210"
            width={widthPx}
            height={heightPx}
            className="sakala-clay-mascot-svg"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <clipPath id={clipBodyId}>
                <path d={CLOUD_BODY_PATH} />
              </clipPath>
              <clipPath id={clipEyeLId}>
                <ellipse cx="84.5" cy="90" rx="18.6" ry="25.2" />
              </clipPath>
              <clipPath id={clipEyeRId}>
                <ellipse cx="140.5" cy="90.5" rx="18.6" ry="25.2" />
              </clipPath>

              {/* Soft matte pastel sky-blue -> periwinkle -> cotton-candy pink gradient */}
              <linearGradient id={baseGradId} x1="14%" y1="8%" x2="88%" y2="94%">
                <stop offset="0%" stopColor="#B4E7FF" />
                <stop offset="28%" stopColor="#72CBFA" />
                <stop offset="56%" stopColor="#A9B7F7" />
                <stop offset="78%" stopColor="#E4ACD9" />
                <stop offset="100%" stopColor="#FCAED1" />
              </linearGradient>

              {/* Upper dome airy sky highlight */}
              <radialGradient id={crownGlowId} cx="45%" cy="19%" r="54%" fx="41%" fy="13%">
                <stop offset="0%" stopColor="#E0F5FF" stopOpacity="0.96" />
                <stop offset="50%" stopColor="#94DAFC" stopOpacity="0.54" />
                <stop offset="100%" stopColor="#72CBFA" stopOpacity="0" />
              </radialGradient>

              {/* Delicate upper-left porcelain specular rim highlight */}
              <linearGradient id={specularRimId} x1="10%" y1="5%" x2="72%" y2="58%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.68" />
                <stop offset="45%" stopColor="#DFF4FF" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#DFF4FF" stopOpacity="0" />
              </linearGradient>

              {/* Left outer cyan cheek puff */}
              <radialGradient id={leftPuffGlowId} cx="16%" cy="54%" r="44%" fx="14%" fy="50%">
                <stop offset="0%" stopColor="#5AC0F6" stopOpacity="0.92" />
                <stop offset="60%" stopColor="#70C9F9" stopOpacity="0.38" />
                <stop offset="100%" stopColor="#70C9F9" stopOpacity="0" />
              </radialGradient>

              {/* Right shoulder airy pastel transition */}
              <radialGradient id={rightShoulderGlowId} cx="76%" cy="42%" r="48%">
                <stop offset="0%" stopColor="#BEE9FF" stopOpacity="0.58" />
                <stop offset="58%" stopColor="#AEB9F6" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#AEB9F6" stopOpacity="0" />
              </radialGradient>

              {/* Lower-left periwinkle-lilac pillow */}
              <radialGradient id={leftBellyLavenderId} cx="34%" cy="78%" r="48%">
                <stop offset="0%" stopColor="#C8A2E4" stopOpacity="0.76" />
                <stop offset="56%" stopColor="#ACAAF2" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#ACAAF2" stopOpacity="0" />
              </radialGradient>

              {/* Lower-right cotton-candy pink subsurface bounce */}
              <radialGradient id={pinkBellyGlowId} cx="68%" cy="75%" r="54%">
                <stop offset="0%" stopColor="#F68EC0" stopOpacity="0.92" />
                <stop offset="54%" stopColor="#FBB2D4" stopOpacity="0.56" />
                <stop offset="100%" stopColor="#FBB2D4" stopOpacity="0" />
              </radialGradient>

              {/* Soft inter-lobe valley ambient shade */}
              <radialGradient id={softCreaseId} cx="56%" cy="80%" r="42%">
                <stop offset="0%" stopColor="#DC75A9" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#DC75A9" stopOpacity="0" />
              </radialGradient>

              {/* Soft matte underside depth & bounce */}
              <linearGradient id={ambientShadeId} x1="42%" y1="70%" x2="60%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
                <stop offset="72%" stopColor="#9474BA" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#FCE1EE" stopOpacity="0.34" />
              </linearGradient>

              {/* Down-left ambient occlusion shadow beneath glossy eye spheres */}
              <radialGradient id={eyeContactId} cx="46%" cy="54%" r="52%">
                <stop offset="46%" stopColor="#5870B8" stopOpacity="0.34" />
                <stop offset="82%" stopColor="#5870B8" stopOpacity="0.1" />
                <stop offset="100%" stopColor="#5870B8" stopOpacity="0" />
              </radialGradient>

              {/* Clean 3D porcelain off-white eyeball dome (no muddy dark rim) */}
              <radialGradient id={scleraGradId} cx="36%" cy="28%" r="74%" fx="32%" fy="24%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="62%" stopColor="#FAFCFF" />
                <stop offset="88%" stopColor="#E7EFFA" />
                <stop offset="100%" stopColor="#D3E0F2" />
              </radialGradient>

              {/* Glossy obsidian pupil */}
              <radialGradient id={pupilGradId} cx="42%" cy="32%" r="72%">
                <stop offset="0%" stopColor="#2B364A" />
                <stop offset="46%" stopColor="#0D1119" />
                <stop offset="100%" stopColor="#030407" />
              </radialGradient>

              <radialGradient id={pupilLowerGlossId} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#A6C2F5" stopOpacity="0.44" />
                <stop offset="100%" stopColor="#A6C2F5" stopOpacity="0" />
              </radialGradient>

              {/* Sculpted cloud-blue top-down eyelid curtain */}
              <linearGradient id={eyelidGradId} x1="25%" y1="0%" x2="75%" y2="100%">
                <stop offset="0%" stopColor="#A6E3FE" />
                <stop offset="62%" stopColor="#7FD1FB" />
                <stop offset="100%" stopColor="#6DC4F7" />
              </linearGradient>
            </defs>

            {/* Pixel-accurate 5-lobe sculpted cloud volume */}
            <g clipPath={`url(#${clipBodyId})`}>
              <path d={CLOUD_BODY_PATH} fill={`url(#${baseGradId})`} />
              <ellipse cx="102" cy="48" rx="84" ry="54" fill={`url(#${crownGlowId})`} />
              <ellipse cx="42" cy="108" rx="54" ry="52" fill={`url(#${leftPuffGlowId})`} />
              <ellipse cx="170" cy="82" rx="52" ry="48" fill={`url(#${rightShoulderGlowId})`} />
              <ellipse cx="76" cy="160" rx="64" ry="50" fill={`url(#${leftBellyLavenderId})`} />
              <ellipse cx="152" cy="156" rx="68" ry="56" fill={`url(#${pinkBellyGlowId})`} />
              <ellipse cx="122" cy="172" rx="44" ry="38" fill={`url(#${softCreaseId})`} />

              {/* Subtle 4-valley clay crease occlusion so puffs look deeply rounded */}
              <ellipse cx="154" cy="44" rx="18" ry="12" transform="rotate(24 154 44)" fill="#5DA8DF" opacity="0.14" />
              <ellipse cx="48" cy="64" rx="17" ry="11" transform="rotate(-28 48 64)" fill="#5DA8DF" opacity="0.13" />
              <ellipse cx="188" cy="128" rx="16" ry="10" transform="rotate(-14 188 128)" fill="#BE82C6" opacity="0.15" />
              <ellipse cx="112" cy="187" rx="20" ry="9" fill="#B575B8" opacity="0.16" />

              {/* Upper-left specular porcelain rim */}
              <path
                d="M44 62 C51 32 76 14 106 14 C126 14 142 23 153 36"
                stroke={`url(#${specularRimId})`}
                strokeWidth="7.5"
                strokeLinecap="round"
                fill="none"
              />

              {/* Warm rose-coral cheek blushes in celebrate mood */}
              {showRosyCheeks && (
                <>
                  <ellipse cx="52" cy="119" rx="16.5" ry="9.5" fill="#F46AA8" opacity="0.54" />
                  <ellipse cx="170" cy="119" rx="16.5" ry="9.5" fill="#F46AA8" opacity="0.54" />
                </>
              )}
              <path d={CLOUD_BODY_PATH} fill={`url(#${ambientShadeId})`} />
            </g>

            {/* 3D facial plane with spherical foreshortening */}
            <motion.g
              className="sakala-saka-face-look"
              style={
                reducedMotion
                  ? undefined
                  : {
                      x: faceTranslateX,
                      y: faceTranslateY,
                      scaleY: faceScaleY,
                      transformOrigin: '112px 90px',
                    }
              }
            >
              {/* Soft contact shadows beneath eyeballs */}
              <ellipse cx="82.2" cy="93.4" rx="20.4" ry="26.8" fill={`url(#${eyeContactId})`} />
              <ellipse cx="138.2" cy="93.9" rx="20.4" ry="26.8" fill={`url(#${eyeContactId})`} />

              {happyEyesActive && mood === 'celebrate' ? (
                /* Expressive cheerful ^ ^ squint arcs during celebration bursts */
                <g className="sakala-saka-happy-eyes">
                  <path
                    d="M68 97 C73.5 79, 94.5 79, 100 97"
                    stroke="#111827"
                    strokeWidth="6.4"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <path
                    d="M124 97 C129.5 79, 150.5 79, 156 97"
                    stroke="#111827"
                    strokeWidth="6.4"
                    strokeLinecap="round"
                    fill="none"
                  />
                </g>
              ) : (
                <>
                  {/* Left Eyeball + Moving Pupil + True Top-Down Eyelid Curtain */}
                  <motion.g
                    style={
                      reducedMotion
                        ? { scale: compactEyeScale, transformOrigin: '84.5px 90px' }
                        : {
                            scaleX: leftEyeScaleX,
                            scale: compactEyeScale,
                            transformOrigin: '84.5px 90px',
                          }
                    }
                  >
                    <ellipse cx="84.5" cy="90" rx="18.6" ry="25.2" fill={`url(#${scleraGradId})`} />
                    <g clipPath={`url(#${clipEyeLId})`}>
                      <motion.g
                        style={
                          reducedMotion
                            ? undefined
                            : { x: pupilTranslateX, y: pupilTranslateY }
                        }
                      >
                        <g
                          style={{
                            transform: `scale(${pupilMoodScale})`,
                            transformOrigin: '88.6px 92.8px',
                          }}
                        >
                          <ellipse cx="88.6" cy="92.8" rx="9.4" ry="14.5" fill={`url(#${pupilGradId})`} />
                          <ellipse
                            cx="88.6"
                            cy="101.6"
                            rx="5.6"
                            ry="3.6"
                            fill={`url(#${pupilLowerGlossId})`}
                          />
                          {/* Teardrop catchlight + crisp pinpoint spark */}
                          <path
                            d="M84.2 82.8 C86.4 81.8 88.2 84.4 87.3 87.8 C86.6 90.3 84.4 90.8 83.6 88.4 C82.9 86.2 83.1 83.4 84.2 82.8 Z"
                            fill="#FFFFFF"
                            opacity="0.97"
                          />
                          <circle cx="91.4" cy="97.8" r="1.45" fill="#FFFFFF" opacity="0.58" />
                        </g>
                      </motion.g>

                      {/* True Top-Down Upper Eyelid Curtain */}
                      <motion.g
                        className="sakala-clay-eyelid"
                        style={{ y: reducedMotion ? getBaseLidY(mood) : eyelidY }}
                      >
                        <path
                          d="M62 60 H108 V112 Q84.5 120 62 112 Z"
                          fill={`url(#${eyelidGradId})`}
                        />
                        <path
                          d="M63 111.5 Q84.5 119.5 107 111.5"
                          stroke="#59AEE4"
                          strokeWidth="2.1"
                          strokeLinecap="round"
                          fill="none"
                          opacity="0.88"
                        />
                      </motion.g>
                    </g>
                  </motion.g>

                  {/* Right Eyeball + Moving Pupil + True Top-Down Eyelid Curtain */}
                  <motion.g
                    style={
                      reducedMotion
                        ? { scale: compactEyeScale, transformOrigin: '140.5px 90.5px' }
                        : {
                            scaleX: rightEyeScaleX,
                            scale: compactEyeScale,
                            transformOrigin: '140.5px 90.5px',
                          }
                    }
                  >
                    <ellipse cx="140.5" cy="90.5" rx="18.6" ry="25.2" fill={`url(#${scleraGradId})`} />
                    <g clipPath={`url(#${clipEyeRId})`}>
                      <motion.g
                        style={
                          reducedMotion
                            ? undefined
                            : { x: pupilTranslateX, y: pupilTranslateY }
                        }
                      >
                        <g
                          style={{
                            transform: `scale(${pupilMoodScale})`,
                            transformOrigin: '139px 92.8px',
                          }}
                        >
                          <ellipse cx="139.0" cy="92.8" rx="9.4" ry="14.5" fill={`url(#${pupilGradId})`} />
                          <ellipse
                            cx="139.0"
                            cy="101.6"
                            rx="5.6"
                            ry="3.6"
                            fill={`url(#${pupilLowerGlossId})`}
                          />
                          <path
                            d="M134.6 82.8 C136.8 81.8 138.6 84.4 137.7 87.8 C137.0 90.3 134.8 90.8 134.0 88.4 C133.3 86.2 133.5 83.4 134.6 82.8 Z"
                            fill="#FFFFFF"
                            opacity="0.97"
                          />
                          <circle cx="141.8" cy="97.8" r="1.45" fill="#FFFFFF" opacity="0.58" />
                        </g>
                      </motion.g>

                      {/* True Top-Down Upper Eyelid Curtain */}
                      <motion.g
                        className="sakala-clay-eyelid"
                        style={{ y: reducedMotion ? getBaseLidY(mood) : eyelidY }}
                      >
                        <path
                          d="M118 60 H164 V112.5 Q140.5 120.5 118 112.5 Z"
                          fill={`url(#${eyelidGradId})`}
                        />
                        <path
                          d="M119 112 Q140.5 120 163 112"
                          stroke="#59AEE4"
                          strokeWidth="2.1"
                          strokeLinecap="round"
                          fill="none"
                          opacity="0.88"
                        />
                      </motion.g>
                    </g>
                  </motion.g>
                </>
              )}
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
