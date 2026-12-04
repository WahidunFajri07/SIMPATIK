import type { Titik } from "./tipe";

const BATCH = 2500;

type BarisB = {
  status: string;
  deskripsiB: string | null;
  bx: number | null;
  by: number | null;
  hasilX?: number | null;
};

export function ambilPembandingB(rows: BarisB[], totalPembanding: number): Titik[] {
  const review = rows.filter((h) => h.status !== "HANYA_DI_MASTER");
  if (
    review.length !== totalPembanding ||
    review.some((h) => h.bx === null || h.by === null)
  ) throw new Error("Data Pembanding B tersimpan tidak lengkap. Unggah ulang file sumber untuk sesi ini.");
  return review.map((h) => ({ deskripsi: h.deskripsiB ?? "", x: h.bx!, y: h.by! }));
}

export type ProgresUlang = {
  offset: number;
  batchId: string;
  sesiId?: string;
};

export async function kirimUlang<T extends { id: string }>(
  titik: Titik[],
  progres: ProgresUlang,
  batchIdBaru: () => string,
  kirim: (input: { sesiId?: string; batchId: string; titik: Titik[]; final: boolean }) => Promise<T>,
): Promise<T> {
  let result: T | undefined;
  while (progres.offset < titik.length) {
    const batch = titik.slice(progres.offset, progres.offset + BATCH);
    result = await kirim({
      ...(progres.sesiId ? { sesiId: progres.sesiId } : {}),
      batchId: progres.batchId,
      titik: batch,
      final: progres.offset + batch.length >= titik.length,
    });
    progres.sesiId = result.id;
    progres.offset += batch.length;
    progres.batchId = batchIdBaru();
  }
  if (!result) throw new Error("Tidak ada Pembanding B untuk diproses ulang.");
  return result;
}
