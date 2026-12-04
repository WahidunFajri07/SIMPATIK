import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { masuk } from "./masuk";

test("Riwayat membuat sesi baru tanpa mengubah hasil dan keputusan lama", async ({ page, request }) => {
  await masuk(request);
  const masterResponse = await request.post("/api/master", {
    data: {
      batchId: randomUUID(), nama: `Master Ulang ${Date.now()}`, kategori: "TRAFO",
      file: "lama.csv", titik: [{ deskripsi: "ULANG-1", x: 107.6, y: -6.9 }],
    },
  });
  expect(masterResponse.ok()).toBeTruthy();
  const master = await masterResponse.json();
  const namaLama = `Sesi Lama ${Date.now()}`.padEnd(120, "x");
  const sesiResponse = await request.post("/api/cocokkan", {
    data: {
      batchId: randomUUID(), nama: namaLama, masterIds: [master.id], toleransi: 15,
      sertakanSisaMaster: true,
      titik: [{ deskripsi: "ULANG-1", x: 107.6, y: -6.9 }],
    },
  });
  expect(sesiResponse.ok()).toBeTruthy();
  const sesi = await sesiResponse.json();
  const urlLama = `/api/sesi?id=${sesi.id}`;
  const { hasil } = await (await request.get(urlLama)).json();
  const konfirmasi = await request.post("/api/konfirmasi", {
    data: { sesiId: sesi.id, id: hasil[0].id, keputusan: "PAKAI_KOORDINAT_BARU", x: 107.61, y: -6.91, catatanManual: "Catatan versi lama" },
  });
  expect(konfirmasi.ok()).toBeTruthy();
  const versiLama = await (await request.get(urlLama)).json();

  await masuk(page);
  await page.goto("/riwayat");
  await page.getByRole("button", { name: `Edit dan proses ulang ${namaLama}` }).click();
  const dialog = page.getByRole("dialog", { name: "Proses ulang sesi" });
  const submit = dialog.getByRole("button", { name: "Proses ulang sesi", exact: true });
  await expect(submit).toBeDisabled();
  await dialog.getByLabel("Pilih file data").setInputFiles({
    name: "data_baru.csv", mimeType: "text/csv",
    buffer: Buffer.from("Deskripsi,Longitude,Latitude\nULANG-2,107.61,-6.91\n"),
  });
  const sufiks = " (versi baru)";
  const namaBaru = namaLama.slice(0, 120 - sufiks.length) + sufiks;
  await expect(dialog.getByRole("textbox", { name: "Nama sesi" })).toHaveValue(namaBaru);
  await expect(dialog.getByRole("spinbutton", { name: /Toleransi/ })).toHaveValue("15");
  await expect(dialog.getByRole("button", { name: `Lepas ${master.nama}` })).toBeVisible();
  await expect(dialog.getByRole("checkbox", { name: /Audit 2-Arah/ })).toBeChecked();
  await dialog.getByRole("textbox", { name: "Nama sesi" }).fill("Versi baru hasil edit");
  await dialog.getByRole("spinbutton", { name: /Toleransi/ }).fill("30");
  await dialog.getByRole("checkbox", { name: /Audit 2-Arah/ }).uncheck();
  await submit.click();
  await expect(page).toHaveURL(/\/ruang-kerja\?sesi=[0-9a-f-]{36}$/);
  const idBaru = new URL(page.url()).searchParams.get("sesi");
  expect(idBaru).not.toBe(sesi.id);
  await expect(page.getByRole("grid")).toContainText("ULANG-2");
  const versiBaru = await (await request.get(`/api/sesi?id=${idBaru}`)).json();
  expect(versiBaru.sesi).toMatchObject({ nama: "Versi baru hasil edit", toleransi: 30, masterIds: [master.id], sertakanSisaMaster: false });
  expect(versiBaru.hasil).toMatchObject([{ deskripsiB: "ULANG-2", keputusan: "BELUM_DITINJAU", catatanManual: null }]);
  expect(await (await request.get(urlLama)).json()).toEqual(versiLama);
});
