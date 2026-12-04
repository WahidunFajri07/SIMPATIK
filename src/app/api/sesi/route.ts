import { endpoint, json, uuid, body, ApiError } from "@/lib/api";
import { z } from "zod";
import { daftarSesi, bacaHasil, ubahSesi, ubahToleransiSesi, hapusSesiBanyak } from "@/lib/repositori";
export const GET = endpoint(async (req) => {
  const q = new URL(req.url).searchParams;
  const id = q.get("id");
  if (!id) return json({ sesi: await daftarSesi() });
  uuid.parse(id);
  const offset = Number(q.get("offset") ?? 0),
    limit = Number(q.get("limit") ?? 1000),
    belum = q.get("belum") === "1";
  if (
    !Number.isInteger(offset) ||
    offset < 0 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 2500
  )
    throw new ApiError("Paginasi tidak valid.");
  const sesi = (await daftarSesi()).find((s) => s.id === id);
  if (!sesi) throw new ApiError("Sesi tidak ditemukan.", 404);
  return json({ sesi, hasil: await bacaHasil(id, offset, limit, belum) });
});
export const PATCH = endpoint(async (req) => {
  const i = await body(
    req,
    z.union([
      z.strictObject({ id: uuid, nama: z.string().trim().min(1).max(120) }),
      z.strictObject({ id: uuid, toleransi: z.number().finite().min(0).max(10000) }),
    ]),
  );
  return json("nama" in i ? await ubahSesi(i.id, i.nama) : await ubahToleransiSesi(i.id, i.toleransi));
});
export const DELETE = endpoint(async (req) => {
  const queryId = new URL(req.url).searchParams.get("id");
  const ids = queryId
    ? [uuid.parse(queryId)]
    : (await body(
        req,
        z.object({
          ids: z.array(uuid).min(1).max(100),
        }),
      )).ids;
  if (new Set(ids).size !== ids.length)
    throw new ApiError("ID sesi tidak boleh duplikat.");
  await hapusSesiBanyak(ids);
  return json({ ok: true });
});
