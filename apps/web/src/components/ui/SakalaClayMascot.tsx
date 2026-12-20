import { useEffect, useId, useRef } from 'react';
import {
  animate,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  type MotionValue,
} from 'motion/react';

export type SakalaMascotMood = 'idle' | 'curious' | 'celebrate' | 'calm' | 'nudge';

export interface SakalaClayMascotProps {
  className?: string;
  size?: number;
  paused?: boolean;
  reducedMotion?: boolean;
  mood?: SakalaMascotMood;
  ariaLabel?: string;
  /** Pointer/touch horizontal look offset (-10..10) */
  gazeX?: MotionValue<number>;
  /** Pointer/touch vertical look offset (-7..7) */
  gazeY?: MotionValue<number>;
  /** Triggered whenever the speech bubble text changes so SAKA glances toward it */
  bubbleKey?: string | number;
  tapKey?: number;
  onTap?: () => void;
}

/**
 * Pixel-accurate 5-lobe cloud perimeter sampled from the uploaded 3D clay mascot
 * (excluding floor drop shadow), preserving all 5 distinct indentations/valleys,
 * left cheek protrusion, steep asymmetric crown, and dual lower pillows.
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

/**
 * Video-calibrated look choreography:
 * Calm attentive holds (~1.3-1.8s) alternating with smooth wide 3D sweeps
 * (up-left bubble glance, attentive center, curious right turn, mendongak upward).
 */
const NATURAL_LOOK_BEATS: readonly LookBeat[] = [
  { x: 0.4, y: -0.6, holdMs: 1450 },  // Calm eye contact with user
  { x: 9.2, y: -1.4, holdMs: 1650 },  // Smooth curious turn right
  { x: -8.6, y: -4.8, holdMs: 1850 }, // Wide sweep up-left toward bubble
  { x: 0.2, y: -0.4, holdMs: 1550 },  // Settle back center
  { x: 1.6, y: -6.4, holdMs: 1500 },  // Mendongak (looking gently upward)
  { x: 9.8, y: -1.0, holdMs: 1700 },  // Deep right glance
  { x: -5.4, y: 3.8, holdMs: 1400 },  // Gentle peek down-left
];

const CURIOUS_LOOK_BEATS: readonly LookBeat[] = [
  { x: -7.8, y: -2.2, holdMs: 1350 },
  { x: 8.8, y: -1.6, holdMs: 1450 },
  { x: -1.2, y: 3.4, holdMs: 1200 },
  { x: 4.5, y: -5.8, holdMs: 1550 },
  { x: 0.2, y: -0.5, holdMs: 1400 },
];

const CELEBRATE_LOOK_BEATS: readonly LookBeat[] = [
  { x: 0.0, y: -2.4, holdMs: 1300 },
  { x: 6.2, y: -4.6, holdMs: 1200 },
  { x: -6.2, y: -4.6, holdMs: 1200 },
  { x: 0.0, y: -1.4, holdMs: 1650 },
];

const CALM_LOOK_BEATS: readonly LookBeat[] = [
  { x: 0.0, y: -0.4, holdMs: 2200 },
  { x: 2.2, y: -1.0, holdMs: 1900 },
  { x: -2.2, y: -0.8, holdMs: 2000 },
  { x: 0.0, y: 0.2, holdMs: 2200 },
];

const NUDGE_LOOK_BEATS: readonly LookBeat[] = [
  { x: 5.2, y: -0.8, holdMs: 1400 },
  { x: 0.4, y: -1.2, holdMs: 1500 },
  { x: -5.0, y: -3.2, holdMs: 1350 },
  { x: 4.8, y: 1.4, holdMs: 1400 },
];

const BLINK_GAP_SEQUENCE_MS = [3100, 4400, 1850, 3800, 4900] as const;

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

/**
 * Custom 3D Soft-Touch Vinyl/Clay Cloud Mascot ("SAKA")
 * Matches the uploaded 5-lobe cloud image silhouette, pastel colors, and 3D eyeballs,
 * driven by video-calibrated eyes-lead-head spring physics and spherical foreshortening.
 */
