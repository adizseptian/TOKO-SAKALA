import type { ComponentType, SVGProps } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  SolarAddCircleLinear,
  SolarBanknote2Linear,
  SolarBillListLinear,
  SolarBoxLinear,
  SolarBoxMinimalisticBoldDuotone,
  SolarBoxMinimalisticLinear,
  SolarCalendarLinear,
  SolarCartLarge2Linear,
  SolarChart2BoldDuotone,
  SolarChart2Linear,
  SolarClipboardCheckBoldDuotone,
  SolarClipboardCheckLinear,
  SolarDangerTriangleBoldDuotone,
  SolarDangerTriangleLinear,
  SolarDisketteBoldDuotone,
  SolarDisketteLinear,
  SolarGraphDownLinear,
  SolarHistoryBoldDuotone,
  SolarHistoryLinear,
  SolarHome2BoldDuotone,
  SolarHome2Linear,
  SolarMagnifierLinear,
  SolarMinusCircleLinear,
  SolarTrashBinTrashBoldDuotone,
  SolarTrashBinTrashLinear,
  SolarTuning2Linear,
  SolarVerifiedCheckBoldDuotone,
  SolarWalletMoneyBoldDuotone,
  SolarWalletMoneyLinear,
  SolarWidget5BoldDuotone,
  SolarWidget5Linear,
  type SolarFocusIconProps,
} from './SolarFocusIcons';

export interface SolarIconProps extends SVGProps<SVGSVGElement> {
  size?: number;
  active?: boolean;
}

function createSolarAdapter(
  LinearIcon: ComponentType<SolarFocusIconProps>,
  ActiveIcon?: ComponentType<SolarFocusIconProps>,
  defaultSize = 20,
) {
  return function SolarLocalAdapter({
    size = defaultSize,
    active = false,
    className,
    color,
    style,
  }: SolarIconProps) {
    const mergedStyle = color ? { color, ...style } : style;
    if (active && ActiveIcon) {
      return (
        <ActiveIcon
          size={size}
          className={className}
          style={mergedStyle}
        />
      );
    }
    return (
      <LinearIcon
        size={size}
        strokeWidth={active ? 2.15 : 1.85}
        className={className}
        style={mergedStyle}
      />
    );
  };
}

export const SolarBerandaIcon = createSolarAdapter(SolarHome2Linear, SolarHome2BoldDuotone, 20);
export const SolarStokIcon = createSolarAdapter(SolarBoxMinimalisticLinear, SolarBoxMinimalisticBoldDuotone, 20);
export const SolarCatatIcon = createSolarAdapter(SolarCartLarge2Linear, undefined, 21);
export const SolarSetoranIcon = createSolarAdapter(SolarWalletMoneyLinear, SolarWalletMoneyBoldDuotone, 20);
export const SolarLainnyaIcon = createSolarAdapter(SolarWidget5Linear, SolarWidget5BoldDuotone, 20);

export const SolarBiayaIcon = createSolarAdapter(SolarBillListLinear, undefined, 20);
export const SolarPemasukanIcon = createSolarAdapter(SolarBanknote2Linear, undefined, 20);
export const SolarLaporanIcon = createSolarAdapter(SolarChart2Linear, SolarChart2BoldDuotone, 20);
export const SolarRiwayatIcon = createSolarAdapter(SolarHistoryLinear, SolarHistoryBoldDuotone, 20);
export const SolarRusakIcon = createSolarAdapter(SolarDangerTriangleLinear, SolarDangerTriangleBoldDuotone, 20);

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

export const SolarLeastSoldIcon = createSolarAdapter(SolarGraphDownLinear, undefined, 16);
export const SolarChecklistIcon = createSolarAdapter(SolarClipboardCheckLinear, SolarClipboardCheckBoldDuotone, 18);
export const SolarCheckBadgeIcon = createSolarAdapter(SolarVerifiedCheckBoldDuotone, SolarVerifiedCheckBoldDuotone, 16);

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

export const SolarPackIcon = createSolarAdapter(SolarBoxLinear, undefined, 16);
export const SolarAddCircleIcon = createSolarAdapter(SolarAddCircleLinear, undefined, 18);
export const SolarMinusCircleIcon = createSolarAdapter(SolarMinusCircleLinear, undefined, 18);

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
      {active ? (
        <SolarDisketteBoldDuotone size={size} />
      ) : (
        <SolarDisketteLinear size={size} strokeWidth={2} />
      )}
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
      {active ? (
        <SolarTrashBinTrashBoldDuotone size={size} />
      ) : (
        <SolarTrashBinTrashLinear size={size} strokeWidth={2} />
      )}
    </motion.span>
  );
}
