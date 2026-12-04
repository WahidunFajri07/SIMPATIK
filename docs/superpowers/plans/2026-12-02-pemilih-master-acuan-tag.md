# Pemilih Master Acuan Seperti Tag Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ganti daftar centang master di form pencocokan dengan pemilih tag: master terpilih tampil sebagai chip yang bisa dilepas, dan tombol Tambahkan Master Acuan membuka daftar yang bisa dicari serta tetap terbuka saat memilih beberapa master.

**Architecture:** Hanya UI. State `masterIds` tetap sumber kebenaran dan tetap dikirim sebagai `masterIds` ke `/api/cocokkan`. Sesi baru dari Ruang Kerja mulai dengan pilihan kosong; pemanggil dari Gudang Master tetap mengirim master yang sudah dicentang. Tidak ada perubahan API, Prisma, atau data.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, lucide-react, CSS di `src/app/globals.css`.

**Spec:** Ringkasan desain yang disetujui di percakapan (2026-12-02): tag/chip, tambah dengan pencarian, tanpa duplikat, total dan audit ikut menyesuaikan.

## Global Constraints

- Jangan ubah `src/app/api/cocokkan/route.ts`, Prisma schema, atau migrasi.
- `masterIds` tetap `string[]`; batas maksimum 50 master (batas API) ditegakkan di UI.
- Pilihan tidak boleh berubah setelah `lanjut.current` terisi (impor sedang berjalan).
- Gudang Master tetap memulai form dengan master yang sudah dicentang.
- Ruang Kerja tetap memulai form dengan `masters` lengkap tetapi pilihan kosong.
- Teks UI berbahasa Indonesia, tanpa emoji.
- Mode sesi baru: jika belum ada master dipilih, tombol proses tetap memunculkan pesan error yang ada.
- Verifikasi: `npx tsc --noEmit`, `npm test`, dan Playwright fokus pada pemilih master.

---

### Task 1: Empty-start dan prapilih eksplisit

Ruling: ruang kerja session form now uses `masters` complete with `masterTerpilih=[]`; tests stub master/session APIs and upload a tiny local CSV so picker state is isolated from existing database sessions.

**Files:**
- Modify: `src/components/modal/petakan-kolom.tsx:23-35`, `:91`
- Modify: `src/app/(kerja)/ruang-kerja/page.tsx:343-345`
- Test: `tests/e2e/pemilih-master.spec.ts` (baru)

**Interfaces:**
- Consumes: prop `masters?: Master[]` yang sudah ada.
- Produces: prop opsional `masterTerpilih?: string[]`, default `[]`; `PetakanKolom` memakai `masterTerpilih` sebagai nilai awal. Ruang Kerja tidak mengirim prop ini; Gudang Master mengirim `selected`.

- [ ] **Step 1: Write a failing test**

```ts
// tests/e2e/pemilih-master.spec.ts
import { test, expect } from "@playwright/test";
import { masuk } from "./masuk";

test("sesi baru mulai tanpa master acuan terpilih", async ({ page }) => {
  await masuk(page);
  await page.goto("/ruang-kerja?baru=1");
  await expect(page.locator(".intro")).toHaveCount(0);
  const pilih = page.getByRole("button", { name: "Tambahkan Master Acuan" });
  await expect(pilih).toBeVisible();
  await expect(page.locator(".master-chip")).toHaveCount(0);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx playwright test tests/e2e/pemilih-master.spec.ts`
Expected: FAIL karena tombol `Tambahkan Master Acuan` belum ada.

- [ ] **Step 3: Implement prop**

Di `PetakanKolom`, tambah `masterTerpilih = []` ke props dan ganti `setMasterIds(masters.map((m) => m.id))` dengan `setMasterIds(masterTerpilih)`. Di Gudang Master kirim `masterTerpilih={selected}`. Ruang Kerja tidak mengirim sehingga kosong.

- [ ] **Step 4: Run test to verify it still fails on the button**

Run: `npx playwright test tests/e2e/pemilih-master.spec.ts`
Expected: FAIL pada tombol; empty-start sudah benar.

---

### Task 2: Tag terpilih dan tombol Tambah

**Files:**
- Modify: `src/components/modal/petakan-kolom.tsx:467-495`
- Modify: `src/app/globals.css:1646-1671`

**Interfaces:**
- Consumes: `masterIds`, `setMasterIds`, `masters`, `jumlah`.
- Produces: `.master-picker`, `.master-chip`, `.master-chip-remove`, `.master-add`, `.master-total` untuk test dan gaya.

- [ ] **Step 1: Write a failing test**

