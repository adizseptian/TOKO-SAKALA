import React from 'react';
import { motion } from 'motion/react';
import {
  Bell,
  Box,
  Coffee,
  Cookie,
  CupSoda,
  Droplets,
  Egg,
  Eye,
  EyeOff,
  Flame,
  Package,
  Plus,
  ShoppingBag,
  Sparkles,
  Tag,
  Utensils,
  Wheat,
  Zap,
} from 'lucide-react';

export const BENTO_ICON_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 30,
  mass: 0.8,
};

export function AnimatedBell({
  hasAlert = false,
  ringKey = 0,
  size = 20,
  className = '',
}: {
  hasAlert?: boolean;
  ringKey?: number;
  size?: number;
  className?: string;
}) {
  return (
    <motion.span
      key={ringKey}
      className={`animated-icon-wrap ${className}`.trim()}
      initial={hasAlert || ringKey > 0 ? { rotate: 0 } : false}
      animate={hasAlert || ringKey > 0 ? { rotate: [0, -14, 12, -8, 4, 0] } : { rotate: 0 }}
      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
      whileTap={{ rotate: [0, -14, 12, -6, 0], scale: 0.94 }}
      style={{ display: 'inline-flex', position: 'relative', alignItems: 'center', justifyContent: 'center' }}
    >
      <Bell size={size} strokeWidth={2} aria-hidden="true" />
      {hasAlert ? <span className="bell-alert-dot" aria-hidden="true" /> : null}
    </motion.span>
  );
}

export function AnimatedEye({
  hidden,
  size = 18,
  className = '',
}: {
  hidden: boolean;
  size?: number;
  className?: string;
}) {
  return (
    <motion.span
      key={hidden ? 'eye-closed' : 'eye-open'}
      className={`animated-icon-wrap ${className}`.trim()}
      initial={{ scaleY: 0.35, opacity: 0.65 }}
      animate={{ scaleY: 1, opacity: 1 }}
      transition={BENTO_ICON_SPRING}
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
    >
      {hidden ? <EyeOff size={size} strokeWidth={2} aria-hidden="true" /> : <Eye size={size} strokeWidth={2} aria-hidden="true" />}
    </motion.span>
  );
}

export function AnimatedCheck({
  checked = true,
  size = 16,
  strokeWidth = 2.4,
  className = '',
}: {
  checked?: boolean;
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`animated-check-svg ${className}`.trim()}
      aria-hidden="true"
    >
      <motion.path
        d="M5 13l4 4L19 7"
        initial={checked ? { pathLength: 0, opacity: 0.35 } : { pathLength: 0, opacity: 0 }}
        animate={checked ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      />
    </svg>
  );
}

export function AnimatedTrash({
  isOpen = false,
  size = 18,
  className = '',
}: {
  isOpen?: boolean;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`animated-trash-svg ${className}`.trim()}
      aria-hidden="true"
    >
      <motion.g
        animate={isOpen ? { rotate: -22, y: -2 } : { rotate: 0, y: 0 }}
        transition={BENTO_ICON_SPRING}
        style={{ transformOrigin: '6px 6px' }}
      >
        <path d="M3 6h18" />
        <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
      </motion.g>
      <motion.g
        animate={isOpen ? { rotate: -12 } : { rotate: 0 }}
        transition={BENTO_ICON_SPRING}
        style={{ transformOrigin: '12px 14px' }}
      >
        <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
        <line x1="10" y1="11" x2="10" y2="17" />
        <line x1="14" y1="11" x2="14" y2="17" />
      </motion.g>
    </svg>
  );
}

export function AnimatedPlus({
  isOpen = false,
  size = 24,
  className = '',
}: {
  isOpen?: boolean;
  size?: number;
  className?: string;
}) {
  return (
    <motion.span
      className={`animated-icon-wrap ${className}`.trim()}
      animate={{ rotate: isOpen ? 90 : 0 }}
      transition={BENTO_ICON_SPRING}
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
    >
      <Plus size={size} strokeWidth={2.4} aria-hidden="true" />
    </motion.span>
  );
}

export function CategorySemanticIcon({
  category,
  size = 18,
  className = '',
}: {
  category?: string;
  size?: number;
  className?: string;
}) {
  const c = (category || '').toLowerCase();
  if (c.includes('minum') || c.includes('kopi') || c.includes('teh')) {
    return <CupSoda size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (c.includes('makan') || c.includes('snack') || c.includes('kue') || c.includes('goreng')) {
    return <Utensils size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (c.includes('kemas') || c.includes('plastik') || c.includes('box') || c.includes('cup')) {
    return <ShoppingBag size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (c.includes('bahan') || c.includes('baku') || c.includes('sembako')) {
    return <Package size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (c.includes('jasa') || c.includes('layanan')) {
    return <Sparkles size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  return <Box size={size} strokeWidth={2} className={className} aria-hidden="true" />;
}

export function ProductSemanticIcon({
  name,
  category,
  size = 18,
  className = '',
}: {
  name?: string;
  category?: string;
  size?: number;
  className?: string;
}) {
  const text = `${name || ''} ${category || ''}`.toLowerCase();

  if (text.includes('kopi') || text.includes('tiramisu') || text.includes('matcha') || text.includes('greentea') || text.includes('espresso')) {
    return <Coffee size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('minum') || text.includes('es ') || text.includes('teh') || text.includes('susu') || text.includes('boba') || text.includes('jus') || text.includes('sirup') || text.includes('air')) {
    return <CupSoda size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('minyak') || text.includes('kecap') || text.includes('saos') || text.includes('saus') || text.includes('cair')) {
    return <Droplets size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('telur')) {
    return <Egg size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('tepung') || text.includes('beras') || text.includes('gandum') || text.includes('terigu')) {
    return <Wheat size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('coklat') || text.includes('cokelat') || text.includes('keju') || text.includes('kue') || text.includes('roti') || text.includes('biskuit') || text.includes('topping') || text.includes('wafer') || text.includes('gula')) {
    return <Cookie size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('gas') || text.includes('elpiji') || text.includes('goreng') || text.includes('pedas') || text.includes('bakar')) {
    return <Flame size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('pisang') || text.includes('nasi') || text.includes('mie') || text.includes('ayam') || text.includes('makan') || text.includes('soto') || text.includes('bakso')) {
    return <Utensils size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('pulsa') || text.includes('token') || text.includes('listrik')) {
    return <Zap size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('kemas') || text.includes('plastik') || text.includes('kantong') || text.includes('cup') || text.includes('gelas') || text.includes('sedotan')) {
    return <ShoppingBag size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('label') || text.includes('stiker')) {
    return <Tag size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  return <CategorySemanticIcon category={category} size={size} className={className} />;
}
