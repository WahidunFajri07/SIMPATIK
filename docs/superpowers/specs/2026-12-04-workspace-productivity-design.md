# Workspace Productivity Design

**Tanggal:** 2026-12-04

## Intent

Buat sesi lama lebih mudah dikelola, hasil Excel mudah dibaca, dan pengguna baru memahami alur kerja tanpa mengubah data lama secara diam-diam.

## Goals

- Riwayat menyediakan edit penuh sumber B, Master Acuan, nama, toleransi, dan Audit 2-Arah.
- Edit penuh menghasilkan sesi baru sebagai versi baru; sesi lama tidak berubah.
- Ruang Kerja menyediakan edit toleransi langsung untuk sesi aktif dan menghitung ulang status jarak.
- Excel 3-sheet tetap kompatibel, tetapi memiliki header berwarna, filter, freeze pane, lebar kolom, format angka, dan penanda status.
- Pengguna pertama kali melihat tutorial singkat dengan `Lewati` dan `Lanjut`.

## Non-goals

- Tidak menghapus atau menimpa hasil, keputusan, catatan, atau sesi lama saat edit penuh.
- Tidak menyimpan file sumber asli di database.
- Tidak mengubah format CSV, KML, atau GeoJSON menjadi workbook.
- Tidak menambah akun, analitik penggunaan, atau editor tutorial.

## Decisions

- Edit penuh di Riwayat membuka kembali alur upload dan membuat sesi baru. Sesi baru membawa konfigurasi awal dari sesi lama, tetapi pengguna boleh mengganti file, Master Acuan, toleransi, dan Audit 2-Arah.
- Shortcut toleransi memakai `PATCH /api/sesi` dan menghitung ulang status berbasis jarak pasangan yang sudah tersimpan. Keputusan manual dan catatan tetap dipertahankan; endpoint menolak sesi yang Audit 2-Arah sudah selesai bila perubahan dapat mengubah hasil audit.
- Excel dibuat dengan `exceljs` di server agar style dan freeze pane benar-benar tersimpan. Nilai tetap data biasa, tanpa formula.
- Tutorial hanya memakai `localStorage` per browser, dengan fallback aman jika storage diblokir. Key versi memungkinkan tutorial diperbarui kemudian.

## User flow

### Edit penuh dari Riwayat

`Riwayat → Edit & proses ulang → file + pemetaan + konfigurasi lama → Mulai pencocokan → Ruang Kerja sesi baru`

Label hasil menjelaskan bahwa sesi lama tetap tersedia.

### Toleransi cepat

`Ruang Kerja → chip Toleransi → ubah angka → Terapkan → status tabel, ringkasan, dan peta diperbarui`

Dialog menampilkan peringatan bahwa status dapat berubah, tetapi keputusan manual tidak dihapus.

### Tutorial

`Masuk Ruang Kerja pertama kali → overlay langkah → Lewati atau Lanjut → Selesai`

Tutorial tidak menghalangi pengguna yang memilih `Lewati` dan tidak muncul lagi pada browser tersebut.

## Constraints

- Pertahankan API lama dan tiga sheet ekspor.
- Semua input divalidasi dengan Zod dan batas toleransi tetap 0–10.000 meter.
- Tidak menyentuh `.env`, workbook sumber, atau operasi destruktif.
- Tambahkan test unit/API/E2E untuk setiap behavior baru.
