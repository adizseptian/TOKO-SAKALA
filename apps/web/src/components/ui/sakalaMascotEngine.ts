export type SakalaMascotMood =
  | 'idle'
  | 'curious'
  | 'celebrate'
  | 'calm'
  | 'nudge'
  | 'sad'
  | 'angry'
  | 'surprised';

export type SakalaMascotEmote =
  | 'auto'
  | 'none'
  | 'exclaim'
  | 'question'
  | 'angry'
  | 'steam'
  | 'sparkle'
  | 'heart'
  | 'tear'
  | 'sleep';

export interface SakalaLookTarget {
  x: number;
  y: number;
}

export interface LookBeat {
  x: number;
  y: number;
  holdMs: number;
}

/**
 * Pillowy soft-bevel 3D clay squircle silhouette faithful to the official TOKO SAKALA logo.
 * Proportions match android-chrome-512x512.png with gentle outward-bowed clay walls.
 */
export const SAKALA_BODY_PATH =
  'M110 14' +
  'C162 14 186 20 197 35' +
  'C205 46 206 72 206 108' +
  'C206 144 204 173 195 185' +
  'C183 200 160 202 110 202' +
  'C60 202 37 200 25 185' +
  'C16 173 14 144 14 108' +
  'C14 72 15 46 23 35' +
  'C34 20 58 14 110 14Z';

/** Generous recessed cream porcelain face window matching the official logo proportions */
export const FACE_SCREEN_PATH_FULL =
  'M110 34' +
  'C148 34 169 35.5 178 43' +
  'C185 49 186 62 186 78' +
  'C186 94 185 107 178 113' +
  'C169 120.5 148 122 110 122' +
  'C72 122 51 120.5 42 113' +
  'C35 107 34 94 34 78' +
  'C34 62 35 49 42 43' +
  'C51 35.5 72 34 110 34Z';

/** Slightly larger simplified face window for micro topbar sizes (<= 36px) */
export const FACE_SCREEN_PATH_MINI =
  'M110 29' +
  'C152 29 175 31 183 39' +
  'C190 46 191 61 191 79' +
  'C191 97 190 112 183 119' +
  'C175 127 152 129 110 129' +
  'C68 129 45 127 37 119' +
  'C30 112 29 97 29 79' +
  'C29 61 30 46 37 39' +
  'C45 31 68 29 110 29Z';

const NATURAL_LOOK_BEATS: readonly LookBeat[] = [
  { x: 0.4, y: -0.6, holdMs: 1450 },
  { x: 8.6, y: -1.1, holdMs: 1600 },
  { x: -8.2, y: -4.2, holdMs: 1800 },
  { x: 0.2, y: -0.4, holdMs: 1550 },
  { x: 1.5, y: -5.4, holdMs: 1450 },
  { x: 8.9, y: -0.9, holdMs: 1650 },
  { x: -5.0, y: 3.2, holdMs: 1400 },
];

const CURIOUS_LOOK_BEATS: readonly LookBeat[] = [
  { x: -7.4, y: -2.0, holdMs: 1350 },
  { x: 8.4, y: -1.6, holdMs: 1450 },
  { x: -1.0, y: 3.4, holdMs: 1200 },
  { x: 4.5, y: -5.0, holdMs: 1500 },
  { x: 0.2, y: -0.5, holdMs: 1400 },
];

const CELEBRATE_LOOK_BEATS: readonly LookBeat[] = [
  { x: 0.0, y: -2.2, holdMs: 1250 },
  { x: 5.8, y: -4.0, holdMs: 1150 },
  { x: -5.8, y: -4.0, holdMs: 1150 },
  { x: 0.0, y: -1.2, holdMs: 1600 },
];

const CALM_LOOK_BEATS: readonly LookBeat[] = [
  { x: 0.0, y: -0.3, holdMs: 2200 },
  { x: 2.0, y: -0.9, holdMs: 1950 },
  { x: -2.0, y: -0.7, holdMs: 2050 },
  { x: 0.0, y: 0.2, holdMs: 2200 },
];

const NUDGE_LOOK_BEATS: readonly LookBeat[] = [
  { x: 5.4, y: 1.4, holdMs: 1350 },
  { x: 0.4, y: -0.8, holdMs: 1400 },
  { x: -4.8, y: -2.6, holdMs: 1300 },
  { x: 5.8, y: 2.0, holdMs: 1350 },
];

export const BLINK_GAP_SEQUENCE_MS = [2950, 4250, 1800, 3650, 4550] as const;

export function getBeatsForMood(mood: SakalaMascotMood): readonly LookBeat[] {
  switch (mood) {
    case 'curious':
      return CURIOUS_LOOK_BEATS;
    case 'celebrate':
      return CELEBRATE_LOOK_BEATS;
    case 'calm':
      return CALM_LOOK_BEATS;
    case 'nudge':
    case 'angry':
      return NUDGE_LOOK_BEATS;
    case 'sad':
      return [
        { x: -1.8, y: 3.6, holdMs: 1850 },
        { x: 1.4, y: 4.5, holdMs: 1950 },
        { x: 0.0, y: 3.2, holdMs: 2100 },
      ];
    case 'surprised':
      return [
        { x: 0.0, y: -1.6, holdMs: 1100 },
        { x: 2.2, y: -2.0, holdMs: 950 },
        { x: -2.2, y: -2.0, holdMs: 950 },
      ];
    default:
      return NATURAL_LOOK_BEATS;
  }
}

