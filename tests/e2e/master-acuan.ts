import type { Page } from "@playwright/test";

/** Skenario lama menguji pencocokan satu arah dengan satu sumber. */
export async function pilihMasterAcuan(page: Page) {
  const dialog = page.getByRole("dialog", { name: "Mulai pencocokan baru" });
  const tambah = dialog.getByRole("button", { name: "Tambahkan Master Acuan" });
  await tambah.click();
  await dialog.getByRole("group", { name: "Pilih master acuan" }).getByRole("button").first().click();
  await tambah.click();
  await dialog.getByRole("checkbox", { name: /Audit 2-Arah/ }).uncheck();
}
