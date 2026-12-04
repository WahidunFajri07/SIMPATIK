const KUNCI_LAMA = "simpatik:tutorial:v2";
/** Fallback sesi halaman bila localStorage diblokir; tetap dipisah per akun. */
const selesaiDiTab = new Set<string>();

export function tutorialStorageKey(email: string) {
  const akun = email.trim().toLowerCase();
  return akun ? `${KUNCI_LAMA}:${encodeURIComponent(akun)}` : KUNCI_LAMA;
}

export function tutorialSudahDilihat(email = "") {
  const key = tutorialStorageKey(email);
  if (selesaiDiTab.has(key)) return true;
  try { return localStorage.getItem(key) === "selesai"; }
  catch { return false; }
}

export function tandaiTurSelesai(email = "") {
  const key = tutorialStorageKey(email);
  selesaiDiTab.add(key);
  try { localStorage.setItem(key, "selesai"); } catch { /* Memori tab tetap tersedia. */ }
}

export function mulaiUlangTutorial(email = "") {
  const key = tutorialStorageKey(email);
  selesaiDiTab.delete(key);
  try { localStorage.removeItem(key); } catch { /* Memori tab tetap tersedia. */ }
}