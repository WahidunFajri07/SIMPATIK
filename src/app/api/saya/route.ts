import { endpoint, json } from "@/lib/api";
import { pengguna } from "@/lib/auth";

export const GET = endpoint(async () => {
  const me = await pengguna();
  return json({ email: me?.email ?? null });
});
