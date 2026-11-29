# P1 — Audit dan Kontrak UI/UX Toko Mode

Status: audit berbasis source branch `fix/p0-p1-stock-deposit-ux`  
Cakupan: Beranda, Belanja, Cek Stok, Barang Rusak, Setoran, Biaya & Pemasukan, Laporan & Penutupan Periode, Koreksi & Riwayat, Katalog Produk.

## Batas perubahan

P1 ini adalah pekerjaan antarmuka dan pengalaman pengguna. Pertahankan:
- Neon sebagai satu-satunya sumber data utama.
- Cloudflare Worker sebagai satu-satunya jalur akses database.
- Kontrak event append-only, idempotensi, sequence conflict, dan pemulihan transaksi.
- Rumus engine keuangan, stok, modal diketahui/tidak diketahui, setoran, periode, dan koreksi.
- Autentikasi pemilik dan seluruh aturan keamanan yang sudah diuji.

Dilarang membuat fallback transaksi lokal, data contoh sebagai data nyata, angka sintetis, atau konfirmasi simpan sebelum Worker mengonfirmasi keberhasilan.

## Standar visual tunggal

Gunakan **Toko Mode** dari `DESIGN.md`: paper/canvas, charcoal, orange, lime, aksen biru seperlunya. Hindari bahasa dan pola visual “Pro Merchant”, “luxury”, “vault”, “docket”, guilloché, glassmorphism, ornamental capsule, dan dekorasi yang tidak membantu pekerjaan toko.

Urutan prioritas: akurasi isi → keterbacaan → hierarki → geometri → UX → ruang → tipografi → warna → ikon → dekorasi → motion.

Setiap layar harus memiliki:
1. Judul yang menyebut pekerjaan pengguna.
2. Satu tindakan utama yang jelas.
3. Status data yang jujur: belum diisi, belum diketahui, perlu diperiksa, berhasil.
4. Nilai uang dengan label dan periode yang jelas.
5. State loading, kosong, error, disabled, dan sukses.
6. Kontrol sentuh minimal 44×44 CSS px.
7. Layout mobile 320–430 px tanpa horizontal page overflow.

---

## 1. Beranda

**Tujuan:** pemilik mengetahui apa yang perlu dikerjakan sekarang dan langsung menuju tindakan.

**Susunan yang dituju**
- Header TOKO SAKALA dan status koneksi yang faktual.
- Tanggal/periode aktif.
- Satu panel perhatian prioritas (mis. stok belum dicek, setoran belum dicatat, atau data perlu diperiksa). Tampilkan hanya jika kondisi tersebut benar.
- Empat pintasan: Catat Belanja, Cek Stok, Setoran, Biaya.
- Ringkasan angka inti maksimal lima: penjualan terhitung, uang diterima/setoran, biaya, laba (dengan status kepastian), dan stok/perhatian bila relevan.
- Aktivitas terbaru dengan waktu, jenis, dan nominal; klik membuka rincian/riwayat.

**Perbaikan yang harus dilakukan**
- Hapus sublabel “PRO MERCHANT”; identitas cukup TOKO SAKALA.
- Hilangkan kartu dekoratif dan istilah premium yang tidak menjelaskan tindakan.
- Jangan menampilkan “tersinkron aman” sebagai klaim keamanan. Gunakan status teknis yang faktual: Terhubung, Memuat, Tidak dapat terhubung, atau Data belum dimuat.
- Jangan tampilkan angka nol untuk nilai yang belum diketahui.
- Periode Hari/Minggu/Bulan/Tahun harus selalu terlihat dan perubahan periode memperbarui seluruh ringkasan secara konsisten.

**Kriteria lulus:** pengguna dapat mengenali kondisi toko dan membuka tugas utama tanpa menelusuri menu.

## 2. Belanja

**Tujuan:** mencatat barang yang dibeli dengan cepat, akurat, dan jelas sumber uangnya.

**Susunan yang dituju**
- Judul “Catat Belanja”.
- Pencarian dan filter kategori.
- Daftar produk: nama, satuan/isi kemasan, dan informasi modal yang tersedia.
- Form inline per produk: jumlah, satuan pembelian, total harga, sumber uang.
- Ringkasan keranjang: produk, jumlah, total, sumber uang.
- CTA utama “Periksa Belanja” lalu “Simpan Belanja” setelah pengguna meninjau ringkasan.