export function getBaseLidY(mood: SakalaMascotMood, side: 'left' | 'right' = 'left'): number {
  if (mood === 'calm') return -39;
  // Curious keeps the upper lid cleanly above the specular catchlight so the eye looks bright & alert.
  if (mood === 'curious') return side === 'left' ? -65 : -43;
  if (mood === 'nudge') return -44;
  if (mood === 'angry') return -29;
  if (mood === 'sad') return -33;
  if (mood === 'surprised') return -68;
  return -64;
}

export function getBaseLidRotate(mood: SakalaMascotMood, side: 'left' | 'right'): number {
  if (mood === 'angry') return side === 'left' ? 19 : -19;
  if (mood === 'sad') return side === 'left' ? -16 : 16;
  if (mood === 'nudge') return side === 'left' ? 7 : -7;
  // Lift the outer corner on the squinted eye (negative rotate on right eye in SVG) instead of drooping down.
  if (mood === 'curious') return side === 'left' ? 0 : -5;
  return 0;
}

/**
 * Resting upward lift for lower eyelid (negative Y moves upward from cheek).
 * Curious lifts the right cheek/lower lid playfully so the squint reads alert & inquisitive, never sleepy.
 */
export function getBaseLowerLidLift(mood: SakalaMascotMood, side: 'left' | 'right'): number {
  if (mood === 'curious') return side === 'right' ? -18 : 0;
  if (mood === 'calm') return -8;
  return 0;
}

export function getDefaultEmoteForMood(
  mood: SakalaMascotMood,
): Exclude<SakalaMascotEmote, 'auto'> {
  switch (mood) {
    case 'angry':
      return 'steam';
    case 'sad':
      return 'tear';
    case 'surprised':
      return 'exclaim';
    case 'celebrate':
      return 'sparkle';
    case 'curious':
      return 'question';
    case 'nudge':
      return 'exclaim';
    case 'calm':
      return 'sleep';
    default:
      return 'none';
  }
}

/**
 * Shared singleton window pointer/touch tracker so multiple SAKA mascots on screen
 * never register duplicate global event listeners.
 */
type PointerSubscriber = (clientX: number, clientY: number) => void;
type LeaveSubscriber = () => void;

const pointerSubscribers = new Set<PointerSubscriber>();
const leaveSubscribers = new Set<LeaveSubscriber>();
let globalListenersAttached = false;
let pendingFrame = 0;
let lastPointerX = 0;
let lastPointerY = 0;

function flushPointerFrame() {
  pendingFrame = 0;
  for (const fn of pointerSubscribers) {
    fn(lastPointerX, lastPointerY);
  }
}

function scheduleGlobalPointer(clientX: number, clientY: number) {
  lastPointerX = clientX;
  lastPointerY = clientY;
  if (!pendingFrame && typeof window !== 'undefined') {
    pendingFrame = window.requestAnimationFrame(flushPointerFrame);
  }
}

function handleGlobalPointerMove(ev: PointerEvent) {
  scheduleGlobalPointer(ev.clientX, ev.clientY);
}

function handleGlobalPointerDown(ev: PointerEvent) {
  scheduleGlobalPointer(ev.clientX, ev.clientY);
}

function handleGlobalTouchMove(ev: TouchEvent) {
  const t = ev.touches[0];
  if (t) scheduleGlobalPointer(t.clientX, t.clientY);
}

function handleGlobalPointerLeave() {
  for (const fn of leaveSubscribers) {
    fn();
  }
}

function attachGlobalListeners() {
  if (globalListenersAttached || typeof window === 'undefined') return;
  globalListenersAttached = true;
  window.addEventListener('pointermove', handleGlobalPointerMove, { passive: true });
  window.addEventListener('pointerdown', handleGlobalPointerDown, { passive: true });
  window.addEventListener('touchmove', handleGlobalTouchMove, { passive: true });
  document.addEventListener('pointerleave', handleGlobalPointerLeave);
}

function detachGlobalListenersIfIdle() {
  if (!globalListenersAttached || pointerSubscribers.size > 0 || typeof window === 'undefined') {
    return;
  }
  globalListenersAttached = false;
  if (pendingFrame) {
    window.cancelAnimationFrame(pendingFrame);
    pendingFrame = 0;
  }
  window.removeEventListener('pointermove', handleGlobalPointerMove);
  window.removeEventListener('pointerdown', handleGlobalPointerDown);
  window.removeEventListener('touchmove', handleGlobalTouchMove);
  document.removeEventListener('pointerleave', handleGlobalPointerLeave);
}

export function subscribeGlobalPointer(
  onPoint: PointerSubscriber,
  onLeave: LeaveSubscriber,
): () => void {
  pointerSubscribers.add(onPoint);
  leaveSubscribers.add(onLeave);
  attachGlobalListeners();

  return () => {
    pointerSubscribers.delete(onPoint);
    leaveSubscribers.delete(onLeave);
    detachGlobalListenersIfIdle();
  };
}
