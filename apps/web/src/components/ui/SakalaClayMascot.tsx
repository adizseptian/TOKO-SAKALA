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
  getDefaultEmoteForMood,
  subscribeGlobalPointer,
  type SakalaLookTarget,
  type SakalaMascotEmote,
  type SakalaMascotMood,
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
  /** Optional explicit directional look cue (e.g. step pill, CTA button, or speech bubble) */
  lookTarget?: SakalaLookTarget | null;
  /** Built-in throttled shared cursor & touch eye tracking relative to SAKA (default true) */
  trackPointer?: boolean;
  /** Triggered whenever the speech bubble text changes so SAKA glances toward it */
  bubbleKey?: string | number;
  tapKey?: number;
  onTap?: () => void;
}

/**
 * Official TOKO SAKALA 3D Soft-Touch Clay Mascot ("SAKA")
 * - Pillowy soft-matte clay squircle with recessed porcelain face screen & AO depth
 * - Pure logo-faithful obsidian eyes with upper-left crescent cutout (no extra dots)
 * - Smooth dual-lid blinking & mood transitions (including tap surprise/angry/wink)
 * - Living kiosk identity: mood-reactive lamps & warm doorway arch + near-pointer lean-in
 * - Staggered rising anger steam, twin sad tear beads & dark-mode refined crown emotes
 * - Shared singleton pointer tracker & high-contrast micro-topbar LOD (<= 36px)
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
  const clipScreenId = `${uid}-screen-clip`;
  const clipEyeLId = `${uid}-eye-l-clip`;
  const clipEyeRId = `${uid}-eye-r-clip`;
  const maskEyeLId = `${uid}-eye-l-mask`;
  const maskEyeRId = `${uid}-eye-r-mask`;
  const lidMaskLId = `${uid}-lid-l-mask`;
  const lidMaskRId = `${uid}-lid-r-mask`;

  const canopyGradId = `${uid}-canopy`;
  const crownGlowId = `${uid}-crown`;
  const softBevelGradId = `${uid}-soft-bevel`;
  const clayAoBottomId = `${uid}-clay-ao`;
  const baseGreenGradId = `${uid}-base-green`;
  const greenRimGlowId = `${uid}-green-rim`;
  const screenBezelGradId = `${uid}-screen-bezel`;
  const screenGradId = `${uid}-screen`;
  const screenInnerShadowId = `${uid}-screen-shadow`;
  const screenSideAoId = `${uid}-screen-side-ao`;
  const lampGradId = `${uid}-lamp`;
  const lampHaloId = `${uid}-lamp-halo`;
  const doorArchGradId = `${uid}-door-arch`;
  const doorInnerGlowId = `${uid}-door-glow`;
  const eyeGradId = `${uid}-eye`;
  const eyelidGradId = `${uid}-eyelid`;
  const angryFlushId = `${uid}-angry-flush`;

  const widthPx = size;
  const heightPx = Math.round((size * 214) / 220);
  const isCompact = size <= 68;
  const isMiniTopbar = size <= 36;
  const shadowReservePx = isMiniTopbar ? 0 : isCompact ? 7 : 14;
  const compactEyeScale = isMiniTopbar ? 1.18 : isCompact ? 1.07 : 1;
  const faceScreenPath = isMiniTopbar ? FACE_SCREEN_PATH_MINI : FACE_SCREEN_PATH_FULL;

  const [happyEyesActive, setHappyEyesActive] = useState(mood === 'celebrate');
  const [winkSide, setWinkSide] = useState<'left' | 'right' | null>(null);
  const [tapMoodOverride, setTapMoodOverride] = useState<SakalaMascotMood | null>(null);
  const [nearPointer, setNearPointer] = useState(false);

  const effectiveMood: SakalaMascotMood = tapMoodOverride ?? mood;
  const enableLobeBreath = !isMiniTopbar && !paused && !reducedMotion;

  const pupilMoodScale =
    effectiveMood === 'curious'
      ? 1.1
      : effectiveMood === 'surprised'
      ? 0.8
      : effectiveMood === 'angry'
      ? 0.91
      : effectiveMood === 'sad'
      ? 1.04
      : effectiveMood === 'calm'
      ? 0.94
      : 1;

  // Autonomous organic look targets (-10..10 X, -7..7 Y)
  const autoLookX = useMotionValue(mood === 'calm' ? 0 : 0.4);
  const autoLookY = useMotionValue(mood === 'calm' ? -0.3 : -0.6);
  const externalFollowX = useMotionValue(0);
  const externalFollowY = useMotionValue(0);
  const internalFollowX = useMotionValue(0);
  const internalFollowY = useMotionValue(0);
  const nearScaleTarget = useMotionValue(1);
  const nearScale = useSpring(nearScaleTarget, { stiffness: 260, damping: 22, mass: 0.45 });

  const pointerFollowX = useSpring(
    useTransform([externalFollowX, internalFollowX], ([ex, ix]) => {
      const e = ex as number;
      const i = ix as number;
      return Math.abs(e) > 0.08 ? e : i;
    }),
    { stiffness: 190, damping: 24, mass: 0.48 },
  );
  const pointerFollowY = useSpring(
    useTransform([externalFollowY, internalFollowY], ([ey, iy]) => {
      const e = ey as number;
      const i = iy as number;
      return Math.abs(e) > 0.08 ? e : i;
    }),
    { stiffness: 190, damping: 24, mass: 0.48 },
  );

  // Smooth spring cascade: eyes lead -> recessed screen parallax -> soft clay body follows
  const fastEyeX = useSpring(autoLookX, { stiffness: 170, damping: 24, mass: 0.5 });
  const fastEyeY = useSpring(autoLookY, { stiffness: 170, damping: 24, mass: 0.5 });

  const slowHeadX = useSpring(autoLookX, { stiffness: 70, damping: 17, mass: 1.0 });
  const slowHeadY = useSpring(autoLookY, { stiffness: 70, damping: 17, mass: 1.0 });

  const bodyFollowX = useSpring(autoLookX, { stiffness: 48, damping: 16, mass: 1.3 });
  const bodyFollowY = useSpring(autoLookY, { stiffness: 48, damping: 16, mass: 1.3 });

  const pupilTranslateX = useTransform(
    [fastEyeX, pointerFollowX],
    ([ax, px]) => (ax as number) * 0.52 + (px as number) * 0.85,
  );
  const pupilTranslateY = useTransform(
    [fastEyeY, pointerFollowY],
    ([ay, py]) => (ay as number) * 0.42 + (py as number) * 0.65,
  );

  const faceTranslateX = useTransform(
    [slowHeadX, pointerFollowX],
    ([ax, px]) => (ax as number) * 0.42 + (px as number) * 0.42,
  );
  const faceTranslateY = useTransform(
    [slowHeadY, pointerFollowY],
    ([ay, py]) => (ay as number) * 0.36 + (py as number) * 0.34,
  );

  const leftEyeScaleX = useTransform(pupilTranslateX, (fx) =>
    Math.max(0.86, Math.min(1.04, 1 + fx * 0.011)),
  );
  const rightEyeScaleX = useTransform(pupilTranslateX, (fx) =>
    Math.max(0.86, Math.min(1.04, 1 - fx * 0.011)),
  );
  const faceScaleY = useTransform(faceTranslateY, (fy) =>
    Math.max(0.94, Math.min(1.02, 1 - Math.abs(fy) * 0.008)),
  );

  const moodTiltBias = effectiveMood === 'curious' ? 4.4 : effectiveMood === 'nudge' ? -2.4 : 0;
  const bodyTranslateX = useTransform(
    [bodyFollowX, pointerFollowX],
    ([ax, px]) => (ax as number) * 0.36 + (px as number) * 0.42,
  );
  const bodyTranslateY = useTransform(
    [bodyFollowY, pointerFollowY],
    ([ay, py]) => (ay as number) * 0.34 + (py as number) * 0.36,
  );
  const bodyRotateDeg = useTransform(
    [bodyFollowX, pointerFollowX],
    ([ax, px]) => (ax as number) * 0.48 + (px as number) * 0.62 + moodTiltBias,
  );
  const bodySkewXDeg = useTransform(
    [bodyFollowX, pointerFollowX],
    ([ax, px]) => Math.max(-3.0, Math.min(3.0, (ax as number) * 0.16 + (px as number) * 0.22)),
  );
  const bodySquashX = useTransform(
    [bodyFollowY, pointerFollowY, nearScale],
    ([ay, py, ns]) =>
      (ns as number) *
      (1 +
        ((ay as number) + (py as number) * 0.5 > 0
          ? ((ay as number) + (py as number) * 0.5) * 0.0052
          : -Math.abs((ay as number) + (py as number) * 0.5) * 0.0035)),
  );
  const bodySquashY = useTransform(
    [bodyFollowY, pointerFollowY, nearScale],
    ([ay, py, ns]) =>
      (ns as number) *
      (1 -
        ((ay as number) + (py as number) * 0.5 > 0
          ? ((ay as number) + (py as number) * 0.5) * 0.0052
          : -Math.abs((ay as number) + (py as number) * 0.5) * 0.0035)),
  );

  // Subtle counter-drift for soft top-left clay light so volume feels spherical
  const rimDriftX = useTransform(pointerFollowX, (px) => px * -0.5);
  const rimDriftY = useTransform(pointerFollowY, (py) => py * -0.36);

  // Secondary kiosk parallax for recessed lamps & doorway arch (keeps each lamp locked in its socket!)
  const kioskFrontShiftX = useTransform(
    [slowHeadX, pointerFollowX],
    ([ax, px]) => (ax as number) * 0.2 + (px as number) * 0.22,
  );
  const kioskFrontShiftY = useTransform(
    [slowHeadY, pointerFollowY],
    ([ay, py]) => (ay as number) * 0.14 + (py as number) * 0.16,
  );
  const seamShiftY = useTransform(
    [slowHeadY, pointerFollowY],
    ([ay, py]) => (ay as number) * 0.1 + (py as number) * 0.1,
  );

  // Smooth dual-curtain eyelids driven strictly by motion values (zero abrupt jump on mood change)
  const leftEyelidY = useMotionValue(getBaseLidY(mood, 'left'));
  const rightEyelidY = useMotionValue(getBaseLidY(mood, 'right'));
  const leftLowerLidLiftY = useMotionValue(getBaseLowerLidLift(mood, 'left'));
  const rightLowerLidLiftY = useMotionValue(getBaseLowerLidLift(mood, 'right'));
  const eyeBlinkSquashY = useMotionValue(1);

  const tapScaleX = useMotionValue(1);
  const tapScaleY = useMotionValue(1);
  const tapOffsetY = useMotionValue(0);
  const tapRotateDeg = useMotionValue(0);

  const beatIdxRef = useRef(0);
  const blinkIdxRef = useRef(0);
  const isInitialMountRef = useRef(true);
  const celebrateTimerRef = useRef<number | null>(null);
  const winkTimerRef = useRef<number | null>(null);
  const pointerIdleTimerRef = useRef<number | null>(null);
  const nearPointerRef = useRef(false);

  // Subtle lean-in when pointer or finger approaches SAKA
  useEffect(() => {
    nearScaleTarget.set(nearPointer && !reducedMotion && !paused && !isMiniTopbar ? 1.035 : 1);
  }, [nearPointer, reducedMotion, paused, isMiniTopbar, nearScaleTarget]);

  // Reset tap override & happy eyes when prop mood changes
  useEffect(() => {
    setTapMoodOverride(null);
    setHappyEyesActive(mood === 'celebrate');
    return () => {
      if (celebrateTimerRef.current !== null) {
        window.clearTimeout(celebrateTimerRef.current);
      }
      if (winkTimerRef.current !== null) {
        window.clearTimeout(winkTimerRef.current);
      }
    };
  }, [mood]);

  // Smoothly animate eyelids whenever effectiveMood transitions (including tap overrides!)
  useEffect(() => {
    const targetL = getBaseLidY(effectiveMood, 'left');
    const targetR = getBaseLidY(effectiveMood, 'right');
    const targetLowerL = getBaseLowerLidLift(effectiveMood, 'left');
    const targetLowerR = getBaseLowerLidLift(effectiveMood, 'right');
    if (reducedMotion || paused) {
      leftEyelidY.set(targetL);
      rightEyelidY.set(targetR);
      leftLowerLidLiftY.set(targetLowerL);
      rightLowerLidLiftY.set(targetLowerR);
      eyeBlinkSquashY.set(1);
      return;
    }
    const ctrlL = animate(leftEyelidY, targetL, { duration: 0.16, ease: [0.22, 1, 0.36, 1] });
    const ctrlR = animate(rightEyelidY, targetR, { duration: 0.16, ease: [0.22, 1, 0.36, 1] });
    const ctrlLowerL = animate(leftLowerLidLiftY, targetLowerL, { duration: 0.16, ease: [0.22, 1, 0.36, 1] });
    const ctrlLowerR = animate(rightLowerLidLiftY, targetLowerR, { duration: 0.16, ease: [0.22, 1, 0.36, 1] });
    return () => {
      ctrlL.stop();
      ctrlR.stop();
      ctrlLowerL.stop();
      ctrlLowerR.stop();
    };
  }, [
    effectiveMood,
    reducedMotion,
    paused,
    leftEyelidY,
    rightEyelidY,
    leftLowerLidLiftY,
    rightLowerLidLiftY,
    eyeBlinkSquashY,
  ]);

  useEffect(() => {
    if (!gazeX || !gazeY || reducedMotion) {
      externalFollowX.set(0);
      externalFollowY.set(0);
      return;
    }
    const unsubX = gazeX.on('change', (v) => externalFollowX.set(v));
    const unsubY = gazeY.on('change', (v) => externalFollowY.set(v));
    return () => {
      unsubX();
      unsubY();
    };
  }, [gazeX, gazeY, reducedMotion, externalFollowX, externalFollowY]);

  // Shared singleton pointer/touch tracking relative to this SAKA's own bounds
  useEffect(() => {
    if (!trackPointer || paused || reducedMotion || typeof window === 'undefined') {
      internalFollowX.set(0);
      internalFollowY.set(0);
      setNearPointer(false);
      return undefined;
    }

    const onPoint = (clientX: number, clientY: number) => {
      const el = rootRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);

      const scaleDist = Math.max(
        120,
        Math.min(340, Math.max(window.innerWidth, window.innerHeight) * 0.42),
      );
      const nx = Math.max(-1, Math.min(1, dx / scaleDist));
      const ny = Math.max(-1, Math.min(1, dy / (scaleDist * 0.85)));

      internalFollowX.set(nx * 9.2);
      internalFollowY.set(ny * 6.4);

      const isClose = dist < Math.max(92, rect.width * 1.15);
      if (isClose !== nearPointerRef.current) {
        nearPointerRef.current = isClose;
        setNearPointer(isClose);
      }

      if (pointerIdleTimerRef.current !== null) {
        window.clearTimeout(pointerIdleTimerRef.current);
      }
      pointerIdleTimerRef.current = window.setTimeout(() => {
        internalFollowX.set(0);
        internalFollowY.set(0);
        if (nearPointerRef.current) {
          nearPointerRef.current = false;
          setNearPointer(false);
        }
      }, 1850);
    };

    const onLeave = () => {
      internalFollowX.set(0);
      internalFollowY.set(0);
      if (nearPointerRef.current) {
        nearPointerRef.current = false;
        setNearPointer(false);
      }
    };

    const unsubscribe = subscribeGlobalPointer(onPoint, onLeave);
    return () => {
      if (pointerIdleTimerRef.current !== null) window.clearTimeout(pointerIdleTimerRef.current);
      unsubscribe();
    };
  }, [trackPointer, paused, reducedMotion, internalFollowX, internalFollowY]);

  useEffect(() => {
    if (paused || reducedMotion || !lookTarget) return;
    autoLookX.set(lookTarget.x);
    autoLookY.set(lookTarget.y);
  }, [lookTarget, paused, reducedMotion, autoLookX, autoLookY]);

  // Organic look & mood expression choreography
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
        autoLookX.set(-7.0);
        autoLookY.set(-3.8);
      }, 940);
    } else if (mood === 'celebrate') {
      autoLookX.set(0);
      autoLookY.set(-2.0);
      setHappyEyesActive(true);
      animate(tapScaleX, [1, 1.09, 0.94, 1.03, 1], { duration: 0.48, ease: [0.22, 1, 0.36, 1] });
      animate(tapScaleY, [1, 0.9, 1.08, 0.97, 1], { duration: 0.48, ease: [0.22, 1, 0.36, 1] });
      animate(tapOffsetY, [0, 3.5, -8.5, 1, 0], { duration: 0.48, ease: [0.22, 1, 0.36, 1] });
      if (celebrateTimerRef.current !== null) window.clearTimeout(celebrateTimerRef.current);
      celebrateTimerRef.current = window.setTimeout(async () => {
        if (cancelled) return;
        leftEyelidY.set(0);
        rightEyelidY.set(0);
        setHappyEyesActive(false);
        await Promise.all([
          animate(leftEyelidY, getBaseLidY(mood, 'left'), { duration: 0.14, ease: [0.22, 1, 0.36, 1] }),
          animate(rightEyelidY, getBaseLidY(mood, 'right'), { duration: 0.14, ease: [0.22, 1, 0.36, 1] }),
        ]);
      }, 1750);
    } else if (mood === 'nudge') {
      autoLookX.set(5.2);
      autoLookY.set(1.4);
      animate(tapOffsetY, [0, -2.5, 0.5, 0], { duration: 0.38, ease: [0.22, 1, 0.36, 1] });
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

    scheduleNext(mood === 'idle' ? 2350 : 1350);

    return () => {
      cancelled = true;
      window.clearTimeout(initTimerId);
      window.clearTimeout(timerId);
    };
  }, [paused, reducedMotion, mood, autoLookX, autoLookY, leftEyelidY, rightEyelidY, tapScaleX, tapScaleY, tapOffsetY]);

  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }
    if (paused || reducedMotion || bubbleKey === undefined || bubbleKey === '' || lookTarget) return;
    autoLookX.set(mood === 'nudge' ? 5.2 : -6.6);
    autoLookY.set(-3.8);
  }, [bubbleKey, lookTarget, mood, paused, reducedMotion, autoLookX, autoLookY]);

  // Organic upper + lower-lid blink aligned with effectiveMood (so tap overrides blink seamlessly!)
  useEffect(() => {
    if (paused || reducedMotion) return;

    let timerId = 0;
    let cancelled = false;
    const openL = getBaseLidY(effectiveMood, 'left');
    const openR = getBaseLidY(effectiveMood, 'right');
    const openLowerL = getBaseLowerLidLift(effectiveMood, 'left');
    const openLowerR = getBaseLowerLidLift(effectiveMood, 'right');
    const blinkLowerL = Math.min(-11, openLowerL);
    const blinkLowerR = Math.min(-11, openLowerR);

    const runSingleBlink = async (closeDuration = 0.068, openDuration = 0.135) => {
      if (cancelled) return;
      await Promise.all([
        animate(leftEyelidY, 0, { duration: closeDuration, ease: [0.4, 0, 1, 1] }),
        animate(rightEyelidY, 0, { duration: closeDuration, ease: [0.4, 0, 1, 1] }),
        animate(leftLowerLidLiftY, blinkLowerL, { duration: closeDuration, ease: [0.4, 0, 1, 1] }),
        animate(rightLowerLidLiftY, blinkLowerR, { duration: closeDuration, ease: [0.4, 0, 1, 1] }),
        animate(eyeBlinkSquashY, 0.9, { duration: closeDuration, ease: [0.4, 0, 1, 1] }),
      ]);
      if (cancelled) return;
      await Promise.all([
        animate(leftEyelidY, openL, { duration: openDuration, ease: [0.22, 1, 0.36, 1] }),
        animate(rightEyelidY, openR, { duration: openDuration, ease: [0.22, 1, 0.36, 1] }),
        animate(leftLowerLidLiftY, openLowerL, { duration: openDuration, ease: [0.22, 1, 0.36, 1] }),
        animate(rightLowerLidLiftY, openLowerR, { duration: openDuration, ease: [0.22, 1, 0.36, 1] }),
        animate(eyeBlinkSquashY, 1, { duration: openDuration, ease: [0.22, 1, 0.36, 1] }),
      ]);
    };

    const scheduleBlink = () => {
      const idx = blinkIdxRef.current;
      const waitMs = BLINK_GAP_SEQUENCE_MS[idx % BLINK_GAP_SEQUENCE_MS.length];
      const shouldDoubleBlink = idx % 4 === 2 && effectiveMood !== 'calm';
      blinkIdxRef.current += 1;

      timerId = window.setTimeout(async () => {
        await runSingleBlink();
        if (!cancelled && shouldDoubleBlink) {
          await new Promise<void>((res) => window.setTimeout(res, 90));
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
  }, [
    paused,
    reducedMotion,
    effectiveMood,
    leftEyelidY,
    rightEyelidY,
    leftLowerLidLiftY,
    rightLowerLidLiftY,
    eyeBlinkSquashY,
  ]);

  // Soft clay squish & joyful peek on tap
  useEffect(() => {
    if (tapKey <= 0 || reducedMotion) return;
    const tiltDir = tapKey % 2 === 0 ? -4.2 : 4.2;
    const hopHeight = mood === 'celebrate' ? -9 : isCompact ? -4.5 : -8;
    const squashWide = isCompact ? 1.07 : 1.1;
    const squashTall = isCompact ? 0.93 : 0.89;

    animate(tapScaleX, [1, squashWide, 0.94, 1.02, 1], { duration: 0.42, ease: [0.22, 1, 0.36, 1] });
    animate(tapScaleY, [1, squashTall, 1.07, 0.98, 1], { duration: 0.42, ease: [0.22, 1, 0.36, 1] });
    animate(tapOffsetY, [0, 3.5, hopHeight, 1.5, 0], { duration: 0.42, ease: [0.22, 1, 0.36, 1] });
    animate(tapRotateDeg, [0, tiltDir, -tiltDir * 0.32, 0], { duration: 0.42, ease: [0.22, 1, 0.36, 1] });

    let nextMood: SakalaMascotMood = mood;
    if (mood === 'celebrate' || tapKey % 5 === 3) {
      setWinkSide(null);
      setTapMoodOverride(null);
      setHappyEyesActive(true);
      if (celebrateTimerRef.current !== null) window.clearTimeout(celebrateTimerRef.current);
      celebrateTimerRef.current = window.setTimeout(async () => {
        leftEyelidY.set(0);
        rightEyelidY.set(0);
        setHappyEyesActive(false);
        await Promise.all([
          animate(leftEyelidY, getBaseLidY(mood, 'left'), { duration: 0.14, ease: [0.22, 1, 0.36, 1] }),
          animate(rightEyelidY, getBaseLidY(mood, 'right'), { duration: 0.14, ease: [0.22, 1, 0.36, 1] }),
        ]);
      }, mood === 'celebrate' ? 1350 : 880);
    } else if (tapKey % 5 === 4 && !isMiniTopbar) {
      setWinkSide(null);
      setHappyEyesActive(false);
      nextMood = 'surprised';
      setTapMoodOverride('surprised');
      if (celebrateTimerRef.current !== null) window.clearTimeout(celebrateTimerRef.current);
      celebrateTimerRef.current = window.setTimeout(() => {
        setTapMoodOverride(null);
      }, 950);
    } else if (tapKey % 5 === 0 && !isMiniTopbar) {
      setWinkSide(null);
      setHappyEyesActive(false);
      nextMood = 'angry';
      setTapMoodOverride('angry');
      if (celebrateTimerRef.current !== null) window.clearTimeout(celebrateTimerRef.current);
      celebrateTimerRef.current = window.setTimeout(() => {
        setTapMoodOverride(null);
      }, 1150);
    } else if (tapKey % 2 === 0 && !isMiniTopbar) {
      const side: 'left' | 'right' = tapKey % 4 === 0 ? 'left' : 'right';
      setWinkSide(side);
      if (winkTimerRef.current !== null) window.clearTimeout(winkTimerRef.current);
      winkTimerRef.current = window.setTimeout(() => {
        setWinkSide(null);
      }, 520);
    }

    if (!lookTarget) {
      autoLookX.set(mood === 'celebrate' ? 0 : -6.2);
      autoLookY.set(-4.0);
    }

    const openL = getBaseLidY(nextMood, 'left');
    const openR = getBaseLidY(nextMood, 'right');
    const openLowerL = getBaseLowerLidLift(nextMood, 'left');
    const openLowerR = getBaseLowerLidLift(nextMood, 'right');

    void (async () => {
      await Promise.all([
        animate(leftEyelidY, 0, { duration: 0.056, ease: 'easeIn' }),
        animate(rightEyelidY, 0, { duration: 0.056, ease: 'easeIn' }),
        animate(leftLowerLidLiftY, Math.min(-10.5, openLowerL), { duration: 0.056, ease: 'easeIn' }),
        animate(rightLowerLidLiftY, Math.min(-10.5, openLowerR), { duration: 0.056, ease: 'easeIn' }),
      ]);
      await Promise.all([
        animate(leftEyelidY, openL, { duration: 0.14, ease: [0.22, 1, 0.36, 1] }),
        animate(rightEyelidY, openR, { duration: 0.14, ease: [0.22, 1, 0.36, 1] }),
        animate(leftLowerLidLiftY, openLowerL, { duration: 0.14, ease: [0.22, 1, 0.36, 1] }),
        animate(rightLowerLidLiftY, openLowerR, { duration: 0.14, ease: [0.22, 1, 0.36, 1] }),
      ]);
    })();
  }, [
    tapKey,
    mood,
    isCompact,
    isMiniTopbar,
    lookTarget,
    reducedMotion,
    tapScaleX,
    tapScaleY,
    tapOffsetY,
    tapRotateDeg,
    autoLookX,
    autoLookY,
    leftEyelidY,
    rightEyelidY,
    leftLowerLidLiftY,
    rightLowerLidLiftY,
  ]);

  const handlePressDown = () => {
    if (reducedMotion || !onTap) return;
    animate(tapScaleX, 1.045, { duration: 0.08, ease: 'easeOut' });
    animate(tapScaleY, 0.945, { duration: 0.08, ease: 'easeOut' });
    animate(tapOffsetY, 2, { duration: 0.08, ease: 'easeOut' });
  };

  const handlePressReleaseWithoutClick = () => {
    if (reducedMotion || !onTap) return;
    animate(tapScaleX, 1, { duration: 0.18, ease: [0.22, 1, 0.36, 1] });
    animate(tapScaleY, 1, { duration: 0.18, ease: [0.22, 1, 0.36, 1] });
    animate(tapOffsetY, 0, { duration: 0.18, ease: [0.22, 1, 0.36, 1] });
  };

  const resolvedEmote: Exclude<SakalaMascotEmote, 'auto'> =
    emote === 'auto' ? getDefaultEmoteForMood(effectiveMood) : emote;
  const showCrownEmote = resolvedEmote !== 'none' && size >= 30;

  const isAngry = effectiveMood === 'angry';
  const isSad = effectiveMood === 'sad';
  const isSurprised = effectiveMood === 'surprised';
  const isCurious = effectiveMood === 'curious';
  const isCelebrate = effectiveMood === 'celebrate' || happyEyesActive;
  const isCalm = effectiveMood === 'calm';
  const isNudge = effectiveMood === 'nudge';
  const showRosyCheeks = isCelebrate || winkSide !== null || nearPointer || isAngry;

  const activePupilScale =
    nearPointer && !isSurprised && !isAngry ? pupilMoodScale * 1.06 : pupilMoodScale;

  const cheekFill = isAngry ? '#EF4444' : '#F46AA8';
  const cheekOpacity =
    isAngry ? 0.42 : isCelebrate ? 0.48 : winkSide !== null ? 0.36 : 0.24;

  const eyelidBaseTop = isAngry ? '#FFF8F4' : '#FFFDF8';
  const eyelidBaseBottom = isAngry ? '#FBECE5' : '#FAF1DA';
  const eyelidEdgeStroke = isAngry ? '#B91C1C' : isCurious ? '#2E2924' : '#8F7D5A';

  // Living kiosk indicator lamps per mood
  const lampColorTop = isAngry
    ? '#FF8A8A'
    : isSurprised
    ? '#FFFCD6'
    : isCelebrate
    ? '#FFF69A'
    : isSad
    ? '#FFE699'
    : isMiniTopbar
    ? '#FFF066'
    : '#FFE654';
  const lampColorBottom = isAngry
    ? '#DC2626'
    : isCelebrate
    ? '#FFBF00'
    : isSad
    ? '#C99B32'
    : '#E3A000';
  const lampOpacity = isCalm ? 0.42 : isSad ? 0.52 : 1;
  const showLampHalo = isCelebrate || isAngry || isSurprised || isNudge || nearPointer;
  const lampAnimClass =
    paused || reducedMotion || isMiniTopbar
      ? ''
      : isAngry
      ? 'sakala-lamp-alert'
      : isCurious
      ? 'sakala-lamp-glint'
      : isCelebrate || isNudge || isSurprised || nearPointer
      ? 'sakala-lamp-pulse is-bright'
      : !isCalm && !isSad
      ? 'sakala-lamp-pulse'
      : '';

  const showDoorWarmGlow = isCelebrate || nearPointer || isNudge;
  const doorWarmOpacity = isCelebrate ? 0.34 : isNudge ? 0.22 : 0.16;

  const lidRotateL = getBaseLidRotate(effectiveMood, 'left');
  const lidRotateR = getBaseLidRotate(effectiveMood, 'right');
  const upperLidSideOffset = isSad ? 24 : 25;
  const upperLidCtrlOffset = isAngry ? 25 : isSad ? 26 : isCalm ? 20 : 21;
  const showLowerRimL = false;
  const showLowerRimR = isCurious;

  const eyeCenterY = isMiniTopbar ? 79 : 78;
  const leftEyeX = isMiniTopbar ? 80 : 83;
  const rightEyeX = isMiniTopbar ? 140 : 137;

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
                  skewX: bodySkewXDeg,
                  scaleX: bodySquashX,
                  scaleY: bodySquashY,
                }
          }
        >
          <svg
            viewBox="0 0 220 214"
            width={widthPx}
            height={heightPx}
            className="sakala-clay-mascot-svg"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <clipPath id={clipBodyId}>
                <path d={SAKALA_BODY_PATH} />
              </clipPath>
              <clipPath id={clipScreenId}>
                <path d={faceScreenPath} />
              </clipPath>
              <clipPath id={clipEyeLId}>
                <ellipse cx={leftEyeX} cy={eyeCenterY} rx="22" ry="26" />
              </clipPath>
              <clipPath id={clipEyeRId}>
                <ellipse cx={rightEyeX} cy={eyeCenterY} rx="22" ry="26" />
              </clipPath>
              <mask id={maskEyeLId}>
                <rect x={leftEyeX - 30} y={eyeCenterY - 34} width="60" height="68" fill="#FFFFFF" />
                <circle cx={leftEyeX - 10.6} cy={eyeCenterY - 9.2} r="8.5" fill="#000000" />
              </mask>
              <mask id={maskEyeRId}>
                <rect x={rightEyeX - 30} y={eyeCenterY - 34} width="60" height="68" fill="#FFFFFF" />
                <circle cx={rightEyeX - 10.6} cy={eyeCenterY - 9.2} r="8.5" fill="#000000" />
              </mask>
              <mask id={lidMaskLId}>
                <rect x={leftEyeX - 42} y={eyeCenterY - 56} width="84" height="112" fill="#FFFFFF" />
                <motion.g
                  style={{
                    y: reducedMotion ? getBaseLowerLidLift(effectiveMood, 'left') : leftLowerLidLiftY,
                  }}
                >
                  <path
                    d={`M${leftEyeX - 28} ${eyeCenterY + 32} Q${leftEyeX} ${eyeCenterY + 28} ${leftEyeX + 28} ${eyeCenterY + 32} V${eyeCenterY + 52} H${leftEyeX - 28} Z`}
                    fill="#000000"
                  />
                </motion.g>
                <motion.g
                  style={{
                    y: reducedMotion ? getBaseLidY(effectiveMood, 'left') : leftEyelidY,
                    rotate: lidRotateL,
                    transformOrigin: `${leftEyeX}px ${eyeCenterY + 4}px`,
                  }}
                >
                  <path
                    d={`M${leftEyeX - 38} ${eyeCenterY - 56} H${leftEyeX + 38} V${eyeCenterY + upperLidSideOffset} Q${leftEyeX} ${eyeCenterY + upperLidCtrlOffset} ${leftEyeX - 38} ${eyeCenterY + upperLidSideOffset} Z`}
                    fill="#000000"
                  />
                </motion.g>
              </mask>
              <mask id={lidMaskRId}>
                <rect x={rightEyeX - 42} y={eyeCenterY - 56} width="84" height="112" fill="#FFFFFF" />
                <motion.g
                  style={{
                    y: reducedMotion ? getBaseLowerLidLift(effectiveMood, 'right') : rightLowerLidLiftY,
                  }}
                >
                  <path
                    d={`M${rightEyeX - 28} ${eyeCenterY + 32} Q${rightEyeX} ${eyeCenterY + 28} ${rightEyeX + 28} ${eyeCenterY + 32} V${eyeCenterY + 52} H${rightEyeX - 28} Z`}
                    fill="#000000"
                  />
                </motion.g>
                <motion.g
                  style={{
                    y: reducedMotion ? getBaseLidY(effectiveMood, 'right') : rightEyelidY,
                    rotate: lidRotateR,
                    transformOrigin: `${rightEyeX}px ${eyeCenterY + 4}px`,
                  }}
                >
                  <path
                    d={`M${rightEyeX - 38} ${eyeCenterY - 56} H${rightEyeX + 38} V${eyeCenterY + upperLidSideOffset} Q${rightEyeX} ${eyeCenterY + upperLidCtrlOffset} ${rightEyeX - 38} ${eyeCenterY + upperLidSideOffset} Z`}
                    fill="#000000"
                  />
                </motion.g>
              </mask>

              {/* Soft-matte golden clay canopy matching official TOKO SAKALA yellow */}
              <linearGradient id={canopyGradId} gradientUnits="userSpaceOnUse" x1="22" y1="14" x2="198" y2="140">
                <stop offset="0%" stopColor="#FFE95C" />
                <stop offset="38%" stopColor="#FFD200" />
                <stop offset="82%" stopColor="#EDAD00" />
                <stop offset="100%" stopColor="#C98700" />
              </linearGradient>

              <radialGradient id={crownGlowId} gradientUnits="userSpaceOnUse" cx="90" cy="28" r="98" fx="78" fy="18">
                <stop offset="0%" stopColor="#FFF7B3" stopOpacity="0.62" />
                <stop offset="56%" stopColor="#FFE047" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#FFD000" stopOpacity="0" />
              </radialGradient>

              <linearGradient id={softBevelGradId} gradientUnits="userSpaceOnUse" x1="30" y1="18" x2="160" y2="82">
                <stop offset="0%" stopColor="#FFFDF0" stopOpacity="0.46" />
                <stop offset="50%" stopColor="#FFF6B8" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#FFF6B8" stopOpacity="0" />
              </linearGradient>

              <radialGradient id={clayAoBottomId} gradientUnits="userSpaceOnUse" cx="110" cy="204" r="108">
                <stop offset="0%" stopColor="#02240B" stopOpacity="0.54" />
                <stop offset="68%" stopColor="#033111" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#033111" stopOpacity="0" />
              </radialGradient>

              {/* Deep matte emerald clay shop base */}
              <linearGradient id={baseGreenGradId} gradientUnits="userSpaceOnUse" x1="22" y1="132" x2="198" y2="204">
                <stop offset="0%" stopColor="#109139" />
                <stop offset="34%" stopColor="#076E28" />
                <stop offset="80%" stopColor="#044B1A" />
                <stop offset="100%" stopColor="#023210" />
              </linearGradient>

              <radialGradient id={greenRimGlowId} gradientUnits="userSpaceOnUse" cx="110" cy="158" r="88">
                <stop offset="0%" stopColor="#2FB859" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#08732A" stopOpacity="0" />
              </radialGradient>

              {/* Recessed porcelain bevel framing the cream window */}
              <linearGradient id={screenBezelGradId} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#A66A00" stopOpacity="0.56" />
                <stop offset="48%" stopColor="#DC9D00" stopOpacity="0.12" />
                <stop offset="100%" stopColor="#FFF5B3" stopOpacity="0.58" />
              </linearGradient>

              <linearGradient id={screenGradId} x1="35%" y1="0%" x2="65%" y2="100%">
                <stop offset="0%" stopColor="#FFFDF8" />
                <stop offset="62%" stopColor="#FFFBF0" />
                <stop offset="100%" stopColor="#F2E4BC" />
              </linearGradient>

              {/* Deeper inner ambient occlusion inside carved clay face window */}
              <linearGradient id={screenInnerShadowId} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#C7983E" stopOpacity="0.28" />
                <stop offset="16%" stopColor="#C7983E" stopOpacity="0.06" />
                <stop offset="28%" stopColor="#C7983E" stopOpacity="0" />
                <stop offset="84%" stopColor="#BE964A" stopOpacity="0" />
                <stop offset="100%" stopColor="#B88E40" stopOpacity="0.2" />
              </linearGradient>

              <linearGradient id={screenSideAoId} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#C9A04F" stopOpacity="0.16" />
                <stop offset="12%" stopColor="#C9A04F" stopOpacity="0" />
                <stop offset="88%" stopColor="#C9A04F" stopOpacity="0" />
                <stop offset="100%" stopColor="#C9A04F" stopOpacity="0.18" />
              </linearGradient>

              {/* Mood-reactive indicator lamp clay bumps */}
              <linearGradient id={lampGradId} x1="18%" y1="0%" x2="82%" y2="100%">
                <stop offset="0%" stopColor={lampColorTop} />
                <stop offset="100%" stopColor={lampColorBottom} />
              </linearGradient>

              <radialGradient id={lampHaloId} cx="50%" cy="50%" r="50%">
                <stop
                  offset="0%"
                  stopColor={isAngry ? '#FF6B6B' : isSurprised ? '#FFF9C4' : '#FFE866'}
                  stopOpacity="0.62"
                />
                <stop
                  offset="100%"
                  stopColor={isAngry ? '#FF6B6B' : '#FFD000'}
                  stopOpacity="0"
                />
              </radialGradient>

              {/* Embossed 3D clay doorway arch */}
              <linearGradient id={doorArchGradId} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#0C8233" />
                <stop offset="55%" stopColor="#065E22" />
                <stop offset="100%" stopColor="#033A14" />
              </linearGradient>

              <linearGradient id={doorInnerGlowId} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#FFE066" stopOpacity={doorWarmOpacity} />
                <stop offset="100%" stopColor="#FFD000" stopOpacity="0.04" />
              </linearGradient>

              {/* Pure logo-faithful deep obsidian clay eyes */}
              <radialGradient id={eyeGradId} cx="42%" cy="34%" r="72%">
                <stop offset="0%" stopColor="#24282E" />
                <stop offset="46%" stopColor="#0C0E11" />
                <stop offset="100%" stopColor="#010203" />
              </radialGradient>

              <linearGradient id={eyelidGradId} x1="25%" y1="0%" x2="75%" y2="100%">
                <stop offset="0%" stopColor={eyelidBaseTop} />
                <stop offset="100%" stopColor={eyelidBaseBottom} />
              </linearGradient>

              <radialGradient id={angryFlushId} cx="50%" cy="18%" r="70%">
                <stop offset="0%" stopColor="#EF4444" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#EF4444" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Full 3D soft-touch clay squircle core */}
            <g clipPath={`url(#${clipBodyId})`}>
              {/* Yellow upper canopy */}
              <rect x="0" y="0" width="220" height="140" fill={`url(#${canopyGradId})`} />

              {/* Lower emerald green shop base */}
              <rect
                x="0"
                y={isMiniTopbar ? 136 : 134}
                width="220"
                height="80"
                fill={`url(#${baseGreenGradId})`}
              />
              <ellipse cx="110" cy="160" rx="88" ry="20" fill={`url(#${greenRimGlowId})`} />

              {/* Phase-shifted breathing clay cushions */}
              {enableLobeBreath && (
                <g className="sakala-clay-lobe-layer" aria-hidden="true">
                  <ellipse
                    cx="96"
                    cy="30"
                    rx="74"
                    ry="32"
                    fill={`url(#${crownGlowId})`}
                    className="sakala-clay-lobe-puff is-crown"
                    style={{ transformOrigin: '96px 30px' }}
                  />
                  <ellipse
                    cx="24"
                    cy="86"
                    rx="18"
                    ry="40"
                    fill="#FFE761"
                    opacity="0.2"
                    className="sakala-clay-lobe-puff is-left"
                    style={{ transformOrigin: '24px 86px' }}
                  />
                  <ellipse
                    cx="196"
                    cy="86"
                    rx="18"
                    ry="40"
                    fill="#D18E00"
                    opacity="0.22"
                    className="sakala-clay-lobe-puff is-right"
                    style={{ transformOrigin: '196px 86px' }}
                  />
                  <ellipse
                    cx="55"
                    cy="166"
                    rx="24"
                    ry="18"
                    fill="#1EA64A"
                    opacity="0.18"
                    className="sakala-clay-lobe-puff is-left-belly"
                    style={{ transformOrigin: '55px 166px' }}
                  />
                  <ellipse
                    cx="165"
                    cy="166"
                    rx="24"
                    ry="18"
                    fill="#1EA64A"
                    opacity="0.18"
                    className="sakala-clay-lobe-puff is-belly"
                    style={{ transformOrigin: '165px 166px' }}
                  />
                </g>
              )}

              {/* Pillowy bottom & outer-side ambient occlusion for genuine clay volume */}
              <ellipse cx="110" cy="204" rx="106" ry="38" fill={`url(#${clayAoBottomId})`} />
              <path
                d={SAKALA_BODY_PATH}
                stroke="#032C0F"
                strokeOpacity="0.16"
                strokeWidth="8"
                fill="none"
              />

              {/* Subtle 3D recessed obsidian divider seam */}
              {isMiniTopbar ? (
                <rect x="0" y="135" width="220" height="5.5" fill="#0B110E" />
              ) : (
                <motion.g style={reducedMotion ? undefined : { y: seamShiftY }}>
                  {/* Soft yellow overhang lip shadow */}
                  <rect x="0" y="129.5" width="220" height="2" fill="#9E6A00" opacity="0.34" />
                  {/* Deep recessed obsidian groove */}
                  <rect x="0" y="131.5" width="220" height="6.2" fill="#080C0A" />
                  {/* Micro top catchlight inside seam */}
                  <rect x="0" y="131.5" width="220" height="1.1" fill="#3B4942" opacity="0.58" />
                  {/* Lower lip shadow cast on green base */}
                  <rect x="0" y="137.7" width="220" height="2.4" fill="#02240C" opacity="0.48" />
                  {/* Subtle top catchlight on green edge */}
                  <rect x="0" y="140.1" width="220" height="1.1" fill="#31B358" opacity="0.22" />
                </motion.g>
              )}

              {/* Left & Right living yellow indicator lamps + socket group (moves cohesively with head!) */}
              {isMiniTopbar ? (
                <g opacity={lampOpacity}>
                  <rect x="40" y="153" width="32" height="28" rx="10" fill="#033B14" opacity="0.48" />
                  <rect x="148" y="153" width="32" height="28" rx="10" fill="#033B14" opacity="0.48" />
                  <rect x="42" y="155" width="28" height="24" rx="8.5" fill={`url(#${lampGradId})`} />
                  <rect x="150" y="155" width="28" height="24" rx="8.5" fill={`url(#${lampGradId})`} />
                </g>
              ) : (
                <motion.g
                  opacity={lampOpacity}
                  style={reducedMotion ? undefined : { x: kioskFrontShiftX, y: kioskFrontShiftY }}
                >
                  {showLampHalo && (
                    <>
                      <circle
                        cx="55"
                        cy="165.5"
                        r={isCelebrate ? 27 : 23}
                        fill={`url(#${lampHaloId})`}
                        className={lampAnimClass}
                      />
                      <circle
                        cx="165"
                        cy="165.5"
                        r={isCelebrate ? 27 : 23}
                        fill={`url(#${lampHaloId})`}
                        className={lampAnimClass ? `${lampAnimClass} is-right` : ''}
                      />
                    </>
                  )}
                  {/* Recessed green clay sockets */}
                  <rect x="39.5" y="150.5" width="31" height="31" rx="10.5" fill="#023211" opacity="0.62" />
                  <rect x="149.5" y="150.5" width="31" height="31" rx="10.5" fill="#023211" opacity="0.62" />
                  {/* Tactile yellow clay indicator bumps (locked tightly inside sockets) */}
                  <g className={lampAnimClass}>
                    <rect x="42.5" y="153" width="25" height="25" rx="8.2" fill={`url(#${lampGradId})`} />
                    <path
                      d="M47.5 159 C50 156.5 56 156.5 59.5 157.5"
                      stroke="#FFF9CC"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      opacity={isCelebrate || isSurprised ? 0.88 : 0.56}
                    />
                  </g>
                  <g className={lampAnimClass ? `${lampAnimClass} is-right` : ''}>
                    <rect x="152.5" y="153" width="25" height="25" rx="8.2" fill={`url(#${lampGradId})`} />
                    <path
                      d="M157.5 159 C160 156.5 166 156.5 169.5 157.5"
                      stroke="#FFF9CC"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      opacity={isCelebrate || isSurprised ? 0.88 : 0.56}
                    />
                  </g>
                </motion.g>
              )}

              {/* Embossed 3D clay doorway arch (subtle secondary parallax matching lamps) */}
              {!isMiniTopbar && (
                <motion.g style={reducedMotion ? undefined : { x: kioskFrontShiftX, y: kioskFrontShiftY }}>
                  {/* Soft recessed outer groove */}
                  <path
                    d="M84 203 V172.5 C84 154 136 154 136 172.5 V203 Z"
                    fill="#022F10"
                    opacity="0.58"
                  />
                  {/* Molded green clay arch rim */}
                  <path
                    d="M86.5 203 V173 C86.5 157 133.5 157 133.5 173 V203 Z"
                    fill={`url(#${doorArchGradId})`}
                  />
                  {/* Subtle top catchlight matching clay light direction */}
                  <path
                    d="M90 171 C94 160 126 160 130 171"
                    stroke="#33B55C"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    opacity="0.28"
                  />
                  {/* Deep rounded shop doorway interior */}
                  <path
                    d="M96 203 V180.5 C96 169 124 169 124 180.5 V203 Z"
                    fill={showDoorWarmGlow ? '#132417' : '#040705'}
                  />
                  {showDoorWarmGlow && (
                    <path
                      d="M98.5 201 V183.5 C98.5 174 121.5 174 121.5 183.5 V201 Z"
                      fill={`url(#${doorInnerGlowId})`}
                    />
                  )}
                </motion.g>
              )}

              {/* Soft diffused upper-left clay light rim (no harsh sticker line) */}
              <motion.path
                d="M28 54 C33 28 56 20 110 20 C138 20 160 23 174 29"
                stroke={`url(#${softBevelGradId})`}
                strokeWidth="9"
                strokeLinecap="round"
                fill="none"
                style={reducedMotion ? undefined : { x: rimDriftX, y: rimDriftY }}
              />

              {/* Carved recessed bezel ring framing the cream face window */}
              <path d={faceScreenPath} stroke={`url(#${screenBezelGradId})`} strokeWidth="6.5" fill="none" />

              {/* High-contrast cream porcelain face screen window */}
              <motion.g
                className={`sakala-saka-face-look ${isSad && !paused && !reducedMotion ? 'sakala-sad-tremble' : ''}`}
                style={
                  reducedMotion
                    ? undefined
                    : {
                        x: faceTranslateX,
                        y: faceTranslateY,
                        scaleY: faceScaleY,
                        transformOrigin: '110px 78px',
                      }
                }
              >
                <path d={faceScreenPath} fill={`url(#${screenGradId})`} />

                <g clipPath={`url(#${clipScreenId})`}>
                  <path d={faceScreenPath} fill={`url(#${screenInnerShadowId})`} />
                  <path d={faceScreenPath} fill={`url(#${screenSideAoId})`} />

                  {isAngry && (
                    <ellipse cx="110" cy="40" rx="74" ry="38" fill={`url(#${angryFlushId})`} />
                  )}

                  {showRosyCheeks && (
                    <>
                      <ellipse cx="56" cy="103" rx="14.5" ry="7.6" fill={cheekFill} opacity={cheekOpacity} />
                      <ellipse cx="164" cy="103" rx="14.5" ry="7.6" fill={cheekFill} opacity={cheekOpacity} />
                    </>
                  )}

                  {happyEyesActive ? (
                    <motion.g
                      className="sakala-saka-happy-eyes"
                      initial={reducedMotion ? undefined : { scaleY: 0.4, opacity: 0.7 }}
                      animate={{ scaleY: 1, opacity: 1 }}
                      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                      style={{ transformOrigin: '110px 80px' }}
                    >
                      <path
                        d={`M${leftEyeX - 18} ${eyeCenterY + 6} C${leftEyeX - 11} ${eyeCenterY - 14}, ${leftEyeX + 11} ${eyeCenterY - 14}, ${leftEyeX + 18} ${eyeCenterY + 6}`}
                        stroke="#111418"
                        strokeWidth="8.5"
                        strokeLinecap="round"
                        fill="none"
                      />
                      <path
                        d={`M${rightEyeX - 18} ${eyeCenterY + 6} C${rightEyeX - 11} ${eyeCenterY - 14}, ${rightEyeX + 11} ${eyeCenterY - 14}, ${rightEyeX + 18} ${eyeCenterY + 6}`}
                        stroke="#111418"
                        strokeWidth="8.5"
                        strokeLinecap="round"
                        fill="none"
                      />
                    </motion.g>
                  ) : (
                    <>
                      {/* Left pure logo-faithful obsidian eye + smooth dual-lid blink / wink */}
                      {winkSide === 'left' ? (
                        <motion.path
                          d={`M${leftEyeX - 17} ${eyeCenterY + 4} C${leftEyeX - 10} ${eyeCenterY - 10}, ${leftEyeX + 10} ${eyeCenterY - 10}, ${leftEyeX + 17} ${eyeCenterY + 4}`}
                          stroke="#111418"
                          strokeWidth="7.8"
                          strokeLinecap="round"
                          fill="none"
                          initial={reducedMotion ? undefined : { scaleY: 0.5, opacity: 0.6 }}
                          animate={{ scaleY: 1, opacity: 1 }}
                          transition={{ duration: 0.12, ease: [0.22, 1, 0.36, 1] }}
                          style={{ transformOrigin: `${leftEyeX}px ${eyeCenterY}px` }}
                        />
                      ) : (
                        <motion.g
                          style={
                            reducedMotion
                              ? { scale: compactEyeScale, transformOrigin: `${leftEyeX}px ${eyeCenterY}px` }
                              : {
                                  scaleX: leftEyeScaleX,
                                  scaleY: eyeBlinkSquashY,
                                  scale: compactEyeScale,
                                  transformOrigin: `${leftEyeX}px ${eyeCenterY}px`,
                                }
                          }
                        >
                          <g clipPath={`url(#${clipEyeLId})`}>
                            <g mask={`url(#${lidMaskLId})`}>
                              <motion.g
                                style={
                                  reducedMotion
                                    ? undefined
                                    : { x: pupilTranslateX, y: pupilTranslateY }
                                }
                              >
                                <g
                                  style={{
                                    transform: `scale(${activePupilScale})`,
                                    transformOrigin: `${leftEyeX}px ${eyeCenterY}px`,
                                  }}
                                >
                                  <ellipse
                                    cx={leftEyeX}
                                    cy={eyeCenterY}
                                    rx="15.4"
                                    ry="19.6"
                                    fill={`url(#${eyeGradId})`}
                                    mask={`url(#${maskEyeLId})`}
                                  />
                                </g>
                              </motion.g>
                            </g>

                            {showLowerRimL && (
                              <motion.g
                                style={{
                                  y: reducedMotion
                                    ? getBaseLowerLidLift(effectiveMood, 'left')
                                    : leftLowerLidLiftY,
                                }}
                              >
                                <path
                                  d={`M${leftEyeX - 14} ${eyeCenterY + 31} Q${leftEyeX} ${eyeCenterY + 28} ${leftEyeX + 14} ${eyeCenterY + 31}`}
                                  stroke={eyelidEdgeStroke}
                                  strokeWidth="1.6"
                                  strokeLinecap="round"
                                  fill="none"
                                  opacity="0.48"
                                />
                              </motion.g>
                            )}

                            <motion.g
                              className="sakala-clay-eyelid"
                              style={{
                                y: reducedMotion ? getBaseLidY(effectiveMood, 'left') : leftEyelidY,
                                rotate: lidRotateL,
                                transformOrigin: `${leftEyeX}px ${eyeCenterY + 4}px`,
                              }}
                            >
                              <path
                                d={`M${leftEyeX - 17} ${eyeCenterY + upperLidSideOffset - 1} Q${leftEyeX} ${eyeCenterY + upperLidCtrlOffset - 0.5} ${leftEyeX + 17} ${eyeCenterY + upperLidSideOffset - 1}`}
                                stroke={eyelidEdgeStroke}
                                strokeWidth={isAngry ? '4.2' : '2.2'}
                                strokeLinecap="round"
                                fill="none"
                                opacity={isAngry ? '0.96' : isSad ? '0.78' : '0.74'}
                              />
                            </motion.g>
                          </g>

                          {isSad && !isMiniTopbar && (
                            <g>
                              <path
                                d={`M${leftEyeX - 13} ${eyeCenterY + 17} C${leftEyeX - 17} ${eyeCenterY + 26}, ${leftEyeX - 16} ${eyeCenterY + 33}, ${leftEyeX - 12} ${eyeCenterY + 33} C${leftEyeX - 8} ${eyeCenterY + 33}, ${leftEyeX - 7} ${eyeCenterY + 26}, ${leftEyeX - 13} ${eyeCenterY + 17} Z`}
                                fill="#7DD3FC"
                                stroke="#0284C7"
                                strokeWidth="1.2"
                                opacity="0.95"
                              />
                              <ellipse
                                cx={leftEyeX + 4}
                                cy={eyeCenterY + 17}
                                rx="7"
                                ry="2.2"
                                fill="#BAE6FD"
                                opacity="0.82"
                              />
                            </g>
                          )}
                        </motion.g>
                      )}

                      {/* Right pure logo-faithful obsidian eye + smooth dual-lid blink / wink */}
                      {winkSide === 'right' ? (
                        <motion.path
                          d={`M${rightEyeX - 17} ${eyeCenterY + 4} C${rightEyeX - 10} ${eyeCenterY - 10}, ${rightEyeX + 10} ${eyeCenterY - 10}, ${rightEyeX + 17} ${eyeCenterY + 4}`}
                          stroke="#111418"
                          strokeWidth="7.8"
                          strokeLinecap="round"
                          fill="none"
                          initial={reducedMotion ? undefined : { scaleY: 0.5, opacity: 0.6 }}
                          animate={{ scaleY: 1, opacity: 1 }}
                          transition={{ duration: 0.12, ease: [0.22, 1, 0.36, 1] }}
                          style={{ transformOrigin: `${rightEyeX}px ${eyeCenterY}px` }}
                        />
                      ) : (
                        <motion.g
                          style={
                            reducedMotion
                              ? { scale: compactEyeScale, transformOrigin: `${rightEyeX}px ${eyeCenterY}px` }
                              : {
                                  scaleX: rightEyeScaleX,
                                  scaleY: eyeBlinkSquashY,
                                  scale: compactEyeScale,
                                  transformOrigin: `${rightEyeX}px ${eyeCenterY}px`,
                                }
                          }
                        >
                          <g clipPath={`url(#${clipEyeRId})`}>
                            <g mask={`url(#${lidMaskRId})`}>
                              <motion.g
                                style={
                                  reducedMotion
                                    ? undefined
                                    : { x: pupilTranslateX, y: pupilTranslateY }
                                }
                              >
                                <g
                                  style={{
                                    transform: `scale(${activePupilScale})`,
                                    transformOrigin: `${rightEyeX}px ${eyeCenterY}px`,
                                  }}
                                >
                                  <ellipse
                                    cx={rightEyeX}
                                    cy={eyeCenterY}
                                    rx="15.4"
                                    ry="19.6"
                                    fill={`url(#${eyeGradId})`}
                                    mask={`url(#${maskEyeRId})`}
                                  />
                                </g>
                              </motion.g>
                            </g>

                            {showLowerRimR && (
                              <motion.g
                                style={{
                                  y: reducedMotion
                                    ? getBaseLowerLidLift(effectiveMood, 'right')
                                    : rightLowerLidLiftY,
                                }}
                              >
                                <path
                                  d={`M${rightEyeX - 14} ${eyeCenterY + 31} Q${rightEyeX} ${eyeCenterY + 28} ${rightEyeX + 14} ${eyeCenterY + 31}`}
                                  stroke={eyelidEdgeStroke}
                                  strokeWidth="1.9"
                                  strokeLinecap="round"
                                  fill="none"
                                  opacity="0.48"
                                />
                              </motion.g>
                            )}

                            <motion.g
                              className="sakala-clay-eyelid"
                              style={{
                                y: reducedMotion ? getBaseLidY(effectiveMood, 'right') : rightEyelidY,
                                rotate: lidRotateR,
                                transformOrigin: `${rightEyeX}px ${eyeCenterY + 4}px`,
                              }}
                            >
                              <path
                                d={`M${rightEyeX - 17} ${eyeCenterY + upperLidSideOffset - 1} Q${rightEyeX} ${eyeCenterY + upperLidCtrlOffset - 0.5} ${rightEyeX + 17} ${eyeCenterY + upperLidSideOffset - 1}`}
                                stroke={eyelidEdgeStroke}
                                strokeWidth={isAngry ? '4.2' : '2.2'}
                                strokeLinecap="round"
                                fill="none"
                                opacity={isAngry ? '0.96' : isSad ? '0.78' : '0.74'}
                              />
                            </motion.g>
                          </g>

                          {isSad && !isMiniTopbar && (
                            <ellipse
                              cx={rightEyeX - 4}
                              cy={eyeCenterY + 17}
                              rx="7"
                              ry="2.2"
                              fill="#BAE6FD"
                              opacity="0.82"
                            />
                          )}
                        </motion.g>
                      )}
                    </>
                  )}

                  {/* Alert expressive eyebrow arcs for curious (?) and surprised (!) — zero sleepy drooping lids */}
                  {!isMiniTopbar && !happyEyesActive && isCurious && (
                    <motion.g
                      className="sakala-clay-brows"
                      initial={reducedMotion ? undefined : { opacity: 0, y: 2 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    >
                      {/* Left brow: gentle alert flat-tilt */}
                      <path
                        d={`M${leftEyeX - 14} ${eyeCenterY - 25} Q${leftEyeX} ${eyeCenterY - 28.5} ${leftEyeX + 13} ${eyeCenterY - 24}`}
                        stroke="#1E242B"
                        strokeWidth="4.2"
                        strokeLinecap="round"
                        fill="none"
                        opacity="0.88"
                      />
                      {/* Right brow: playfully raised inquisitive arch toward '?' emote */}
                      <path
                        d={`M${rightEyeX - 13} ${eyeCenterY - 27.5} Q${rightEyeX + 1} ${eyeCenterY - 35.5} ${rightEyeX + 15} ${eyeCenterY - 28.5}`}
                        stroke="#1E242B"
                        strokeWidth="4.4"
                        strokeLinecap="round"
                        fill="none"
                        opacity="0.94"
                      />
                    </motion.g>
                  )}

                  {!isMiniTopbar && !happyEyesActive && isSurprised && (
                    <motion.g
                      className="sakala-clay-brows"
                      initial={reducedMotion ? undefined : { opacity: 0, y: 3 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.12, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <path
                        d={`M${leftEyeX - 13} ${eyeCenterY - 27} Q${leftEyeX} ${eyeCenterY - 35} ${leftEyeX + 13} ${eyeCenterY - 27}`}
                        stroke="#1E242B"
                        strokeWidth="4"
                        strokeLinecap="round"
                        fill="none"
                        opacity="0.9"
                      />
                      <path
                        d={`M${rightEyeX - 13} ${eyeCenterY - 27} Q${rightEyeX} ${eyeCenterY - 35} ${rightEyeX + 13} ${eyeCenterY - 27}`}
                        stroke="#1E242B"
                        strokeWidth="4"
                        strokeLinecap="round"
                        fill="none"
                        opacity="0.9"
                      />
                    </motion.g>
                  )}
                </g>
              </motion.g>

              {/* Delicate ceramic contour rim */}
              <path
                d={SAKALA_BODY_PATH}
                stroke="#FFFDF2"
                strokeOpacity="0.18"
                strokeWidth="2"
                fill="none"
              />
            </g>

            {/* Expressive floating crown emote badges (outer <g> anchors position; inner <g> animates) */}
            {showCrownEmote && (
              <g className="sakala-clay-emote-layer" aria-hidden="true">
                {resolvedEmote === 'exclaim' && (
                  <g transform="translate(186, 6)">
                    <g className="sakala-emote-pop">
                      <rect x="-5" y="0" width="10" height="24" rx="5" fill="#EA580C" stroke="#FFFDF5" strokeWidth="2" />
                      <circle cx="0" cy="31" r="5" fill="#EA580C" stroke="#FFFDF5" strokeWidth="2" />
                    </g>
                  </g>
                )}
                {resolvedEmote === 'question' && (
                  <g transform="translate(188, 2)">
                    <g className="sakala-emote-curious">
                      <path
                        d="M-8 10 C-8 0, 10 0, 10 10 C10 17, 1 18, 1 24"
                        fill="none"
                        stroke="#FFFDF5"
                        strokeWidth="7.8"
                        strokeLinecap="round"
                      />
                      <path
                        d="M-8 10 C-8 0, 10 0, 10 10 C10 17, 1 18, 1 24"
                        fill="none"
                        stroke="#059669"
                        strokeWidth="4.8"
                        strokeLinecap="round"
                      />
                      <circle cx="1" cy="32" r="4.4" fill="#059669" stroke="#FFFDF5" strokeWidth="1.8" />
                    </g>
                  </g>
                )}
                {(resolvedEmote === 'angry' || resolvedEmote === 'steam') && (
                  <g className="sakala-emote-steam">
                    <g transform="translate(178, 34)">
                      <path
                        d="M-11 -4 Q-3 -4 -3 -12 M11 -4 Q3 -4 3 -12 M-11 4 Q-3 4 -3 12 M11 4 Q3 4 3 12"
                        fill="none"
                        stroke="#FFFDF5"
                        strokeWidth="5.2"
                        strokeLinecap="round"
                      />
                      <path
                        d="M-11 -4 Q-3 -4 -3 -12 M11 -4 Q3 -4 3 -12 M-11 4 Q-3 4 -3 12 M11 4 Q3 4 3 12"
                        fill="none"
                        stroke="#EF4444"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                      />
                    </g>
                    {resolvedEmote === 'steam' && (
                      <g>
                        <circle className="sakala-steam-puff p1" cx="42" cy="28" r="8.5" fill="#FCA5A5" />
                        <circle className="sakala-steam-puff p2" cx="30" cy="20" r="6.8" fill="#EF4444" />
                        <circle className="sakala-steam-puff p3" cx="20" cy="14" r="5" fill="#F87171" />
                      </g>
                    )}
                  </g>
                )}
                {resolvedEmote === 'sparkle' && (
                  <g className="sakala-emote-twinkle">
                    <path
                      d="M186 -2 L189.5 7.5 L199 11 L189.5 14.5 L186 24 L182.5 14.5 L173 11 L182.5 7.5 Z"
                      fill="#10B981"
                      stroke="#FFFDF5"
                      strokeWidth="1.6"
                    />
                    <path
                      d="M34 8 L36 14 L42 16 L36 18 L34 24 L32 18 L26 16 L32 14 Z"
                      fill="#F59E0B"
                      stroke="#FFFDF5"
                      strokeWidth="1.3"
                    />
                  </g>
                )}
                {resolvedEmote === 'heart' && (
                  <g transform="translate(186, 12)">
                    <g className="sakala-emote-pop">
                      <path
                        d="M0 10 C-14 0, -14 -12, 0 -4 C14 -12, 14 0, 0 10 Z"
                        fill="#F43F5E"
                        stroke="#FFFDF5"
                        strokeWidth="1.8"
                      />
                    </g>
                  </g>
                )}
                {resolvedEmote === 'tear' && (
                  <g transform="translate(190, 22)">
                    <g className="sakala-emote-pop">
                      <path
                        d="M0 -14 C-10 0, -11 10, 0 10 C11 10, 10 0, 0 -14 Z"
                        fill="#38BDF8"
                        stroke="#FFFDF5"
                        strokeWidth="1.8"
                      />
                    </g>
                  </g>
                )}
                {resolvedEmote === 'sleep' && (
                  <g transform="translate(174, 4)">
                    <g className="sakala-emote-twinkle">
                      <text
                        x="0"
                        y="18"
                        fill="#059669"
                        stroke="#FFFDF5"
                        strokeWidth="2.8"
                        paintOrder="stroke"
                        fontSize="22"
                        fontWeight="900"
                      >
                        z
                      </text>
                      <text
                        x="16"
                        y="4"
                        fill="#10B981"
                        stroke="#FFFDF5"
                        strokeWidth="2.4"
                        paintOrder="stroke"
                        fontSize="16"
                        fontWeight="900"
                      >
                        z
                      </text>
                    </g>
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
