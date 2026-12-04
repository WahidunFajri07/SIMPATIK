import { test, expect } from "@playwright/test";
import { masuk } from "./masuk";
import { pilihMasterAcuan } from "./master-acuan";

test("ruang kerja menata menu ekspor dan urutan kolom", async ({ page }) => {
  await masuk(page);
  await page.goto("/ruang-kerja?baru=1");
  await expect(page.locator(".intro")).toHaveCount(0);
  await page
    .getByLabel("Pilih file data")
    .setInputFiles("public/contoh/Data_Tinjauan_Campuran.csv");
  await pilihMasterAcuan(page);
  await page
    .getByRole("button", { name: "Mulai pencocokan", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const headers = page.getByRole("columnheader");
  await expect(headers.nth(3)).toHaveText("Status");
  await expect(headers.nth(4)).toHaveText("Keterangan");
  await expect(headers.nth(5)).toHaveText("Jarak (m)");
  await expect(page.getByRole("columnheader", { name: "Keterangan status" })).toHaveCount(0);

  await page.getByRole("button", { name: /Ekspor hasil/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Format ekspor")).toBeVisible();
  await expect(dialog.getByLabel("Status ekspor")).toBeVisible();
  await expect(dialog.getByRole("link")).toHaveCount(1);
  await expect(dialog.getByLabel("Format ekspor")).toHaveValue("xlsx");
  await dialog.getByLabel("Format ekspor").click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Tutup dialog" }).click();
  await expect(dialog).toHaveCount(0);

  await page.getByRole("button", { name: "Ringkas tabel" }).click();
  await page.getByRole("button", { name: /Ekspor hasil/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Tutup dialog" }).click();
  await page.getByRole("button", { name: "Buka tabel" }).click();
  await page.getByRole("button", { name: "Perbesar tabel" }).click();
  await expect(page.getByRole("region", { name: "Hasil pencocokan" })).toHaveClass(/table-drawer-full/);
  await page.getByRole("button", { name: /Ekspor hasil/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Tutup dialog" }).click();
  await page.getByRole("button", { name: "Kembalikan ukuran tabel" }).click();

  const sessionButton = page.getByRole("button", { name: /SESI AKTIF/ });
  await sessionButton.click();
  const sessionMenu = page.locator(".session-menu");
  await expect(sessionMenu).toBeVisible();
  await expect(sessionMenu.locator(".session-list-title")).toHaveText("PILIH SESI LAIN");
  await expect(page.locator(".session-environment")).toContainText(/PostGIS aktif|Demo lokal|Menghubungkan/);
  await expect(page.locator(".topbar-actions .environment")).toHaveCount(0);
  const [triggerBox, menuBox, drawerBox, menuLayer, drawerLayer] = await Promise.all([
    sessionButton.boundingBox(),
    sessionMenu.boundingBox(),
    page.getByRole("region", { name: "Hasil pencocokan" }).boundingBox(),
    sessionMenu.evaluate((element) => Number(getComputedStyle(element).zIndex)),
    page.getByRole("region", { name: "Hasil pencocokan" }).evaluate((element) => Number(getComputedStyle(element).zIndex)),
  ]);
  expect(triggerBox).not.toBeNull();
  expect(menuBox).not.toBeNull();
  expect(drawerBox).not.toBeNull();
  expect(Math.abs(menuBox!.width - triggerBox!.width)).toBeLessThanOrEqual(1);
  expect(menuBox!.y).toBeGreaterThanOrEqual(triggerBox!.y + triggerBox!.height);
  expect(menuBox!.y + menuBox!.height).toBeLessThanOrEqual(drawerBox!.y + 1);
  expect(menuLayer).toBeGreaterThan(drawerLayer);
  await expect(sessionMenu.locator(".session-list")).toHaveCSS("overflow-y", "auto");
  await page.getByRole("region", { name: "Peta koordinat interaktif" }).click({
    position: { x: 10, y: 10 },
  });
  await expect(page.locator(".session-menu")).toHaveCount(0);
});

test("laci full berada di atas HUD dan kontrol peta", async ({ page }) => {
  await masuk(page);
  await page.goto("/ruang-kerja?baru=1");
  await expect(page.locator(".intro")).toHaveCount(0);
  await page
    .getByLabel("Pilih file data")
    .setInputFiles("public/contoh/Data_Tinjauan_Campuran.csv");
  await pilihMasterAcuan(page);
  await page
    .getByRole("button", { name: "Mulai pencocokan", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const drawer = page.getByRole("region", { name: "Hasil pencocokan" });
  await page.getByRole("button", { name: "Perbesar tabel" }).click();
  await expect(drawer).toHaveClass(/table-drawer-full/);
  await expect(page.locator(".map-readouts")).toHaveCSS("opacity", "0");
  await expect(page.locator(".map-controls")).toHaveCSS("opacity", "0");
  const [drawerLayer, controlsLayer] = await Promise.all([
    drawer.evaluate((element) => Number(getComputedStyle(element).zIndex)),
    page.locator(".map-controls").evaluate((element) => Number(getComputedStyle(element).zIndex)),
  ]);
  expect(drawerLayer).toBeGreaterThan(controlsLayer);
});

test("kontrol peta berada di bawah kartu inspeksi", async ({ page }) => {
  await masuk(page);
  await page.goto("/ruang-kerja?baru=1");
  await expect(page.locator(".intro")).toHaveCount(0);
  await page
    .getByLabel("Pilih file data")
    .setInputFiles("public/contoh/Data_Tinjauan_Campuran.csv");
  await pilihMasterAcuan(page);
  await page
    .getByRole("button", { name: "Mulai pencocokan", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.locator(".data-row").first().click();

  const card = page.getByRole("complementary", { name: "Inspeksi titik" });
  const controls = page.locator(".map-controls");
  await expect(card).toBeVisible();
  await expect(card).toHaveCSS("transform", "none");
  await expect(controls).toBeVisible();
  const [cardLayer, controlsLayer] = await Promise.all([
    card.evaluate((element) => Number(getComputedStyle(element).zIndex)),
    controls.evaluate((element) => Number(getComputedStyle(element).zIndex)),
  ]);
  expect(cardLayer).toBeGreaterThan(controlsLayer);
});
