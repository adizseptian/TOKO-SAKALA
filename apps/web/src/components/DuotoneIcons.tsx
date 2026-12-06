export type PackUnitType =
  | 'Dus'
  | 'Pack'
  | 'Toples'
  | 'Renceng'
  | 'Ball'
  | 'Karton'
  | 'Pcs'
  | string;

export {
  type SolarIconProps as DuotoneIconProps,
  SolarBerandaIcon as DuotoneBerandaIcon,
  SolarStokIcon as DuotoneStokIcon,
  SolarCatatIcon as DuotoneCatatIcon,
  SolarSetoranIcon as DuotoneSetoranIcon,
  SolarLainnyaIcon as DuotoneLainnyaIcon,
  SolarChecklistIcon as DuotoneLatestStockIcon,
  SolarCheckBadgeIcon as DuotoneCheckBadgeIcon,
  SolarBiayaIcon as DuotoneBiayaIcon,
  SolarPemasukanIcon as DuotonePemasukanIcon,
  SolarLaporanIcon as DuotoneLaporanIcon,
  SolarRiwayatIcon as DuotoneRiwayatIcon,
  SolarRusakIcon as DuotoneRusakIcon,
  SolarAddCircleIcon as DuotoneRestokIcon,
  SolarMinusCircleIcon as DuotoneUnsoldIcon,
  SolarFilterIcon as DuotoneLeastSoldIcon,
  SolarCatatIcon as DuotoneBelanjaIcon,
  SolarPackIcon as DuotonePackBaseIcon,
  InteractiveSaveIcon,
  InteractiveDeleteIcon,
} from './icons/SolarIcons';

export {
  QuickActionBelanjaBadge,
  QuickActionCekStokBadge,
  QuickActionSetoranBadge,
  QuickActionBiayaBadge,
  CategoryMakananBadge,
  CategoryMinumanBadge,
  CategorySnackBadge,
  CategorySeduhanBadge,
  CategoryRokokBadge,
  CategoryLainnyaBadge,
  CategoryBadge25D,
} from './icons/DimensionalBadges';

import { SolarPackIcon, type SolarIconProps } from './icons/SolarIcons';

export function DuotonePackIcon({
  packType: _packType,
  size = 16,
  active = false,
  className,
  ...props
}: SolarIconProps & { packType: PackUnitType }) {
  return <SolarPackIcon size={size} active={active} className={className} {...props} />;
}
