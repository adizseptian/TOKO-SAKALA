# SKILL PIPELINE — TOKO-SAKALA (Mobile-Native Feel App, PWA & React Native/Expo Ready)

Dokumen induk ini menggabungkan seluruh skill yang diunduh di `docs/skills/` ke dalam **7 fase berurutan (Fase 0 – Fase 6)** untuk merancang, mengimplementasikan, memoles, dan memverifikasi **TOKO SAKALA** sebagai aplikasi dengan pengalaman **Mobile-Native Feel & PWA** (serta siap untuk arsitektur lintas-platform **React Native / Expo**), tanpa melanggar aturan arsitektur `AGENTS.md`, `packages/core`, dan bahasa visual **TOKO MODE**.

> **Prinsip Pengikatan TOKO SAKALA (`AGENTS.md`):**
> - **Arsitektur aktif:** React + TypeScript + Vite + PWA (`apps/web`), Node.js + TypeScript API (`apps/server`), shared engine (`packages/core`), Google Cloud Run, dan Neon PostgreSQL sebagai satu-satunya database transaksi.
> - **Integritas Finansial & Ledger:** Rumus finansial tetap berada di `packages/core`; tidak ada logika perhitungan paralel di UI, tidak ada database lokal/IndexedDB ledger atau offline write queue, serta tidak ada jalan pintas hapus/rollback pada event ledger immutable.
> - **Bahasa Visual:** Pertahankan sistem desain **TOKO MODE** (kontras tinggi di warung, label Indonesia ringkas untuk pemula, target sentuh ramah ibu jari).
> - **Aktivasi Otomatis `sakala-receipt-ocr`:** Setiap menyentuh alur **Belanja**, **Produk Baru**, **Stok Masuk**, atau **OCR Nota**, aktifkan `docs/skills/sakala-receipt-ocr/SKILL.md` berdampingan dengan `sakala-shop-rules`, `baseline-ui`, `fixing-accessibility`, dan `verification-before-completion`.

---

## Ringkasan Peta Fase

| Fase | Fokus Utama | Skill Acuan di `docs/skills/` |
|---|---|---|
| **Fase 0** | Efisiensi, Audit Rancangan, Disiplin Kerja & Aturan Toko | `sakala-shop-rules`, `sakala-receipt-ocr`, `google-skills/elephant-goldfish`, `ponytail`, `ibelick-skills/ui-skills-root`, `superpowers/*`, `google-skills/*`, `ecc-architect`, `ecc-tdd`, `ecc-reviewer`, `anthropic-skill-creator` |
| **Fase 1** | Arsitektur, Selera Visual, Data Neon & Ergonomi Mobile | `neon-official/*`, `ibelick-skills/baseline-ui`, `ibelick-skills/extract-taste`, `ibelick-skills/create-design-md`, `ibelick-skills/create-canvas`, `anthropic-frontend-design`, `anthropic-theme-factory`, `ui-ux-pro-max`, `taste-skill`, `design-intelligence`, `ux-onboarding`, `expo-mobile/expo-native-ui`, `expo-mobile/expo-design-system`, `expo-mobile/expo-router`, `expo-mobile/expo-ui`, `community-mobile-pwa/*` |
| **Fase 2** | Presisi Komponen, CRO & Anti-Slop | `ibelick-skills/improve-ui`, `ibelick-skills/component-canvas`, `sakala-receipt-ocr`, `interface-design`, `unslop`, `anti-slop`, `vercel-composition-patterns`, `ux-form-page-cro` |
| **Fase 3** | Performa Mobile/Web (`0ms` Optimistic + Virtualisasi), RN & A11y | `ibelick-skills/fixing-accessibility`, `ibelick-skills/fixing-metadata`, `tanstack/tanstack-query`, `tanstack/tanstack-virtual`, `vercel-web-design`, `vercel-react-best-practices`, `vercel-react-native`, `callstack-rn/*`, `ecc-frontend-a11y`, `ecc-frontend-patterns`, `community-mobile-pwa/progressive-web-app` |
| **Fase 4** | Fisika Sentuh & Gerak Mikro | `ibelick-skills/fixing-motion-performance`, `emil-design-eng`, `motion-design-skill`, `expo-mobile/expo-animation` |
| **Fase 5** | Pemolesan Akhir, Ekspor Dokumen, Media Demo & Microcopy Toko | `impeccable`, `ux-microcopy`, `ibelick-skills/device-frames`, `ibelick-skills/photographing-software`, `ibelick-skills/filming-software`, `anthropic-xlsx`, `anthropic-pdf` |
| **Fase 6** | Uji Property-Based, Viewport Mobile & Desktop + Bukti Penyelesaian | `trailofbits-testing`, `playwright-verify`, `agent-browser`, `ibelick-skills/fixing-accessibility`, `ibelick-skills/fixing-motion-performance`, `ibelick-skills/session-reels`, `superpowers/verification-before-completion`, `ecc-reviewer`, `callstack-rn/agent-device`, `callstack-rn/dogfood` |

