# Mode Peta Bersih Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline) to implement this plan task-by-task.

**Goal:** Beri satu mode tampilan peta tanpa chrome ruang kerja agar pengguna dapat memeriksa konteks jalan/rumah di sekitar titik A dan B.

**Architecture:** Satu state `clean` di halaman ruang kerja. Saat aktif, header, toolbar sesi, dan tabel disembunyikan lewat kelas `.workspace-clean`, kartu inspeksi tidak dirender, dan bilah kontrol ringkas (A/B + keluar) tampil di atas peta. Peta tetap interaktif (drag, zoom, klik titik tinjauan).

**Tech Stack:** Next.js App Router client component, React state, MapLibre `flyTo`, Playwright E2E.

**Spec:** Desain disetujui pengguna di percakapan (Mode Peta Bersih, pendekatan 1).

## Global Constraints

- Jangan ubah API, database, `.env`, atau data sesi.
- Tanpa Browser Fullscreen API.
- Mode hanya keluar lewat tombol "Keluar mode peta".
- Reduced motion tetap dihormati.
- Tidak menambah tombol per baris tabel.

## Review Focus

- Titik tanpa master A: hanya tombol B, mode tetap bisa masuk.
- Klik titik tinjauan lain saat mode aktif: tetap di mode, kartu tidak muncul.
- Ganti sesi saat mode aktif: mode ikut berhenti.
- Peta harus tetap bisa digeser/zoom; overlay tidak menangkap pointer di area peta.
- Mobile: bilah kontrol tidak menutupi seluruh peta.

---

### Task 1: Mode peta bersih end-to-end

**Files:**
- Modify: `src/app/(kerja)/ruang-kerja/page.tsx`
- Modify: `src/components/peta/kartu-inspeksi.tsx`
- Modify: `src/components/peta/kanvas-peta.tsx`
- Modify: `src/app/globals.css`
- Test: `tests/e2e/map-tracking.spec.ts`

**Interfaces:**
- Produces: `KartuInspeksi` prop `onBersih: () => void`; `KanvasPeta` prop `clean?: boolean`.

- [x] **Step 1: Failing test** — pilih baris, klik "Peta bersih", kartu & tabel hilang, bilah mode tampil, tombol A/B memindahkan kamera, keluar mengembalikan workspace.
- [x] **Step 2: Run, verify fails** — tombol "Peta bersih" tidak ada.
- [x] **Step 3: Implement** — state `clean`, kelas `.workspace-clean`, bilah kontrol, padding kamera mode bersih, tombol masuk di kartu.
- [x] **Step 4: Run, verify passes** — focused E2E hijau.
- [x] **Step 5: Commit** — menunggu izin pengguna.
