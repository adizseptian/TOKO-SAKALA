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

function LucideBadgeFrame({
  size = 48,
  className = '',
  background,
  color = '#ffffff',
  children,
}: {
  size?: number;
  className?: string;
  background: string;
  color?: string;
  children: ReactNode;
}) {
  const radius = Math.max(8, Math.round(size * 0.3));
  return (
    <span
      aria-hidden="true"
      className={`dimensional-badge-25d ${className}`.trim()}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: `${radius}px`,
        background,
        color,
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
    <LucideBadgeFrame size={size} className={className} background="#059669">
      <ShoppingBag size={Math.round(size * 0.52)} strokeWidth={2.1} aria-hidden="true" />
    </LucideBadgeFrame>
  );
}

export function QuickActionCekStokBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <LucideBadgeFrame size={size} className={className} background="#2563eb">
      <ClipboardCheck size={Math.round(size * 0.52)} strokeWidth={2.1} aria-hidden="true" />
    </LucideBadgeFrame>
  );
}

export function QuickActionSetoranBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <LucideBadgeFrame size={size} className={className} background="#0d9488">
      <Wallet size={Math.round(size * 0.52)} strokeWidth={2.1} aria-hidden="true" />
    </LucideBadgeFrame>
  );
}

export function QuickActionBiayaBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <LucideBadgeFrame size={size} className={className} background="#b45309">
      <Receipt size={Math.round(size * 0.52)} strokeWidth={2.1} aria-hidden="true" />
    </LucideBadgeFrame>
  );
}

export function CategoryMakananBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <LucideBadgeFrame size={size} className={className} background="#b45309">
      <Utensils size={Math.round(size * 0.54)} strokeWidth={2.1} aria-hidden="true" />
    </LucideBadgeFrame>
  );
}

export function CategoryMinumanBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <LucideBadgeFrame size={size} className={className} background="#1d4ed8">
      <CupSoda size={Math.round(size * 0.54)} strokeWidth={2.1} aria-hidden="true" />
    </LucideBadgeFrame>
  );
}

export function CategorySnackBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <LucideBadgeFrame size={size} className={className} background="#4f46e5">
      <Cookie size={Math.round(size * 0.54)} strokeWidth={2.1} aria-hidden="true" />
    </LucideBadgeFrame>
  );
}

export function CategorySeduhanBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <LucideBadgeFrame size={size} className={className} background="#047857">
      <Coffee size={Math.round(size * 0.54)} strokeWidth={2.1} aria-hidden="true" />
    </LucideBadgeFrame>
  );
}

export function CategoryRokokBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <LucideBadgeFrame size={size} className={className} background="#334155">
      <Cigarette size={Math.round(size * 0.54)} strokeWidth={2.1} aria-hidden="true" />
    </LucideBadgeFrame>
  );
}

export function CategoryLainnyaBadge({ size = 48, className }: DimensionalBadgeProps) {
  return (
    <LucideBadgeFrame size={size} className={className} background="#0f4c4c">
      <Package size={Math.round(size * 0.54)} strokeWidth={2.1} aria-hidden="true" />
    </LucideBadgeFrame>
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
