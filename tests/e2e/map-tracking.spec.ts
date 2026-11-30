import {
  test,
  expect,
  type Page,
  type APIRequestContext,
} from "@playwright/test";
import { randomUUID } from "node:crypto";
import { masuk } from "./masuk";

async function bukaSesiTracking(
  page: Page,
  request: APIRequestContext,
) {
  await masuk(request);
  await masuk(page);
  const master = await (
    await request.post("/api/master", {
      data: {
        batchId: randomUUID(),
        nama: `Tracking Master ${Date.now()}`,
        kategori: "TRAFO",
        file: "tracking.csv",
        titik: [
          { deskripsi: "M-1", x: 107.6, y: -6.91 },
          { deskripsi: "M-2", x: 107.61, y: -6.91 },
          { deskripsi: "M-3", x: 107.62, y: -6.91 },
        ],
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
        titik: [
          // Jarak ~16m dari M-1 → PERLU_KOREKSI_JARAK
          { deskripsi: "M-1", x: 107.60014, y: -6.91 },
          // Kode sama, lokasi berbeda pulau → PERLU_KOREKSI_JARAK
          { deskripsi: "M-2", x: 115.21, y: -8.65 },
          // Kode berbeda, jarak ~33m dari M-3 → KANDIDAT_LOKASI_TERDEKAT
          { deskripsi: "S-3", x: 107.6203, y: -6.91 },
          { deskripsi: "S-4", x: 110.37, y: -7.8 },
        ],
      },
    })
  ).json();
  await page.goto(`/ruang-kerja?sesi=${sesi.id}`);
  await expect(page.getByRole("grid")).toHaveAttribute("aria-rowcount", "5");
  return page.locator(".map-location .mono");
}

test("setiap baris perlu koreksi memicu auto-track peta meski jarak bervariasi", async ({
  page,
  request,
}) => {
  const hud = await bukaSesiTracking(page, request);

  await page.getByRole("button", { name: /Perlu koreksi/ }).click();
  const rows = page.locator(".data-row");
  await expect(rows).toHaveCount(2);

  for (const row of await rows.all()) {
    const coordinate = await row.getByRole("gridcell").nth(7).innerText();
    const [x, y] = coordinate.split(", ").map(Number);
    await row.click();
    await page.waitForTimeout(1600);
    await expect(hud).toContainText(`${y.toFixed(4)}° /${x.toFixed(4)}°`);
  }
});

test("kartu inspeksi memindahkan fokus antara titik A dan B lintas pulau", async ({
  page,
  request,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const hud = await bukaSesiTracking(page, request);
  const card = page.getByRole("complementary", { name: "Inspeksi titik" });
  const pilih = (kode: string) =>
    page.locator(".data-row").filter({ has: page.getByText(kode, { exact: true }) }).click();
  const lihatA = card.getByRole("button", { name: /Lihat titik A/ });
  const kembaliB = card.getByRole("button", { name: /Kembali ke titik B/ });

  await pilih("M-2");
  await expect(hud).toHaveText("-8.6500° /115.2100°");
  await lihatA.click();
  await expect(hud).toHaveText("-6.9100° /107.6100°");
  await expect(card.getByRole("heading", { name: "M-2" })).toBeVisible();
  await kembaliB.click();
  await expect(hud).toHaveText("-8.6500° /115.2100°");

  await lihatA.click();
  await pilih("M-1");
  await expect(hud).toHaveText("-6.9100° /107.6001°");
  await expect(lihatA).toBeVisible();

  await pilih("S-4");
  await expect(hud).toHaveText("-7.8000° /110.3700°");
  await expect(lihatA).toHaveCount(0);
  await expect(kembaliB).toHaveCount(0);
});

test("setiap baris kandidat terdekat memicu auto-track peta", async ({
  page,
  request,
}) => {
  const hud = await bukaSesiTracking(page, request);

  await page.getByRole("button", { name: /Kandidat terdekat/ }).click();
  const rows = page.locator(".data-row");
  await expect(rows).toHaveCount(1);

  const coordinate = await rows.first().getByRole("gridcell").nth(7).innerText();
  const [x, y] = coordinate.split(", ").map(Number);
  await rows.first().click();
  await page.waitForTimeout(1600);
  await expect(hud).toContainText(`${y.toFixed(4)}° /${x.toFixed(4)}°`);
});
