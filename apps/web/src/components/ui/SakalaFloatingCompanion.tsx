import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, type PanInfo } from 'motion/react';
import { ArrowRight, Search, X } from 'lucide-react';
import {
  SakalaClayMascot,
  type SakalaMascotLocomotion,
  type SakalaMascotMood,
} from '@/components/ui/SakalaClayMascot';
import { SAKALA_EASE_OUT } from '@/utils/motion';

export type SakalaFloatingQuickAction =
  | 'cek_stok'
  | 'setoran'
  | 'receipt_scan'
  | 'riwayat_audit'
  | 'catat_belanja';

export interface SakalaFloatingCompanionProps {
  visible: boolean;
  currentScreen: string;
  stokTab?: 'KATALOG' | 'CEK';
  syncOnline: boolean;
  uncheckedCount: number;
  needCheckTotal: number;
  needsReview: boolean;
  remainingDeposit: number;
  purchaseCartCount: number;
  forensicFindingCount: number;
  forensicCriticalCount: number;
  onOpenCommandPalette: () => void;
  onQuickAction: (action: SakalaFloatingQuickAction) => void;
}

interface SavedDockPrefs {
  side: 'left' | 'right';
  yRatio: number;
}

const DOCK_PREFS_STORAGE_KEY = 'toko_sakala_saka_dock_v1';
const ORB_SIZE = 46;
const EDGE_MARGIN_X = 8;
const TOP_SAFE_Y = 74;
const BOTTOM_SAFE_GAP = 118;

function loadDockPrefs(): SavedDockPrefs {
  if (typeof window === 'undefined') return { side: 'right', yRatio: 0.22 };
  try {
    const raw = window.localStorage.getItem(DOCK_PREFS_STORAGE_KEY);
    if (!raw) return { side: 'right', yRatio: 0.22 };
    const parsed = JSON.parse(raw) as Partial<SavedDockPrefs>;
    const side = parsed.side === 'left' ? 'left' : 'right';
    const yRatio =
      typeof parsed.yRatio === 'number' && Number.isFinite(parsed.yRatio)
        ? Math.max(0.06, Math.min(0.88, parsed.yRatio))
        : 0.22;
    return { side, yRatio };
  } catch {
    return { side: 'right', yRatio: 0.22 };
  }
}

