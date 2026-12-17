import type { ComponentType, SVGProps } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  BadgeCheck,
  Banknote,
  BarChart3,
  Boxes,
  Calendar,
  CircleMinus,
  CirclePlus,
  ClipboardCheck,
  History,
  Home,
  LayoutGrid,
  Package,
  Receipt,
  Save,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  Trash2,
  TrendingDown,
  Wallet,
} from 'lucide-react';

export interface SolarIconProps extends SVGProps<SVGSVGElement> {
  size?: number;
  active?: boolean;
}

type LucideIconComp = ComponentType<{
  size?: number | string;
  strokeWidth?: number | string;
  className?: string;
  color?: string;
  'aria-hidden'?: boolean;
}>;

function createLucideAdapter(Icon: LucideIconComp, defaultSize = 20) {
  return function LucideIconAdapter({
    size = defaultSize,
    active = false,
    className,
    color,
  }: SolarIconProps) {
    return (
      <Icon
        size={size}
        strokeWidth={active ? 2.35 : 1.9}
        className={className}
        color={color ?? 'currentColor'}
        aria-hidden
      />
    );
  };
}

export const SolarBerandaIcon = createLucideAdapter(Home, 20);
export const SolarStokIcon = createLucideAdapter(Boxes, 20);
export const SolarCatatIcon = createLucideAdapter(ShoppingCart, 21);
export const SolarSetoranIcon = createLucideAdapter(Wallet, 20);
export const SolarLainnyaIcon = createLucideAdapter(LayoutGrid, 20);

export const SolarBiayaIcon = createLucideAdapter(Receipt, 20);
export const SolarPemasukanIcon = createLucideAdapter(Banknote, 20);
export const SolarLaporanIcon = createLucideAdapter(BarChart3, 20);
export const SolarRiwayatIcon = createLucideAdapter(History, 20);
export const SolarRusakIcon = createLucideAdapter(AlertTriangle, 20);

export const SolarSearchIcon = createLucideAdapter(Search, 18);
export const SolarFilterIcon = createLucideAdapter(SlidersHorizontal, 16);
export const SolarLeastSoldIcon = createLucideAdapter(TrendingDown, 16);
export const SolarChecklistIcon = createLucideAdapter(ClipboardCheck, 18);
export const SolarCheckBadgeIcon = createLucideAdapter(BadgeCheck, 16);
export const SolarCalendarIcon = createLucideAdapter(Calendar, 16);
export const SolarPackIcon = createLucideAdapter(Package, 16);
export const SolarAddCircleIcon = createLucideAdapter(CirclePlus, 18);
export const SolarMinusCircleIcon = createLucideAdapter(CircleMinus, 18);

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