**Perbaikan yang harus dilakukan**
- Gunakan istilah yang konsisten: Uang toko/Setoran atau Uang pribadi sesuai kontrak sumber dana; jangan mengganti maknanya dengan “Untung toko”.
- Perjelas apakah jumlah berarti kemasan atau pcs pada setiap baris.
- Total keranjang harus terlihat sebelum simpan.
- Validasi harga/jumlah di dekat field dan pertahankan input saat validasi gagal.
- Tampilkan “Pratinjau — belum disimpan” sebelum konfirmasi.
- Jika API gagal atau respons simpan ambigu, jangan tampilkan sukses; jalankan prosedur pemulihan transaksi yang sudah ada.
- State kosong harus menyediakan jalan ke Katalog Produk tanpa mengarang produk.

**Kriteria lulus:** tidak ada ambiguitas jumlah, satuan, total, dan sumber uang sebelum transaksi dikirim.

## 3. Cek Stok

**Tujuan:** mencatat jumlah fisik yang benar-benar dihitung.

**Susunan yang dituju**
- Pencarian dan filter kategori.
- Ringkasan progres pemeriksaan berdasarkan produk aktif yang relevan.
- Baris produk: nama, satuan, stok sistem bila tersedia, input jumlah fisik, dan status belum diperiksa/sudah diperiksa.
- Aksi simpan pemeriksaan dengan ringkasan perubahan sebelum konfirmasi.

**Perbaikan yang harus dilakukan**
- Bedakan field kosong/belum dihitung dari angka 0 yang telah dikonfirmasi.
- Progres harus dihitung dari produk aktif yang sedang masuk cakupan pemeriksaan, bukan seluruh key state lama.
- Jangan menjumlahkan pcs, kg, liter, dan satuan berbeda menjadi total unit palsu.
- Jangan menandai seluruh stok selesai hanya karena sebagian item difilter.
- Tampilkan hasil per item dan dampak pada rekonsiliasi hanya sesuai engine.
- Sediakan akses “Catat Barang Rusak” sebagai tindakan sekunder yang mudah ditemukan.

**Kriteria lulus:** pengguna tidak bisa salah mengira item belum dihitung sebagai stok nol atau progres parsial sebagai pemeriksaan selesai.

## 4. Barang Rusak

**Tujuan:** mengurangi stok fisik karena kerusakan, tanpa mencatatnya sebagai penjualan.

**Susunan yang dituju**
- Dialog sederhana “Catat Barang Rusak”.
- Pilih produk dan tampilkan satuan serta stok tersedia.
- Jumlah rusak dengan batas maksimum stok tersedia.
- Alasan: rusak, cacat, dimakan tikus (sesuai opsi bisnis yang tersedia).
- Pratinjau dampak stok/biaya jika modal diketahui; jika tidak, nyatakan belum diketahui.
- Konfirmasi eksplisit.

**Perbaikan yang harus dilakukan**
- Hapus bahasa “doket penyesuaian inventaris”, “security stamp”, dan dekorasi guilloché.
- Dialog tidak memakai blur berat; fokus pada field dan dampak.
- Cegah jumlah kosong, nol, negatif, dan lebih besar dari stok tersedia.
- Jangan mengarang biaya kerugian saat modal belum diketahui.
- Jelaskan bahwa catatan mengurangi stok dan bukan omzet penjualan.
- Setelah simpan, tampilkan hasil hanya setelah server mengonfirmasi dan baca ulang data otoritatif.

**Kriteria lulus:** pengguna memahami barang, jumlah, alasan, dan dampak sebelum menyimpan.

## 5. Setoran

**Tujuan:** mencocokkan uang yang seharusnya diserahkan dengan uang fisik yang benar-benar diterima.

**Susunan yang dituju**
- Tanggal setoran dan identitas periode/hari.
- Dua angka utama berdampingan/berurutan: “Seharusnya diserahkan” dan “Diterima”.
- Input uang fisik atau hitung pecahan.
- Selisih dengan tanda dan nominal yang jelas.
- Rincian perhitungan yang dapat dibuka.
- Catatan opsional.
- CTA “Simpan Setoran”.

