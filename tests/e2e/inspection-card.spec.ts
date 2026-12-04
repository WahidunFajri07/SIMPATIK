import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { masuk } from "./masuk";
import { pilihMasterAcuan } from "./master-acuan";

async function bukaPanel(page: Page) {
  const panel = page.getByRole("complementary", { name: "Inspeksi titik" });
  await expect(panel).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Berikutnya", exact: true }),
  ).toBeVisible();
  return panel;
}

test("klik hasil membuka panel inspeksi kanan dengan navigasi audit", async ({
  page,
}) => {
  await masuk(page);
  await page.goto("/ruang-kerja?baru=1");
  await page
    .getByLabel("Pilih file data")
    .setInputFiles("public/contoh/Data_Tinjauan_Campuran.csv");
  await pilihMasterAcuan(page);
  await page
    .getByRole("button", { name: "Mulai pencocokan", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("grid")).toHaveAttribute("aria-rowcount", "101");
  await page.locator(".data-row").first().click();

  const viewport = page.viewportSize()!;
  const panel = await bukaPanel(page);
  await expect(panel).toHaveCSS("transform", "none");
  const panelBox = await panel.boundingBox();
  expect(panelBox).not.toBeNull();
  expect(panelBox!.width).toBeGreaterThanOrEqual(350);
  expect(panelBox!.width).toBeLessThanOrEqual(420);
  expect(panelBox!.x + panelBox!.width).toBeLessThanOrEqual(viewport.width);
  expect(panelBox!.height).toBeGreaterThanOrEqual(viewport.height - 8);
  await expect(page.getByRole("button", { name: "Lihat detail", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /1 \/ 100/ })).toBeVisible();

  await page.getByRole("button", { name: "Berikutnya", exact: true }).click();
  await expect(page.getByRole("button", { name: /2 \/ 100/ })).toBeVisible();
  await expect(page.locator('.data-row[aria-selected="true"]')).toHaveCount(1);

  await page.keyboard.press("Alt+ArrowLeft");
  await expect(page.getByRole("button", { name: /1 \/ 100/ })).toBeVisible();
});

test("setiap titik perlu koreksi muncul di layer peta", async ({
  page,
  request,
}) => {
  await masuk(request);
  await masuk(page);
  const master = await (
    await request.post("/api/master", {
      data: {
        batchId: randomUUID(),
        nama: `Tracking Master ${Date.now()}`,
        kategori: "TRAFO",
        file: "tracking.csv",
        titik: Array.from({ length: 6 }, (_, i) => ({
          deskripsi: `TRK-${i + 1}`,
          x: 107.6 + i * 0.01,
          y: -6.91,
        })),
      },
    })
  ).json();
  const sesi = await (
    await request.post("/api/cocokkan", {
      data: {
        batchId: randomUUID(),
        nama: `Tracking Sesi ${Date.now()}`,
        masterIds: [master.id],
        toleransi: 15,
        titik: Array.from({ length: 6 }, (_, i) => ({
          deskripsi: `TRK-${i + 1}`,
          x: 107.601 + i * 0.01,
          y: -6.91,
        })),
      },
    })
  ).json();
  await page.goto(`/ruang-kerja?sesi=${sesi.id}`);
  await expect(page.getByRole("grid")).toHaveAttribute("aria-rowcount", "7");
  await page.getByRole("button", { name: /Perlu koreksi/ }).click();

  const rows = page.locator(".data-row");
  await expect(rows).toHaveCount(6);
  for (const row of await rows.all()) {
    await row.click();
    await expect(page.locator(".inspection-card")).toContainText(
      await row.getByRole("gridcell").nth(6).innerText(),
    );
  }
});

test("panel inspeksi tetap utuh di layar kecil", async ({ page }) => {
  await masuk(page);
  await page.goto("/ruang-kerja?baru=1");
  await page
    .getByLabel("Pilih file data")
    .setInputFiles("public/contoh/Data_Tinjauan_Campuran.csv");
  await pilihMasterAcuan(page);
  await page
    .getByRole("button", { name: "Mulai pencocokan", exact: true })
    .click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".data-row").first().click();
  const panel = await bukaPanel(page);
  await expect(panel).toHaveCSS("transform", "none");

  const panelBox = await panel.boundingBox();
  const viewport = page.viewportSize()!;
  expect(panelBox!.x).toBeGreaterThanOrEqual(0);
  expect(panelBox!.x + panelBox!.width).toBeLessThanOrEqual(viewport.width);
  expect(panelBox!.height).toBeLessThanOrEqual(viewport.height);
  await expect(
    page.getByRole("button", { name: "Tutup inspeksi", exact: true }),
  ).toBeVisible();
});