```ts
test("master terpilih tampil sebagai tag dan bisa dilepas", async ({ page }) => {
  await masuk(page);
  await page.goto("/ruang-kerja?baru=1");
  await page.getByRole("button", { name: "Tambahkan Master Acuan" }).click();
  await page.getByRole("button", { name: /Master Trafo Jawa Barat/ }).click();
  await expect(page.locator(".master-chip")).toHaveCount(1);
  await page.locator(".master-chip").first().getByRole("button", { name: /Lepas/ }).click();
  await expect(page.locator(".master-chip")).toHaveCount(0);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx playwright test tests/e2e/pemilih-master.spec.ts --grep "tampil sebagai tag"`
Expected: FAIL pada tombol `Tambahkan Master Acuan`.

- [ ] **Step 3: Implement markup**

Ganti blok `.master-checkboxes` (pemilihan master) dengan:

```tsx
<div className="master-picker">
  <span className="field-label">Sumber master acuan</span>
  <div className="master-tags" role="list" aria-label="Master acuan terpilih">
    {masterIds.map((id) => {
      const m = masters.find((x) => x.id === id);
      return m ? (
        <span className="master-chip" role="listitem" key={id}>
          {m.nama}
          <small>{jumlah(m.total)}</small>
          <button type="button" className="master-chip-remove"
            aria-label={`Lepas ${m.nama}`}
            disabled={busy || !!lanjut.current}
            onClick={() => setMasterIds((ids) => ids.filter((x) => x !== id))}>×</button>
        </span>
      ) : null;
    })}
    <button type="button" className="master-add"
      disabled={busy || !!lanjut.current || masters.length === 0}
      aria-expanded={pickerOpen}
      onClick={() => setPickerOpen((v) => !v)}>
      <Plus size={14} /> Tambahkan Master Acuan
    </button>
  </div>
  <p className="master-total">
    {masterIds.length} master dipilih · {jumlah(totalMasterAcuan)} titik acuan
  </p>
</div>
```

Tambahkan state `pickerOpen`. Import `Plus` dari `lucide-react`. Kosongkan `pickerOpen` setiap dialog dibuka. Jika `masters.length === 0`, tampilkan teks error yang sudah ada, bukan tombol.

- [ ] **Step 4: Add CSS**

```css
.master-tags { display: flex; flex-wrap: wrap; gap: 8px; }
.master-chip { display: inline-flex; align-items: center; gap: 6px; padding: 7px 10px;
  border: 1px solid #cfe2d5; border-radius: 999px; background: #f3f9f4; color: #345f44; font-size: 11px; }
.master-chip small { color: #718a7b; font-size: 9px; }
.master-chip-remove { border: 0; background: transparent; color: #718a7b; font-size: 14px; line-height: 1; padding: 0 2px; }
.master-add { display: inline-flex; align-items: center; gap: 5px; padding: 7px 11px;
  border: 1px dashed #a8c2af; border-radius: 999px; background: #fff; color: #345f44; font-size: 11px; }
.master-total { margin: 6px 0 0; color: #8a9e91; font-size: 10px; }
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx playwright test tests/e2e/pemilih-master.spec.ts --grep "tampil sebagai tag"`
Expected: PASS.

---

### Task 3: Daftar tambah dengan pencarian dan multi-pilih

**Files:**
- Modify: `src/components/modal/petakan-kolom.tsx` (di bawah blok tag)
- Modify: `src/app/globals.css` (gaya `.master-options` dan item)
- Test: `tests/e2e/pemilih-master.spec.ts`

**Interfaces:**
- Consumes: `pickerOpen`, `masterIds`, `setMasterIds`, `masters`.
- Produces: `.master-options`, `.master-option` (dengan `aria-selected`), `.master-search`.

- [ ] **Step 1: Write a failing test**

```ts
test("daftar tetap terbuka dan menolak master yang sudah dipilih", async ({ page }) => {
  await masuk(page);
  await page.goto("/ruang-kerja?baru=1");
  await page.getByRole("button", { name: "Tambahkan Master Acuan" }).click();
  const opsi = page.locator(".master-option");
  await expect(opsi).toHaveCount(3);
  await opsi.first().click();
  await expect(opsi.first()).toHaveAttribute("aria-selected", "true");
  await expect(opsi).toHaveCount(3);
  await opsi.nth(1).click();
  await expect(page.locator(".master-chip")).toHaveCount(2);
  await page.getByRole("searchbox", { name: "Cari master acuan" }).fill("DIL");
  await expect(page.locator(".master-option")).toHaveCount(1);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx playwright test tests/e2e/pemilih-master.spec.ts --grep "tetap terbuka"`
Expected: FAIL karena daftar belum ada.

- [ ] **Step 3: Implement daftar**

Tambah state `cariMaster`. Saat `pickerOpen`, render:

