import { test, expect } from "@playwright/test";
import { masuk } from "./masuk";

for (const overlap of [false, true]) {
  test(`klik ${overlap ? "titik A/B yang bertumpuk" : "Master A dengan B di luar layar"} membuka pasangan yang benar`, async ({ page }) => {
    await masuk(page);
    const sesiId = "00000000-0000-4000-8000-000000000010";
    const x = 107.605, y = -6.91;
    const sesi = { id: sesiId, nama: "Sesi uji peta", masterIds: [], toleransi: 15, total: 1, akurat: Number(overlap), tinjau: Number(!overlap), dikonfirmasi: 0, dibuat: "2026-01-01" };
    const hasil = { id: "17", masterId: "42", sesiId, deskripsiA: "Master uji", sumber: "Sumber uji", ax: x, ay: y, deskripsiB: "Pembanding uji", bx: overlap ? x : x + 1, by: y, status: overlap ? "AKURAT" : "PERLU_KOREKSI_JARAK", jarak: overlap ? 0 : 110000, keputusan: "BELUM_DITINJAU", hasilX: null, hasilY: null, hasilDeskripsi: null, catatanManual: null };
    await page.route("**/api/master", (r) => r.fulfill({ json: { masters: [], mode: "demo" } }));
    await page.route("**/api/sesi*", (r) => r.fulfill({ json: new URL(r.request().url()).searchParams.has("id") ? { sesi, hasil: [hasil] } : { sesi: [sesi] } }));
    await page.route(/\/\d+\/\d+\/\d+(?:\.png)?(?:\?|$)/, (r) => r.fulfill({
      contentType: "image/png",
      body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN5sAAAAASUVORK5CYII=", "base64"),
    }));
    await page.route("**/api/titik-peta*", (r) => r.fulfill({ json: {
      points: [
        { id: "42", x, y, deskripsi: hasil.deskripsiA, jenis: "master", status: "MASTER", sumber: hasil.sumber },
        ...(overlap ? [{ ...hasil, x, y, deskripsi: hasil.deskripsiB, jenis: "tinjauan" }] : []),
      ], terbatas: false,
    } }));
    await page.goto(`/ruang-kerja?sesi=${sesiId}`);
    await expect(page.locator(".intro")).toHaveCount(0);
    const filter = page.getByRole("combobox", { name: "Filter status" });
    await filter.selectOption("TIDAK_DITEMUKAN");
    await expect(page.locator(".data-row")).toHaveCount(0);
    const map = page.getByRole("region", { name: "Peta koordinat interaktif" });
    await expect(map).toHaveAttribute("data-points", overlap ? "2" : "1");
    const box = (await map.boundingBox())!;
    const titik = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await expect(async () => {
      await page.mouse.move(titik.x - 20, titik.y);
      await page.mouse.move(titik.x, titik.y);
      await expect(page.getByRole("tooltip")).toContainText("Master uji", { timeout: 500 });
    }).toPass({ timeout: 10000 });
    await page.mouse.click(titik.x, titik.y);
    const panel = page.getByRole("complementary", { name: "Inspeksi titik" });
    await expect(panel.getByRole("heading", { name: "Pembanding uji" })).toBeVisible();
    await expect(panel.getByLabel("Fokus lokasi peta")).toContainText(overlap ? "Titik B · Tinjauan" : "Titik A · Master");
    await expect(filter).toHaveValue("TIDAK_DITEMUKAN");
  });
}

test("filter status mengendalikan tabel dan request peta", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await masuk(page);
  await page.goto("/ruang-kerja?baru=1");
  await expect(page.locator(".intro")).toHaveCount(0);
  await page
    .getByLabel("Pilih file data")
    .setInputFiles("public/contoh/Data_Tinjauan_Campuran.csv");
  await page
    .getByRole("button", { name: "Mulai pencocokan", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("grid")).toHaveAttribute("aria-rowcount", "101");

  const filter = page.locator('select[aria-label="Filter status"]');
  await expect(filter).toBeVisible();
  const filteredRequest = page.waitForRequest(
    (request) => {
      const url = new URL(request.url());
      return url.pathname === "/api/titik-peta" && !url.searchParams.has("status");
    },
    { timeout: 15000 },
  );
  await filter.selectOption("TIDAK_DITEMUKAN");
  await filteredRequest;
  const rows = page.locator(".data-row");
  for (const row of await rows.all()) {
    await expect(row.locator(".status-badge")).toHaveText("Tidak ditemukan");
  }
  await expect(
    page.getByRole("gridcell").filter({ hasText: "Akurat" }),
  ).toHaveCount(0);

  await expect(filter).toHaveValue("TIDAK_DITEMUKAN");

  const selectedRequest = page.waitForRequest(
    (request) => {
      const url = new URL(request.url());
      return url.pathname === "/api/titik-peta" && !url.searchParams.has("status");
    },
    { timeout: 15000 },
  );
  await rows.first().click();
  await selectedRequest;
  await expect(filter).toHaveValue("TIDAK_DITEMUKAN");

  const unfilteredRequest = page.waitForRequest(
    (request) => {
      const url = new URL(request.url());
      return (
        url.pathname === "/api/titik-peta" && !url.searchParams.has("status")
      );
    },
    { timeout: 15000 },
  );
  await filter.selectOption("SEMUA");
  await unfilteredRequest;
  await expect(page.getByRole("grid")).toHaveAttribute("aria-rowcount", "101");
  expect(errors).toEqual([]);
});