**Perbaikan yang harus dilakukan**
- Ganti “Target Buku” menjadi “Seharusnya diserahkan”; ganti “Hitung Fisik” menjadi “Uang diterima” agar istilah dipahami tanpa akuntansi.
- Status jangan hanya bergantung pada warna: tampilkan Cocok, Kurang, Lebih, Menunggu hitung, atau Perlu diperiksa.
- Nilai perkiraan, uang diterima, dan selisih tidak boleh digabung.
- Jangan otomatis mengisi uang diterima sama dengan target.
- Jangan mengizinkan simpan jika tidak ada kewajiban yang belum dibayar.
- Jika kepastian engine belum pasti, jelaskan alasan dan jangan memberi label “Cocok” yang menutupi ketidakpastian.
- Pertahankan seluruh breakdown yang cocok dengan output engine.

**Kriteria lulus:** pengguna bisa menjelaskan asal angka kewajiban, uang diterima, dan selisih dari layar tanpa menghitung ulang sendiri.

## 6. Biaya dan Pemasukan

**Tujuan:** mencatat arus kas operasional dengan membedakan uang laci dan uang pribadi.

**Susunan yang dituju**
- Dua tab yang jelas: Pengeluaran dan Pemasukan lain.
- Ringkasan periode yang sedang aktif.
- Form nama/keterangan, nominal, sumber uang atau jenis pemasukan, tanggal, dan catatan bila tersedia.
- Pratinjau dan CTA simpan.
- Riwayat transaksi terkait di bawah form.

**Perbaikan yang harus dilakukan**
- Jangan mencampur pengeluaran dari laci dengan pengeluaran pribadi.
- Pemasukan lain (mis. jasa seduh/titip barang) harus dibedakan dari penjualan produk.
- Label dan ringkasan harus menyebut periode.
- Nominal Rp0, kosong, dan belum diketahui diperlakukan berbeda.
- Setelah simpan, tampilkan status server; jangan sekadar toast lokal.
- Gunakan contoh sebagai placeholder saja, bukan nilai transaksi default yang dapat tersimpan tanpa disadari.

**Kriteria lulus:** setiap catatan dapat dikenali jenisnya dan sumber uangnya sebelum dikirim.

## 7. Laporan dan Penutupan Periode

**Tujuan:** membaca hasil pada rentang tanggal tertentu dan menutup periode secara sadar.

**Susunan yang dituju**
- Pemilih tanggal awal dan akhir dengan rentang aktif yang selalu terlihat.
- Ringkasan penjualan, pemasukan lain, pengeluaran, setoran, modal/biaya barang terjual, dan hasil sesuai engine.
- Rincian yang dapat ditelusuri ke transaksi sumber.
- Aksi Cetak/PDF terpisah dari aksi tutup periode.
- Panel periode: berjalan, tertutup, atau perlu tindakan.
- Penutupan menampilkan pratinjau snapshot, rentang tanggal, dan konsekuensi bahwa snapshot tidak dapat diubah.

**Perbaikan yang harus dilakukan**
- Jangan membuat cetak/PDF seolah-olah penutupan periode.
- Jangan mengunci periode hanya karena pengguna membuka laporan atau mencetaknya.
- Validasi tanggal, rentang, dan overlap sebelum menutup.
- Sebelum konfirmasi, tampilkan ringkasan yang akan dibekukan.
- Setelah tutup, tampilkan identitas periode dan status terkunci.
- Koreksi setelah penutupan harus menjadi event baru yang tertaut, bukan mengubah snapshot.
- Tabel lebar harus berubah menjadi baris/kartu yang terbaca pada ponsel.

**Kriteria lulus:** pengguna memahami rentang dan konsekuensi penutupan sebelum melakukan tindakan permanen.

## 8. Koreksi dan Riwayat

**Tujuan:** menemukan catatan lama, memahami perubahan, dan melakukan koreksi secara terlacak.

**Susunan yang dituju**
- Filter jenis catatan, rentang tanggal, dan urutan.
- Daftar kartu ringkas: waktu, jenis, ringkasan, nominal, status.
- Detail catatan dengan sumber, nilai sebelum/sesudah, alasan, dan periode terkait.
- Aksi “Buat koreksi” hanya bila target dan periode valid.
- Riwayat koreksi memperlihatkan hubungan ke catatan sumber dan tidak menyamarkan nilai lama.

