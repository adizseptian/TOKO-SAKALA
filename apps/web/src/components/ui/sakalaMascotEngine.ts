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
 * Soft-touch matte 3D clay Baby Penguin silhouette ("SAKA") with iconic lime-olive hoodie.
 * Coordinates traced directly from the uploaded SAKA penguin photo at 220x220 scale.
 */
export const SAKALA_BODY_PATH =
  'M110 22' +
  'C148 22 172 44 177 84' +
  'C182 118 181 158 171 182' +
  'C158 205 136 208 110 208' +
  'C84 208 62 205 49 182' +
  'C39 158 38 118 43 84' +
  'C48 44 72 22 110 22Z';

/** Twin heart-arched warm cream porcelain face patches extending down into the hoodie V-neck */
export const FACE_SCREEN_PATH_FULL =
  'M110 82' +
  'C104 60 95 45 77 45' +
  'C56 45 45 66 47 94' +
  'C49 116 67 132 110 139' +
  'C153 132 171 116 173 94' +
  'C175 66 164 45 143 45' +
  'C125 45 116 60 110 82Z';

/** Slightly wider simplified face mask for micro topbar sizes (<= 36px) */
export const FACE_SCREEN_PATH_MINI =
  'M110 79' +
  'C103 57 93 41 74 41' +
  'C51 41 41 64 43 94' +
  'C46 118 66 133 110 140' +
  'C154 133 174 118 177 94' +
  'C179 64 169 41 146 41' +
  'C127 41 117 57 110 79Z';

export type SakalaPenguinAction =
  | 'idle'
  | 'wave'
  | 'jump'
  | 'dance'
  | 'heart'
  | 'peek';

const NATURAL_LOOK_BEATS: readonly LookBeat[] = [
  { x: 0.3, y: -0.4, holdMs: 1500 },
  { x: 6.2, y: -0.9, holdMs: 1550 },
  { x: -6.0, y: -2.4, holdMs: 1700 },
  { x: 0.0, y: -0.2, holdMs: 1450 },
  { x: 1.4, y: -3.4, holdMs: 1350 },
  { x: 5.8, y: -0.6, holdMs: 1500 },
  { x: -4.2, y: 1.8, holdMs: 1350 },
];

const CURIOUS_LOOK_BEATS: readonly LookBeat[] = [
  { x: 5.4, y: -2.6, holdMs: 1100 },
  { x: -5.2, y: -1.4, holdMs: 1150 },
  { x: 4.4, y: -2.8, holdMs: 1200 },
  { x: -1.0, y: 1.4, holdMs: 1000 },
  { x: 0.2, y: -0.8, holdMs: 1200 },
];

const CELEBRATE_LOOK_BEATS: readonly LookBeat[] = [
  { x: 0.0, y: -1.8, holdMs: 1050 },
  { x: 5.0, y: -2.8, holdMs: 950 },
  { x: -5.0, y: -2.8, holdMs: 950 },
  { x: 0.0, y: -0.6, holdMs: 1350 },
];

const CALM_LOOK_BEATS: readonly LookBeat[] = [
  { x: 0.0, y: -0.2, holdMs: 2200 },
  { x: 1.6, y: -0.6, holdMs: 1950 },
  { x: -1.6, y: -0.5, holdMs: 2050 },
  { x: 0.0, y: 0.1, holdMs: 2200 },
];

const NUDGE_LOOK_BEATS: readonly LookBeat[] = [
  { x: 4.8, y: -0.5, holdMs: 1050 },
  { x: 0.2, y: -1.0, holdMs: 1150 },
  { x: -4.4, y: -1.6, holdMs: 1100 },
  { x: 5.2, y: 0.2, holdMs: 1100 },
];

export const BLINK_GAP_SEQUENCE_MS = [2850, 4150, 1750, 3550, 4450] as const;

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
        { x: -1.4, y: 2.8, holdMs: 1850 },
        { x: 1.2, y: 3.4, holdMs: 1950 },
        { x: 0.0, y: 2.4, holdMs: 2100 },
      ];
    case 'surprised':
      return [
        { x: 0.0, y: -1.4, holdMs: 950 },
        { x: 2.0, y: -1.8, holdMs: 850 },
        { x: -2.0, y: -1.8, holdMs: 850 },
      ];
    default:
      return NATURAL_LOOK_BEATS;
  }
}

export function getBaseLidY(mood: SakalaMascotMood, _side: 'left' | 'right' = 'left'): number {
  if (mood === 'calm') return -20;
  if (mood === 'curious') return -50;
  if (mood === 'nudge') return -44;
  if (mood === 'angry') return -18;
  if (mood === 'sad') return -22;
  if (mood === 'surprised') return -56;
  return -50;
}

export function getBaseLidRotate(mood: SakalaMascotMood, side: 'left' | 'right'): number {
  if (mood === 'angry') return side === 'left' ? 22 : -22;
  if (mood === 'sad') return side === 'left' ? -18 : 18;
  if (mood === 'nudge') return side === 'left' ? 8 : -8;
  return 0;
}

export function getBaseLowerLidLift(
  mood: SakalaMascotMood,
  side: 'left' | 'right' = 'left',
): number {
  if (mood === 'curious' && side === 'right') return -9;
  return 0;
}

export function getBrowPose(
  mood: SakalaMascotMood,
  side: 'left' | 'right',
): { y: number; rotate: number } {
  switch (mood) {
    case 'angry':
      return { y: 4.5, rotate: side === 'left' ? 20 : -20 };
    case 'sad':
      return { y: 2.2, rotate: side === 'left' ? -18 : 18 };
    case 'surprised':
      return { y: -5.5, rotate: side === 'left' ? -8 : 8 };
    case 'curious':
      return side === 'right' ? { y: -4.2, rotate: 6 } : { y: 1.2, rotate: -4 };
    case 'celebrate':
      return { y: -2.8, rotate: side === 'left' ? -6 : 6 };
    case 'nudge':
      return side === 'right' ? { y: -2.5, rotate: 4 } : { y: 0.4, rotate: 6 };
    case 'calm':
      return { y: 1.4, rotate: side === 'left' ? -3 : 3 };
    default:
      return { y: 0, rotate: side === 'left' ? -4 : 4 };
  }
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
