import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bersihkanKode,
  koordinat,
  petakanBaris,
} from "../src/lib/bersihkan-data";
import { buatPencocok, haversine } from "../src/lib/rumus-jarak";
import type { Master, TitikMaster } from "../src/lib/tipe";
const masters: Master[] = [
  {
    id: "m1",
    nama: "Trafo",
    kategori: "TRAFO",
    file: "a.csv",
    total: 3,
    dibuat: "",
  },
  {
    id: "m2",
    nama: "DIL",
    kategori: "DIL",
    file: "b.csv",
    total: 1,
    dibuat: "",
  },
];
const points: TitikMaster[] = [
  {
    id: "1",
    masterId: "m1",
    deskripsi: "TRF-001A",
    bersih: "TRF001A",
    x: 107.6,
    y: -6.9,
  },
  {
    id: "2",
    masterId: "m1",
    deskripsi: "TRF-001B",
    bersih: "TRF001B",
    x: 107.61,
    y: -6.9,
  },
  {
    id: "3",
    masterId: "m2",
    deskripsi: "TRF 001A",
    bersih: "TRF001A",
    x: 107.6003,
    y: -6.9,
  },
  {
    id: "4",
    masterId: "m1",
    deskripsi: "TRF-999Z",
    bersih: "TRF999Z",
    x: 107.60031,
    y: -6.9,
  },
];
const match = buatPencocok(points, masters, 15);
test("normalisasi mempertahankan sufiks huruf dan angka", () => {
  assert.equal(bersihkanKode(" trf-001 a "), "TRF001A");
  assert.notEqual(bersihkanKode("TRF-001A"), bersihkanKode("TRF-001B"));
});
test("koma desimal, sumbu tertukar, koordinat kosong dan tidak valid", () => {
  assert.deepEqual(koordinat("-6,712", "107,2"), {
    x: 107.2,
    y: -6.712,
    ditukar: true,
  });
  assert.throws(() => koordinat("", -6));
  assert.throws(() => koordinat(181, -6));
  assert.throws(() => koordinat(Infinity, 0));
});
test("deskripsi B opsional; master tetap wajib punya identitas", () => {
  const rows = [{ X: 107, Y: -6 }];
  assert.equal(
    petakanBaris(rows, { deskripsi: "", x: "X", y: "Y" }, false).titik.length,
    1,
  );
  assert.equal(
    petakanBaris(rows, { deskripsi: "", x: "X", y: "Y" }, true).errors.length,
    1,
  );
});

test("latitude tanpa desimal ditolak dan dapat dikoreksi tanpa kehilangan baris lain", () => {
  const rows = Array.from({ length: 5586 }, (_, i) => ({
    description: `T${i}`,
    longitudex: 108.545097,
    latitudey: -6.697219,
  }));
  rows[427].latitudey = -6697219;
  const mapping = { deskripsi: "description", x: "longitudex", y: "latitudey" };
  const hasil = petakanBaris(rows, mapping, false);
  assert.equal(hasil.titik.length, 5585);
  assert.deepEqual(hasil.masalah, [
    {
      index: 427,
      baris: 429,
      pesan: "Koordinat tidak valid. X harus -180–180 dan Y -90–90.",
    },
  ]);
  assert.equal(rows[427].latitudey, -6697219);
  const diperbaiki = rows.map((r, i) =>
    i === 427 ? { ...r, latitudey: -6.697219 } : r,
  );
  const valid = petakanBaris(diperbaiki, mapping, false);
  assert.equal(valid.titik.length, 5586);
  assert.equal(valid.errors.length, 0);
  assert.equal(valid.titik[427].y, -6.697219);
});

test("nomor kesalahan mengikuti baris sumber setelah baris kosong dilewati", () => {
  const hasil = petakanBaris(
    [
      { X: 108, Y: -7 },
      { X: 108, Y: -6697219 },
    ],
    { deskripsi: "", x: "X", y: "Y" },
    false,
    [3, 429],
  );
  assert.equal(hasil.masalah[0].baris, 429);
  assert.match(hasil.errors[0], /^Baris 429:/);
});