export function SakalaClayMascot({
  className = '',
  size = 196,
  paused = false,
  reducedMotion = false,
  mood = 'idle',
  ariaLabel = 'Sapa SAKA, maskot TOKO SAKALA',
  gazeX,
  gazeY,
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
  const leftPuffGlowId = `${uid}-left-puff`;
  const rightShoulderGlowId = `${uid}-right-shoulder`;
  const pinkBellyGlowId = `${uid}-pink-belly`;
  const leftBellyLavenderId = `${uid}-left-belly`;
  const ambientShadeId = `${uid}-ambient-shade`;
  const softCreaseId = `${uid}-soft-crease`;
  const scleraGradId = `${uid}-sclera`;
  const pupilGradId = `${uid}-pupil`;
  const pupilLowerGlossId = `${uid}-pupil-gloss`;
  const eyeContactId = `${uid}-eye-contact`;

  const widthPx = size;
  const heightPx = Math.round((size * 210) / 220);
  const isCompact = size <= 96;
  const shadowReservePx = isCompact ? 8 : 14;

  // Autonomous organic look targets (-10..10 X, -7..7 Y)
  const autoLookX = useMotionValue(mood === 'calm' ? 0 : 8.5);
  const autoLookY = useMotionValue(mood === 'calm' ? -0.4 : -1.2);
  const pointerFollowX = useMotionValue(0);
  const pointerFollowY = useMotionValue(0);

  // Eyes lead first (snappy settle without overshoot jitter)
  const fastEyeX = useSpring(autoLookX, { stiffness: 170, damping: 22, mass: 0.55 });
  const fastEyeY = useSpring(autoLookY, { stiffness: 170, damping: 22, mass: 0.55 });

  // Head/face plane glides smoothly ~140ms after eyes like a 3D ball turn
  const slowHeadX = useSpring(autoLookX, { stiffness: 68, damping: 16, mass: 1.05 });
  const slowHeadY = useSpring(autoLookY, { stiffness: 68, damping: 16, mass: 1.05 });

  // Cloud body weight-shift trails gently behind head turn
  const bodyFollowX = useSpring(autoLookX, { stiffness: 46, damping: 15, mass: 1.4 });
  const bodyFollowY = useSpring(autoLookY, { stiffness: 46, damping: 15, mass: 1.4 });

  // Pupils travel freely inside curved sclera domes (constrained nicely by clipPath)
  const pupilTranslateX = useTransform(
    [fastEyeX, pointerFollowX],
    ([ax, px]) => (ax as number) * 0.42 + (px as number) * 0.65,
  );
  const pupilTranslateY = useTransform(
    [fastEyeY, pointerFollowY],
    ([ay, py]) => (ay as number) * 0.44 + (py as number) * 0.62,
  );

  // 3D face plane shifts wide across the sculpted cloud dome (video-matched sweep)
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

  // Body leans lightly opposite/with momentum like weightless cloud physics in video
  const bodyTranslateX = useTransform(
    [bodyFollowX, pointerFollowX],
    ([ax, px]) => (ax as number) * 0.34 + (px as number) * 0.38,
  );
  const bodyTranslateY = useTransform(
    [bodyFollowY, pointerFollowY],
    ([ay, py]) => (ay as number) * 0.32 + (py as number) * 0.34,
  );
  const bodyRotateDeg = useTransform(
    [bodyFollowX, pointerFollowX],
    ([ax, px]) => (ax as number) * 0.36 + (px as number) * 0.48,
  );
  const bodySquashX = useTransform(bodyFollowY, (ay) => 1 + (ay > 0 ? ay * 0.004 : -Math.abs(ay) * 0.003));
  const bodySquashY = useTransform(bodyFollowY, (ay) => 1 - (ay > 0 ? ay * 0.004 : -Math.abs(ay) * 0.003));

  const blinkScaleY = useMotionValue(1);
  const tapScaleX = useMotionValue(1);
  const tapScaleY = useMotionValue(1);
  const tapOffsetY = useMotionValue(0);
  const tapRotateDeg = useMotionValue(0);

  const beatIdxRef = useRef(0);
  const blinkIdxRef = useRef(0);
  const isInitialMountRef = useRef(true);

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

  // Video-matched arrival sweep + calm organic look beats per mood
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
      // On rise from bottom, look slightly right-front then sweep cleanly into center & bubble
      autoLookX.set(8.5);
      autoLookY.set(-1.2);

      initTimerId = window.setTimeout(() => {
        if (cancelled) return;
        autoLookX.set(-6.8);
        autoLookY.set(-4.2);
      }, 520);
    } else if (mood === 'celebrate') {
      autoLookX.set(0);
      autoLookY.set(-3.4);
      animate(tapScaleX, [1, 1.09, 0.94, 1.02, 1], { duration: 0.46, ease: [0.22, 1, 0.36, 1] });
      animate(tapScaleY, [1, 0.9, 1.08, 0.98, 1], { duration: 0.46, ease: [0.22, 1, 0.36, 1] });
      animate(tapOffsetY, [0, 4, -8, 1, 0], { duration: 0.46, ease: [0.22, 1, 0.36, 1] });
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

    scheduleNext(mood === 'idle' ? 1950 : 1200);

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
    if (paused || reducedMotion || bubbleKey === undefined || bubbleKey === '') return;
    autoLookX.set(mood === 'nudge' ? 5.6 : -6.2);
    autoLookY.set(-4.2);
  }, [bubbleKey, mood, paused, reducedMotion, autoLookX, autoLookY]);

  // Natural asymmetric eyelid blinking
  useEffect(() => {
    if (paused || reducedMotion) {
      blinkScaleY.set(1);
      return;
    }

    let timerId = 0;
    let cancelled = false;

    const runBlink = async () => {
      if (cancelled) return;
      await animate(blinkScaleY, 0.06, { duration: 0.065, ease: 'easeIn' });
      if (cancelled) return;
      await animate(blinkScaleY, 1, { duration: 0.13, ease: [0.22, 1, 0.36, 1] });
    };

    const scheduleBlink = () => {
      const waitMs = BLINK_GAP_SEQUENCE_MS[blinkIdxRef.current % BLINK_GAP_SEQUENCE_MS.length];
      blinkIdxRef.current += 1;
      timerId = window.setTimeout(async () => {
        await runBlink();
        if (!cancelled) scheduleBlink();
      }, waitMs);
    };

    scheduleBlink();
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [paused, reducedMotion, blinkScaleY]);

  // Soft clay squish & joyful peek on tap
  useEffect(() => {
    if (tapKey <= 0 || reducedMotion) return;
    const tiltDir = tapKey % 2 === 0 ? -4 : 4;
    const hopHeight = mood === 'celebrate' ? -11 : -8;
    animate(tapScaleX, [1, 1.1, 0.94, 1.02, 1], { duration: 0.42, ease: [0.22, 1, 0.36, 1] });
    animate(tapScaleY, [1, 0.88, 1.07, 0.98, 1], { duration: 0.42, ease: [0.22, 1, 0.36, 1] });
    animate(tapOffsetY, [0, 5, hopHeight, 2, 0], { duration: 0.42, ease: [0.22, 1, 0.36, 1] });
    animate(tapRotateDeg, [0, tiltDir, -tiltDir * 0.35, 0], { duration: 0.42, ease: [0.22, 1, 0.36, 1] });

    autoLookX.set(mood === 'celebrate' ? 0 : -6.6);
    autoLookY.set(-4.6);
    void (async () => {
      await animate(blinkScaleY, 0.08, { duration: 0.06, ease: 'easeIn' });
      await animate(blinkScaleY, 1, { duration: 0.125, ease: [0.22, 1, 0.36, 1] });
    })();
  }, [tapKey, mood, reducedMotion, tapScaleX, tapScaleY, tapOffsetY, tapRotateDeg, autoLookX, autoLookY, blinkScaleY]);

  const svgContent = (
    <motion.div
      className="sakala-clay-mascot-tap"
      style={
        reducedMotion
          ? undefined
          : {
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
              <linearGradient id={baseGradId} x1="14%" y1="8%" x2="86%" y2="92%">
                <stop offset="0%" stopColor="#A9E3FE" />
                <stop offset="28%" stopColor="#72CBFA" />
                <stop offset="56%" stopColor="#A9B7F7" />
                <stop offset="78%" stopColor="#E1ACE0" />
                <stop offset="100%" stopColor="#FBB0D1" />
              </linearGradient>

              {/* Upper dome airy sky highlight */}
              <radialGradient id={crownGlowId} cx="46%" cy="20%" r="54%" fx="43%" fy="15%">
                <stop offset="0%" stopColor="#CCEFFF" stopOpacity="0.95" />
                <stop offset="54%" stopColor="#94DAFC" stopOpacity="0.52" />
                <stop offset="100%" stopColor="#72CBFA" stopOpacity="0" />
              </radialGradient>

              {/* Left outer cyan cheek puff */}
              <radialGradient id={leftPuffGlowId} cx="16%" cy="54%" r="42%" fx="14%" fy="50%">
                <stop offset="0%" stopColor="#5EC1F6" stopOpacity="0.9" />
                <stop offset="60%" stopColor="#70C9F9" stopOpacity="0.38" />
                <stop offset="100%" stopColor="#70C9F9" stopOpacity="0" />
              </radialGradient>

              {/* Right shoulder airy pastel transition */}
              <radialGradient id={rightShoulderGlowId} cx="76%" cy="42%" r="48%">
                <stop offset="0%" stopColor="#B8E7FF" stopOpacity="0.52" />
                <stop offset="58%" stopColor="#AEB9F6" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#AEB9F6" stopOpacity="0" />
              </radialGradient>

              {/* Lower-left periwinkle-lilac pillow */}
              <radialGradient id={leftBellyLavenderId} cx="34%" cy="78%" r="48%">
                <stop offset="0%" stopColor="#C8A2E4" stopOpacity="0.72" />
                <stop offset="56%" stopColor="#ACAAF2" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#ACAAF2" stopOpacity="0" />
              </radialGradient>

              {/* Lower-right cotton-candy pink pillow */}
              <radialGradient id={pinkBellyGlowId} cx="68%" cy="75%" r="52%">
                <stop offset="0%" stopColor="#F594C2" stopOpacity="0.88" />
                <stop offset="55%" stopColor="#FBB2D4" stopOpacity="0.52" />
                <stop offset="100%" stopColor="#FBB2D4" stopOpacity="0" />
              </radialGradient>

              {/* Soft cleft blush shadow */}
              <radialGradient id={softCreaseId} cx="56%" cy="80%" r="42%">
                <stop offset="0%" stopColor="#E47DB1" stopOpacity="0.26" />
                <stop offset="100%" stopColor="#E47DB1" stopOpacity="0" />
              </radialGradient>

              {/* Soft matte underside depth & bounce */}
              <linearGradient id={ambientShadeId} x1="42%" y1="72%" x2="60%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
                <stop offset="70%" stopColor="#9A7AC0" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#FCE1EE" stopOpacity="0.32" />
              </linearGradient>

              {/* Down-left ambient occlusion shadow beneath glossy eye spheres */}
              <radialGradient id={eyeContactId} cx="46%" cy="54%" r="52%">
                <stop offset="48%" stopColor="#5D74BC" stopOpacity="0.34" />
                <stop offset="82%" stopColor="#5D74BC" stopOpacity="0.1" />
                <stop offset="100%" stopColor="#5D74BC" stopOpacity="0" />
              </radialGradient>

              {/* 3D spherical off-white eyeball dome */}
              <radialGradient id={scleraGradId} cx="38%" cy="30%" r="72%" fx="34%" fy="26%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="58%" stopColor="#F6F9FE" />
                <stop offset="86%" stopColor="#DDE5F4" />
                <stop offset="100%" stopColor="#C1CEE4" />
              </radialGradient>

              {/* Glossy obsidian pupil */}
              <radialGradient id={pupilGradId} cx="42%" cy="34%" r="72%">
                <stop offset="0%" stopColor="#283142" />
                <stop offset="46%" stopColor="#0D1119" />
                <stop offset="100%" stopColor="#030407" />
              </radialGradient>

              <radialGradient id={pupilLowerGlossId} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#9DBAF0" stopOpacity="0.38" />
                <stop offset="100%" stopColor="#9DBAF0" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Pixel-accurate 5-lobe cloud volume */}
            <g clipPath={`url(#${clipBodyId})`}>
              <path d={CLOUD_BODY_PATH} fill={`url(#${baseGradId})`} />
              <ellipse cx="102" cy="48" rx="84" ry="54" fill={`url(#${crownGlowId})`} />
              <ellipse cx="42" cy="108" rx="54" ry="52" fill={`url(#${leftPuffGlowId})`} />
              <ellipse cx="170" cy="82" rx="52" ry="48" fill={`url(#${rightShoulderGlowId})`} />
              <ellipse cx="76" cy="160" rx="64" ry="50" fill={`url(#${leftBellyLavenderId})`} />
              <ellipse cx="152" cy="156" rx="68" ry="56" fill={`url(#${pinkBellyGlowId})`} />
              <ellipse cx="122" cy="172" rx="44" ry="38" fill={`url(#${softCreaseId})`} />
              {mood === 'celebrate' && (
                <>
                  <ellipse cx="56" cy="126" rx="18" ry="11" fill="#F472B6" opacity="0.34" />
                  <ellipse cx="168" cy="126" rx="18" ry="11" fill="#F472B6" opacity="0.34" />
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

              {/* Left Eyeball + Moving Pupil + Blink */}
              <motion.g
                style={
                  reducedMotion
                    ? undefined
                    : {
                        scaleX: leftEyeScaleX,
                        scaleY: blinkScaleY,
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
                    <ellipse cx="88.6" cy="92.8" rx="9.4" ry="14.5" fill={`url(#${pupilGradId})`} />
                    <ellipse
                      cx="88.6"
                      cy="101.6"
                      rx="5.6"
                      ry="3.6"
                      fill={`url(#${pupilLowerGlossId})`}
                    />
                    <ellipse
                      cx="85.6"
                      cy="87"
                      rx="2.6"
                      ry="4.5"
                      transform="rotate(-8 85.6 87)"
                      fill="#FFFFFF"
                      opacity="0.96"
                    />
                  </motion.g>
                </g>
              </motion.g>

              {/* Right Eyeball + Moving Pupil + Blink */}
              <motion.g
                style={
                  reducedMotion
                    ? undefined
                    : {
                        scaleX: rightEyeScaleX,
                        scaleY: blinkScaleY,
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
                    <ellipse cx="139.0" cy="92.8" rx="9.4" ry="14.5" fill={`url(#${pupilGradId})`} />
                    <ellipse
                      cx="139.0"
                      cy="101.6"
                      rx="5.6"
                      ry="3.6"
                      fill={`url(#${pupilLowerGlossId})`}
                    />
                    <ellipse
                      cx="136.0"
                      cy="87"
                      rx="2.6"
                      ry="4.5"
                      transform="rotate(-8 136.0 87)"
                      fill="#FFFFFF"
                      opacity="0.96"
                    />
                  </motion.g>
                </g>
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
        className={`${stateClasses} is-interactive`}
        style={{
          width: Math.max(44, widthPx),
          height: Math.max(44, heightPx + shadowReservePx),
        }}
        aria-label={ariaLabel}
        onClick={onTap}
      >
        {svgContent}
      </button>
    );
  }

  return (
    <div
      data-mood={mood}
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
