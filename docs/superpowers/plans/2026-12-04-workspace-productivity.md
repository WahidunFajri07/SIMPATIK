# Workspace Productivity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tambah pemrosesan ulang dari Riwayat, shortcut toleransi, XLSX lebih terbaca, dan tutorial awal.

**Architecture:** Riwayat memakai alur impor B yang sama dengan konfigurasi awal dari sesi sebelumnya. PATCH toleransi hanya mengklasifikasi ulang pasangan kode yang sudah tersimpan, tanpa mengubah pasangan atau keputusan. Writer ExcelJS server dan tutorial klien terpisah dari alur mutasi.

**Tech Stack:** Next.js App Router, React, TypeScript, Prisma/PostGIS, Zod, ExcelJS, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-04-workspace-productivity-design.md`

## Global Constraints

- Sesi lama tidak disentuh saat membuat versi baru; berkas B diunggah ulang, bukan disimpan di server.
- Pertahankan API lama, nama dan kolom ketiga sheet, serta CSV/KML/GeoJSON. Toleransi tetap 0–10.000 meter.
- Jangan ubah `.env` atau workbook sumber; jangan migrasi, commit, atau push.

## Review Focus

- Pencocokan ulang tidak mengirim ID sesi lama sebagai target impor.
- Perubahan toleransi tidak mengubah kandidat, pasangan audit, keputusan, atau catatan manual.
- Kolom dan nilai mesin XLSX tetap konsisten; freeze panes dan style diuji dari file yang ditulis.
- Tutorial tidak menutupi dialog impor dan bisa dilanjutkan setelah dilewati lewat Panduan.

## Task 1: Shortcut toleransi

- [ ] RED: `tests/toleransi.test.ts` menegaskan batas inklusif dan status non-kode tetap. `tests/e2e/toleransi.spec.ts` membuat fixture sintetis, membuka shortcut 15 m, mengubah ke 30 m, memastikan hasil di antara ambang menjadi akurat dan keputusan/catatan tetap.
- [ ] Implementasi: perluas `PATCH /api/sesi` dengan bentuk eksklusif `{id,toleransi}`. `ubahToleransiSesi(id: string, toleransi: number): Promise<Sesi>` mengubah status dan penghitung secara atomik, di demo JSON maupun PostGIS. Hanya `AKURAT` dan `PERLU_KOREKSI_JARAK` dengan jarak tersimpan yang berubah. Audit selesai aman karena keanggotaan pasangan tidak berubah.
- [ ] Implementasi: chip `Toleransi` membuka dialog di Ruang Kerja, lalu muat ulang sesi, peta, dan data ekspor setelah berhasil.
- [ ] GREEN: unit + Playwright shortcut.

## Task 2: Edit penuh Riwayat

- [ ] RED: `tests/e2e/proses-ulang.spec.ts` menguji konfigurasi awal, pembacaan file B, ID sesi baru, dan sesi awal tetap utuh.
- [ ] Implementasi: tambah `sesiAwal?: Sesi` ke `PetakanKolom` dan aksi `Edit & proses ulang` di Riwayat. Gunakan Master lengkap. Pertahankan aksi Ubah nama. Saat impor, batch pertama tidak memiliki `sesiId`; batch berikutnya hanya memakai ID yang baru diterima.
- [ ] GREEN: Playwright proses ulang dan pemilih Master.

## Task 3: Ekspor Excel

- [ ] RED: perluas `tests/e2e/ekspor-terfilter.spec.ts` untuk membuktikan XLSX punya freeze header, filter, warna, format angka, dan data lama tetap utuh.
- [ ] Implementasi: gunakan ExcelJS hanya di writer server, streaming row, sheet/kolom tetap, warna di header dan status/keputusan, koordinat dan jarak tetap numerik. Ringkasan menjelaskan relasi dua sheet dan makna data yang belum ditinjau.
- [ ] GREEN: Playwright ekspor; CSV/KML/GeoJSON tetap diuji.

## Task 4: Tutorial awal

- [ ] RED: `tests/e2e/tutorial.spec.ts` menguji dialog pertama kali, navigasi tahap, simpan selesai/lewati, dan buka lagi lewat Panduan.
- [ ] Implementasi: satu modal tutorial dengan salinan singkat dari alur yang ada. Pakai penyimpanan browser berversi dan fallback sesi halaman; jangan tampilkan otomatis saat pengguna langsung memulai impor. Test login lama menonaktifkan tutorial secara eksplisit agar kontrak masing-masing tetap fokus.
- [ ] GREEN: Playwright tutorial dan regresi Ruang Kerja.

## Verifikasi akhir

- [x] `npm test` 40/40, `npm run typecheck`, `git diff --check`, dan `npm run build` lulus. Playwright terkait 10/10 pada hasil build produksi dengan penyimpanan JSON terisolasi. Tidak ada migrasi, commit, atau push.
- Ruling: Playwright mutasi memakai salinan lokal tanpa `.env` dan data proyek. Ini menguji API serta UI nyata tanpa menyentuh DB terkonfigurasi; transaksi PostGIS belum diuji runtime.
- Ruling: PATCH toleransi berbagi urutan kunci sesi lalu hasil dengan impor dan konfirmasi. Batch memakai toleransi hasil baca setelah penguncian, bukan nilai yang mungkin sudah usang.
- Ruling: batas ekspor mengikuti batas sesi, yaitu 100.000 baris B ditambah maksimum 25.000 baris Audit 2-Arah, agar baris audit tidak terpotong sebelum filter.
- Review akhir: pemeriksaan diff lokal; review independen tidak berjalan karena agen gagal membuka checkout.
