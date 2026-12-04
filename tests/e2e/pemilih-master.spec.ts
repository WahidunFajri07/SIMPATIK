import { test, expect, type Page } from "@playwright/test";
import { masuk } from "./masuk";

const masters = [
  { id: "00000000-0000-4000-8000-000000000001", nama: "Trafo Utama", kategori: "TRAFO", total: 120 },
  { id: "00000000-0000-4000-8000-000000000002", nama: "Data Pelanggan", kategori: "DIL", total: 3000 },
].map((m) => ({ ...m, file: "uji.csv", dibuat: "2026-01-01T00:00:00Z" }));

async function buka(page: Page, dariGudang = false) {
  await masuk(page);
  await page.route("**/api/master", (r) => r.fulfill({ json: { masters, mode: "postgis" } }));
  await page.route("**/api/sesi*", (r) => r.fulfill({ json: { sesi: [] } }));
  await page.route("**/api/titik-peta*", (r) => r.fulfill({ json: { points: [], terbatas: false } }));
  await page.goto(dariGudang ? "/gudang-master" : "/ruang-kerja?baru=1");
  await expect(page.locator(".intro")).toHaveCount(0);
  if (dariGudang) {
    await page.getByRole("checkbox", { name: "Pilih Trafo Utama", exact: true }).check();
    await page.getByRole("button", { name: "Cocokkan data" }).click();
  }
  const dialog = page.getByRole("dialog", { name: "Mulai pencocokan baru" });
  await dialog.getByLabel("Pilih file data").setInputFiles({
    name: "uji.csv", mimeType: "text/csv", buffer: Buffer.from("Deskripsi,Longitude,Latitude\nA,107.605,-6.91\n"),
  });
  return dialog;
}

test("sesi baru mulai kosong dan meminta master sebelum mengirim impor", async ({ page }) => {
  const dialog = await buka(page);
  await expect(dialog.getByRole("button", { name: "Tambahkan Master Acuan" })).toBeVisible();
  await expect(dialog.locator(".master-chip")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Mulai pencocokan", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("Pilih minimal satu master acuan");
});

test("daftar tetap terbuka saat menambah tag dan saran audit mengikuti total pilihan", async ({ page }) => {
  const dialog = await buka(page);
  await dialog.getByRole("button", { name: "Tambahkan Master Acuan" }).click();
  const opsi = dialog.getByRole("group", { name: "Pilih master acuan" });
  const audit = dialog.getByRole("checkbox", { name: /Audit 2-Arah/ });
  const trafo = opsi.getByRole("button", { name: /Trafo Utama/ });
  await trafo.click();
  await expect(trafo).toHaveAttribute("aria-pressed", "true");
  await expect(audit).toBeChecked();
  const cari = dialog.getByRole("searchbox", { name: "Cari master acuan" });
  await cari.fill("tidak ada");
  await expect(opsi).toContainText("Tidak ada master yang cocok");
  await cari.fill("dil");
  await expect(trafo).toHaveCount(0);
  await opsi.getByRole("button", { name: /Data Pelanggan/ }).click();
  await expect(dialog.locator(".master-chip")).toHaveCount(2);
  await expect(dialog.locator(".master-total")).toContainText("3.120 titik acuan");
  await expect(audit).not.toBeChecked();
  await dialog.getByRole("button", { name: "Lepas Data Pelanggan" }).click();
  await expect(dialog.locator(".master-chip")).toHaveCount(1);
  await expect(audit).toBeChecked();
  const request = page.waitForRequest((r) => r.method() === "POST" && new URL(r.url()).pathname === "/api/cocokkan");
  await page.route("**/api/cocokkan", (r) => r.fulfill({ status: 400, json: { error: "Berhenti setelah memeriksa data uji." } }));
  await dialog.getByRole("button", { name: "Mulai pencocokan", exact: true }).click();
  expect((await request).postDataJSON()).toMatchObject({ masterIds: [masters[0].id], sertakanSisaMaster: true });
  await expect(dialog.getByRole("alert")).toContainText("Berhenti setelah memeriksa data uji.");
  await expect(dialog.getByRole("button", { name: "Lepas Trafo Utama" })).toBeDisabled();
});

test("Gudang Master membawa tag awal dan bisa menambah master lain", async ({ page }) => {
  const dialog = await buka(page, true);
  await expect(dialog.locator(".master-chip")).toHaveText(/Trafo Utama/);
  await dialog.getByRole("button", { name: "Tambahkan Master Acuan" }).click();
  await dialog.getByRole("button", { name: /Data Pelanggan/ }).click();
  await expect(dialog.locator(".master-chip")).toHaveCount(2);
});
