"use client";

import { useRef, useState } from "react";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { Modal } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { api, jumlah } from "@/lib/klien";
import { ambilPembandingB, kirimUlang, type ProgresUlang } from "@/lib/proses-ulang";
import { PemilihMaster } from "@/components/modal/pemilih-master";
import type { Hasil, Master, Sesi, Titik } from "@/lib/tipe";

const BATCH = 2500;

export function DialogProsesUlang({ sesi, masters, onClose, onDone, onGantiFile }: {
  sesi: Sesi;
  masters: Master[];
  onClose: () => void;
  onDone: (id: string) => void;
  onGantiFile: (pengaturan: Sesi) => void;
}) {
  const sufiks = " (versi baru)";
  const [nama, setNama] = useState(sesi.nama.slice(0, 120 - sufiks.length).trimEnd() + sufiks);
  const [toleransi, setToleransi] = useState(String(sesi.toleransi));
  const [masterIds, setMasterIds] = useState(() => [...new Set(sesi.masterIds)].filter((id) => masters.some((m) => m.id === id)).slice(0, 50));
  const [audit, setAudit] = useState(Boolean(sesi.sertakanSisaMaster));
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [dimulai, setDimulai] = useState(false);
  const aktif = useRef(false);
  const pekerjaan = useRef<{ titik: Titik[]; progres: ProgresUlang } | null>(null);
  const terkunci = !!status || dimulai;
  const t = Number(toleransi);
  const valid = !!nama.trim() && !!toleransi.trim() && Number.isFinite(t) && t >= 0 && t <= 10000 && masterIds.length > 0;

  async function proses() {
    if (aktif.current || !valid) return;
    aktif.current = true;
    setError("");
    try {
      if (!pekerjaan.current) {
        setStatus("Membaca Pembanding B tersimpan…");
        const semua: Hasil[] = [];
        const query = new URLSearchParams({ id: sesi.id, limit: String(BATCH) });
        let sumber = sesi;
        do {
          query.set("offset", String(semua.length));
          const data = await api<{ sesi: Sesi; hasil: Hasil[] }>(`/api/sesi?${query}`);
          if (!semua.length) sumber = data.sesi;
          if (!data.hasil.length) break;
          semua.push(...data.hasil);
        } while (semua.length < sumber.total);
        const titik = ambilPembandingB(semua, sumber.totalPembanding || sumber.total);
        if (!titik.length) throw new Error("Tidak ada Pembanding B yang tersimpan.");
        pekerjaan.current = { titik, progres: { offset: 0, batchId: crypto.randomUUID() } };
        setDimulai(true);
      }
      const { titik, progres } = pekerjaan.current;
      const hasil = await kirimUlang(titik, progres, () => crypto.randomUUID(), (batch) => {
        setStatus(`Memproses ${jumlah(progres.offset)} dari ${jumlah(titik.length)} titik B…`);
        return api<Sesi>("/api/cocokkan", {
          method: "POST",
          body: JSON.stringify({ ...batch, nama: nama.trim(), masterIds, toleransi: t, sertakanSisaMaster: audit }),
        });
      });
      onDone(hasil.id);
    } catch (e) {
      const lanjutkan = pekerjaan.current ? " Klik Lanjutkan proses untuk mencoba batch yang sama." : "";
      setError((e as Error).message + lanjutkan);
    } finally {
      aktif.current = false;
      setStatus("");
    }
  }

  return (
    <Modal open onClose={() => !status && onClose()}
      title="Edit dan proses ulang sesi"
      description="Gunakan Pembanding B tersimpan tanpa unggah ulang. Hasil baru masuk ke sesi terpisah."
      footer={<div className="modal-actions">
        <Button variant="secondary" disabled={!!status} onClick={onClose}>Tutup</Button>
        <Button disabled={!!status || !valid} onClick={() => void proses()}>
          {status ? <LoaderCircle className="spin" size={15} /> : <ArrowRight size={15} />}
          {dimulai && !status ? "Lanjutkan proses" : "Proses ulang sesi"}
        </Button>
      </div>}
    >
      <div className="mapping-form">
        <label>Nama sesi<input value={nama} maxLength={120} disabled={terkunci} onChange={(e) => setNama(e.target.value)} /></label>
        <PemilihMaster masters={masters} ids={masterIds} setIds={setMasterIds} terkunci={terkunci} />
        {sesi.masterIds.some((id) => !masters.some((m) => m.id === id)) && <p className="notice">Sebagian Master Acuan lama tidak tersedia. Periksa pilihan sebelum memproses ulang.</p>}
        <label>Toleransi jarak (meter)<input type="number" min="0" max="10000" step="any" value={toleransi} disabled={terkunci} onChange={(e) => setToleransi(e.target.value)} /></label>
        <div className="master-checkboxes"><label><input type="checkbox" checked={audit} disabled={terkunci} onChange={(e) => setAudit(e.target.checked)} /> Sertakan Audit 2-Arah</label></div>
        {!terkunci && <Button variant="secondary" disabled={!valid} onClick={() => onGantiFile({ ...sesi, nama: nama.trim(), masterIds, toleransi: t, sertakanSisaMaster: audit })}>Ganti file atau pemetaan</Button>}
        {status && <p role="status">{status}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        {dimulai && error && <p className="mapping-hint">Jika dialog ditutup, versi yang sudah diproses sebagian mungkin tetap ada di Riwayat.</p>}
      </div>
    </Modal>
  );
}
