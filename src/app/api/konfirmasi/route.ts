import { z } from "zod";
import ExcelJS from "exceljs";
import { PassThrough } from "node:stream";
import { buffer } from "node:stream/consumers";
import Papa from "papaparse";
import { endpoint, json, body, uuid, ApiError } from "@/lib/api";
import {
  konfirmasi,
  konfirmasiBanyak,
  bacaHasil,
  daftarSesi,
  daftarMaster,
  ubahCatatanManual,
} from "@/lib/repositori";
import { KEPUTUSAN, STATUS, LABEL_STATUS } from "@/lib/tipe";
import { BATAS_SISA_MASTER } from "@/lib/rumus-jarak";

const font = { name: "Arial", size: 10 };
const koordinat = "0.000000";
const jarak = "0.000";
const warnaStatus: Record<(typeof STATUS)[number], string> = {
  AKURAT: "FFDCFCE7",
  PERLU_KOREKSI_JARAK: "FFFEF3C7",
  KANDIDAT_LOKASI_TERDEKAT: "FFFFEDD5",
  TIDAK_DITEMUKAN: "FFFEE2E2",
  HANYA_DI_MASTER: "FFE0E7FF",
};
const isiWarna = (argb: string): ExcelJS.Fill => ({
  type: "pattern", pattern: "solid", fgColor: { argb },
});