---

## Koleksi `ibelick-skills` & Aturan Routing Otomatis (`docs/skills/ibelick-skills/`)

Seluruh koleksi skill dari `ibelick/skills` tersimpan permanen di `docs/skills/ibelick-skills/<nama-skill>/SKILL.md` dan terintegrasi langsung ke dalam alur kerja UI/UX **TOKO SAKALA** dengan aturan routing otomatis berikut:

1. **Gerbang Seleksi Awal (`ui-skills-root`):** Saat menangani tugas UI/UX apa pun, gunakan `docs/skills/ibelick-skills/ui-skills-root/SKILL.md` sebagai gerbang seleksi awal untuk memilih kombinasi skill UI terkecil yang paling relevan.
2. **Pra-Perombakan Tata Letak & Komponen Baru (`baseline-ui` & `improve-ui`):** Jalankan `docs/skills/ibelick-skills/baseline-ui/SKILL.md` dan `docs/skills/ibelick-skills/improve-ui/SKILL.md` sebelum melakukan perombakan tata letak, hirarki visual, tipografi, atau membuat komponen baru.
3. **Audit Kualitas Pra-Selesai (`fixing-accessibility` & `fixing-motion-performance`):** Jalankan `docs/skills/ibelick-skills/fixing-accessibility/SKILL.md` dan `docs/skills/ibelick-skills/fixing-motion-performance/SKILL.md` pada tahap audit kualitas sebelum penyelesaian tugas.
4. **Penyelarasan `DESIGN.md` Terkendali (`create-design-md`):** Gunakan `docs/skills/ibelick-skills/create-design-md/SKILL.md` **hanya** untuk menyelaraskan dokumentasi token dengan `DESIGN.md` yang sudah ada. Dilarang menimpa kontrak domain `sakala-shop-rules`, `anti-slop`, maupun larangan mutlak `backdrop-blur`, IndexedDB, dan scan barcode.

| Kategori | Skill di `docs/skills/ibelick-skills/` | Peran Utama |
|---|---|---|
| **Routing & Seleksi** | `docs/skills/ibelick-skills/ui-skills-root/SKILL.md` | Gerbang seleksi kombinasi skill UI terkecil yang paling relevan |
| **Fondasi & Audit UI** | `docs/skills/ibelick-skills/baseline-ui/SKILL.md` | Perapian *spacing*, hierarki visual, tipografi, dan tata letak |
| **Fondasi & Audit UI** | `docs/skills/ibelick-skills/improve-ui/SKILL.md` | Audit permukaan antarmuka dan penyusunan rencana perbaikan UI terverifikasi |
| **Ekstraksi & Token** | `docs/skills/ibelick-skills/extract-taste/SKILL.md` | Ekstraksi palet, tipografi, dan elemen kunci referensi menjadi kode nyata |
| **Ekstraksi & Token** | `docs/skills/ibelick-skills/create-design-md/SKILL.md` | Penyelarasan dokumentasi token desain dan konvensi produk ke `DESIGN.md` |
| **Eksplorasi Kanvas** | `docs/skills/ibelick-skills/create-canvas/SKILL.md` | Eksplorasi dan perbandingan ide desain di kanvas bebas |
| **Eksplorasi Kanvas** | `docs/skills/ibelick-skills/component-canvas/SKILL.md` | Eksplorasi komponen UI interaktif beserta variannya di kanvas pan-and-zoom |
| **Audit Kualitas & Metadata** | `docs/skills/ibelick-skills/fixing-accessibility/SKILL.md` | Audit dan perbaikan aksesibilitas antarmuka |
| **Audit Kualitas & Metadata** | `docs/skills/ibelick-skills/fixing-motion-performance/SKILL.md` | Diagnosis dan perbaikan *jank* / patah-patah animasi |
| **Audit Kualitas & Metadata** | `docs/skills/ibelick-skills/fixing-metadata/SKILL.md` | Perbaikan metadata halaman, pratinjau pencarian, dan kartu berbagi |
| **Presentasi & Dokumentasi** | `docs/skills/ibelick-skills/device-frames/SKILL.md` | Pembingkaian tangkapan layar, video, dan mockup ke dalam perangkat |
| **Presentasi & Dokumentasi** | `docs/skills/ibelick-skills/photographing-software/SKILL.md` | Pembuatan visual perangkat lunak pada layar perangkat realistis |
| **Presentasi & Dokumentasi** | `docs/skills/ibelick-skills/filming-software/SKILL.md` | Pembuatan video demo produk dengan pergerakan kamera dan *rendering* presisi |
| **Presentasi & Dokumentasi** | `docs/skills/ibelick-skills/session-reels/SKILL.md` | Pengubahan sesi *coding-agent* menjadi *feed* cuplikan singkat |