function saveDockPrefs(prefs: SavedDockPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DOCK_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

const fmtIdr = (n: number) => new Intl.NumberFormat('id-ID').format(Math.max(0, Math.round(n)));

/**
 * Interactive Movable / Edge-Docking SAKA Companion for operational screens.
 * - Drag freely anywhere inside viewport-safe margins, settles smoothly to left/right edge.
 * - Cycles gently between settled rest and subtle patrol step when alerts exist (honors reduced-motion).
 * - Single tap opens an inward-anchored contextual bubble (pengingat, pemberitahu, penunjuk) with zero AI chat.
 */
export function SakalaFloatingCompanion({
  visible,
  currentScreen,
  stokTab,
  syncOnline,
  uncheckedCount,
  needCheckTotal,
  needsReview,
  remainingDeposit,
  purchaseCartCount,
  forensicFindingCount,
  forensicCriticalCount,
  onOpenCommandPalette,
  onQuickAction,
}: SakalaFloatingCompanionProps) {
  const reducedMotion = Boolean(useReducedMotion());
  const [dockPrefs, setDockPrefs] = useState<SavedDockPrefs>(() => loadDockPrefs());
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 390,
    h: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));
  const [open, setOpen] = useState(false);
  const [tipIndex, setTipIndex] = useState(0);
  const [tapKey, setTapKey] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [pageHidden, setPageHidden] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dragDeltaRef = useRef(0);

  const minY = TOP_SAFE_Y;
  const maxY = Math.max(minY + 40, viewport.h - BOTTOM_SAFE_GAP - ORB_SIZE);
  const minX = EDGE_MARGIN_X;
  const maxX = Math.max(minX + 40, viewport.w - ORB_SIZE - EDGE_MARGIN_X);

  const computeSnappedX = (side: 'left' | 'right') => (side === 'left' ? minX : maxX);
  const computeClampedY = (ratio: number) =>
    Math.round(minY + Math.max(0, Math.min(1, ratio)) * Math.max(0, maxY - minY));

  const x = useMotionValue(computeSnappedX(dockPrefs.side));
  const y = useMotionValue(computeClampedY(dockPrefs.yRatio));

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    const onVisibility = () => setPageHidden(document.hidden);
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Re-clamp coordinates smoothly when viewport size or saved prefs change
  useEffect(() => {
    if (isDragging) return;
    const nextMinY = TOP_SAFE_Y;
    const nextMaxY = Math.max(nextMinY + 40, viewport.h - BOTTOM_SAFE_GAP - ORB_SIZE);
    const nextMinX = EDGE_MARGIN_X;
    const nextMaxX = Math.max(nextMinX + 40, viewport.w - ORB_SIZE - EDGE_MARGIN_X);
    x.set(dockPrefs.side === 'left' ? nextMinX : nextMaxX);
    y.set(Math.round(nextMinY + Math.max(0, Math.min(1, dockPrefs.yRatio)) * Math.max(0, nextMaxY - nextMinY)));
  }, [viewport.w, viewport.h, dockPrefs.side, dockPrefs.yRatio, isDragging, x, y]);

  // Close popover cleanly on navigation or visibility loss
  useEffect(() => {
    setOpen(false);
    setTipIndex(0);
  }, [currentScreen, stokTab]);

  useEffect(() => {
    if (!visible) setOpen(false);
  }, [visible]);

  // Dismiss on outside click or Escape key
  useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        window.requestAnimationFrame(() => triggerRef.current?.focus());
      }
    };
    const handlePointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [open]);

  const contextInfo = useMemo<{
    kicker: string;
    mood: SakalaMascotMood;
    tone: 'neutral' | 'warning' | 'ready' | 'success';
    hasAlert: boolean;
    tips: string[];
    primaryCta?: { label: string; action: SakalaFloatingQuickAction };
  }>(() => {
    if (!syncOnline) {
      return {
        kicker: 'Pemberitahu · Offline',
        mood: 'calm',
        tone: 'warning',
        hasAlert: true,
        tips: [
          'Koneksi lagi terputus. Kamu tetap aman mengecek data yang tampil sambil menunggu sinyal.',
          'Segera segarkan saat internet tersambung sebelum menyimpan perubahan.',
        ],
      };
    }

    if (forensicCriticalCount > 0 && currentScreen !== 'riwayat') {
      return {
        kicker: 'Pemberitahu · Audit Kritis',
        mood: 'nudge',
        tone: 'warning',
        hasAlert: true,
        tips: [
          `Ada ${forensicFindingCount} temuan audit data (${forensicCriticalCount} kritis) yang sebaiknya ditinjau.`,
          'Ketuk tombol di bawah untuk cek catatan terkait di Riwayat.',
        ],
        primaryCta: { label: 'Tinjau Riwayat', action: 'riwayat_audit' },
      };
    }

    if (currentScreen === 'stok') {
      if (uncheckedCount > 0) {
        return {
          kicker: 'Penunjuk · Stok Awal',
          mood: 'nudge',
          tone: 'warning',
          hasAlert: true,
          tips: [
            `${uncheckedCount} barang belum punya stok awal. Isi stok fisik atau belanja masuk supaya omzet akurat.`,
            'Ketuk kanan kartu barang atau geser kanan untuk langsung menandai stok Pas.',
          ],
          primaryCta: stokTab !== 'CEK' ? { label: 'Buka Cek Rak', action: 'cek_stok' } : undefined,
        };
      }
      if (needCheckTotal > 0) {
        return {
          kicker: 'Pengingat · Cek Rak',
          mood: 'curious',
          tone: 'warning',
          hasAlert: true,
          tips: [
            `Masih ada ${needCheckTotal} barang berstok menunggu cek fisik hari ini.`,
            'Selesaikan cek rak dulu agar nominal setoran mitra pasti 100%.',
          ],
          primaryCta: stokTab !== 'CEK' ? { label: 'Lanjut Cek Stok', action: 'cek_stok' } : undefined,
        };
      }
      if (remainingDeposit > 0) {
        return {
          kicker: 'Penunjuk · Lanjut Setoran',
          mood: 'celebrate',
          tone: 'ready',
          hasAlert: true,
          tips: [
            `Stok rak rapi! Tersisa Rp ${fmtIdr(remainingDeposit)} siap dihitung di menu Setoran Mitra.`,
            'Ketuk Proses Setoran untuk langsung mencocokkan uang laci.',
          ],
          primaryCta: { label: 'Proses Setoran', action: 'setoran' },
        };
      }
      return {
        kicker: 'SAKA · Stok Rapi',
        mood: 'idle',
        tone: 'success',
        hasAlert: false,
        tips: [
          'Semua barang sudah punya catatan stok & kas rapi. Kamu bisa geser SAKA ke tepi mana saja.',
          'Gunakan Cari Cepat jika ingin langsung lompat ke produk tertentu.',
        ],
      };
    }

    if (currentScreen === 'catat') {
      if (purchaseCartCount > 0) {
        return {
          kicker: 'Pengingat · Keranjang',
          mood: 'nudge',
          tone: 'ready',
          hasAlert: true,
          tips: [
            `Ada ${purchaseCartCount} barang di keranjang belanja yang menunggu disimpan ke stok & kas.`,
            'Periksa sumber dana (Kas Toko / Uang Pribadi) sebelum simpan.',
          ],
        };
      }
      return {
        kicker: 'Penunjuk · Belanja & Nota',
        mood: 'curious',
        tone: 'neutral',
        hasAlert: false,
        tips: [
          'Punya nota kulakan panjang? Pakai tombol Baca Foto Nota agar item otomatis masuk.',
          'Pastikan memilih satuan Dus / Renceng / Pcs agar harga modal per pcs tetap presisi.',
        ],
        primaryCta: { label: 'Baca Foto Nota', action: 'receipt_scan' },
      };
    }

    if (currentScreen === 'setoran') {
      if (needsReview || needCheckTotal > 0 || uncheckedCount > 0) {
        return {
          kicker: 'Pengingat · Cek Rak Dulu',
          mood: 'nudge',
          tone: 'warning',
          hasAlert: true,
          tips: [
            'Sebagian barang belum dicek fisiknya — angka setoran masih bersifat perkiraan.',
            'Lanjut ke Cek Sisa Stok sebentar supaya target setoran langsung pasti.',
          ],
          primaryCta: { label: 'Cek Stok Dulu', action: 'cek_stok' },
        };
      }
      if (remainingDeposit > 0) {
        return {
          kicker: 'Penunjuk · Setoran Kas',
          mood: 'curious',
          tone: 'ready',
          hasAlert: true,
          tips: [
            `Target setoran saat ini Rp ${fmtIdr(remainingDeposit)}. Ketuk "Pas Target" jika uang tunai cocok.`,
            'Jika uang kurang/lebih, selisih tetap tercatat jujur tanpa mengubah penjualan barang.',
          ],
        };
      }
      return {
        kicker: 'SAKA · Kas Cocok',
        mood: 'celebrate',
        tone: 'success',
        hasAlert: false,
        tips: [
          'Setoran kas sudah selaras dengan omzet. Kamu bisa meninjau Tutup & Koreksi jika siklus selesai.',
        ],
      };
    }

    if (currentScreen === 'laporan') {
      if (forensicFindingCount > 0) {
        return {
          kicker: 'Pemberitahu · Audit',
          mood: 'nudge',
          tone: 'warning',
          hasAlert: true,
          tips: [
            `Audit mendeteksi ${forensicFindingCount} catatan yang perlu diperiksa di ringkasan laporan.`,
            'Ketuk Lihat Rincian Audit untuk menelusuri detailnya.',
          ],
        };
      }
      if (remainingDeposit > 0) {
        return {
          kicker: 'Pengingat · Setoran',
          mood: 'curious',
          tone: 'ready',
          hasAlert: true,
          tips: [
            `Ada Rp ${fmtIdr(remainingDeposit)} kas berjalan yang siap dicatat di tab Setoran Mitra.`,
            'Pastikan cek rak & setoran selesai sebelum melakukan Tutup Periode.',
          ],
          primaryCta: { label: 'Setoran Mitra', action: 'setoran' },
        };
      }
    }

    if (uncheckedCount > 0 || needCheckTotal > 0) {
      return {
        kicker: 'Pengingat Toko',
        mood: 'nudge',
        tone: 'warning',
        hasAlert: true,
        tips: [
          uncheckedCount > 0
            ? `${uncheckedCount} produk menunggu stok awal. Lanjut cek stok supaya omzet pasti.`
            : `${needCheckTotal} barang menunggu cek sisa rak hari ini.`,
          'Ketuk SAKA kapan saja untuk cari cepat menu atau barang.',
        ],
        primaryCta: { label: 'Cek Stok', action: 'cek_stok' },
      };
    }

    return {
      kicker: 'SAKA Siap Bantu',
      mood: 'idle',
      tone: 'neutral',
      hasAlert: false,
      tips: [
        'Geser SAKA ke tepi kiri atau kanan sesuai nyaman tanganmu — ketuk untuk pengingat & pintasan cepat.',
        'Semua angka keuangan tetap dihitung pasti dari riwayat transaksi toko.',
      ],
    };
  }, [
    currentScreen,
    forensicCriticalCount,
    forensicFindingCount,
    needCheckTotal,
    needsReview,
    purchaseCartCount,
    remainingDeposit,
    stokTab,
    syncOnline,
    uncheckedCount,
  ]);

  if (!visible) return null;

  const activeTip = contextInfo.tips[tipIndex % contextInfo.tips.length];
  const openLeftward = dockPrefs.side === 'right';
  const openUpward = dockPrefs.yRatio > 0.56;
  // Quiet Threshold: stay calmly settled unless an active alert calls for gentle patrol
  const locomotion: SakalaMascotLocomotion =
    reducedMotion || pageHidden || open || isDragging || !contextInfo.hasAlert
      ? 'settle'
      : 'patrol';

  const handleDragStart = () => {
    dragDeltaRef.current = 0;
    setIsDragging(true);
    setOpen(false);
  };

  const handleDrag = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    dragDeltaRef.current = Math.max(
      dragDeltaRef.current,
      Math.hypot(info.offset.x, info.offset.y),
    );
  };

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    setIsDragging(false);
    const currentX = x.get();
    const currentY = y.get();
    const clampedY = Math.max(minY, Math.min(maxY, currentY));
    const centerOrbX = currentX + ORB_SIZE / 2;
    const nextSide: 'left' | 'right' = centerOrbX < viewport.w / 2 ? 'left' : 'right';
    const snapX = computeSnappedX(nextSide);
    const spanY = Math.max(1, maxY - minY);
    const nextRatio = Math.max(0.05, Math.min(0.92, (clampedY - minY) / spanY));

    const nextPrefs: SavedDockPrefs = { side: nextSide, yRatio: nextRatio };
    setDockPrefs(nextPrefs);
    saveDockPrefs(nextPrefs);

    if (reducedMotion || Math.abs(info.offset.x) < 1) {
      x.set(snapX);
      y.set(clampedY);
    } else {
      animate(x, snapX, { duration: 0.24, ease: SAKALA_EASE_OUT });
      y.set(clampedY);
    }
  };

  const handleOrbTap = () => {
    if (dragDeltaRef.current > 6) {
      dragDeltaRef.current = 0;
      return;
    }
    setTapKey((k) => k + 1);
    setOpen((prev) => !prev);
  };

  return (
    <motion.div
      ref={rootRef}
      className={`sakala-floating-guide ${open ? 'is-open' : ''} is-dock-${dockPrefs.side}`}
      style={{ x, y }}
      drag
      dragMomentum={false}
      dragElastic={0.08}
      dragConstraints={{ left: minX, right: maxX, top: minY, bottom: maxY }}
      onDragStart={handleDragStart}
      onDrag={handleDrag}
      onDragEnd={handleDragEnd}
    >
      <AnimatePresence>
        {open && (
          <motion.div
            role="region"
            aria-label="Pengingat dan Penunjuk SAKA"
            className={`sakala-floating-popover is-tone-${contextInfo.tone} ${
              openLeftward ? 'is-leftward' : 'is-rightward'
            } ${openUpward ? 'is-upward' : 'is-downward'}`}
            initial={
              reducedMotion
                ? { opacity: 0.92 }
                : { opacity: 0, x: openLeftward ? 8 : -8 }
            }
            animate={{ opacity: 1, x: 0 }}
            exit={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, x: openLeftward ? 6 : -6 }
            }
            transition={reducedMotion ? { duration: 0.08 } : { duration: 0.18, ease: SAKALA_EASE_OUT }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="sakala-floating-popover-head">
              <span className="sakala-floating-popover-kicker">{contextInfo.kicker}</span>
              <div className="sakala-floating-popover-tools">
                {contextInfo.tips.length > 1 && (
                  <span className="sakala-companion-step tabular-nums">
                    {(tipIndex % contextInfo.tips.length) + 1}/{contextInfo.tips.length}
                  </span>
                )}
                {contextInfo.primaryCta && (
                  <button
                    type="button"
                    className="sakala-floating-close-btn"
                    aria-label="Cari Cepat"
                    title="Cari Cepat"
                    onClick={() => {
                      setOpen(false);
                      onOpenCommandPalette();
                    }}
                  >
                    <Search size={15} aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  className="sakala-floating-close-btn"
                  aria-label="Tutup pesan SAKA"
                  onClick={() => setOpen(false)}
                >
                  <X size={15} aria-hidden="true" />
                </button>
              </div>
            </div>

            <button
              type="button"
              className="sakala-floating-tip-btn"
              onClick={() => {
                setTapKey((k) => k + 1);
                if (contextInfo.tips.length > 1) {
                  setTipIndex((i) => (i + 1) % contextInfo.tips.length);
                }
              }}
              aria-label={contextInfo.tips.length > 1 ? 'Lihat pengingat SAKA berikutnya' : 'Pengingat SAKA'}
            >
              <span>{activeTip}</span>
            </button>

            <div className="sakala-floating-actions">
              {contextInfo.primaryCta ? (
                <button
                  type="button"
                  className="sakala-floating-primary-cta"
                  onClick={() => {
                    setOpen(false);
                    onQuickAction(contextInfo.primaryCta!.action);
                  }}
                >
                  <span>{contextInfo.primaryCta.label}</span>
                  <ArrowRight size={13} strokeWidth={2.4} aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  className="sakala-floating-primary-cta"
                  onClick={() => {
                    setOpen(false);
                    onOpenCommandPalette();
                  }}
                >
                  <Search size={13} strokeWidth={2.2} aria-hidden="true" />
                  <span>Cari Cepat</span>
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        ref={triggerRef}
        type="button"
        className={`sakala-floating-orb ${contextInfo.hasAlert ? 'has-alert' : ''}`}
        aria-expanded={open}
        aria-label={
          open
            ? 'Tutup SAKA asisten pengingat'
            : `${contextInfo.kicker}. Ketuk atau geser SAKA`
        }
        onClick={handleOrbTap}
      >
        <SakalaClayMascot
          size={40}
          mood={contextInfo.mood}
          locomotion={locomotion}
          paused={pageHidden || !visible}
          reducedMotion={reducedMotion}
          lookTarget={
            open
              ? {
                  x: openLeftward ? -7.2 : 7.2,
                  y: openUpward ? -3.2 : 1.5,
                }
              : null
          }
          tapKey={tapKey}
        />
        {contextInfo.hasAlert && (
          <span
            className={`sakala-floating-alert-dot is-${contextInfo.tone}`}
            aria-hidden="true"
          />
        )}
      </button>
    </motion.div>
  );
}
