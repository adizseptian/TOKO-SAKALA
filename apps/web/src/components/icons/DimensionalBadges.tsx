import type { ReactNode } from 'react';
import {
  Cigarette,
  ClipboardCheck,
  Coffee,
  Cookie,
  CupSoda,
  Package,
  Receipt,
  ShoppingBag,
  Utensils,
  Wallet,
} from 'lucide-react';

export interface DimensionalBadgeProps {
  size?: number;
  className?: string;
}

function DimensionalBadgeFrame({
  size = 48,
  className = '',
  toneClass = '',
  background,
  color = 'var(--cta-fg)',
  children,
}: {
  size?: number;
  className?: string;
  toneClass?: string;
  background?: string;
  color?: string;
  children: ReactNode;
}) {
  const radius = Math.max(8, Math.round(size * 0.3));
  return (
    <span
      aria-hidden="true"
      className={`dimensional-badge-25d ${toneClass} ${className}`.trim()}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: `${radius}px`,
        ...(background ? { background } : {}),
        ...(toneClass ? {} : { color }),
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      {children}
    </span>
  );
}

export function QuickActionBelanjaBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <DimensionalBadgeFrame size={size} className={className} background="var(--cta-accent)">
      <ShoppingBag size={Math.round(size * 0.52)} strokeWidth={2.1} aria-hidden="true" />
    </DimensionalBadgeFrame>
  );
}

export function QuickActionCekStokBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <DimensionalBadgeFrame size={size} className={className} background="var(--blue)">
      <ClipboardCheck size={Math.round(size * 0.52)} strokeWidth={2.1} aria-hidden="true" />
    </DimensionalBadgeFrame>
  );
}

export function QuickActionSetoranBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <DimensionalBadgeFrame size={size} className={className} background="var(--green)">
      <Wallet size={Math.round(size * 0.52)} strokeWidth={2.1} aria-hidden="true" />
    </DimensionalBadgeFrame>
  );
}

export function QuickActionBiayaBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <DimensionalBadgeFrame size={size} className={className} background="var(--amber)">
      <Receipt size={Math.round(size * 0.52)} strokeWidth={2.1} aria-hidden="true" />
    </DimensionalBadgeFrame>
  );
}

export function CategoryMakananBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <DimensionalBadgeFrame size={size} className={className} toneClass="is-cat-makanan">
      <Utensils size={Math.round(size * 0.54)} strokeWidth={2} aria-hidden="true" />
    </DimensionalBadgeFrame>
  );
}

export function CategoryMinumanBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <DimensionalBadgeFrame size={size} className={className} toneClass="is-cat-minuman">
      <CupSoda size={Math.round(size * 0.54)} strokeWidth={2} aria-hidden="true" />
    </DimensionalBadgeFrame>
  );
}

export function CategorySnackBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <DimensionalBadgeFrame size={size} className={className} toneClass="is-cat-snack">
      <Cookie size={Math.round(size * 0.54)} strokeWidth={2} aria-hidden="true" />
    </DimensionalBadgeFrame>
  );
}

export function CategorySeduhanBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <DimensionalBadgeFrame size={size} className={className} toneClass="is-cat-seduhan">
      <Coffee size={Math.round(size * 0.54)} strokeWidth={2} aria-hidden="true" />
    </DimensionalBadgeFrame>
  );
}

export function CategoryRokokBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <DimensionalBadgeFrame size={size} className={className} toneClass="is-cat-rokok">
      <Cigarette size={Math.round(size * 0.54)} strokeWidth={2} aria-hidden="true" />
    </DimensionalBadgeFrame>
  );
}

export function CategoryLainnyaBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <DimensionalBadgeFrame size={size} className={className} toneClass="is-cat-lainnya">
      <Package size={Math.round(size * 0.54)} strokeWidth={2} aria-hidden="true" />
    </DimensionalBadgeFrame>
  );
}

export function CategoryBadge25D({
  category,
  size = 48,
  className,
}: DimensionalBadgeProps & { category: string }) {
  switch (category) {
    case 'Makanan':
      return <CategoryMakananBadge size={size} className={className} />;
    case 'Minuman':
      return <CategoryMinumanBadge size={size} className={className} />;
    case 'Snack':
      return <CategorySnackBadge size={size} className={className} />;
    case 'Seduhan':
      return <CategorySeduhanBadge size={size} className={className} />;
    case 'Rokok':
      return <CategoryRokokBadge size={size} className={className} />;
    default:
      return <CategoryLainnyaBadge size={size} className={className} />;
  }
}
