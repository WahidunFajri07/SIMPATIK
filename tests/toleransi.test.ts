import { test } from "node:test";
import assert from "node:assert/strict";
import { statusSetelahToleransi } from "../src/lib/rumus-jarak";

test("toleransi mengubah hanya status pasangan kode dengan batas inklusif", () => {
  assert.equal(statusSetelahToleransi("PERLU_KOREKSI_JARAK", 30, 30), "AKURAT");
  assert.equal(statusSetelahToleransi("AKURAT", 30.01, 30), "PERLU_KOREKSI_JARAK");
  assert.equal(statusSetelahToleransi("KANDIDAT_LOKASI_TERDEKAT", 1, 30), "KANDIDAT_LOKASI_TERDEKAT");
  assert.equal(statusSetelahToleransi("HANYA_DI_MASTER", null, 30), "HANYA_DI_MASTER");
  assert.equal(statusSetelahToleransi("AKURAT", null, 30), "AKURAT");
});
