import {
  test,
  expect,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { randomUUID } from "node:crypto";
import * as XLSX from "xlsx";
import ExcelJS from "exceljs";
import { masuk } from "./masuk";

async function buatSesi(request: APIRequestContext) {
  const master = await (
    await request.post("/api/master", {
      data: {
        batchId: randomUUID(),
        nama: `Export Master ${Date.now()}`,
        kategori: "TRAFO",
        file: "export.csv",
        titik: [{ deskripsi: "EXPORT-1A", x: 107.6, y: -6.91 }],
      },
    })
  ).json();
  return (
    await request.post("/api/cocokkan", {
      data: {
        batchId: randomUUID(),
        nama: `Export / Filter ${Date.now()}`,
        masterIds: [master.id],
        toleransi: 15,
        titik: [
          { deskripsi: "EXPORT-1A", x: 107.6, y: -6.91 },
          { deskripsi: "EXPORT-NONE", x: 107.7, y: -6.8 },
        ],
      },
    })
  ).json();
}

async function ambilExport(
  request: APIRequestContext,
  sesiId: string,
  format: string,
  status?: string,
) {
  const query = new URLSearchParams({ sesiId, format });
  if (status) query.set("status", status);
  return request.get(`/api/konfirmasi?${query}`);
}

test("export status memfilter semua format dan mencatat metadata", async ({
  request,
}) => {
  await masuk(request);
  const sesi = await buatSesi(request);
  for (const format of ["csv", "kml", "geojson"]) {
    const response = await ambilExport(request, sesi.id, format, "AKURAT");
    expect(response.ok()).toBeTruthy();
    expect(response.headers()["content-disposition"]).toContain("_AKURAT.");
    const body = await response.text();
    expect(body).toContain("EXPORT-1A");
    expect(body).not.toContain("EXPORT-NONE");
  }

  const xlsx = await ambilExport(request, sesi.id, "xlsx", "AKURAT");
  expect(xlsx.ok()).toBeTruthy();
  expect(xlsx.headers()["content-disposition"]).toContain("_AKURAT.xlsx");
  const bytes = await xlsx.body();
  const styled = new ExcelJS.Workbook();
  await styled.xlsx.load(Uint8Array.from(bytes).buffer);
  expect(styled.worksheets.map((sheet) => sheet.name)).toEqual([
    "Hasil Pencocokan", "Data Final Siap Pakai", "Ringkasan Audit",
  ]);
  const [matched, final, audit] = styled.worksheets;
  expect(matched.views[0]).toMatchObject({ state: "frozen", ySplit: 1 });
  expect(final.views[0]).toMatchObject({ state: "frozen", ySplit: 1 });
  expect(matched.autoFilter).toBe("A1:H2");
  expect(final.autoFilter).toBe("A1:G2");
  expect(matched.getRow(1).values).toEqual([
    , "Deskripsi A", "Koordinat A X", "Koordinat A Y", "Keterangan", "Jarak (m)", "Deskripsi B", "Koordinat B X", "Koordinat B Y",
  ]);
  expect(matched.getCell("A1").font.bold).toBe(true);
  expect(matched.getCell("A1").fill).toMatchObject({ type: "pattern", pattern: "solid" });
  expect(matched.getColumn(1).width).toBeGreaterThan(16);
  expect(matched.getCell("B2").value).toBe(107.6);
  expect(matched.getCell("B2").numFmt).toBe("0.000000");
  expect(matched.getCell("E2").value).toBe(0);
  expect(matched.getCell("E2").numFmt).toBe("0.000");
  expect(final.getCell("D2").value).toBe("AKURAT");
  expect(final.getCell("E2").value).toBe("BELUM_DITINJAU");
  expect(final.getCell("D2").fill).toMatchObject({ type: "pattern", pattern: "solid" });
  expect(final.getCell("E2").fill).toMatchObject({ type: "pattern", pattern: "solid" });
  expect(audit.getColumn(4).numFmt).toBe("0.00%");

  const workbook = XLSX.read(bytes, { type: "buffer" });
  const summary = XLSX.utils.sheet_to_json<Record<string, unknown>>(
    workbook.Sheets["Ringkasan Audit"],
  );
  expect(summary.find((row) => row.Kategori === "Filter Export")?.Nilai).toBe(
    "AKURAT",
  );
  const filteredRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
    workbook.Sheets["Hasil Pencocokan"],
  );
  expect(filteredRows).toHaveLength(1);

  const all = await ambilExport(request, sesi.id, "csv");
  expect(all.headers()["content-disposition"]).toContain("_SEMUA.csv");
  const allCsv = await all.text();
  expect(allCsv).toContain("EXPORT-1A");
  expect(allCsv).toContain("EXPORT-NONE");

  expect((await ambilExport(request, sesi.id, "csv", "INVALID")).status()).toBe(
    400,
  );
});

test("menu export ruang kerja membawa status filter aktif", async ({
  page,
  request,
}) => {
  await masuk(request);
  await masuk(page);
  const sesi = await buatSesi(request);
  await page.goto(`/ruang-kerja?sesi=${sesi.id}`);
  await expect(page.locator(".intro")).toHaveCount(0);
  const filter = page.locator('select[aria-label="Filter status"]');
  await filter.selectOption("AKURAT");
  await page.getByRole("button", { name: /Ekspor hasil/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Status ekspor").selectOption("AKURAT");
  const filteredLink = dialog.getByRole("link", { name: /Unduh/ });
  await expect(filteredLink).toBeVisible();
  expect(await filteredLink.getAttribute("href")).toContain("status=AKURAT");
  await dialog.getByLabel("Status ekspor").selectOption("SEMUA");
  expect(await filteredLink.getAttribute("href")).not.toContain("status=");
});
