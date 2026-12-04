import { test, expect } from "@playwright/test";
import { masuk } from "./masuk";

test.beforeEach(async ({ page }) => {
  await masuk(page, { tutorial: true });
});

test("tur menuntun klik nyata tanpa menyimpan data latihan", async ({ page }) => {
  const mutasi: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error" && msg.text().includes("Maximum update depth")) errors.push(msg.text());
  });
  await page.route(/\/api\/(cocokkan|konfirmasi|sesi)(?:\?|$)/, async (route) => {
    const req = route.request();
    if (req.method() !== "GET" || new URL(req.url()).pathname === "/api/konfirmasi") {
      mutasi.push(`${req.method()} ${new URL(req.url()).pathname}`);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto("/ruang-kerja");
  await expect(page.locator(".intro")).toHaveCount(0);
  const tur = page.getByRole("complementary", { name: "Tur interaktif Ruang Kerja" });
  await expect(page.getByText("Maximum update depth exceeded")).toHaveCount(0);
  const langkah = async (n: number) => expect(tur).toContainText(`${n} dari 11`);
  await langkah(1);
  const baru = page.getByRole("button", { name: "Sesi baru", exact: true });
  await expect(baru).toHaveAttribute("data-tour-active", "");
  await baru.click();
  await langkah(2);
  const contoh = page.getByRole("button", { name: "Muat contoh latihan" });
  await expect(contoh).toHaveAttribute("data-tour-active", "");
  await contoh.click();
  await langkah(3);
  await page.getByRole("button", { name: "Tambahkan Master Acuan" }).click();
  await langkah(4);
  await page.getByRole("button", { name: /Master latihan.*TRAFO/ }).click();
  await langkah(5);
  await tur.getByRole("button", { name: "Lanjut" }).click();
  await langkah(6);
  await page.getByRole("button", { name: "Mulai pencocokan", exact: true }).click();
  await langkah(7);
  const barisLatihan = page.getByRole("row").filter({ hasText: "LATIHAN-01" });
  await expect(barisLatihan.getByRole("button", { name: "Tambah keterangan" })).toHaveCount(0);
  await barisLatihan.click();
  await langkah(8);
  await page.getByRole("button", { name: "Lihat titik A master" }).click();
  await langkah(9);
  await page.getByRole("button", { name: "Konfirmasi titik B valid" }).click();
  await langkah(10);
  await page.getByRole("button", { name: "Ekspor hasil" }).click();
  await langkah(11);
  await page.getByLabel("Format ekspor").selectOption("csv");
  await expect(page.getByRole("button", { name: "Unduh nonaktif saat latihan" })).toBeDisabled();
  await tur.getByRole("button", { name: "Selesai" }).click();
  await expect(tur).toHaveCount(0);
  await expect(page.getByText("Sesi latihan · tidak tersimpan", { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("grid")).toBeVisible();
  await expect(tur).toHaveCount(0);
  expect(mutasi).toEqual([]);
  expect(errors).toEqual([]);
  await page.getByRole("link", { name: "Panduan", exact: true }).click();
  await page.getByRole("link", { name: "Mulai ulang tutorial" }).click();
  await langkah(1);
});

test("impor langsung tidak masuk latihan; Lewati tersimpan", async ({ page }) => {
  const tur = page.getByRole("complementary", { name: "Tur interaktif Ruang Kerja" });
  await page.goto("/ruang-kerja?baru=1");
  const impor = page.getByRole("dialog", { name: "Mulai pencocokan baru" });
  await expect(impor.getByLabel("Pilih file data")).toHaveCount(1);
  await expect(tur).toHaveCount(0);
  await impor.getByRole("button", { name: "Batal", exact: true }).click();
  await page.goto("/ruang-kerja");
  await expect(page.locator(".intro")).toHaveCount(0);
  await tur.getByRole("button", { name: "Lewati" }).click();
  await page.reload();
  await expect(page.getByRole("grid")).toBeVisible();
  await expect(tur).toHaveCount(0);
});
