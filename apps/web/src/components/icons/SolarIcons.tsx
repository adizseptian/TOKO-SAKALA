import type { ComponentType, SVGProps } from 'react';
import { motion } from 'motion/react';
import { Home2Icon as Home2Linear } from '@solar-icons/react/linear/home-2';
import { Home2Icon as Home2Bold } from '@solar-icons/react/bold/home-2';
import { BoxIcon as BoxLinear } from '@solar-icons/react/linear/box';
import { BoxIcon as BoxBold } from '@solar-icons/react/bold/box';
import { CartLarge2Icon as CartLinear } from '@solar-icons/react/linear/cart-large-2';
import { CartLarge2Icon as CartBold } from '@solar-icons/react/bold/cart-large-2';
import { WalletMoneyIcon as WalletLinear } from '@solar-icons/react/linear/wallet-money';
import { WalletMoneyIcon as WalletBold } from '@solar-icons/react/bold/wallet-money';
import { Widget2Icon as WidgetLinear } from '@solar-icons/react/linear/widget-2';
import { Widget2Icon as WidgetBold } from '@solar-icons/react/bold/widget-2';
import { BillListIcon as BillLinear } from '@solar-icons/react/linear/bill-list';
import { BillListIcon as BillBold } from '@solar-icons/react/bold/bill-list';
import { Banknote2Icon as BanknoteLinear } from '@solar-icons/react/linear/banknote-2';
import { Banknote2Icon as BanknoteBold } from '@solar-icons/react/bold/banknote-2';
import { Chart2Icon as ChartLinear } from '@solar-icons/react/linear/chart-2';
import { Chart2Icon as ChartBold } from '@solar-icons/react/bold/chart-2';
import { HistoryIcon as HistoryLinear } from '@solar-icons/react/linear/history';
import { HistoryIcon as HistoryBold } from '@solar-icons/react/bold/history';
import { DangerTriangleIcon as DangerLinear } from '@solar-icons/react/linear/danger-triangle';
import { DangerTriangleIcon as DangerBold } from '@solar-icons/react/bold/danger-triangle';
import { MagnifierIcon as MagnifierLinear } from '@solar-icons/react/linear/magnifier';
import { MagnifierIcon as MagnifierBold } from '@solar-icons/react/bold/magnifier';
import { Tuning2Icon as TuningLinear } from '@solar-icons/react/linear/tuning-2';
import { Tuning2Icon as TuningBold } from '@solar-icons/react/bold/tuning-2';
import { ClipboardCheckIcon as ClipboardCheckLinear } from '@solar-icons/react/linear/clipboard-check';
import { ClipboardCheckIcon as ClipboardCheckBold } from '@solar-icons/react/bold/clipboard-check';
import { VerifiedCheckIcon as VerifiedLinear } from '@solar-icons/react/linear/verified-check';
import { VerifiedCheckIcon as VerifiedBold } from '@solar-icons/react/bold/verified-check';
import { CalendarIcon as CalendarLinear } from '@solar-icons/react/linear/calendar';
import { CalendarIcon as CalendarBold } from '@solar-icons/react/bold/calendar';
import { BoxMinimalisticIcon as PackLinear } from '@solar-icons/react/linear/box-minimalistic';
import { BoxMinimalisticIcon as PackBold } from '@solar-icons/react/bold/box-minimalistic';
import { AddCircleIcon as AddLinear } from '@solar-icons/react/linear/add-circle';
import { AddCircleIcon as AddBold } from '@solar-icons/react/bold/add-circle';
import { MinusCircleIcon as MinusLinear } from '@solar-icons/react/linear/minus-circle';
import { MinusCircleIcon as MinusBold } from '@solar-icons/react/bold/minus-circle';

export interface SolarIconProps extends SVGProps<SVGSVGElement> {
  size?: number;
  active?: boolean;
}

type SolarComponent = ComponentType<{
  size?: number | string;
  strokeWidth?: number | string;
  className?: string;
  color?: string;
  'aria-hidden'?: boolean;
}>;

function createDualTierSolarIcon(
  LinearComp: SolarComponent,
  BoldComp: SolarComponent,
  defaultSize = 20
) {
  return function DualTierSolarIcon({
    size = defaultSize,
    active = false,
    className,
    color,
    style,
    ..._rest
  }: SolarIconProps) {
    if (active) {
      return (
        <BoldComp
          size={size}
          className={className}
          color={color ?? 'currentColor'}
          aria-hidden
        />
      );
    }
    return (
      <LinearComp
        size={size}
        strokeWidth={1.75}
        className={className}
        color={color ?? 'currentColor'}
        aria-hidden
      />
    );
  };
}

export const SolarBerandaIcon = createDualTierSolarIcon(Home2Linear, Home2Bold, 20);
export const SolarStokIcon = createDualTierSolarIcon(BoxLinear, BoxBold, 20);
export const SolarCatatIcon = createDualTierSolarIcon(CartLinear, CartBold, 21);
export const SolarSetoranIcon = createDualTierSolarIcon(WalletLinear, WalletBold, 20);
export const SolarLainnyaIcon = createDualTierSolarIcon(WidgetLinear, WidgetBold, 20);

export const SolarBiayaIcon = createDualTierSolarIcon(BillLinear, BillBold, 20);
export const SolarPemasukanIcon = createDualTierSolarIcon(BanknoteLinear, BanknoteBold, 20);
export const SolarLaporanIcon = createDualTierSolarIcon(ChartLinear, ChartBold, 20);
export const SolarRiwayatIcon = createDualTierSolarIcon(HistoryLinear, HistoryBold, 20);
export const SolarRusakIcon = createDualTierSolarIcon(DangerLinear, DangerBold, 20);