```tsx
<div className="master-options" role="listbox" aria-label="Pilih master acuan">
  <label className="master-search">
    <Search size={14} />
    <input type="search" aria-label="Cari master acuan" value={cariMaster}
      onChange={(e) => setCariMaster(e.target.value)} placeholder="Cari nama atau kategori…" />
  </label>
  {masters
    .filter((m) => `${m.nama} ${m.kategori}`.toLowerCase().includes(cariMaster.toLowerCase()))
    .map((m) => {
      const dipilih = masterIds.includes(m.id);
      return (
        <button type="button" className="master-option" role="option"
          key={m.id} aria-selected={dipilih}
          disabled={busy || !!lanjut.current || (dipilih ? false : masterIds.length >= 50)}
          onClick={() => setMasterIds((ids) => ids.includes(m.id) ? ids : [...ids, m.id])}>
          <span>{m.nama}<small>{m.kategori} · {jumlah(m.total)} titik</small></span>
          {dipilih && <Check size={14} />}
        </button>
      );
    })}
</div>
```

Daftar tidak ditutup saat memilih. Jika `masterIds.length === 50`, opsi yang belum dipilih disabled dan tampilkan hint batas 50. Import `Search`. `role="option"` untuk tombol butuh parent `role="listbox"` (sudah). Jangan pakai `<label>` di dalam listbox; ganti `.master-search` menjadi `<div>`.

- [ ] **Step 4: Add CSS**

```css
.master-options { display: flex; flex-direction: column; gap: 4px; margin-top: 8px; max-height: 240px;
  overflow-y: auto; padding: 6px; border: 1px solid #e0e9e1; border-radius: 8px; background: #fbfdfb; }
.master-search { display: flex; align-items: center; gap: 6px; padding: 6px 8px;
  border: 1px solid #e0e9e1; border-radius: 6px; background: #fff; }
.master-search input { border: 0; outline: 0; width: 100%; font-size: 11px; }
.master-option { display: flex; justify-content: space-between; align-items: center; gap: 10px;
  padding: 8px 10px; border: 0; border-radius: 6px; background: transparent; text-align: left; font-size: 11px; }
.master-option:hover:not(:disabled) { background: #eef6ef; }
.master-option[aria-selected="true"] { background: #e4f2e7; color: #345f44; }
.master-option small { display: block; color: #8a9e91; font-size: 9px; }
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx playwright test tests/e2e/pemilih-master.spec.ts --grep "tetap terbuka"`
Expected: PASS.

---

### Task 4: Regresi pemanggil dan verifikasi penuh

**Files:**
- Modify: `src/app/(kerja)/gudang-master/page.tsx:353-358`
- Test: `tests/e2e/pemilih-master.spec.ts`

**Interfaces:**
- Consumes: semua task sebelumnya.
- Produces: tidak ada API baru.

- [ ] **Step 1: Write a failing test for Gudang Master preselection**

```ts
test("Gudang Master membawa master tercentang sebagai tag", async ({ page }) => {
  await masuk(page);
  await page.goto("/gudang-master");
  await page.getByRole("checkbox", { name: /Pilih Master Trafo Jawa Barat/ }).check();
  await page.getByRole("button", { name: "Cocokkan data" }).click();
  await expect(page.locator(".master-chip")).toHaveCount(1);
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx playwright test tests/e2e/pemilih-master.spec.ts --grep "Gudang Master"`
Expected: FAIL karena prop belum dikirim.

- [ ] **Step 3: Kirim `masterTerpilih`**

```tsx
<PetakanKolom
  open={match}
  onClose={() => setMatch(false)}
  mode="tinjauan"
  masters={masters.filter((m) => selected.includes(m.id))}
  masterTerpilih={selected}
  onDone={(s) => window.location.assign(`/ruang-kerja?sesi=${s.id}`)}
/>
```

- [ ] **Step 4: Run focused + full verification**

Run: `npx playwright test tests/e2e/pemilih-master.spec.ts`
Expected: PASS semua.

Run: `npx tsc --noEmit`
Expected: exit 0.

Run: `npm test`
Expected: semua unit lulus.

- [ ] **Step 5: Commit**

```bash
git add src/components/modal/petakan-kolom.tsx src/app/(kerja)/gudang-master/page.tsx src/app/globals.css tests/e2e/pemilih-master.spec.ts docs/superpowers/plans/2026-12-02-pemilih-master-acuan-tag.md
git commit -m "feat: add tag-style master reference picker"
```

---

## Review Focus

- **Daftar kosong:** belum ada master di Gudang Master → tampilkan error lama, bukan tombol tambah yang tidak berguna. Test: Task 2 Step 3 memakai kondisi `masters.length === 0`.
- **Semua master terpilih:** chip penuh, daftar opsi tetap bisa dibuka, opsi terpilih tidak duplikat. Test: Task 3.
- **Pencarian tanpa hasil:** daftar kosong tetapi tidak menutup popover; pengguna bisa menghapus kata kunci. Test: tambahkan assertion `toHaveCount(0)` setelah isi "tidak-ada" di Task 3.
- **Pilihan berubah saat impor berjalan:** chip dibuang dan opsi disabled. Manual check karena butuh state impor.
- **Nama master sangat panjang:** chip membungkus, tidak mendorong tombol keluar form. Manual check.