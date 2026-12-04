# Hapus Master, Tur Terpandu, dan Proses Ulang Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Perbaiki hapus Master yang timeout, tambah feedback motion, ganti tutorial salinan dengan tur tersorot, dan proses ulang Riwayat tanpa unggah ulang.

**Architecture:** Hapus Master memakai transaksi ber-timeout eksplisit dan indeks FK `titik_master_id` agar `ON DELETE SET NULL` tidak memindai seluruh hasil. Proses ulang membaca B asli (`status != HANYA_DI_MASTER`, `bx/by`) dari sesi sumber di klien, lalu memakai `/api/cocokkan` batch yang sudah idempoten. Tur menyorot kontrol nyata dengan posisi dari `getBoundingClientRect`, tanpa memutasi data.

**Tech Stack:** Next.js App Router, React, TypeScript, Prisma/PostGIS, Framer Motion, Playwright, `tsx --test`.

**Spec:** `docs/superpowers/specs/2026-12-04-workspace-productivity-design.md` (revisi keputusan ada di plan ini)

## Global Constraints

- Sesi lama tidak diubah saat proses ulang; hasil baru berdiri sendiri tanpa menyalin keputusan/catatan.
- B asli = `deskripsiB`, `bx`, `by`; bukan `hasilX/hasilY` yang mungkin sudah dikoreksi.
- Jangan deploy migrasi, jangan reset DB, jangan commit/push, jangan ubah `.env`.
- Pertahankan tiga sheet, CSV/KML/GeoJSON, toleransi 0–10.000, batas 50 master, 100.000 B.

## Review Focus

- Sesi dengan banyak titik dan hasil (audit) tidak memblokir hapus Master setelah batas waktu baru.
- B dengan deskripsi kosong tetap bisa diproses ulang; baris audit tidak ikut menjadi B.
- Proses ulang yang gagal di tengah tidak menghasilkan dua sesi baru saat diulang.
- Tur tidak menutupi dialog impor, tidak memaksa klik, dan aman bila kontrol target tidak ada.
- Tombol hapus memberi progress selama server bekerja dan kartu baru hilang setelah sukses.

---

### Task 1: Hapus Master atomik

**Files:**
- Modify: `src/lib/repositori.ts:31-49`
- Create: `prisma/migrations/202612040001_indeks_titik_master_hasil/migration.sql`

**Interfaces:**
- Produces: `hapusMasterBanyak(ids: string[]): Promise<void>` tetap; transaksi `{ timeout: 300_000, maxWait: 30_000 }`.

- [x] Tambah `CREATE INDEX "hasil_pencocokan_titik_master_id_idx" ON "hasil_pencocokan"("titik_master_id");` (indeks FK, bukan unik).
- [x] Naikkan batas transaksi hapus. Tes runtime butuh DB; verifikasi statis lewat log timeout sebelumnya dan `prisma validate`.

### Task 2: Motion hapus Master

**Files:**
- Modify: `src/app/(kerja)/gudang-master/page.tsx`
- Modify: `src/components/ui/dialog-aksi.tsx`

- [x] Grid memakai `AnimatePresence` + `motion.article` dengan `layout` dan exit fade/slide; hanya setelah server sukses (`onHapus` me-resolve).
- [x] Tombol hapus menampilkan spinner (`LoaderCircle` + `spin`) selama menunggu, tanpa persentase palsu; `prefers-reduced-motion` tidak mematikan indikator status.
- [x] E2E `tests/e2e/hapus-master.spec.ts`: mock DELETE tertunda, label berubah dan kartu belum hilang; setelah sukses kartu hilang.

### Task 3: Proses ulang tanpa unggah

**Files:**
- Create: `src/components/modal/dialog-proses-ulang.tsx`
- Modify: `src/app/(kerja)/riwayat/page.tsx`
- Reuse: `src/components/modal/pemilih-master.tsx` (komponen tag Master diekstrak dari `petakan-kolom.tsx`)
- Remove: penggunaan `sesiAwal` di Riwayat; prop `sesiAwal` tetap untuk kompatibilitas impor? **Ruling: hapus prop `sesiAwal` dari `PetakanKolom`** karena satu-satunya pemakai adalah Riwayat; impor baru tidak butuh.

**Interfaces:**
- `usePemilihMaster({ masters, awal, terkunci })` → `{ masterIds, setMasterIds, ... }` (komponen `PemilihMaster` dengan props).
- `muatTitikB(request, id): Promise<Titik[]>` di dialog: GET `/api/sesi?id=&offset=&limit=2500` sampai habis, filter `status !== "HANYA_DI_MASTER" && bx !== null && by !== null`, map ke `{ deskripsi: deskripsiB ?? "", x: bx, y: by }`.
- Batch POST `/api/cocokkan` per 2500, `batchId` baru per batch, `sesiId` dari respons pertama, `final` pada batch terakhir.
- `DialogProsesUlang({ open, sesi, masters, onClose, onDone })`.

- [x] RED: rewrite `tests/e2e/proses-ulang.spec.ts` memakai route mock: sesi sumber 3 hasil (2 B + 1 audit), memastikan payload B memakai `bx/by`, payload tidak menyertakan baris audit, `nama`/`toleransi`/`masterIds` dari dialog, sesi sumber tetap identik, navigasi ke sesi baru.
- [x] Dialog: nama default `nama + " (versi baru)"` dipotong 120, tag Master tanpa duplikat, toleransi, checkbox Audit 2-Arah, progress batch, error inline, `Batal` saat sibuk dinonaktifkan.
- [x] Riwayat: tombol `Edit dan proses ulang` membuka dialog baru; `Ubah nama` tetap. `sesiAwal` dihapus dari `PetakanKolom` beserta reset terkait dan `!sesiAwal` penamaan file.

### Task 4: Tur interaktif

**Files:**
- Rewrite: `src/components/modal/tutorial-ruang-kerja.tsx`
- Modify: `src/app/(kerja)/ruang-kerja/page.tsx`
- Modify: `src/app/(kerja)/panduan/page.tsx`

- [x] Langkah menyorot kontrol nyata: `Sesi baru`, `Panduan`, menu `SESI AKTIF` (termasuk chip toleransi), tabel `role=grid`, peta, tombol `Ekspor hasil`. Positif: posisi dari DOM, tooltip di sisi berlawanan; kontrol tidak ditemukan → langkah dilewati otomatis.
- [x] Overlay `box-shadow` gelap di luar sorotan, `aria-modal` Radix, `Tab` terkunci, tombol `Sebelumnya`/`Lanjut`/`Lewati`/`Selesai`, panah tidak memicu klik kontrol target (pointer-events none pada sorotan).
- [x] Persistensi `localStorage` versi sama, fallback `selesaiDiTab`, tidak muncul saat `?baru=1`/impor, buka ulang dari Panduan.
- [x] E2E `tests/e2e/tutorial.spec.ts`: mock API, 6 langkah terurut, sorotan bergerak, selesai persist setelah reload, buka ulang, impor langsung tidak muncul.

## Verifikasi akhir

- `npm test`, `npm run typecheck`, `prisma validate`, Playwright terfokus pada salinan terisolasi, `git diff --check`, build.
- Jalankan index migration hanya jika pengguna meminta `npm run db:migrate`; tanpa itu sebutkan bahwa hapus di DB masih memakai timeout baru tetapi belum diindeks.