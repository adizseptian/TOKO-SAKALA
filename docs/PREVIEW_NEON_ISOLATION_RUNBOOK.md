# Gerbang isolasi Neon untuk Cloudflare Preview

Dokumen ini berlaku untuk Preview branch TOKO SAKALA. Tujuannya mencegah Worker Preview menulis ke Neon Production akibat secret yang menunjuk ke target yang salah.

## Perilaku Worker

Jika `APP_ENV=preview`, Worker mensyaratkan semua hal berikut sebelum `/api/ready`, pembacaan ledger, atau penulisan event diizinkan:

1. `PREVIEW_NEON_BRANCH_ID` tersedia dan tidak kosong.
2. Tabel `toko_sakala.preview_environment_guard` tersedia pada database yang dihubungkan oleh `NEON_DATABASE_URL`.
3. Ada tepat satu baris guard untuk store `toko-sakala-main`.
4. `environment = 'PREVIEW'`.
5. `branch_id` sama persis dengan `PREVIEW_NEON_BRANCH_ID`.

Kegagalan query, tabel yang tidak ada, baris yang tidak ada, atau ketidakcocokan branch ID menghasilkan HTTP 503 `PREVIEW_DATABASE_ISOLATION_REQUIRED`. Tidak ada fallback ke Production.

Production Worker tidak mengaktifkan pemeriksaan ini karena `APP_ENV` tidak disetel ke `preview`. Jangan pernah menambahkan branch ID atau secret Preview ke top-level Production vars.

## Konfigurasi Preview aktif

Preview branch yang saat ini dipakai untuk PR #6:

- Neon project: `dawn-sky-51797312`
- Neon Preview branch: `pr5-worker-preview-clean`
- Neon branch ID: `br-jolly-frog-bidkcg9q`
- Worker Preview: `fix/p0-p1-stock-deposit-ux`
- Preview URL: `https://fix-p0-p1-stock-deposit-ux-toko-sakala.adizseptian.workers.dev`

File `wrangler.jsonc` memuat `previews.vars.APP_ENV = "preview"` dan `previews.vars.PREVIEW_NEON_BRANCH_ID = "br-jolly-frog-bidkcg9q"`. Nilai tersebut harus tetap sama dengan secret `NEON_DATABASE_URL` yang menunjuk ke branch di atas. Jangan ubah ke ID branch lain tanpa mengubah connection string Preview dan guard row secara bersamaan.

Workflow `.github/workflows/preview-readiness.yml` melakukan probe live `GET /api/ready` dan browser QA tanpa autentikasi pada URL Preview tersebut. Readiness lulus membuktikan branch guard cocok; itu tidak menggantikan transaksi UI berautentikasi.

## Menyiapkan cabang uji Neon

**Jangan menjalankan langkah ini pada Neon Production.** Jalankan hanya pada cabang Neon yang sudah dipastikan sebagai cabang uji terisolasi dan tidak berisi data toko sebenarnya.

1. Catat branch ID aktual dari metadata Neon untuk cabang uji yang dipilih.
2. Terapkan migrasi `db/neon/migrations/0008_preview_database_guard.sql` hanya pada cabang uji tersebut.
3. Masukkan penanda branch untuk store yang sudah diinisialisasi:

```sql
INSERT INTO toko_sakala.preview_environment_guard (store_id, environment, branch_id)
SELECT id, 'PREVIEW', '<NEON_TEST_BRANCH_ID>'
FROM toko_sakala.stores
WHERE store_key = 'toko-sakala-main'
ON CONFLICT (store_id) DO UPDATE
SET environment = EXCLUDED.environment,
    branch_id = EXCLUDED.branch_id,
    verified_at = now();
```

4. Konfigurasikan secret Preview `NEON_DATABASE_URL` agar menunjuk ke cabang uji yang sama.
5. Konfigurasikan variable Preview `PREVIEW_NEON_BRANCH_ID` memakai branch ID yang sama.
6. Pastikan hasil `GET /api/ready` adalah 200 dan mengembalikan dependensi siap.
7. Sebelum membuat transaksi uji, verifikasi lagi branch ID di Neon Console dan pastikan bukan Production.

Jangan menyalin secret Production ke Preview. Jangan menampilkan nilai connection string, owner key, atau secret apa pun ke log, issue, pull request, maupun chat.

## Batas verifikasi

Unit test Worker memverifikasi bahwa Preview tanpa guard atau dengan branch ID yang tidak cocok ditolak. Unit test tersebut tidak membuktikan nilai secret Cloudflare mengarah ke cabang Neon yang benar. Bukti integrasi memerlukan pemeriksaan branch metadata Neon serta transaksi uji pada Preview setelah semua langkah di atas selesai.
