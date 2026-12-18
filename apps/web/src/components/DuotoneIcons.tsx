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
  SolarLeastSoldIcon as DuotoneLeastSoldIcon,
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

import {
  Box,
  Boxes,
  Container,
  Cylinder,
  Grid2x2,
  Layers,
  Package,
  Tag,
} from 'lucide-react';
import { SolarPackIcon, type SolarIconProps } from './icons/SolarIcons';

export function DuotonePackIcon({
  packType,
  size = 16,
  active = false,
  className,
  ...props
}: SolarIconProps & { packType: PackUnitType }) {
  const normalized = (packType || '').trim().toLowerCase();
  const color = props.color ?? 'currentColor';
  const strokeWidth = active ? 2.15 : 1.85;

  if (normalized === 'dus') {
    return <Box size={size} strokeWidth={strokeWidth} className={className} color={color} aria-hidden />;
  }
  if (normalized === 'karton') {
    return <Boxes size={size} strokeWidth={strokeWidth} className={className} color={color} aria-hidden />;
  }
  if (normalized === 'pack') {
    return <Package size={size} strokeWidth={strokeWidth} className={className} color={color} aria-hidden />;
  }
  if (normalized === 'toples') {
    return <Cylinder size={size} strokeWidth={strokeWidth} className={className} color={color} aria-hidden />;
  }
  if (normalized === 'renceng') {
    return <Layers size={size} strokeWidth={strokeWidth} className={className} color={color} aria-hidden />;
  }
  if (normalized === 'ball') {
    return <Container size={size} strokeWidth={strokeWidth} className={className} color={color} aria-hidden />;
  }
  if (normalized === 'lusin') {
    return <Grid2x2 size={size} strokeWidth={strokeWidth} className={className} color={color} aria-hidden />;
  }
  if (normalized === 'pcs' || normalized === 'eceran') {
    return <Tag size={size} strokeWidth={strokeWidth} className={className} color={color} aria-hidden />;
  }
  return <SolarPackIcon size={size} active={active} className={className} {...props} />;
}