function lembar(
  buku: ExcelJS.stream.xlsx.WorkbookWriter,
  nama: string,
  kolom: [header: string, width: number, numFmt?: string, warna?: string][],
  jumlahBaris?: number,
) {
  const sheet = buku.addWorksheet(nama, { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = kolom.map(([header, width, numFmt]) => ({
    header, width, style: { font, ...(numFmt ? { numFmt } : {}) },
  }));
  if (jumlahBaris !== undefined) {
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: jumlahBaris + 1, column: kolom.length } };
  }
  const header = sheet.getRow(1);
  header.height = 22;
  header.eachCell((cell, index) => {
    cell.fill = isiWarna(kolom[index - 1][3] ?? "FF134E4A");
    cell.font = { ...font, bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { vertical: "middle" };
  });
  header.commit();
  return sheet;
}
export const POST = endpoint(async (req) => {
  const input = await body(
    req,
    z.union([
      z.object({
        id: z.string().regex(/^\d+$/),
        sesiId: uuid,
        keputusan: z.enum(KEPUTUSAN).exclude(["BELUM_DITINJAU"]),
        x: z.number().finite().min(-180).max(180).optional(),
        y: z.number().finite().min(-90).max(90).optional(),
        catatanManual: z.string().max(2000).nullable().optional(),
      }),
      z.object({
        ids: z.array(z.string().regex(/^\d+$/)).min(1).max(500),
        sesiId: uuid,
        keputusan: z
          .enum(KEPUTUSAN)
          .exclude(["BELUM_DITINJAU", "PAKAI_KOORDINAT_BARU"]),
      }),
    ]),
  );
  if ("ids" in input) return json(await konfirmasiBanyak(input));
  return json(await konfirmasi(input));
});
export const PATCH = endpoint(async (req) => {
  const input = await body(
    req,
    z.object({
      id: z.string().regex(/^\d+$/),
      sesiId: uuid,
      catatanManual: z.string().max(2000).nullable(),
    }),
  );
  return json(await ubahCatatanManual(input));
});
// Prevent spreadsheet formula execution while preserving original source coordinates.
function aman(s: string | null) {
  return /^[=+\-@\t\r]/.test(s ?? "") ? "'" + s : (s ?? "");
}
const esc = (s: string | null) =>
  (s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
/** KML butuh GeoJSON-style [lon,lat] \u2014 KML sendiri memakai lon,lat,alt. */
function kml(
  nama: string,
  rows: Array<{ deskripsi: string; x: number; y: number; status: string }>,
) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${esc(nama)}</name>
    <description>SIMPATIK \u00B7 data final siap pakai</description>
${rows
  .map(
    (r) => `    <Placemark>
      <name>${esc(r.deskripsi)}</name>
      <description><![CDATA[Status akhir: ${r.status}]]></description>
      <Point><coordinates>${r.x},${r.y},0</coordinates></Point>
    </Placemark>`,
  )
  .join("\n")}
  </Document>
</kml>`;
}
function geojson(
  rows: Array<{ deskripsi: string; x: number; y: number; status: string }>,
) {
  return {
    type: "FeatureCollection" as const,
    features: rows.map((r) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [r.x, r.y] },
      properties: { deskripsi: r.deskripsi, status_akhir: r.status },
    })),
  };
}
export const GET = endpoint(async (req) => {
  const q = new URL(req.url).searchParams,
    id = uuid.parse(q.get("sesiId")),
    format = q.get("format") ?? "xlsx",
    requestedStatus = q.get("status") ?? "",
    isiKeteranganOtomatis = q.get("isiKeteranganOtomatis") === "true";
  if (!["csv", "xlsx", "kml", "geojson"].includes(format))
    throw new ApiError("Format ekspor harus csv, xlsx, kml, atau geojson.");
  if (
    requestedStatus &&
    requestedStatus !== "SEMUA" &&
    !STATUS.includes(requestedStatus as (typeof STATUS)[number])
  )
    throw new ApiError("Filter status ekspor tidak dikenal.");
  const filterStatus =
    requestedStatus && requestedStatus !== "SEMUA" ? requestedStatus : "SEMUA";
  const semuaSesi = await daftarSesi();
  const sesi = semuaSesi.find((s) => s.id === id);
  if (!sesi) throw new ApiError("Sesi tidak ditemukan.", 404);
  const hasil = (await bacaHasil(id, 0, 100_000 + BATAS_SISA_MASTER)).filter(
    (h) => filterStatus === "SEMUA" || h.status === filterStatus,
  );
  const keterangan = (h: (typeof hasil)[number]) =>
    aman(
      h.catatanManual || (isiKeteranganOtomatis ? LABEL_STATUS[h.status] : ""),
    );
  const rows = hasil.map((h) => ({
    "Deskripsi A": aman(h.deskripsiA),
    "Koordinat A X": h.ax,
    "Koordinat A Y": h.ay,
    Keterangan: keterangan(h),
    "Jarak (m)": h.jarak === null ? "" : Number(h.jarak.toFixed(3)),
    "Deskripsi B": aman(h.deskripsiB),
    "Koordinat B X": h.bx,
    "Koordinat B Y": h.by,
  }));
  // Golden dataset: koordinat hasil koreksi, lalu B, lalu A untuk baris HANYA_DI_MASTER.
  const final = hasil.map((h) => ({
    deskripsi: aman(
      h.hasilDeskripsi || h.deskripsiB || h.deskripsiA || "Tanpa deskripsi",
    ),
    x: h.hasilX ?? h.bx ?? h.ax,
    y: h.hasilY ?? h.by ?? h.ay,
    status: h.status === "HANYA_DI_MASTER" ? h.status : h.keputusan,
    statusPencocokan: h.status,
    keputusan: h.keputusan,
    sumber: aman(h.sumber),
    keterangan: keterangan(h),
  }));
  const berkoordinat = final.filter(
    (f): f is typeof f & { x: number; y: number } =>
      f.x !== null && f.y !== null,
  );
  const amanNamaFile = (s: string) =>
    s
      .normalize("NFKD")
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80) || id.slice(0, 8);
  const ekstensi = format === "geojson" ? "geojson" : format;
  const headers = {
    "Content-Disposition": `attachment; filename="SIMPATIK_${amanNamaFile(sesi.nama)}_${filterStatus}.${ekstensi}"`,
    "Cache-Control": "no-store",
  };
  if (format === "csv")
    return new Response("\uFEFF" + Papa.unparse(rows), {
      headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" },
    });
  if (format === "kml")
    return new Response(kml(sesi.nama, berkoordinat), {
      headers: {
        ...headers,
        "Content-Type": "application/vnd.google-earth.kml+xml; charset=utf-8",
      },
    });
  if (format === "geojson")
    return new Response(JSON.stringify(geojson(berkoordinat), null, 2), {
      headers: {
        ...headers,
        "Content-Type": "application/geo+json; charset=utf-8",
      },
    });
  // --- XLSX 3 sheet ---
  const masters = (await daftarMaster()).filter((m) =>
    sesi.masterIds.includes(m.id),
  );
  const hitung = (s: string) => hasil.filter((h) => h.status === s).length;
  const total = hasil.length;
  const persen = (n: number) => (total ? n / total : 0);
  const waktuWib =
    new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    }).format(new Date()) + " WIB";
  const ringkasan = [
    { Kategori: "Nama Sesi", Nilai: aman(sesi.nama) },
    { Kategori: "Tanggal Export", Nilai: waktuWib },
    { Kategori: "Filter Export", Nilai: filterStatus },
    {
      Kategori: "Master Acuan",
      Nilai: aman(masters.map((m) => m.nama).join("; ") || "-"),
    },
    {
      Kategori: "Total Titik Master Acuan",
      Nilai: sesi.totalMasterAcuan ?? masters.reduce((n, m) => n + m.total, 0),
    },
    { Kategori: "Pembanding B", Nilai: sesi.totalPembanding ?? total },
    { Kategori: "Toleransi (m)", Nilai: sesi.toleransi },
    { Kategori: "Total Titik", Nilai: total },
    ...STATUS.map((s) => ({
      Kategori: LABEL_STATUS[s],
      Jumlah: hitung(s),
      Persentase: persen(hitung(s)),
    })),
  ];
  const stream = new PassThrough();
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ stream, useStyles: true });
  const sheetHasil = lembar(workbook, "Hasil Pencocokan", [
    ["Deskripsi A", 32], ["Koordinat A X", 18, koordinat], ["Koordinat A Y", 18, koordinat],
    ["Keterangan", 40, undefined, "FF334155"], ["Jarak (m)", 15, jarak, "FF334155"],
    ["Deskripsi B", 32, undefined, "FF92400E"], ["Koordinat B X", 18, koordinat, "FF92400E"],
    ["Koordinat B Y", 18, koordinat, "FF92400E"],
  ], total);
  for (const row of rows) sheetHasil.addRow(Object.values(row)).commit();
  sheetHasil.commit();

  const sheetFinal = lembar(workbook, "Data Final Siap Pakai", [
    ["Deskripsi Final", 32], ["Koordinat X Final", 20, koordinat], ["Koordinat Y Final", 20, koordinat],
    ["Status Pencocokan", 34], ["Keputusan", 34], ["Sumber Master", 28], ["Keterangan", 40],
  ], total);
  for (const f of final) {
    const row = sheetFinal.addRow([f.deskripsi, f.x, f.y, f.statusPencocokan, f.keputusan, f.sumber, f.keterangan]);
    row.getCell(4).fill = isiWarna(warnaStatus[f.statusPencocokan]);
    row.getCell(5).fill = isiWarna(f.keputusan === "BELUM_DITINJAU" ? "FFF1F5F9" : "FFDBEAFE");
    row.commit();
  }
  sheetFinal.commit();

  const sheetAudit = lembar(workbook, "Ringkasan Audit", [
    ["Kategori", 32], ["Nilai", 72], ["Jumlah", 15, "#,##0"], ["Persentase", 16, "0.00%"],
  ]);
  for (const r of ringkasan) {
    sheetAudit.addRow([r.Kategori, "Nilai" in r ? r.Nilai : null, "Jumlah" in r ? r.Jumlah : null, "Persentase" in r ? r.Persentase : null]).commit();
  }
  for (const [kategori, nilai] of [
    ["Mencocokkan data asal", "Gunakan Deskripsi dan Koordinat A/B di Hasil Pencocokan."],
    ["Urutan baris", "Kedua sheet data punya urutan yang sama saat diunduh."],
    ["BELUM_DITINJAU", "Belum ada keputusan manual; koordinat final masih mengikuti data asal."],
  ]) {
    const row = sheetAudit.addRow([kategori, nilai]);
    row.getCell(2).alignment = { wrapText: true };
    row.height = 30;
    row.commit();
  }
  sheetAudit.commit();
  const [bytes] = await Promise.all([buffer(stream), workbook.commit()]);
  return new Response(
    new Uint8Array(bytes),
    {
      headers: {
        ...headers,
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
    },
  );
});
