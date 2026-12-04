import { test, expect } from "@playwright/test";
import { masuk } from "./masuk";

test("hapus master menahan kartu sampai server selesai lalu menghapusnya", async ({ page }) => {
  await masuk(page);
  const master = { id: "master-delete", nama: "Master Hapus Uji", kategori: "TRAFO", total: 8, file: "uji.csv", dibuat: "2026-01-01T00:00:00Z" };
  await page.route("**/api/master", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { masters: [master], mode: "postgis" } });
    if (route.request().method() === "DELETE") {
      await new Promise((resolve) => setTimeout(resolve, 700));
      return route.fulfill({ json: { ok: true } });
    }
    return route.continue();
  });
  await page.goto("/gudang-master");
  await expect(page.getByRole("article")).toContainText(master.nama);
  await page.getByRole("button", { name: `Hapus ${master.nama}` }).click();
  const dialog = page.getByRole("dialog", { name: "Hapus sumber master" });
  const hapus = dialog.getByRole("button", { name: "Hapus permanen" });
  await hapus.click();
  await expect(hapus).toContainText("Menghapus");
  await expect(page.getByRole("article")).toContainText(master.nama);
  await expect(dialog).not.toBeVisible({ timeout: 3000 });
  await expect(page.getByRole("article")).toHaveCount(0);
});