export const SolarSearchIcon = createDualTierSolarIcon(MagnifierLinear, MagnifierBold, 18);
export const SolarFilterIcon = createDualTierSolarIcon(TuningLinear, TuningBold, 16);
export const SolarChecklistIcon = createDualTierSolarIcon(ClipboardCheckLinear, ClipboardCheckBold, 18);
export const SolarCheckBadgeIcon = createDualTierSolarIcon(VerifiedLinear, VerifiedBold, 16);
export const SolarCalendarIcon = createDualTierSolarIcon(CalendarLinear, CalendarBold, 16);
export const SolarPackIcon = createDualTierSolarIcon(PackLinear, PackBold, 16);
export const SolarAddCircleIcon = createDualTierSolarIcon(AddLinear, AddBold, 18);
export const SolarMinusCircleIcon = createDualTierSolarIcon(MinusLinear, MinusBold, 18);

/**
 * InteractiveSaveIcon (Tier 1.5 Motion):
 * Solid diskette/vault silhouette paired with a spring-animated check stroke
 * that lights up cleanly on press or during saving.
 */
export function InteractiveSaveIcon({
  size = 18,
  active = false,
  className = '',
}: SolarIconProps) {
  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`sakala-interactive-save ${active ? 'is-active' : ''} ${className}`.trim()}
      animate={active ? { scale: [1, 1.09, 1] } : { scale: 1 }}
      whileTap={{ scale: 0.94 }}
      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
    >
      {/* Solid Diskette / Vault body with crisp negative-space top slot */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M5.25 3C4.00736 3 3 4.00736 3 5.25V18.75C3 19.9926 4.00736 21 5.25 21H11.1C10.42 20.02 10 18.82 10 17.5C10 13.91 12.91 11 16.5 11C18.23 11 19.8 11.68 20.96 12.78C20.99 12.61 21 12.43 21 12.25V7.91C21 7.11 20.68 6.35 20.12 5.79L18.21 3.88C17.65 3.32 16.89 3 16.09 3H15.5V7.25C15.5 8.08 14.83 8.75 14 8.75H8.5C7.67 8.75 7 8.08 7 7.25V3H5.25Z"
        fill="currentColor"
        fillOpacity={0.94}
      />
      {/* Diskette label shutter cutout */}
      <rect x="8.5" y="3.2" width="5.5" height="4" rx="1" fill="currentColor" fillOpacity={0.35} />
      {/* Glowing CheckCircle badge */}
      <motion.circle
        cx="16.5"
        cy="17.25"
        r="5.25"
        fill="var(--duotone-emerald, #059669)"
        animate={active ? { scale: [1, 1.12, 1] } : { scale: 1 }}
        transition={{ type: 'spring', stiffness: 460, damping: 22 }}
      />
      <motion.path
        className="sakala-save-check"
        d="M14.2 17.35L15.75 18.9L18.95 15.65"
        pathLength={1}
        stroke="#FFFFFF"
        strokeWidth="2.15"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={false}
        animate={active ? { pathLength: [0.35, 1], opacity: 1 } : { pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      />
    </motion.svg>
  );
}

/**
 * InteractiveDeleteIcon (Tier 1.5 Motion):
 * Solid TrashBin silhouette in Crimson Rose (#E11D48 / currentColor) with an
 * independent lid that tilts up (-20deg, -2px Y) on hover, tap, or swipe threshold.
 */
export function InteractiveDeleteIcon({
  size = 17,
  active = false,
  className = '',
}: SolarIconProps) {
  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`sakala-interactive-delete ${active ? 'is-active' : ''} ${className}`.trim()}
      whileTap={{ scale: 0.94 }}
      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
    >
      {/* Independent Lid Group */}
      <motion.g
        className="sakala-trash-lid"
        style={{ originX: '25%', originY: '80%' }}
        animate={active ? { rotate: -20, y: -2 } : { rotate: 0, y: 0 }}
        transition={{ type: 'spring', stiffness: 450, damping: 22 }}
      >
        <path
          d="M9.5 3.5C8.67 3.5 8 4.17 8 5V6H16V5C16 4.17 15.33 3.5 14.5 3.5H9.5Z"
          fill="currentColor"
        />
        <rect x="3.5" y="5.75" width="17" height="2.2" rx="1.1" fill="currentColor" />
      </motion.g>
      {/* Solid TrashBin Body with crisp negative-space ribs */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M5.75 9.25H18.25L17.32 19.1C17.19 20.46 16.05 21.5 14.68 21.5H9.32C7.95 21.5 6.81 20.46 6.68 19.1L5.75 9.25ZM10.1 12C9.69 12 9.35 12.34 9.35 12.75V17.75C9.35 18.16 9.69 18.5 10.1 18.5C10.51 18.5 10.85 18.16 10.85 17.75V12.75C10.85 12.34 10.51 12 10.1 12ZM13.9 12C13.49 12 13.15 12.34 13.15 12.75V17.75C13.15 18.16 13.49 18.5 13.9 18.5C14.31 18.5 14.65 18.16 14.65 17.75V12.75C14.65 12.34 14.31 12 13.9 12Z"
        fill="currentColor"
      />
    </motion.svg>
  );
}
