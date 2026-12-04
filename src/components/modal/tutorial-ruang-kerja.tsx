"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Hasil, Master, Sesi } from "@/lib/tipe";
export { tutorialSudahDilihat, tandaiTurSelesai, mulaiUlangTutorial } from "@/lib/tutorial";

export const langkahTur = [
  ["sesi-baru", "Mulai sesi", "Klik Sesi baru untuk membuka impor latihan."],
  ["contoh", "Muat Pembanding B", "Klik Muat contoh latihan. Saat bekerja, pilih file Excel atau CSV Anda sendiri."],
  ["master-acuan", "Buka Master Acuan", "Klik Tambahkan Master Acuan untuk melihat daftar sumber."],
  ["opsi-master", "Pilih sumber", "Klik Master latihan. Pada sesi biasa, Anda bisa memilih lebih dari satu sumber."],
  ["pemetaan", "Periksa pemetaan", "Pastikan X memakai Longitude dan Y memakai Latitude. Toleransi bisa diatur di atasnya."],
  ["cocokkan", "Jalankan latihan", "Klik Mulai pencocokan. Data contoh tidak disimpan ke Gudang Master atau Riwayat."],
  ["tabel", "Tinjau hasil", "Klik baris hasil untuk membuka inspeksi dan melihat posisi B di peta."],
  ["fokus-a", "Lacak Master", "Klik tombol fokus A pada inspeksi untuk memindahkan peta ke titik Master."],
  ["konfirmasi", "Buat keputusan", "Klik Konfirmasi titik B valid. Keputusan latihan hanya berlaku di layar ini."],
  ["ekspor", "Buka ekspor", "Klik Ekspor hasil untuk melihat format dan filter yang tersedia."],
  ["format", "Pilih format hasil", "Coba pilihan format. Unduhan dinonaktifkan untuk sesi latihan."],
] as const;

export const masterLatihan: Master = {
  id: "master-latihan", nama: "Master latihan", kategori: "TRAFO", file: "latihan.csv", total: 1, dibuat: "2026-01-01T00:00:00Z",
};
export const sesiLatihan: Sesi = {
  id: "sesi-latihan", nama: "Sesi latihan · tidak tersimpan", toleransi: 15, masterIds: [masterLatihan.id],
  total: 1, akurat: 1, tinjau: 0, dikonfirmasi: 0, dibuat: masterLatihan.dibuat,
};
export const hasilLatihan: Hasil = {
  id: "hasil-latihan", sesiId: sesiLatihan.id, masterId: "titik-latihan", deskripsiA: "LATIHAN-01", deskripsiB: "LATIHAN-01",
  sumber: masterLatihan.nama, ax: 107.605, ay: -6.91, bx: 107.6051, by: -6.91,
  status: "AKURAT", jarak: 11, hasilX: null, hasilY: null, hasilDeskripsi: null, catatanManual: null, keputusan: "BELUM_DITINJAU",
};

export function TutorialRuangKerja({ indeks, inline = false, onClose, onNext }: {
  indeks: number;
  inline?: boolean;
  onClose: () => void;
  onNext: () => void;
}) {
  const [area, setArea] = useState<DOMRect | null>(null);
  const [target, title, text] = langkahTur[indeks];
  const selesai = indeks === langkahTur.length - 1;
  useEffect(() => {
    let aktif: Element | undefined;
    let frame = 0;
    let terakhir: string | undefined;
    function ukur() {
      const el = Array.from(document.querySelectorAll(`[data-tutorial="${target}"]`)).find((n) => n.getClientRects().length > 0);
      if (aktif !== el) {
        aktif?.removeAttribute("data-tour-active");
        aktif = el;
        aktif?.setAttribute("data-tour-active", "");
        if (inline) aktif?.scrollIntoView({ block: "nearest" });
      }
      if (!inline) {
        const rect = el?.getBoundingClientRect() ?? null;
        const next = rect ? `${rect.top}:${rect.left}:${rect.width}:${rect.height}` : "";
        if (next !== terakhir) {
          terakhir = next;
          setArea(rect);
        }
      }
    }
    function jadwal() { cancelAnimationFrame(frame); frame = requestAnimationFrame(ukur); }
    ukur();
    const observer = new MutationObserver(jadwal);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", jadwal);
    window.addEventListener("scroll", jadwal, true);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      aktif?.removeAttribute("data-tour-active");
      window.removeEventListener("resize", jadwal);
      window.removeEventListener("scroll", jadwal, true);
    };
  }, [inline, target]);
  const dekatAtas = area && area.top < 150;
  return (
    <aside className={inline ? "guided-tour-inline" : "guided-tour"} aria-label="Tur interaktif Ruang Kerja">
      {!inline && area && <div className="guided-tour-spotlight" aria-hidden="true" style={{ top: area.top - 5, left: area.left - 5, width: area.width + 10, height: area.height + 10 }} />}
      <div className="guided-tour-card" style={!inline && dekatAtas ? { top: area.bottom + 16, bottom: "auto" } : undefined}>
        <div aria-live="polite">
          <span className="eyebrow">TUR PANDUAN · {indeks + 1} dari {langkahTur.length}</span>
          <h2>{title}</h2><p>{text}</p>
        </div>
        <div className="guided-tour-actions">
          <Button variant={selesai ? "primary" : "secondary"} onClick={onClose}>{selesai ? "Selesai" : "Lewati"}</Button>
          {target === "pemetaan" && <Button onClick={onNext}>Lanjut</Button>}
        </div>
      </div>
    </aside>
  );
}
