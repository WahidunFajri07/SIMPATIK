"use client";
import { useEffect, useState } from "react";
import {
  ArrowDown,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  MapPin,
  MoveUpRight,
  PencilLine,
  X,
} from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { StatusBadge } from "../tabel/laci-tabel";
import { Button } from "../ui/button";
import { api, kirim, meter } from "@/lib/klien";
import { LABEL_KEPUTUSAN, type Hasil, type Keputusan } from "@/lib/tipe";

export function KartuInspeksi({
  hasil: h,
  onClose,
  onUpdate,
  focus,
  onMapFocus,
  onBersih,
  index,
  total,
  onNavigate,
  latihan = false,
}: {
  hasil: Hasil;
  onClose: () => void;
  onUpdate: (h: Hasil) => void;
  focus: "A" | "B";
  onMapFocus: (focus: "A" | "B") => void;
  onBersih: () => void;
  index: number;
  total: number;
  onNavigate: (step: -1 | 1) => void;
  latihan?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const hanyaMaster = h.status === "HANYA_DI_MASTER";
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [custom, setCustom] = useState(false),
    [x, setX] = useState(""),
    [y, setY] = useState(""),
    [catatan, setCatatan] = useState(""),
    [savingNote, setSavingNote] = useState(false);

  useEffect(() => {
    setCustom(false);
    setError("");
    setX(String(h.hasilX ?? h.bx));
    setY(String(h.hasilY ?? h.by));
    setCatatan(h.catatanManual ?? "");
  }, [h.id]);

  useEffect(() => {
    const pindah = (event: KeyboardEvent) => {
      if (!event.altKey || !["ArrowLeft", "ArrowRight"].includes(event.key))
        return;
      const target = event.target as HTMLElement | null;
      if (target?.matches("input, textarea, select")) return;
      event.preventDefault();
      onNavigate(event.key === "ArrowLeft" ? -1 : 1);
    };
    window.addEventListener("keydown", pindah);
    return () => window.removeEventListener("keydown", pindah);
  }, [onNavigate]);

  async function simpanCatatan() {
    setError("");
    setSavingNote(true);
    if (latihan) {
      onUpdate({ ...h, catatanManual: catatan.trim() || null });
      setSavingNote(false);
      return;
    }
    try {
      const updated = await api<Hasil>("/api/konfirmasi", {
        method: "PATCH",
        body: JSON.stringify({
          id: h.id,
          sesiId: h.sesiId,
          catatanManual: catatan.trim() || null,
        }),
      });
      onUpdate(updated);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSavingNote(false);
    }
  }

  async function confirm(keputusan: Keputusan) {
    setError("");
    if (
      keputusan === "PAKAI_KOORDINAT_BARU" &&
      (!x.trim() ||
        !y.trim() ||
        !Number.isFinite(Number(x)) ||
        !Number.isFinite(Number(y)))
    ) {
      setError("Isi koordinat baru yang valid.");
      return;
    }
    setBusy(true);
    if (latihan) {
      onUpdate({
        ...h,
        keputusan,
        catatanManual: catatan.trim() || null,
        hasilX: keputusan === "PAKAI_KOORDINAT_MASTER" ? h.ax : keputusan === "PAKAI_KOORDINAT_BARU" ? Number(x) : h.bx,
        hasilY: keputusan === "PAKAI_KOORDINAT_MASTER" ? h.ay : keputusan === "PAKAI_KOORDINAT_BARU" ? Number(y) : h.by,
      });
      setBusy(false);
      return;
    }
    try {
      const updated = await kirim<Hasil>("/api/konfirmasi", {
        id: h.id,
        sesiId: h.sesiId,
        keputusan,
        catatanManual: catatan.trim() || null,
        ...(keputusan === "PAKAI_KOORDINAT_BARU"
          ? { x: Number(x), y: Number(y) }
          : {}),
      });
      onUpdate(updated);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <motion.aside
      className="inspection-card"
      initial={reduceMotion ? false : { opacity: 0, x: 28 }}
      animate={{ opacity: 1, x: 0 }}
      exit={reduceMotion ? undefined : { opacity: 0, x: 28 }}
      transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 310, damping: 30 }}
      aria-label="Inspeksi titik"
    >
      <header className="inspection-panel-header">
        <div>
          <span className="eyebrow">INSPEKSI TITIK</span>
          <h2>{h.deskripsiB || h.deskripsiA || "Titik tanpa deskripsi"}</h2>
          <div className="inspection-meta">
            <StatusBadge status={h.status} />
            {!hanyaMaster && <span className="mono">{meter(h.jarak)} m</span>}
          </div>
        </div>
        <div className="inspection-header-actions">
          <button className="inspection-clean-toggle" onClick={onBersih} aria-label="Peta bersih">
            <MapPin size={14} /> <span>Peta bersih</span>
          </button>
          <button className="icon-btn" onClick={onClose} aria-label="Tutup inspeksi">
            <X size={16} />
          </button>
        </div>
      </header>

      {latihan && <div className="notice" role="status">Mode latihan — keputusan dan catatan tidak disimpan.</div>}
      <div className="inspection-panel-body">
        <div className="compare-point">
          <span className="point-letter master-letter">A</span>
          <div>
            <small>DATA MASTER</small>
            <strong>{h.deskripsiA || "Tidak ditemukan"}</strong>
            <span>{h.sumber || "Tidak ada sumber yang cocok"}</span>
            <div className="coordinate-pair">
              <span><i>X</i>{h.ax?.toFixed(6) ?? "—"}</span>
              <span><i>Y</i>{h.ay?.toFixed(6) ?? "—"}</span>
            </div>
          </div>
        </div>

        {hanyaMaster ? <p className="mapping-hint">Titik ini tidak muncul pada data Pembanding B.</p> : <>
        <div className="distance-line">
          <span /><ArrowDown size={13} /><b>{meter(h.jarak)} <small>meter</small></b><span />
        </div>

        {h.ax !== null && h.ay !== null && (
          <div className="map-focus-switch" aria-label="Fokus lokasi peta">
            <div>
              <small>LOKASI DI PETA</small>
              <strong>{focus === "A" ? "Titik A · Master" : "Titik B · Tinjauan"}</strong>
            </div>
            <button
              type="button"
              onClick={() => onMapFocus(focus === "A" ? "B" : "A")}
              aria-label={focus === "A" ? "Kembali ke titik B tinjauan" : "Lihat titik A master"}
              data-tutorial="fokus-a"
            >
              <MapPin size={14} />{focus === "A" ? "Kembali ke titik B" : "Lihat titik A"}
            </button>
          </div>
        )}

        <div className="compare-point">
          <span className="point-letter review-letter">B</span>
          <div>
            <small>DATA TINJAUAN</small>
            <strong>{h.deskripsiB || "Tanpa deskripsi"}</strong>
            <span>{h.deskripsiB ? "Data lapangan asli" : "Identitas dapat diambil dari master"}</span>
            <div className="coordinate-pair">
              <span><i>X</i>{h.bx?.toFixed(6) ?? "—"}</span>
              <span><i>Y</i>{h.by?.toFixed(6) ?? "—"}</span>
            </div>
          </div>
        </div>

        </>}
        <div className="manual-note-editor">
          <label htmlFor="catatan-manual">Keterangan (opsional — untuk export)</label>
          <textarea
            id="catatan-manual"
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
            placeholder="Tambahkan catatan untuk hasil export…"
            rows={3}
            disabled={savingNote || busy}
          />
          <Button variant="secondary" disabled={savingNote || busy} onClick={() => void simpanCatatan()}>
            {savingNote ? "Menyimpan…" : "Simpan keterangan"}
          </Button>
        </div>

        {h.catatanManual && (
          <div className="confirmation-saved"><CheckCheck size={15} /><div><strong>Keterangan manual</strong><span>{h.catatanManual}</span></div></div>
        )}
        {h.keputusan !== "BELUM_DITINJAU" && (
          <div className="confirmation-saved"><CheckCheck size={15} /><div><strong>{LABEL_KEPUTUSAN[h.keputusan]}</strong><span>{h.hasilDeskripsi} · {h.hasilX?.toFixed(6)}, {h.hasilY?.toFixed(6)}</span></div></div>
        )}
        {custom && (
          <div className="custom-coordinates">
            <div className="form-grid">
              <label>Longitude baru<input aria-label="Longitude baru" value={x} onChange={(e) => setX(e.target.value)} type="number" step="any" min="-180" max="180" /></label>
              <label>Latitude baru<input aria-label="Latitude baru" value={y} onChange={(e) => setY(e.target.value)} type="number" step="any" min="-90" max="90" /></label>
            </div>
            <Button disabled={busy} onClick={() => void confirm("PAKAI_KOORDINAT_BARU")}>Simpan koordinat baru</Button>
          </div>
        )}
        {error && <div className="error" role="alert">{error}</div>}
      </div>

      <footer className="inspection-panel-footer">
        <div className="inspection-actions">
          {h.status === "KANDIDAT_LOKASI_TERDEKAT" && (
            <Button disabled={busy} onClick={() => void confirm("TERIMA_DESKRIPSI_MASTER")}><Check size={15} /> Terima deskripsi master</Button>
          )}
          {!hanyaMaster && h.ax !== null && (
            <Button variant={h.status === "PERLU_KOREKSI_JARAK" ? "primary" : "secondary"} disabled={busy} onClick={() => void confirm("PAKAI_KOORDINAT_MASTER")}><MapPin size={14} /> Pakai koordinat master</Button>
          )}
          <Button variant={h.status === "AKURAT" || hanyaMaster ? "primary" : "secondary"} disabled={busy} data-tutorial="konfirmasi" onClick={() => void confirm("TERKONFIRMASI_VALID")}><Check size={14} /> {hanyaMaster ? "Konfirmasi titik Master valid" : "Konfirmasi titik B valid"}</Button>
          {!hanyaMaster && <button className="custom-coordinate-toggle" onClick={() => setCustom(!custom)} disabled={busy}><PencilLine size={12} /> Gunakan koordinat baru <MoveUpRight size={12} /></button>}
          {busy && <span className="saving"><LoaderCircle size={13} className="spin" /> Menyimpan keputusan…</span>}
        </div>
        <nav className="inspection-navigator" aria-label="Navigasi hasil audit">
          <button type="button" onClick={() => onNavigate(-1)} aria-label="Sebelumnya"><ChevronLeft size={16} /> Sebelumnya</button>
          <button type="button" className="inspection-index" aria-label={`${index + 1} / ${total}`}>{index + 1} / {total}</button>
          <button type="button" onClick={() => onNavigate(1)} aria-label="Berikutnya">Berikutnya <ChevronRight size={16} /></button>
        </nav>
      </footer>
    </motion.aside>
  );
}
