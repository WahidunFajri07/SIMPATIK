import { test, expect } from "@playwright/test";
import { masuk } from "./masuk";

test("hapus massal meminta pilihan diperkecil jika melebihi 100 master", async ({ page }) => {
  await masuk(page);
  await page.route("**/api/master", (route) => route.fulfill({
    json: {
      mode: "postgis",
      masters: Array.from({ length: 101 }, (_, i) => ({
        id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
        nama: `Master uji ${i + 1}`,
        kategori: "TRAFO",
        file: "uji.csv",
        total: 1,
        dibuat: "2026-01-01T00:00:00Z",
      })),
    },
  }));
  await page.goto("/gudang-master");
  await expect(page.locator(".intro")).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: "Pilih Master uji 101", exact: true })).toBeVisible();
  await page.getByRole("checkbox", { name: "Pilih semua master yang terlihat" }).click();
  const hapus = page.getByRole("button", { name: "Hapus terpilih" });
  await expect(page.getByText("100 master dipilih", { exact: true })).toBeVisible();
  await expect(hapus).toBeEnabled();
  await expect(page.getByRole("checkbox", { name: "Pilih Master uji 101", exact: true })).not.toBeChecked();
  await hapus.click();
  await expect(page.getByRole("dialog")).toContainText("100 item dipilih");
});
for (const bulk of [false, true]) {
  test(`kegagalan hapus ${bulk ? "massal" : "tunggal"} tampil di dialog tanpa unhandled rejection`, async ({ page }) => {
    await masuk(page);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const master = {
      id: "00000000-0000-4000-8000-000000000001",
      nama: "Master uji kegagalan", kategori: "TRAFO", file: "uji.csv",
      total: 1, dibuat: "2026-01-01T00:00:00Z",
    };
    await page.route("**/api/master**", (route) => route.fulfill(
      route.request().method() === "DELETE"
        ? { status: 400, json: { error: "Penghapusan ditolak untuk pengujian." } }
        : { json: { mode: "postgis", masters: [master] } },
    ));
    await page.goto("/gudang-master");
    await expect(page.locator(".intro")).toHaveCount(0);
    if (bulk) {
      await page.getByRole("checkbox", { name: `Pilih ${master.nama}`, exact: true }).check();
      await page.getByRole("button", { name: "Hapus terpilih" }).click();
    } else {
      await page.getByRole("button", { name: `Hapus ${master.nama}`, exact: true }).click();
    }
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Hapus permanen" }).click();
    await expect(dialog.getByRole("alert")).toHaveText("Penghapusan ditolak untuk pengujian.");
    await expect(dialog.getByRole("button", { name: "Hapus permanen" })).toBeEnabled();
    expect(errors).toEqual([]);
    await dialog.getByRole("button", { name: "Batal" }).click();
    await expect(page.getByRole("heading", { name: master.nama, exact: true })).toBeVisible();
  });
}

test("kartu master miring konsisten dan tidak berlebihan saat kursor bergerak", async ({ page }) => {
  await masuk(page);
  await page.goto("/gudang-master");
  await expect(page.locator(".intro")).toHaveCount(0);
  const cards = page.locator(".master-card");
  await expect(cards.first()).toBeVisible();
  const count = await cards.count();
  for (const card of count > 1 ? [cards.first(), cards.last()] : [cards.first()]) {
    const box = await card.boundingBox();
    for (let i = 1; i <= 8; i++)
      await page.mouse.move(box!.x + (box!.width * i) / 9, box!.y + (box!.height * i) / 9);
    const maxTilt = await card.evaluate((element) => {
      const transform = getComputedStyle(element).transform;
      if (transform === "none") return 0;
      const matrix = new DOMMatrixReadOnly(transform);
      return Math.max(
        Math.abs(Math.atan2(matrix.m23, matrix.m22)),
        Math.abs(Math.atan2(matrix.m13, matrix.m33)),
      ) * (180 / Math.PI);
    });
    expect(maxTilt).toBeGreaterThan(0.2);
    expect(maxTilt).toBeLessThanOrEqual(1.2);
  }
});

test("fase 3: impor multi-sheet dan pilih sumber", async ({ page }) => {
  await masuk(page);
  // Nama unik: database menyimpan data antar run, nama tetap akan menumpuk.
  const nama = `Master uji ${Date.now()}`;
  await page.goto("/gudang-master");
  await expect(page.locator(".intro")).toHaveCount(0);
  await expect(page.locator(".master-card").first()).toBeVisible();
  await page
    .getByRole("button", { name: "Tambah master", exact: true })
    .click();
  await page
    .getByLabel("Pilih file data")
    .setInputFiles("public/contoh/Simulasi_Multi_Sheet.xlsx");
  await expect(
    page.getByRole("combobox", { name: "Sheet", exact: true }),
  ).toHaveValue("TRAFO");
  await page
    .getByRole("combobox", { name: "Sheet", exact: true })
    .selectOption("DIL");
  await expect(
    page.getByText("120 baris · 4 kolom", { exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Nama master", { exact: true })
    .fill(nama);
  await page
    .getByRole("combobox", { name: "Kategori", exact: true })
    .selectOption("DIL");
  await page.getByRole("button", { name: "Simpan master" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: nama, exact: true }),
  ).toBeVisible();
  await page
    .getByRole("checkbox", {
      name: `Pilih ${nama}`,
      exact: true,
    })
    .check();
  await expect(
    page.getByRole("button", { name: "Cocokkan data" }),
  ).toBeVisible();
  // CRUD kartu: ubah nama, lalu hapus.
  await page.getByRole("button", { name: `Ubah ${nama}` }).click();
  const ubah = page.getByRole("dialog");
  await expect(ubah).toBeVisible();
  await ubah.getByLabel("Nama master").fill(`${nama} revisi`);
  await ubah.getByRole("button", { name: "Simpan perubahan" }).click();
  await expect(ubah).toHaveCount(0);
  const namaBaru = `${nama} revisi`;
  await expect(
    page.getByRole("heading", { name: namaBaru, exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: `Hapus ${namaBaru}` }).click();
  const konfirmasi = page.getByRole("dialog");
  await expect(konfirmasi.getByText(/titik koordinat ikut terhapus/)).toBeVisible();
  await konfirmasi.getByRole("button", { name: /Hapus permanen/ }).click();
  await expect(konfirmasi).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: namaBaru, exact: true }),
  ).toHaveCount(0);
  await page.screenshot({ path: "test-results/gudang.png", fullPage: true });
});
