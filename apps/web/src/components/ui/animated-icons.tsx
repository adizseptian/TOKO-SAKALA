import React, { useEffect } from 'react';
import { motion, useAnimationControls, useReducedMotion } from 'motion/react';
import { SAKALA_DURATIONS, SAKALA_EASE_OUT, SAKALA_SPRING } from '@/utils/motion';
import {
  AlertTriangle,
  Archive,
  ArrowDownLeft,
  ArrowDownRight,
  ArrowUpRight,
  Banana,
  Banknote,
  Box,
  Boxes,
  CakeSlice,
  Candy,
  Car,
  Check,
  CheckCircle2,
  Cigarette,
  CircleDollarSign,
  Clock,
  Coffee,
  Coins,
  Cookie,
  Croissant,
  CupSoda,
  Droplets,
  Drumstick,
  Egg,
  Fish,
  Flame,
  GlassWater,
  HandCoins,
  IceCreamCone,
  Milk,
  Nut,
  Package,
  PenLine,
  Plus,
  Receipt,
  Sandwich,
  ScrollText,
  ShoppingBag,
  Snowflake,
  Soup,
  Sparkles,
  SprayCan,
  Tag,
  TicketPercent,
  Trash2,
  TrendingDown,
  TrendingUp,
  Truck,
  Utensils,
  Wheat,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  SolarBagCheckBoldDuotone,
  SolarBellBoldDuotone,
  SolarBellLinear,
  SolarBillListBoldDuotone,
  SolarBoxBoldDuotone,
  SolarDangerTriangleBoldDuotone,
  SolarEyeClosedLinear,
  SolarEyeLinear,
  SolarGraphUpBoldDuotone,
} from '@/components/icons/SolarFocusIcons';

export const BENTO_ICON_SPRING = SAKALA_SPRING.micro;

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
  const prefersReducedMotion = useReducedMotion();
  const controls = useAnimationControls();

  useEffect(() => {
    if (prefersReducedMotion) return;
    if (!hasAlert && ringKey <= 0) return;
    void controls.start({
      rotate: [0, -12, 10, -6, 3, 0],
      transition: { duration: 0.45, ease: SAKALA_EASE_OUT },
    });
  }, [controls, hasAlert, prefersReducedMotion, ringKey]);

  return (
    <motion.span
      className={`animated-icon-wrap ${className}`.trim()}
      animate={controls}
      whileTap={prefersReducedMotion ? undefined : { rotate: -10, scale: 0.94 }}
      style={{ display: 'inline-flex', position: 'relative', alignItems: 'center', justifyContent: 'center' }}
    >
      {hasAlert ? (
        <SolarBellBoldDuotone size={size} />
      ) : (
        <SolarBellLinear size={size} strokeWidth={1.9} />
      )}
      {hasAlert ? <span className="bell-alert-dot" aria-hidden="true" /> : null}
    </motion.span>
  );
}

