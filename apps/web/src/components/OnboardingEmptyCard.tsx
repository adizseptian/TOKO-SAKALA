import { Database, Plus } from 'lucide-react';
import { SakalaCompanionSpot } from '@/components/ui/SakalaCompanionSpot';

interface OnboardingEmptyCardProps {
  contextTitle?: string;
  contextSubtitle?: string;
  onAddFirstProduct: () => void;
  onLoadSampleData: () => void;
  canMutate: boolean;
  isBusy?: boolean;
}

const EMPTY_CATALOG_TIPS = [
  'Mulai dari 1 barang dulu — aku SAKA siap menemani.',
  'Belum sempat input? Coba Data Contoh 1 Minggu dulu juga bisa.',
  'Sudah punya nota kulakan? Di Tambah Barang ada fitur baca nota otomatis.',
] as const;

export function OnboardingEmptyCard({
  contextTitle = 'Mulai Catat Barang Toko Anda',
  contextSubtitle = 'Daftarkan barang dagangan pertama Anda, atau muat data contoh 1 minggu untuk melihat cara kerja kas, stok, dan setoran.',
  onAddFirstProduct,
  onLoadSampleData,
  canMutate,
  isBusy = false,
}: OnboardingEmptyCardProps) {
  return (
    <section className="onboarding-card" aria-labelledby="onboarding-empty-title">
      <div className="onboarding-card-top">
        <div className="sakala-companion-mascot-anchor">
          <SakalaCompanionSpot
            variant="recovery"
            mood="nudge"
            size={66}
            tips={EMPTY_CATALOG_TIPS}
            mascotAriaLabel="Ketuk SAKA untuk melihat panduan mulai toko"
          />
        </div>
        <div>
          <h2 id="onboarding-empty-title" className="onboarding-card-title">
            {contextTitle}
          </h2>
          <p className="onboarding-card-desc">{contextSubtitle}</p>
        </div>
      </div>

      <ol className="onboarding-steps">
        <li>
          <strong>1. Daftarkan barang</strong>
          <span>Masukkan nama barang, isi kemasan, dan harga jualnya.</span>
        </li>
        <li>
          <strong>2. Catat belanja atau cek sisa fisik</strong>
          <span>Penjualan harian dihitung otomatis dari selisih stok.</span>
        </li>
        <li>
          <strong>3. Cocokkan setoran kasir</strong>
          <span>Lihat uang siap setor dengan jelas tanpa hitung manual.</span>
        </li>
      </ol>

      <div className="onboarding-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={onAddFirstProduct}
          disabled={!canMutate || isBusy}
        >
          <Plus size={17} />
          <span>Tambah Barang Pertama</span>
        </button>
        <button
          type="button"
          className="btn btn-paper"
          onClick={onLoadSampleData}
          disabled={!canMutate || isBusy}
        >
          <Database size={16} />
          <span>{isBusy ? 'Memuat contoh...' : 'Coba Data Contoh 1 Minggu'}</span>
        </button>
      </div>
    </section>
  );
}