**Perbaikan yang harus dilakukan**
- Riwayat default bersifat append-only; jangan menyediakan edit diam-diam untuk catatan historis.
- Bedakan “hapus/penanda” bila tersedia dari koreksi nilai; jangan menyebut keduanya hal yang sama.
- Pastikan kartu yang dapat diklik juga dapat dioperasikan dengan keyboard (Enter/Space) dan memiliki fokus terlihat.
- Tabel hanya opsi tambahan; jangan jadikan tampilan tabel desktop sebagai satu-satunya cara membaca riwayat.
- Empty state harus menyebut filter yang menyebabkan hasil kosong dan menyediakan reset filter.
- Koreksi harus menampilkan periode dan referensi sumber yang jelas.

**Kriteria lulus:** pengguna dapat menelusuri catatan asli dan koreksi tanpa kehilangan jejak perubahan.

## 9. Katalog Produk

**Tujuan:** mengelola daftar barang yang menjadi dasar belanja dan cek stok.

**Susunan yang dituju**
- Pencarian produk dan filter kategori.
- Baris produk: nama, kategori, satuan/isi kemasan, harga jual, modal bila diketahui, status aktif.
- Aksi tambah produk.
- Aksi ubah/nonaktifkan hanya jika alur event dan aturan historis mendukungnya; jangan mengubah data historis transaksi.

**Perbaikan yang harus dilakukan**
- Tambahkan pencarian dan filter untuk katalog panjang.
- Pastikan satuan kemasan dan jumlah isi terlihat jelas.
- Bedakan modal belum diketahui dari Rp0.
- Tampilkan status aktif/nonaktif secara eksplisit.
- Jika edit produk belum memiliki alur aman, jangan tampilkan tombol edit palsu; dokumentasikan keterbatasannya.
- Produk contoh harus diberi label dan tidak boleh menyamar sebagai produk nyata.

**Kriteria lulus:** pengguna dapat mengenali produk dan satuannya tanpa membuka detail tambahan, serta perubahan katalog tidak mengubah transaksi historis.

---

## Temuan lintas layar dari source saat ini

1. Header Beranda masih menampilkan “PRO MERCHANT”, bertentangan dengan Toko Mode.
2. Beberapa komentar/kelas/teks komponen masih memakai terminologi “Luxury”, “Pro Merchant”, “Vault”, dan “Docket”; perlu disederhanakan agar bahasa implementasi dan UI tidak mengarahkan desain ke konsep lama.
3. Komponen stok masih menggunakan istilah “Audit Fisik Toko · Sakala Register” dan visual audit dekoratif; ganti menjadi pemeriksaan stok yang lugas.
4. Modal barang rusak menggunakan blur dan dekorasi berlebihan; perlu disederhanakan tanpa mengubah validasi stok.
5. Baris riwayat memakai elemen clickable dengan `role=button`; pastikan keyboard activation dan focus-visible benar-benar tersedia.
6. Katalog saat ini menampilkan daftar produk dan tombol produk baru; pencarian/filter dan status produk perlu dievaluasi untuk katalog panjang.
7. Status koneksi harus menyatakan kondisi jaringan/API secara akurat dan tidak boleh mengklaim antrean atau keamanan yang tidak ada.

## Urutan implementasi yang disarankan

- **P1-A — Konsistensi visual global:** header, navigasi, token, tombol, input, kartu, status, fokus, safe area, terminologi.
- **P1-B — Alur transaksi harian:** Belanja, Cek Stok, Barang Rusak, Setoran, Biaya & Pemasukan.
- **P1-C — Pemantauan dan audit:** Beranda, Laporan & Penutupan, Koreksi & Riwayat, Katalog Produk.
- **P1-D — QA:** viewport 320/360/390/430/768/1024/1280/1440; keyboard; screen reader; reduced motion; kontras; Android Chrome fisik; state loading/error/empty/unknown/zero/success.

## Gate bukti

Sebuah butir hanya boleh dinyatakan PASS setelah ada bukti kode atau pengujian yang dapat diulang. Build berhasil tidak otomatis membuktikan UX benar. Tidak ada pengujian tulis menggunakan Neon Production.