---

## Fase 0 — Disiplin Kerja & Verifikasi

**Tujuan:** Menjamin setiap perubahan diawali perencanaan terukur, eksekusi terdisiplin (TDD, debugging sistematis), keamanan Cloud/Google SDK, dan verifikasi berbasis bukti nyata sebelum klaim selesai.

- **Sumber Skill:**
  - `docs/skills/google-skills/elephant-goldfish/SKILL.md` — efisiensi alur agentic, audit rancangan ringkas, dan pemeliharaan konteks terstruktur sebelum eksekusi.
  - `docs/skills/ponytail/SKILL.md` — audit kualitas rancangan, alur antarmuka, dan deteksi kompleksitas berlebih.
  - `docs/skills/ecc-architect/SKILL.md`, `docs/skills/ecc-tdd/SKILL.md`, & `docs/skills/ecc-reviewer/SKILL.md` — arsitektur modul, alur TDD penguncian rumus, dan tinjauan kode akhir.
  - `docs/skills/superpowers/using-superpowers/SKILL.md` — alur pemilihan skill wajib sebelum eksekusi.
  - `docs/skills/superpowers/brainstorming/SKILL.md` & `docs/skills/superpowers/writing-plans/SKILL.md` — penyusunan rancangan sebelum implementasi.
  - `docs/skills/superpowers/executing-plans/SKILL.md`, `docs/skills/superpowers/subagent-driven-development/SKILL.md`, `docs/skills/superpowers/dispatching-parallel-agents/SKILL.md` — eksekusi terstruktur.
  - `docs/skills/superpowers/test-driven-development/SKILL.md` & `docs/skills/superpowers/systematic-debugging/SKILL.md` — disiplin red-green-refactor dan investigasi akar masalah.
  - `docs/skills/superpowers/requesting-code-review/SKILL.md`, `docs/skills/superpowers/receiving-code-review/SKILL.md`, `docs/skills/superpowers/finishing-a-development-branch/SKILL.md`, `docs/skills/superpowers/using-git-worktrees/SKILL.md`, `docs/skills/superpowers/writing-skills/SKILL.md`, `docs/skills/superpowers/diagnosing-superpowers/SKILL.md`.
  - `docs/skills/google-skills/` (223 skill ekosistem Google Cloud, Cloud Run, IAM, AlloyDB/SQL, Gemini/Vertex, Web Auth & SDK — gunakan sesuai konteks tugas, termasuk `elephant-goldfish/SKILL.md`, `google-cloud-solution-n-tier-serverless-web-app/SKILL.md`, `google-cloud-waf-security/SKILL.md`, `google-cloud-waf-reliability/SKILL.md`, `finding-google-skills/SKILL.md`).
- **Gerbang Keluar Fase 0:** Rencana disepakati, batasan `AGENTS.md` (single-origin `/api/*`, Neon ledger append-only, secret server-only) terpetakan, rumus bisnis terkunci uji unit, dan skenario uji didefinisikan sebelum mengubah UI.

---

## Fase 1 — Arsitektur, Selera Visual & Ergonomi Mobile

**Tujuan:** Menetapkan hierarki visual, tata letak ergonomi mobile satu tangan (thumb-zone, bottom dock, bottom sheet, safe-area), dan alur onboarding pemilik toko yang langsung dipahami tanpa menjelaskan cara kerja sistem.