test("data pembanding travo menolak latitude rusak dan menerima nilai yang diperbaiki", () => {
  const bad = petakanBaris(
    [
      {
        description: "53311 GD KLAG",
        longitudex: 108.545097,
        latitudey: -6697219,
      },
    ],
    { deskripsi: "description", x: "longitudex", y: "latitudey" },
    false,
  );
  assert.equal(bad.titik.length, 0);
  assert.match(bad.errors[0], /Baris 2/);
  const valid = petakanBaris(
    [
      {
        description: "53311 GD KLAG",
        longitudex: 108.545097,
        latitudey: -6.697219,
      },
      { description: "", longitudex: 108.55, latitudey: -6.69 },
    ],
    { deskripsi: "description", x: "longitudex", y: "latitudey" },
    false,
  );
  assert.equal(valid.errors.length, 0);
  assert.deepEqual(
    valid.titik.map(({ x, y }) => [x, y]),
    [
      [108.545097, -6.697219],
      [108.55, -6.69],
    ],
  );
});
test("kode sama dari beberapa master memilih kode dengan jarak paling dekat", () => {
  const h = match({ deskripsi: "trf-001a", x: 107.600299, y: -6.9 }, "1", "s");
  assert.equal(h.masterId, "3");
  assert.equal(h.status, "AKURAT");
  assert.equal(h.sumber, "DIL");
});
test("kode diutamakan walau ada master dengan kode lain yang lebih dekat", () => {
  const h = match({ deskripsi: "TRF-001B", x: 107.60031, y: -6.9 }, "1", "s");
  assert.equal(h.masterId, "2");
  assert.equal(h.status, "PERLU_KOREKSI_JARAK");
});
test("kode kosong atau tidak ditemukan menjadi kandidat, bukan akurat", () => {
  for (const deskripsi of ["", "KODE-BARU"]) {
    const h = match({ deskripsi, x: 107.60031, y: -6.9 }, "1", "s");
    assert.equal(h.masterId, "4");
    assert.equal(h.status, "KANDIDAT_LOKASI_TERDEKAT");
    assert.equal(h.deskripsiA, "TRF-999Z");
  }
});
test("pencarian spasial berhenti di 100 meter", () => {
  assert.equal(
    match({ deskripsi: "", x: 108, y: -6.9 }, "1", "s").status,
    "TIDAK_DITEMUKAN",
  );
  const only = buatPencocok([points[0]], masters, 15);
  assert.equal(
    only({ deskripsi: "", x: 107.6, y: -6.9 + 99 / 111195 }, "1", "s").status,
    "KANDIDAT_LOKASI_TERDEKAT",
  );
  assert.equal(
    only({ deskripsi: "", x: 107.6, y: -6.9 + 101 / 111195 }, "1", "s").status,
    "TIDAK_DITEMUKAN",
  );
});
test("jarak Haversine dan toleransi nol", () => {
  assert.equal(haversine(107, -6, 107, -6), 0);
  assert.ok(Math.abs(haversine(0, 0, 0, 1) - 111195.08) < 1);
  const zero = buatPencocok([points[0]], masters, 0);
  assert.equal(
    zero({ deskripsi: "TRF001A", x: 107.6, y: -6.9 }, "1", "s").status,
    "AKURAT",
  );
});
test("grid spasial menangani batas sel dan 50.000 titik", () => {
  const many = Array.from({ length: 50000 }, (_, i) => ({
    ...points[0],
    id: String(i),
    bersih: `T${i}`,
    deskripsi: `T${i}`,
    x: 100 + (i % 1000) * 0.001,
    y: -8 + Math.floor(i / 1000) * 0.001,
  }));
  const engine = buatPencocok(many, masters, 15);
  const h = engine(
    { deskripsi: "", x: many[1999].x + 0.000001, y: many[1999].y },
    "1",
    "s",
  );
  assert.equal(h.masterId, "1999");
  assert.equal(h.status, "KANDIDAT_LOKASI_TERDEKAT");
});

test("audit dua arah menambah 11 master unik yang belum dirujuk oleh 640 B", async () => {
  const { buatSisaMaster } = await import("../src/lib/rumus-jarak");
  const masterAudit: Master[] = [{
    id: "audit",
    nama: "Master audit",
    kategori: "TRAFO",
    file: "audit.csv",
    total: 650,
    dibuat: "",
  }];
  const titikAudit: TitikMaster[] = Array.from({ length: 650 }, (_, i) => ({
    id: String(i + 1),
    masterId: "audit",
    deskripsi: `A-${i + 1}`,
    bersih: `A${i + 1}`,
    x: 107 + i / 10000,
    y: -6.9,
  }));
  const pencocok = buatPencocok(titikAudit, masterAudit, 15);
  const hasilB = Array.from({ length: 640 }, (_, i) =>
    pencocok(
      {
        deskripsi: `A-${i === 639 ? 1 : i + 1}`,
        x: titikAudit[i === 639 ? 0 : i].x,
        y: titikAudit[i === 639 ? 0 : i].y,
      },
      `b-${i + 1}`,
      "audit-sesi",
    ),
  );
  const sisa = buatSisaMaster(titikAudit, masterAudit, hasilB, "audit-sesi");
  assert.equal(sisa.length, 11);
  assert.ok(sisa.every((h) => h.status === "HANYA_DI_MASTER"));
  assert.ok(sisa.every((h) => h.bx === null && h.by === null && h.jarak === null));
  assert.equal(new Set(sisa.map((h) => h.masterId)).size, 11);
});

test("audit dua arah menolak sisa master melampaui 25.000 baris", async () => {
  const { buatSisaMaster } = await import("../src/lib/rumus-jarak");
  const master: Master[] = [{ id: "m", nama: "M", kategori: "TRAFO", file: "m", total: 25001, dibuat: "" }];
  const titik = Array.from({ length: 25001 }, (_, i) => ({
    id: String(i), masterId: "m", deskripsi: `A${i}`, bersih: `A${i}`, x: 107, y: -6.9,
  }));
  assert.throws(() => buatSisaMaster(titik, master, [], "s"), /25.000/);
});
