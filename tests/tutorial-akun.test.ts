import assert from "node:assert/strict";
import test from "node:test";
import { tutorialStorageKey, tutorialSudahDilihat, tandaiTurSelesai } from "../src/lib/tutorial";

test("status tutorial dipisah per identitas akun", () => {
  assert.equal(tutorialStorageKey("a@example.com"), "simpatik:tutorial:v2:a%40example.com");
  assert.notEqual(tutorialStorageKey("a@example.com"), tutorialStorageKey("b@example.com"));
});

test("fallback storage terblokir tidak menyembunyikan tutorial akun lain", () => {
  Object.defineProperty(globalThis, "localStorage", { configurable: true, get() { throw new Error("blocked"); } });
  assert.equal(tutorialSudahDilihat("akun-a"), false);
  tandaiTurSelesai("akun-a");
  assert.equal(tutorialSudahDilihat("akun-a"), true);
  assert.equal(tutorialSudahDilihat("akun-b"), false);
});

test("status global lama tidak diwariskan ke akun baru", () => {
  const data = new Map([["simpatik:tutorial:v2", "selesai"]]);
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  } });
  assert.equal(tutorialSudahDilihat("baru-a"), false);
  tandaiTurSelesai("baru-a");
  assert.equal(data.get(tutorialStorageKey("baru-a")), "selesai");
  assert.equal(tutorialSudahDilihat("baru-b"), false);
  tandaiTurSelesai("");
  assert.equal(data.has(tutorialStorageKey("")), false);
});