- **Sumber Skill:**
  - `docs/skills/anthropic-frontend-design/SKILL.md` & `docs/skills/anthropic-theme-factory/SKILL.md` — standar rancangan Figma-grade, kohesi tema terang/gelap, dan disiplin komposisi antarmuka.
  - `docs/skills/community-mobile-pwa/progressive-web-app/SKILL.md`, `mobile-design/SKILL.md`, `mobile-native/SKILL.md`, `mobile-developer/SKILL.md`, & `mobile-friendly-test/SKILL.md` — ergonomi sentuh, bottom sheet, gestur, dan standar standalone PWA.
  - `docs/skills/ui-ux-pro-max/SKILL.md` — riset sistem desain, palet, tipografi, dan kepadatan informasi.
  - `docs/skills/taste-skill/SKILL.md` — standar estetika, ritme spasi, proporsi kartu, dan penolakan pola klise.
  - `docs/skills/design-intelligence/SKILL.md` — keputusan desain produk bernilai guna tinggi dan konsistensi hierarki.
  - `docs/skills/ux-onboarding/SKILL.md` — alur masuk awal (login pemilik, mulai toko kosong atau data contoh, pencatatan transaksi pertama tanpa hambatan).
  - `docs/skills/expo-mobile/expo-native-ui/SKILL.md` *(nama terbaru dari `building-native-ui` di `expo/skills`)* — prinsip UI mobile-native: **thumb-zone**, **bottom tab dock**, **bottom sheet** untuk formulir/konfirmasi cepat, dan kepatuhan **safe-area** (`env(safe-area-inset-*)` pada PWA maupun `SafeAreaView` pada Expo/RN).
  - Pendukung arsitektur Expo/RN di `docs/skills/expo-mobile/`: `expo-design-system/SKILL.md`, `expo-router/SKILL.md`, `expo-ui/SKILL.md`, `expo-web-to-native/SKILL.md`.
- **Penerapan di TOKO SAKALA:**
  - Navigasi utama mobile terkunci di zona jempol bawah (Beranda, Catat Belanja, Cek Stok, Setoran, Lainnya) dengan bottom sheet untuk aksi cepat dan konfirmasi penutupan periode.
  - Nilai kosong, nol, belum diketahui (`null` untuk modal unknown), pratinjau, dan terkonfirmasi tetap dibedakan secara visual sesuai aturan produk.

---

## Fase 2 — Presisi Komponen, CRO & Anti-Slop

**Tujuan:** Memastikan seluruh komponen UI tajam, konsisten dengan TOKO MODE, bebas pola "AI slop", modular lewat komposisi yang bersih, serta mengoptimalkan penyelesaian alur formulir utama (Catat Belanja, Cek Stok, Setoran, Koreksi).

- **Sumber Skill:**
  - `docs/skills/interface-design/SKILL.md` — presisi batas, alignment, tipografi tabular untuk nominal Rupiah besar, dan kepadatan kartu operasional.
  - `docs/skills/unslop/SKILL.md` — eliminasi dekorasi generik, gradient murahan, kartu tidak bernapas, dan inkonsistensi visual.
  - `docs/skills/anti-slop/SKILL.md` — audit anti-slop lintas UI, layout mobile, copywriting, dan struktur kode.
  - `docs/skills/vercel-composition-patterns/SKILL.md` — komposisi komponen React tanpa prop drilling berlebih atau boolean prop meledak.
  - `docs/skills/ux-form-page-cro/SKILL.md` — penyederhanaan langkah pengisian formulir, pengurangan gesekan input nominal/kuantitas, kejelasan CTA primer vs sekunder.
- **Gerbang Keluar Fase 2:** Tidak ada komponen duplikat rumus finansial dari `packages/core`, form input Rupiah/satuan kemasan cepat diisi di layar sempit (`320px`–`430px`), dan nol pola generik anti-slop.

---

## Fase 3 — Performa Mobile/Web, React Native & Aksesibilitas

**Tujuan:** Menjaga rendering cepat di perangkat Android kelas menengah, mematuhi WCAG/aksesibilitas penuh (kontras, fokus keyboard, `aria-*`, target sentuh `>= 44px`), serta memastikan struktur siap port ke React Native bila diperlukan.

- **Sumber Skill:**
  - `docs/skills/vercel-web-design/SKILL.md` — audit pedoman antarmuka web modern, responsivitas, dan perilaku browser.
  - `docs/skills/vercel-react-best-practices/SKILL.md` — pencegahan re-render berlebih, waterfall fetch, dan optimasi bundle React.
  - `docs/skills/vercel-react-native/SKILL.md` — praktik terbaik lintas platform untuk daftar panjang, state, dan komponen native.
  - `docs/skills/callstack-rn/react-native-best-practices/SKILL.md`, `react-navigation/SKILL.md`, `react-native-testing/SKILL.md`, `assess-react-native-migration/SKILL.md`, `react-native-brownfield-migration/SKILL.md`, `upgrading-react-native/SKILL.md`, `create-react-native-library/SKILL.md`, `react-native-tv-best-practices/SKILL.md`, `github-actions/SKILL.md`, `writing-user-docs/SKILL.md`, `validate-skills/SKILL.md`.
  - `docs/skills/ecc-frontend-a11y/SKILL.md` — audit aksesibilitas menyeluruh: semantik landmark, urutan fokus, kontras `>= 4.5:1`, pembaca layar untuk tabel/angka Rupiah, dan dukungan `prefers-reduced-motion`.
  - `docs/skills/ecc-frontend-patterns/SKILL.md` — pola state, error boundary, loading/recovery state, dan arsitektur frontend tahan gangguan jaringan.
