import { test, expect } from "@playwright/test";
import { masuk } from "./masuk";

test("proses ulang memakai B tersimpan tanpa pemilih file", async ({ page }) => {
  await masuk(page);
  await page.route("**/api/sesi*", async (route) => {
    const url = new URL(route.request().url());
    if (!url.searchParams.has("id")) return route.fulfill({ json: { sesi: [{ id: "sesi-lama", nama: "Sesi Lama", masterIds: ["master-1"], toleransi: 15, total: 1, totalPembanding: 1, sertakanSisaMaster: false }] } });
    return route.fulfill({ json: { sesi: { id: "sesi-lama", nama: "Sesi Lama", masterIds: ["master-1"], toleransi: 15, total: 1, totalPembanding: 1, sertakanSisaMaster: false }, hasil: [{ id: "1", sesiId: "sesi-lama", status: "AKURAT", deskripsiB: "B-1", bx: 107.6, by: -6.9, ax: 107.6, ay: -6.9, masterId: "1", keputusan: "BELUM_DITINJAU", catatanManual: null }] } });
  });
  await page.route("**/api/master", (route) => route.fulfill({ json: { masters: [{ id: "master-1", nama: "Master 1", kategori: "TRAFO", total: 1 }], mode: "demo" } }));
  await page.goto("/riwayat");
  await page.getByRole("button", { name: "Edit dan proses ulang Sesi Lama" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit dan proses ulang sesi" });
  await expect(dialog.getByLabel("Pilih file data")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Proses ulang sesi" })).toBeVisible();
  await expect(dialog).toContainText("Pembanding B tersimpan");
});