export function AnimatedEye({
  hidden,
  size = 18,
  strokeWidth = 2,
  className = '',
}: {
  hidden: boolean;
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const transition = prefersReducedMotion
    ? { duration: SAKALA_DURATIONS.fade, ease: 'easeOut' as const }
    : { duration: 0.14, ease: SAKALA_EASE_OUT };

  return (
    <span
      className={`animated-icon-wrap animated-eye-stack ${className}`.trim()}
      style={{
        display: 'inline-flex',
        position: 'relative',
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
      aria-hidden="true"
    >
      <motion.span
        initial={false}
        animate={
          prefersReducedMotion
            ? { opacity: hidden ? 0 : 1, scale: 1, scaleY: 1 }
            : { opacity: hidden ? 0 : 1, scale: hidden ? 0.86 : 1, scaleY: hidden ? 0.45 : 1 }
        }
        transition={transition}
        style={{
          position: 'absolute',
          inset: 0,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
        }}
      >
        <SolarEyeLinear size={size} strokeWidth={strokeWidth} />
      </motion.span>
      <motion.span
        initial={false}
        animate={
          prefersReducedMotion
            ? { opacity: hidden ? 1 : 0, scale: 1, scaleY: 1 }
            : { opacity: hidden ? 1 : 0, scale: hidden ? 1 : 0.86, scaleY: hidden ? 1 : 0.45 }
        }
        transition={transition}
        style={{
          position: 'absolute',
          inset: 0,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
        }}
      >
        <SolarEyeClosedLinear size={size} strokeWidth={strokeWidth} />
      </motion.span>
    </span>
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
  const prefersReducedMotion = useReducedMotion();
  return (
    <motion.span
      className={`animated-icon-wrap ${className}`.trim()}
      initial={prefersReducedMotion ? (checked ? { opacity: 0.6 } : false) : checked ? { scale: 0.78, opacity: 0.5 } : false}
      animate={
        prefersReducedMotion
          ? { scale: 1, opacity: checked ? 1 : 0 }
          : checked
          ? { scale: 1, opacity: 1 }
          : { scale: 0.78, opacity: 0 }
      }
      transition={prefersReducedMotion ? { duration: SAKALA_DURATIONS.fade, ease: 'easeOut' } : BENTO_ICON_SPRING}
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
      aria-hidden="true"
    >
      <Check size={size} strokeWidth={strokeWidth} aria-hidden="true" />
    </motion.span>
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
  const prefersReducedMotion = useReducedMotion();
  return (
    <motion.span
      className={`animated-icon-wrap ${className}`.trim()}
      animate={prefersReducedMotion ? { rotate: 0, y: 0, scale: 1 } : isOpen ? { rotate: -12, y: -1.5, scale: 1.05 } : { rotate: 0, y: 0, scale: 1 }}
      transition={prefersReducedMotion ? { duration: SAKALA_DURATIONS.fade, ease: 'easeOut' } : BENTO_ICON_SPRING}
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
      aria-hidden="true"
    >
      <Trash2 size={size} strokeWidth={2} aria-hidden="true" />
    </motion.span>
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
  const prefersReducedMotion = useReducedMotion();
  return (
    <motion.span
      className={`animated-icon-wrap ${className}`.trim()}
      animate={{ rotate: isOpen ? 45 : 0 }}
      transition={prefersReducedMotion ? { duration: SAKALA_DURATIONS.fade, ease: 'easeOut' } : BENTO_ICON_SPRING}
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
  if (c.includes('semua')) {
    return <Boxes size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (c.includes('seduh') || c.includes('kopi')) {
    return <Coffee size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (c.includes('minum') || c.includes('teh')) {
    return <CupSoda size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (c.includes('snack') || c.includes('cemil') || c.includes('jajan')) {
    return <Cookie size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (c.includes('rokok')) {
    return <Cigarette size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (c.includes('makan') || c.includes('kue') || c.includes('goreng')) {
    return <Utensils size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (c.includes('kemas') || c.includes('plastik') || c.includes('box') || c.includes('cup')) {
    return <ShoppingBag size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (c.includes('bahan') || c.includes('baku') || c.includes('sembako')) {
    return <Package size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (c.includes('jasa') || c.includes('layanan')) {
    return <HandCoins size={size} strokeWidth={2} className={className} aria-hidden="true" />;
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

  const hasWord = (pattern: RegExp) => pattern.test(text);

  if (text.includes('pisang')) {
    return <Banana size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('es krim') || text.includes('ice cream') || text.includes('cone') || text.includes('gelato')) {
    return <IceCreamCone size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('es batu') || text.includes('beku') || text.includes('frozen') || text.includes('dingin')) {
    return <Snowflake size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('kopi') || text.includes('tiramisu') || text.includes('matcha') || text.includes('greentea') || text.includes('espresso') || text.includes('kapal api') || text.includes('good day') || text.includes('cappuccino') || text.includes('seduh')) {
    return <Coffee size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('susu') || text.includes('uht') || text.includes('yogurt') || text.includes('skm')) {
    return <Milk size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('galon') || hasWord(/\b(air|aqua|mineral)\b/) || text.includes('le minerale')) {
    return <GlassWater size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (hasWord(/\b(mie|mi|indomie|soto|bakso|ramen|bihun|kwetiau)\b/) || text.includes('kuah') || text.includes('bubur')) {
    return <Soup size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('minum') || hasWord(/\b(es|teh|boba|jus|sirup|pocari|soda)\b/)) {
    return <CupSoda size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('kacang') || text.includes('almond')) {
    return <Nut size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('coklat') || text.includes('cokelat') || text.includes('keju') || text.includes('chees') || text.includes('biskuit') || text.includes('cracker') || text.includes('topping') || text.includes('wafer') || text.includes('beng') || text.includes('snack') || text.includes('keripik') || text.includes('kerupuk') || text.includes('krupuk') || text.includes('kue kering') || text.includes('chiki')) {
    return <Cookie size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('minyak') || text.includes('kecap') || text.includes('saos') || text.includes('saus') || text.includes('cair') || text.includes('madu')) {
    return <Droplets size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('telur')) {
    return <Egg size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (hasWord(/\b(gula|garam|tepung|beras|gandum|terigu|oat|bumbu)\b/)) {
    return <Wheat size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('roti') || text.includes('croissant') || text.includes('donat')) {
    return <Croissant size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('burger') || text.includes('sandwich') || text.includes('toast')) {
    return <Sandwich size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('kue') || text.includes('bolu') || text.includes('cake') || text.includes('brownies') || text.includes('martabak')) {
    return <CakeSlice size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('permen') || text.includes('gulali') || text.includes('lollipop')) {
    return <Candy size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('ayam') || text.includes('sosis') || text.includes('nugget')) {
    return <Drumstick size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('ikan') || text.includes('tuna') || text.includes('lele') || text.includes('sarden')) {
    return <Fish size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('rokok') || text.includes('kretek') || text.includes('filter') || text.includes('mild')) {
    return <Cigarette size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('gas') || text.includes('elpiji') || text.includes('goreng') || text.includes('pedas') || text.includes('bakar') || text.includes('sambal')) {
    return <Flame size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('nasi') || text.includes('makan') || text.includes('lauk')) {
    return <Utensils size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('pulsa') || text.includes('token') || text.includes('listrik') || text.includes('baterai')) {
    return <Zap size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('sabun') || text.includes('deterjen') || text.includes('detergen') || text.includes('rinso') || text.includes('sampo') || text.includes('shampoo') || text.includes('sunsilk') || text.includes('bersih') || text.includes('pewangi') || text.includes('spray')) {
    return <SprayCan size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('tisu') || text.includes('tissue') || text.includes('serbet')) {
    return <ScrollText size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (hasWord(/\b(pulpen|pena|bolpoin|pensil|spidol|buku|atk)\b/)) {
    return <PenLine size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('kemas') || text.includes('plastik') || text.includes('kantong') || text.includes('cup') || text.includes('gelas') || text.includes('sedotan')) {
    return <ShoppingBag size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('label') || text.includes('stiker')) {
    return <Tag size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  return <CategorySemanticIcon category={category} size={size} className={className} />;
}

export function ExpenseSemanticIcon({
  description,
  size = 18,
  className = '',
}: {
  description?: string;
  size?: number;
  className?: string;
}) {
  const text = (description || '').toLowerCase();
  if (text.includes('plastik') || text.includes('kantong') || text.includes('kemas')) {
    return <ShoppingBag size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('listrik') || text.includes('token') || text.includes('wifi') || text.includes('pulsa')) {
    return <Zap size={size} strokeWidth={1.85} className={className} aria-hidden="true" />;
  }
  if (text.includes('gas') || text.includes('elpiji') || text.includes('kompor')) {
    return <Flame size={size} strokeWidth={1.85} className={className} aria-hidden="true" />;
  }
  if (text.includes('diskon') || text.includes('promo') || text.includes('berkah') || text.includes('potongan')) {
    return <TicketPercent size={size} strokeWidth={1.85} className={className} aria-hidden="true" />;
  }
  if (/\b(es|es batu)\b/.test(text)) {
    return <Snowflake size={size} strokeWidth={1.85} className={className} aria-hidden="true" />;
  }
  if (text.includes('bensin') || text.includes('kurir') || text.includes('ongkir') || text.includes('antar')) {
    return <Truck size={size} strokeWidth={1.85} className={className} aria-hidden="true" />;
  }
  if (text.includes('parkir') || text.includes('motor') || text.includes('mobil')) {
    return <Car size={size} strokeWidth={1.85} className={className} aria-hidden="true" />;
  }
  if (text.includes('bersih') || text.includes('sabun') || text.includes('pel') || text.includes('sapu')) {
    return <Sparkles size={size} strokeWidth={1.85} className={className} aria-hidden="true" />;
  }
  if (/\b(air|galon)\b/.test(text) || text.includes('galon')) {
    return <GlassWater size={size} strokeWidth={1.85} className={className} aria-hidden="true" />;
  }
  if (text.includes('servis') || text.includes('alat') || text.includes('perbaik')) {
    return <Wrench size={size} strokeWidth={1.85} className={className} aria-hidden="true" />;
  }
  return <Receipt size={size} strokeWidth={1.85} className={className} aria-hidden="true" />;
}

export function IncomeSemanticIcon({
  name,
  size = 18,
  className = '',
}: {
  name?: string;
  size?: number;
  className?: string;
}) {
  const text = (name || '').toLowerCase();
  if (text.includes('kopi') || text.includes('teh')) {
    return <Coffee size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('seduh') || text.includes('mie') || text.includes('masak') || text.includes('panas')) {
    return <Soup size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('titip') || text.includes('konsinyasi')) {
    return <Package size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('komisi') || text.includes('fee') || text.includes('bonus')) {
    return <Coins size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('kardus') || text.includes('botol') || text.includes('bekas') || text.includes('rongsok')) {
    return <Archive size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (/\b(es|es batu)\b/.test(text)) {
    return <Snowflake size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (/\b(air|galon)\b/.test(text) || text.includes('galon')) {
    return <GlassWater size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('ongkir') || text.includes('antar') || text.includes('kurir')) {
    return <Truck size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('tip') || text.includes('jasa')) {
    return <HandCoins size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  if (text.includes('cash') || text.includes('tunai') || text.includes('uang')) {
    return <Banknote size={size} strokeWidth={2} className={className} aria-hidden="true" />;
  }
  return <CircleDollarSign size={size} strokeWidth={2} className={className} aria-hidden="true" />;
}

/**
 * KineticStockTrendIcon: Actively shows stock direction with color & micro-motion:
 * - 'sold': red downward-right arrow with subtle downward nudge indicating units left the shelf
 * - 'excess': amber upward-right arrow indicating surplus/restock needed
 * - 'pas': emerald check indicating physical count matches records
 */
export function KineticStockTrendIcon({
  trend,
  size = 14,
  className = '',
}: {
  trend: 'sold' | 'excess' | 'pas';
  size?: number;
  className?: string;
}) {
  if (trend === 'sold') {
    return (
      <span className={`kinetic-icon kinetic-trend-down ${className}`.trim()} aria-hidden="true">
        <ArrowDownRight size={size} strokeWidth={2.5} />
      </span>
    );
  }
  if (trend === 'excess') {
    return (
      <span className={`kinetic-icon kinetic-trend-up ${className}`.trim()} aria-hidden="true">
        <ArrowUpRight size={size} strokeWidth={2.5} />
      </span>
    );
  }
  return (
    <span className={`kinetic-icon kinetic-trend-pas ${className}`.trim()} aria-hidden="true">
      <CheckCircle2 size={size} strokeWidth={2.4} />
    </span>
  );
}

/**
 * KineticCashFlowIcon: Directional cash-flow indicator for Beranda/Setoran:
 * - 'in': downward-left arrow sliding softly inward (uang masuk ke laci / kas bersih)
 * - 'out': upward-right arrow sliding softly outward (uang sudah diserahkan ke pemilik)
 * - 'expense': downward-right red arrow indicating cash leaving drawer
 */
export function KineticCashFlowIcon({
  direction,
  size = 15,
  className = '',
}: {
  direction: 'in' | 'out' | 'expense';
  size?: number;
  className?: string;
}) {
  if (direction === 'in') {
    return (
      <span className={`kinetic-icon kinetic-cash-in ${className}`.trim()} aria-hidden="true">
        <ArrowDownLeft size={size} strokeWidth={2.4} />
      </span>
    );
  }
  if (direction === 'expense') {
    return (
      <span className={`kinetic-icon kinetic-trend-down ${className}`.trim()} aria-hidden="true">
        <ArrowDownRight size={size} strokeWidth={2.4} />
      </span>
    );
  }
  return (
    <span className={`kinetic-icon kinetic-cash-out ${className}`.trim()} aria-hidden="true">
      <ArrowUpRight size={size} strokeWidth={2.4} />
    </span>
  );
}

/**
 * KineticAlertPulseIcon: Amber warning icon with a crisp gentle pulse cue for items needing attention.
 */
export function KineticAlertPulseIcon({
  size = 14,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <span className={`kinetic-icon kinetic-alert-pulse ${className}`.trim()} aria-hidden="true">
      <AlertTriangle size={size} strokeWidth={2.3} />
    </span>
  );
}

/**
 * KineticPromoTagIcon: Semantic day-promo ticket icon that gently rocks once on highlight.
 */
export function KineticPromoTagIcon({
  size = 15,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <span className={`kinetic-icon kinetic-promo-tag ${className}`.trim()} aria-hidden="true">
      <TicketPercent size={size} strokeWidth={2.2} />
    </span>
  );
}

/**
 * KineticStatusClockIcon: Subtle single-cycle pendulum cue for pending shift handover.
 */
export function KineticStatusClockIcon({
  size = 13,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  return (
    <motion.span
      className={`kinetic-icon kinetic-clock-cue ${className}`.trim()}
      initial={prefersReducedMotion ? false : { rotate: -8 }}
      animate={prefersReducedMotion ? { rotate: 0 } : { rotate: [0, -8, 6, 0] }}
      transition={prefersReducedMotion ? { duration: SAKALA_DURATIONS.fade, ease: 'easeOut' } : { duration: 0.48, ease: SAKALA_EASE_OUT }}
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
      aria-hidden="true"
    >
      <Clock size={size} strokeWidth={2} aria-hidden="true" />
    </motion.span>
  );
}

/**
 * KPIStateIcon: Condition-aware semantic icon with one-shot spring micro-motion
 * that explains store state (active revenue, spending activity, stock attention, items sold).
 */
export function KPIStateIcon({
  kind,
  active = false,
  needsAttention = false,
  size = 17,
  className = '',
}: {
  kind: 'revenue' | 'expense' | 'stock' | 'sold';
  active?: boolean;
  needsAttention?: boolean;
  size?: number;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const stateKey = `${kind}-${active ? '1' : '0'}-${needsAttention ? 'warn' : 'ok'}`;

  if (kind === 'stock' && needsAttention) {
    return (
      <motion.span
        key={stateKey}
        className={`kpi-state-icon is-attention ${className}`.trim()}
        initial={prefersReducedMotion ? { opacity: 0.7 } : { scale: 0.88, opacity: 0.7 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={prefersReducedMotion ? { duration: SAKALA_DURATIONS.fade, ease: 'easeOut' } : { duration: SAKALA_DURATIONS.enter, ease: SAKALA_EASE_OUT }}
        style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
        aria-hidden="true"
      >
        <SolarDangerTriangleBoldDuotone size={Math.max(size, 25)} />
      </motion.span>
    );
  }

  return (
    <motion.span
      key={stateKey}
      className={`kpi-state-icon ${active ? 'is-active' : 'is-calm'} ${className}`.trim()}
      initial={prefersReducedMotion ? (active ? { opacity: 0.65 } : false) : active ? { y: kind === 'revenue' ? 3 : -2, opacity: 0.65 } : false}
      animate={{ y: 0, opacity: 1 }}
      transition={prefersReducedMotion ? { duration: SAKALA_DURATIONS.fade, ease: 'easeOut' } : BENTO_ICON_SPRING}
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
      aria-hidden="true"
    >
      {kind === 'revenue' ? (
        <SolarGraphUpBoldDuotone size={Math.max(size, 24)} />
      ) : kind === 'expense' ? (
        <SolarBillListBoldDuotone size={Math.max(size, 25)} />
      ) : kind === 'stock' ? (
        <SolarBoxBoldDuotone size={Math.max(size, 25)} />
      ) : (
        <SolarBagCheckBoldDuotone size={Math.max(size, 25)} />
      )}
    </motion.span>
  );
}

/**
 * KineticHeroTrendIcon: Seamless live compositor-only motion indicator for Hero Card metrics.
 * - 'up': emerald upward trend arrow with gentle rising breath
 * - 'down': coral-red downward trend arrow with gentle sinking breath (kurang / minus)
 * - 'pending': warm amber downward trend arrow for kurang setor / menunggu setoran
 */
export function KineticHeroTrendIcon({
  variant = 'up',
  size = 15,
  className = '',
}: {
  variant?: 'up' | 'down' | 'pending';
  size?: number;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const isDown = variant === 'down' || variant === 'pending';

  return (
    <motion.span
      className={`kinetic-hero-trend is-${variant} ${className}`.trim()}
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: isDown ? -3 : 3, scale: 0.92 }}
      animate={{ x: 0, y: 0, scale: 1, opacity: 1 }}
      transition={
        prefersReducedMotion
          ? { duration: SAKALA_DURATIONS.fade, ease: 'easeOut' }
          : { duration: SAKALA_DURATIONS.enter, ease: SAKALA_EASE_OUT }
      }
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
      aria-hidden="true"
    >
      {isDown ? (
        <TrendingDown size={size} strokeWidth={1.75} />
      ) : (
        <TrendingUp size={size} strokeWidth={1.75} />
      )}
    </motion.span>
  );
}


