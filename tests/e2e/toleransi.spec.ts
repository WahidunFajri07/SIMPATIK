import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { masuk } from "./masuk";
import type { Hasil } from "../../src/lib/tipe";

test("shortcut toleransi mengubah status kode tanpa mengubah keputusan dan anggota audit", async ({ page, request }) => {
  await masuk(request);
  const masterResponse = await request.post("/api/master", {
    data: {
      batchId: randomUUID(), nama: `Master toleransi ${Date.now()}`, kategori: "TRAFO", file: "toleransi.csv",
      titik: [
        { deskripsi: "QA-KODE-1", x: 107.6, y: -6.9 },
        { deskripsi: "QA-KODE-2", x: 107.62, y: -6.9 },
        { deskripsi: "QA-MASTER-SAJA", x: 107.64, y: -6.9 },
      ],
    },
  });
  expect(masterResponse.ok()).toBeTruthy();
  const master = await masterResponse.json();
  const impor = await request.post("/api/cocokkan", {
    data: {
      batchId: randomUUID(), nama: "Uji toleransi", toleransi: 15, masterIds: [master.id], sertakanSisaMaster: true,
      titik: [
        { deskripsi: "QA-KODE-1", x: 107.6002, y: -6.9 },
        { deskripsi: "QA-B-TANPA-KODE", x: 107.6201, y: -6.9 },
        { deskripsi: "QA-TIDAK-ADA", x: 107.68, y: -6.9 },
      ],
    },
  });
  expect(impor.ok()).toBeTruthy();
  const { id } = await impor.json();
  const url = `/api/sesi?id=${id}`;
  const awal = await (await request.get(url)).json();
  const pasangan = (awal.hasil as Hasil[]).find((h) => h.deskripsiB === "QA-KODE-1")!;
  expect(pasangan.status).toBe("PERLU_KOREKSI_JARAK");
  const keputusan = await request.post("/api/konfirmasi", {
    data: { id: pasangan.id, sesiId: id, keputusan: "PAKAI_KOORDINAT_BARU", x: 107.601, y: -6.901, catatanManual: "Tetap tersimpan" },
  });
  expect(keputusan.ok()).toBeTruthy();
  const lama = await (await request.get(url)).json();
  for (const data of [{ id, nama: "Jangan ubah nama", toleransi: 25 }, { id, toleransi: -1 }, { id, toleransi: 10001 }, { id, toleransi: "30" }]) {
    expect((await request.patch("/api/sesi", { data })).status()).toBe(400);
  }
  expect(await (await request.get(url)).json()).toEqual(lama);

  await masuk(page);
  await page.goto(`/ruang-kerja?sesi=${id}`);
  await expect(page.getByRole("grid")).toContainText("QA-KODE-1");
  await expect(page.locator(".intro")).toHaveCount(0);
  const menu = page.getByRole("button", { name: /SESI AKTIF/ });
  await menu.click();
  await page.getByRole("button", { name: /Toleransi.*15 m/ }).click();
  const dialog = page.getByRole("dialog", { name: "Ubah toleransi jarak" });
  const input = dialog.getByRole("spinbutton", { name: /Toleransi/ });
  const terapkan = dialog.getByRole("button", { name: "Terapkan toleransi" });
  await expect(input).toHaveValue("15");
  await input.fill("");
  await terapkan.click();
  await expect(dialog.getByRole("alert")).toContainText("0–10.000 meter");
  await input.fill("30");
  await terapkan.click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "QA-KODE-1" })).toContainText("Akurat");
  await menu.click();
  await expect(page.getByRole("button", { name: /Toleransi.*30 m/ })).toBeVisible();
  const baru = await (await request.get(url)).json();
  expect(baru.sesi).toEqual({ ...lama.sesi, toleransi: 30, akurat: 1, tinjau: 3 });
  expect(baru.hasil).toEqual((lama.hasil as Hasil[]).map((h) => h.id === pasangan.id ? { ...h, status: "AKURAT" } : h));
});