- **Penerapan di TOKO SAKALA:**
  - Seluruh API `/api/*` tetap network-only; Service Worker PWA (`apps/web/public/service-worker.js`) hanya meng-cache shell/aset statis.
  - Kontras tetap lolos `bun run check:contrast` di mode terang & gelap.

---

## Fase 4 — Fisika Sentuh & Gerak Mikro

**Tujuan:** Memberi umpan balik taktil dan transisi mikro yang terasa instan seperti aplikasi native pada sheet, drawer, tombol aksi, dan toast konfirmasi — tanpa memperlambat alur kasir dan tetap patuh `prefers-reduced-motion`.

- **Sumber Skill:**
  - `docs/skills/emil-design-eng/SKILL.md` — kurva easing presisi, durasi transisi singkat (`150ms–250ms`), respons sentuh, dan transisi antar-state yang terasa alami.
  - `docs/skills/motion-design-skill/SKILL.md` — prinsip koreografi gerak mikro, kontinuitas visual saat sheet/modal terbuka, dan penahanan gerak berlebih.
  - `docs/skills/expo-mobile/expo-animation/SKILL.md` — acuan animasi mobile-native (spring, gesture, keyboard-driven UI) untuk kesetaraan pengalaman PWA dan target Expo.
- **Gerbang Keluar Fase 4:** Tidak ada animasi yang memblokir input pengguna, semua transisi menghormati `prefers-reduced-motion: reduce`, dan tidak memicu layout shift (CLS).

---

## Fase 5 — Pemolesan Akhir & Microcopy Toko

**Tujuan:** Menyempurnakan detail piksel terakhir dan memastikan setiap teks antarmuka berbahasa Indonesia yang alami, ramah bagi pemilik warung/toko, tegas membedakan angka estimasi/pratinjau/terkonfirmasi, serta bebas istilah akuntansi rumit di layar utama.

- **Sumber Skill:**
  - `docs/skills/impeccable/SKILL.md` — audit akhir detail visual, keseimbangan whitespace, batas kartu, status kosong/error, dan kesempurnaan eksekusi.
  - `docs/skills/ux-microcopy/SKILL.md` — penyuntingan label tombol, placeholder, pesan konfirmasi/error transaksi (mis. konflik urutan, kegagalan koneksi, atau status verifikasi ledger) agar ringkas, jujur, dan langsung memberi langkah lanjutan.
- **Gerbang Keluar Fase 5:** Seluruh label panjang Bahasa Indonesia tidak terpotong atau meluap pada layar `320px`, dan nilai Rupiah besar tetap rapi dengan `tabular-nums`.

---

## Fase 6 — Uji Viewport Mobile & Desktop + Bukti Penyelesaian

**Tujuan:** Memverifikasi seluruh alur nyata di browser headless/perangkat sebelum menyatakan pekerjaan selesai — mencakup seluruh lebar viewport wajib, navigasi keyboard, fokus, dan seluruh gerbang mutu repository.

- **Sumber Skill:**
  - `docs/skills/agent-browser/SKILL.md` — otomasi inspeksi browser, pengambilan DOM/screenshot, verifikasi alur interaktif, dan cek zero console/page error.
  - `docs/skills/superpowers/verification-before-completion/SKILL.md` — aturan mutlak: dilarang mengklaim lulus tanpa menjalankan perintah verifikasi terbaru dan membaca keluaran aktualnya.
  - Pendukung pengujian mobile/perangkat: `docs/skills/callstack-rn/agent-device/SKILL.md`, `docs/skills/callstack-rn/dogfood/SKILL.md`, `docs/skills/expo-mobile/eas-simulator/SKILL.md`.
- **Daftar Periksa Verifikasi Wajib TOKO SAKALA (`AGENTS.md`):**
  1. Uji viewport di lebar: `320`, `360`, `390`, `430`, `768`, `1024`, dan `1440` CSS px (nol horizontal overflow, target sentuh `>= 44px`, label Indonesia panjang & angka Rupiah besar aman, fokus keyboard & `prefers-reduced-motion` terverifikasi).
  2. Jalankan berurutan dan laporkan hasil aktual:
     - `bun run typecheck`
     - `bun run lint`
     - `bun run test`
     - `bun run build`
     - `bun run check:contrast`
     - `bun run scan:secrets`
     - `bun run test:e2e` (ketika alur browser atau transaksi terdampak)
