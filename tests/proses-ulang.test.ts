import assert from "node:assert/strict";
import test from "node:test";
import { ambilPembandingB, kirimUlang, type ProgresUlang } from "../src/lib/proses-ulang";

test("mengambil B asli termasuk kode kosong, bukan koordinat koreksi atau baris audit", () => {
  assert.deepEqual(ambilPembandingB([
    { status: "AKURAT", deskripsiB: "T-1", bx: 107, by: -6, hasilX: 108 },
    { status: "TIDAK_DITEMUKAN", deskripsiB: null, bx: 0, by: 0 },
    { status: "HANYA_DI_MASTER", deskripsiB: null, bx: null, by: null },
  ], 2), [{ deskripsi: "T-1", x: 107, y: -6 }, { deskripsi: "", x: 0, y: 0 }]);
});

test("menolak B yang tidak lengkap sebelum membuat sesi baru", () => {
  assert.throws(() => ambilPembandingB([{ status: "AKURAT", deskripsiB: "T-1", bx: 107, by: null }], 1), /tidak lengkap/);
  assert.throws(() => ambilPembandingB([], 1), /tidak lengkap/);
});

test("retry batch terakhir memakai batchId dan sesi baru yang sama", async () => {
  const titik = Array.from({ length: 2501 }, () => ({ deskripsi: "T-1", x: 107, y: -6 }));
  const progres: ProgresUlang = { offset: 0, batchId: "awal" };
  let idBerikut = 0;
  const attempts: { sesiId?: string; batchId: string; titik: unknown[]; final: boolean }[] = [];
  const kirim = async (input: (typeof attempts)[number]) => {
    attempts.push(input);
    if (attempts.length === 2) throw new Error("respons hilang");
    return { id: "sesi-baru" };
  };
  await assert.rejects(kirimUlang(titik, progres, () => String(++idBerikut), kirim), /respons hilang/);
  assert.deepEqual(await kirimUlang(titik, progres, () => String(++idBerikut), kirim), { id: "sesi-baru" });
  assert.equal(attempts[0].sesiId, undefined);
  assert.equal(attempts[0].titik.length, 2500);
  assert.equal(attempts[0].final, false);
  assert.deepEqual(attempts[1], attempts[2]);
  assert.equal(attempts[2].final, true);
  assert.equal(attempts[2].sesiId, "sesi-baru");
});
