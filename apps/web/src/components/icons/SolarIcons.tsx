import type { SVGProps } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  BadgeCheck,
  Banknote,
  BarChart3,
  Boxes,
  CircleMinus,
  CirclePlus,
  ClipboardCheck,
  History,
  Home,
  LayoutGrid,
  Package,
  Receipt,
  Save,
  ShoppingCart,
  Trash2,
  TrendingDown,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import {
  SolarCalendarLinear,
  SolarMagnifierLinear,
  SolarTuning2Linear,
} from './SolarFocusIcons';

export interface SolarIconProps extends SVGProps<SVGSVGElement> {
  size?: number;
  active?: boolean;
}

function createSolarAdapter(Icon: LucideIcon, defaultSize = 20) {
  return function SolarLucideAdapter({
    size = defaultSize,
    active = false,
    className,
    color,
  }: SolarIconProps) {
    return (
      <Icon
        size={size}
        strokeWidth={active ? 2.2 : 1.85}
        className={className}
        color={color ?? 'currentColor'}
        aria-hidden
      />
    );
  };
}

export const SolarBerandaIcon = createSolarAdapter(Home, 20);
export const SolarStokIcon = createSolarAdapter(Boxes, 20);
export const SolarCatatIcon = createSolarAdapter(ShoppingCart, 21);
export const SolarSetoranIcon = createSolarAdapter(Wallet, 20);
export const SolarLainnyaIcon = createSolarAdapter(LayoutGrid, 20);

export const SolarBiayaIcon = createSolarAdapter(Receipt, 20);
export const SolarPemasukanIcon = createSolarAdapter(Banknote, 20);
export const SolarLaporanIcon = createSolarAdapter(BarChart3, 20);
export const SolarRiwayatIcon = createSolarAdapter(History, 20);
export const SolarRusakIcon = createSolarAdapter(AlertTriangle, 20);

export function SolarSearchIcon({
  size = 18,
  active = false,
  className,
  color,
  style,
}: SolarIconProps) {
  return (
    <SolarMagnifierLinear
      size={size}
      strokeWidth={active ? 2.15 : 1.85}
      className={className}
      style={{ color: color ?? 'currentColor', ...style }}
    />
  );
}
export function SolarFilterIcon({
  size = 16,
  active = false,
  className,
  color,
  style,
}: SolarIconProps) {
  return (
    <SolarTuning2Linear
      size={size}
      strokeWidth={active ? 2.15 : 1.85}
      className={className}
      style={{ color: color ?? 'currentColor', ...style }}
    />
  );
}
export const SolarLeastSoldIcon = createSolarAdapter(TrendingDown, 16);
export const SolarChecklistIcon = createSolarAdapter(ClipboardCheck, 18);
export const SolarCheckBadgeIcon = createSolarAdapter(BadgeCheck, 16);
export function SolarCalendarIcon({
  size = 16,
  active = false,
  className,
  color,
  style,
}: SolarIconProps) {
  return (
    <SolarCalendarLinear
      size={size}
      strokeWidth={active ? 2.15 : 1.85}
      className={className}
      style={{ color: color ?? 'currentColor', ...style }}
    />
  );
}
export const SolarPackIcon = createSolarAdapter(Package, 16);
export const SolarAddCircleIcon = createSolarAdapter(CirclePlus, 18);
export const SolarMinusCircleIcon = createSolarAdapter(CircleMinus, 18);

export function InteractiveSaveIcon({
  size = 18,
  active = false,
  className = '',
}: SolarIconProps) {
  const prefersReducedMotion = useReducedMotion();
  return (
    <motion.span
      aria-hidden="true"
      className={`sakala-interactive-save ${active ? 'is-active' : ''} ${className}`.trim()}
      animate={prefersReducedMotion ? { scale: 1 } : active ? { scale: [1, 1.09, 1] } : { scale: 1 }}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
      transition={
        prefersReducedMotion
          ? { duration: 0 }
          : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }
      }
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
    >
      <Save size={size} strokeWidth={2.1} aria-hidden="true" />
    </motion.span>
  );
}

export function InteractiveDeleteIcon({
  size = 17,
  active = false,
  className = '',
}: SolarIconProps) {
  const prefersReducedMotion = useReducedMotion();
  return (
    <motion.span
      aria-hidden="true"
      className={`sakala-interactive-delete ${active ? 'is-active' : ''} ${className}`.trim()}
      animate={
        prefersReducedMotion
          ? { rotate: 0, scale: 1 }
          : active
            ? { rotate: -14, scale: 1.06 }
            : { rotate: 0, scale: 1 }
      }
      whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
      transition={
        prefersReducedMotion
          ? { duration: 0 }
          : { type: 'spring', stiffness: 420, damping: 24 }
      }
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
    >
      <Trash2 size={size} strokeWidth={2.1} aria-hidden="true" />
    </motion.span>
  );
}
