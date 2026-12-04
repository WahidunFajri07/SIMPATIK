"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  FileSpreadsheet,
  UploadCloud,
  ArrowRight,
  Check,
  LoaderCircle,
  Download,
} from "lucide-react";
import { Modal } from "../ui/dialog";
import { PemilihMaster } from "./pemilih-master";
import { Button } from "../ui/button";
import { petakanBaris } from "@/lib/bersihkan-data";
import { kirim, jumlah } from "@/lib/klien";
import type { Master, Sesi } from "@/lib/tipe";
type Buku = {
  sheets: string[];
  sheet: string;
  headers: string[];
  rows: Record<string, unknown>[];
  nomorBaris: number[];
};
export function PetakanKolom({
  open,
  onClose,
  mode,
  masters = [],
  masterTerpilih = [],
  sesiAwal,
  latihan,
  panduan,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  mode: "master" | "tinjauan";
  masters?: Master[];
  masterTerpilih?: string[];
  sesiAwal?: Sesi;
  latihan?: { contoh: Sesi; onStep: (target: string) => void };
  panduan?: React.ReactNode;
  onDone: (result: Master | Sesi, catatan?: string) => void;
}) {
  const worker = useRef<Worker | null>(null),
    inputRef = useRef<HTMLInputElement>(null),
    masalahRef = useRef<HTMLDivElement>(null);
  const lanjut = useRef<{
    fingerprint: string;
    offset: number;
    id?: string;
    batchId: string;
  } | null>(null);
  const [buku, setBuku] = useState<Buku | null>(null),
    [file, setFile] = useState(""),
    [nama, setNama] = useState(""),
    [kategori, setKategori] = useState("TRAFO"),
    [masterIds, setMasterIds] = useState<string[]>([]),
    [toleransi, setToleransi] = useState("15");
  const [mapping, setMapping] = useState({ deskripsi: "", x: "", y: "" }),
    [pilihanAudit, setPilihanAudit] = useState<boolean | null>(null),
    [busy, setBusy] = useState(false),
    [parsing, setParsing] = useState(false),
    [progress, setProgress] = useState(0),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [koreksi, setKoreksi] = useState<
    Record<number, Partial<typeof mapping>>
  >({});
  const [diperbaiki, setDiperbaiki] = useState<number[]>([]);
  const hasilPemetaan = useMemo(() => {
    if (
      !buku ||
      !mapping.x ||
      !mapping.y ||
      mapping.x === mapping.y ||
      [mapping.x, mapping.y].includes(mapping.deskripsi) ||
      (mode === "master" && !mapping.deskripsi)
    )
      return null;
    return petakanBaris(buku.rows, mapping, mode === "master", buku.nomorBaris);
  }, [buku, mapping, mode]);
  const masterDipilih = masters.filter((m) => masterIds.includes(m.id));
  const totalMasterAcuan = masterDipilih.reduce((n, m) => n + m.total, 0);
  const terkunci = busy || !!lanjut.current;
  const totalBarisB = hasilPemetaan?.titik.length ?? 0;
  const auditDisarankan = masterIds.length > 0 && totalBarisB > 0 && totalMasterAcuan <= Math.max(totalBarisB * 2, totalBarisB + 2000);
  const sertakanSisaMaster = pilihanAudit ?? auditDisarankan;
  useEffect(() => {
    if (!open) return;
    lanjut.current = null;
    setBuku(null);
    setFile("");
    setNama(sesiAwal?.nama ?? "");
    setToleransi(String(sesiAwal?.toleransi ?? 15));
    setError("");
    setNotice("");
    setProgress(0);
    setBusy(false);
    setParsing(false);
    setKoreksi({});
    setDiperbaiki([]);
    setMasterIds([...new Set(sesiAwal?.masterIds ?? masterTerpilih)].filter((id) => masters.some((m) => m.id === id)).slice(0, 50));
    setPilihanAudit(sesiAwal ? Boolean(sesiAwal.sertakanSisaMaster) : null);
    if (latihan) return;
    const w = new Worker("/pekerja-excel.js");
    worker.current = w;
    w.onmessage = ({ data }) => {
      setParsing(false);
      if (data.error) {
        setError(data.error);
        return;
      }
      setBuku(data);
      setKoreksi({});
      setDiperbaiki([]);
      setError("");
      setNotice("");
      const guess = (regex: RegExp) =>
        data.headers.find((h: string) => regex.test(h)) ?? "";
      setMapping({
        deskripsi: guess(/deskripsi|kode|nama|^id$|description/i),
        x: guess(/longitude|bujur|^x$|koordinat.?x|^lon$|^lng$/i),
        y: guess(/latitude|lintang|^y$|koordinat.?y|^lat$/i),
      });
    };
    w.onerror = () => {
      setParsing(false);
      setError("Parser gagal dimuat. Muat ulang halaman dan coba kembali.");
    };
    return () => {
      w.terminate();
      worker.current = null;
    };
    // A snapshot of master choices is taken each time the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  function pilihFile(f: File | undefined) {
    if (!f) return;
    if (lanjut.current) {
      setError(
        "Impor sudah dimulai. Lanjutkan batch yang gagal atau tutup dialog sebelum mengganti berkas.",
      );
      return;
    }
    setError("");
    setNotice("");
    if (!/\.(csv|xlsx|xls)$/i.test(f.name)) {
      setError("Pilih file .csv, .xlsx, atau .xls.");
      return;
    }
    if (f.size > 50 * 1024 * 1024) {
      setError("Ukuran file maksimal 50 MB.");
      return;
    }
    setBuku(null);
    setFile(f.name);
    if (!sesiAwal) setNama(f.name.replace(/\.[^.]+$/, "").replace(/_/g, " "));
    setParsing(true);
    worker.current?.postMessage({ file: f });
  }
  function terapkanKoreksi(index: number, baris: number) {
    if (!buku || busy || lanjut.current) return;
    const row = { ...buku.rows[index] };
    for (const key of ["deskripsi", "x", "y"] as const) {
      if (mapping[key] && koreksi[index]?.[key] !== undefined)
        row[mapping[key]] = koreksi[index][key];
    }
    const hasil = petakanBaris([row], mapping, mode === "master", [baris]);
    if (hasil.errors.length) {
      setError(hasil.errors[0]);
      return;
    }
    setBuku({
      ...buku,
      rows: buku.rows.map((r, i) => (i === index ? row : r)),
    });
    setKoreksi((sebelumnya) => {
      const baru = { ...sebelumnya };
      delete baru[index];
      return baru;
    });
    const selesai = [...new Set([...diperbaiki, index])];
    setDiperbaiki(selesai);
    setError("");
    setNotice(
      `${jumlah(selesai.length)} baris sudah dikoreksi. Data siap diperiksa kembali.`,
    );
  }
  async function simpan() {
    if (!buku) return;
    setError("");
    setNotice("");
    if (!nama.trim()) {
      setError("Isi nama data terlebih dahulu.");
      return;
    }
    if (
      !mapping.x ||
      !mapping.y ||
      mapping.x === mapping.y ||
      [mapping.x, mapping.y].includes(mapping.deskripsi)
    ) {
      setError("Pilih kolom X dan Y yang berbeda dari kolom deskripsi.");
      return;
    }
    if (mode === "master" && !mapping.deskripsi) {
      setError("Master memerlukan kolom deskripsi.");
      return;
    }
    if (mode === "tinjauan" && !masterIds.length) {
      setError("Pilih minimal satu master acuan.");
      return;
    }
    const t = Number(toleransi);
    if (
      mode === "tinjauan" &&
      (!toleransi.trim() ||
        !Number.isFinite(t) ||
        t < 0 ||
        t > 10000)
    ) {
      setError("Pilih master dan toleransi antara 0–10.000 meter.");
      return;
    }
    const mapped =
      hasilPemetaan ??
      petakanBaris(buku.rows, mapping, mode === "master", buku.nomorBaris);
    if (mapped.errors.length) {
      setError(
        `${jumlah(mapped.errors.length)} baris perlu diperbaiki. Koreksi nilainya pada bagian Pemeriksaan data.`,
      );
      masalahRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
      return;
    }
    if (!mapped.titik.length) {
      setError("Tidak ada data untuk diproses.");
      return;
    }
    if (latihan) {
      onDone({ ...latihan.contoh, nama: nama.trim(), masterIds, toleransi: t, sertakanSisaMaster });
      return;
    }
    const catatan = [
      diperbaiki.length
        ? `${jumlah(diperbaiki.length)} baris dikoreksi sebelum diproses.`
        : "",
      mapped.ditukar
        ? `${jumlah(mapped.ditukar)} koordinat X/Y tertukar dan sudah diperbaiki otomatis.`
        : "",
    ]
      .filter(Boolean)
      .join(" ");
    if (catatan) setNotice(catatan);
    setBusy(true);
    const fingerprint = JSON.stringify({
      file,
      sheet: buku.sheet,
      nama,
      kategori,
      masterIds,
      toleransi,
      mapping,
      sertakanSisaMaster,
    });
    if (lanjut.current && lanjut.current.fingerprint !== fingerprint) {
      setBusy(false);
      setError(
        "Pengaturan berubah setelah impor dimulai. Tutup dialog dan periksa data parsial sebelum memulai impor baru.",
      );
      return;
    }
    const state = (lanjut.current ??= {
      fingerprint,
      offset: 0,
      batchId: crypto.randomUUID(),
    });
    setProgress(Math.round((state.offset / mapped.titik.length) * 100));
    let id: string | undefined = state.id;
    let result: Master | Sesi | undefined;
    try {
      for (let i = state.offset; i < mapped.titik.length; i += 2500) {
        const titik = mapped.titik.slice(i, i + 2500),
          batchId = state.batchId;
        const payload =
          mode === "master"
            ? { id, nama: nama.trim(), kategori, file, titik, batchId }
            : {
                sesiId: id,
                nama: nama.trim(),
                masterIds,
                toleransi: t,
                titik,
                batchId,
                sertakanSisaMaster,
                final: i + titik.length >= mapped.titik.length,
              };
        // A retry reuses its idempotency key, so a lost response cannot duplicate rows.
        try {
          result = await kirim<Master | Sesi>(
            mode === "master" ? "/api/master" : "/api/cocokkan",
            payload,
          );
        } catch (e) {
          if ((e as Error).message === "Failed to fetch")
            result = await kirim<Master | Sesi>(
              mode === "master" ? "/api/master" : "/api/cocokkan",
              payload,
            );
          else throw e;
        }
        id = result.id;
        state.id = id;
        state.offset = Math.min(i + 2500, mapped.titik.length);
        state.batchId = crypto.randomUUID();
        setProgress(
          Math.round(
            (Math.min(i + 2500, mapped.titik.length) / mapped.titik.length) *
              100,
          ),
        );
      }
      if (result) {
        onDone(result, catatan || undefined);
        onClose();
      }
    } catch (e) {
      setError(
        `${(e as Error).message} Klik tombol proses kembali untuk melanjutkan batch yang sama tanpa menduplikasi data.`,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      open={open}
      onClose={() => {
        if (!busy && !parsing) onClose();
      }}
      title={
        mode === "master"
          ? "Tambahkan sumber master"
          : sesiAwal
            ? "Proses ulang sesi"
            : "Mulai pencocokan baru"
      }
      description={
        mode === "master"
          ? "Unggah sumber acuan, lalu tentukan kolom koordinatnya."
          : sesiAwal
            ? "Unggah ulang data pembanding untuk membuat versi baru tanpa mengubah sesi lama."
            : "Cocokkan data lapangan dengan satu atau beberapa sumber master."
      }
      footer={
        <div className="modal-actions">
          <Button
            variant="secondary"
            disabled={busy || parsing}
            onClick={onClose}
          >
            Batal
          </Button>
          <Button
            data-tutorial="cocokkan"
            disabled={!buku || busy || parsing}
            onClick={() => void simpan()}
          >
            {busy ? (
              <LoaderCircle className="spin" size={15} />
            ) : progress === 100 ? (
              <Check size={15} />
            ) : null}
            {mode === "master" ? "Simpan master" : sesiAwal ? "Proses ulang sesi" : "Mulai pencocokan"}
            <ArrowRight size={15} />
          </Button>
        </div>
      }
    >
      {panduan}
      <div className="import-steps">
        <span className="done">
          01 <b>Unggah file</b>
        </span>
        <i />
        <span className={buku ? "done" : ""}>
          02 <b>Petakan kolom</b>
        </span>
        <i />
        <span>
          03 <b>{mode === "master" ? "Simpan" : "Cocokkan"}</b>
        </span>
      </div>
      {latihan ? <Button variant="secondary" data-tutorial="contoh" disabled={!!buku} onClick={() => {
        const headers = ["Deskripsi", "Longitude", "Latitude"];
        setBuku({ sheets: ["Latihan"], sheet: "Latihan", headers, rows: [{ Deskripsi: "LATIHAN-01", Longitude: 107.6051, Latitude: -6.91 }], nomorBaris: [2] });
        setMapping({ deskripsi: headers[0], x: headers[1], y: headers[2] });
        setNama(latihan.contoh.nama);
        latihan.onStep("contoh");
      }}>Muat contoh latihan</Button> : <>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.xlsx,.xls"
        hidden
        aria-label="Pilih file data"
        disabled={busy || parsing}
        onChange={(e) => pilihFile(e.target.files?.[0])}
      />
      <button
        className={`upload-area ${file ? "has-file" : ""}`}
        disabled={busy || parsing}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (!busy && !parsing) pilihFile(e.dataTransfer.files[0]);
        }}
      >
        {parsing ? (
          <LoaderCircle className="spin" size={28} />
        ) : file ? (
          <FileSpreadsheet size={28} />
        ) : (
          <UploadCloud size={30} />
        )}
        <strong>
          {parsing
            ? "Membaca sheet…"
            : file || "Tarik file ke sini, atau pilih file"}
        </strong>
        <span>
          {buku
            ? `${jumlah(buku.rows.length)} baris · ${buku.headers.length} kolom`
            : "Excel / CSV · Maks. 50 MB · 100.000 baris"}
        </span>
      </button>
      {!buku && !parsing && (
        <a
          href={
            mode === "master"
              ? "/contoh/Simulasi_Multi_Sheet.xlsx"
              : "/contoh/Data_Tinjauan_Campuran.csv"
          }
          download
          className="sample-link"
        >
          <Download size={13} /> Unduh data contoh{" "}
          {mode === "master" ? "multi-sheet" : "tinjauan"}
        </a>
      )}
      </>}
      {buku && (
        <div className="mapping-form">
          <div className="form-grid">
            <label>
              Nama {mode === "master" ? "master" : "sesi"}
              <input
                value={nama}
                maxLength={120}
                disabled={busy}
                onChange={(e) => setNama(e.target.value)}
              />
            </label>
            <label>
              Sheet
              <select
                value={buku.sheet}
                disabled={busy || parsing}
                onChange={(e) => {
                  setParsing(true);
                  setError("");
                  setNotice("");
                  worker.current?.postMessage({ sheet: e.target.value });
                }}
              >
                {buku.sheets.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>
          {mode === "master" ? (
            <label>
              Kategori
              <select
                value={kategori}
                disabled={busy}
                onChange={(e) => setKategori(e.target.value)}
              >
                {["TRAFO", "DIL", "PRABAYAR", "PASCABAYAR", "LAINNYA"].map(
                  (s) => (
                    <option key={s}>{s}</option>
                  ),
                )}
              </select>
            </label>
          ) : (
            <>
              <PemilihMaster masters={masters} ids={masterIds} setIds={setMasterIds} terkunci={terkunci}
                onBuka={latihan ? () => latihan.onStep("opsi-master") : undefined}
                onTambah={latihan ? () => latihan.onStep("pemetaan") : undefined}
              />
              <label>
                Toleransi jarak (meter)
                <input
                  type="number"
                  min="0"
                  max="10000"
                  step="0.1"
                  value={toleransi}
                  disabled={busy}
                  onChange={(e) => setToleransi(e.target.value)}
                />
              </label>
              <div className="master-checkboxes">
                <label>
                  <input
                    type="checkbox"
                    checked={sertakanSisaMaster}
                    disabled={busy || !!lanjut.current}
                    aria-describedby="audit-hint"
                    onChange={(e) => setPilihanAudit(e.target.checked)}
                  />
                  <span>Sertakan titik Master yang tidak ada di data pembanding (Audit 2-Arah)</span>
                </label>
                <p className="mapping-hint" id="audit-hint">
                  Master Acuan: {jumlah(totalMasterAcuan)} · Pembanding B: {jumlah(totalBarisB)}. {totalBarisB === 0
                    ? "Petakan kolom untuk melihat saran audit."
                    : auditDisarankan
                      ? "Audit disarankan karena selisih jumlah masih dalam batas rekomendasi."
                      : "Audit tidak disarankan karena Master jauh lebih besar dari pembanding."}
                </p>
              </div>
            </>
          )}
          <div className="mapping-label">
            PEMETAAN KOLOM <span>Koordinat menggunakan WGS84 / EPSG:4326</span>
          </div>
          <div className="form-grid three" data-tutorial="pemetaan">
            {[
              { key: "deskripsi", label: "Deskripsi / kode unik" },
              { key: "x", label: "X · Longitude" },
              { key: "y", label: "Y · Latitude" },
            ].map((c) => (
              <label key={c.key}>
                {c.label}
                <select
                  aria-label={c.label}
                  value={mapping[c.key as keyof typeof mapping]}
                  disabled={busy}
                  onChange={(e) => {
                    setMapping({ ...mapping, [c.key]: e.target.value });
                    setKoreksi({});
                    setError("");
                  }}
                >
                  <option value="">
                    {c.key === "deskripsi" && mode === "tinjauan"
                      ? "Tanpa deskripsi"
                      : "Pilih kolom"}
                  </option>
                  {buku.headers.map((h) => (
                    <option key={h}>{h}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="sample-preview">
            <span>SAMPEL DATA · {buku.sheet}</span>
            <div>
              <table>
                <thead>
                  <tr>
                    {buku.headers.slice(0, 5).map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {buku.rows.slice(0, 3).map((r, i) => (
                    <tr key={i}>
                      {buku.headers.slice(0, 5).map((h) => (
                        <td key={h}>{String(r[h]) || "—"}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {mode === "tinjauan" && (
            <p className="mapping-hint">
              Tanpa deskripsi? Sistem merekomendasikan identitas master terdekat
              dalam radius 100 meter.
            </p>
          )}
        </div>
      )}
      {!!hasilPemetaan?.masalah.length && buku && (
        <div
          className="import-validation"
          ref={masalahRef}
          role="region"
          aria-label="Pemeriksaan data"
        >
          <strong>
            {jumlah(hasilPemetaan.masalah.length)} baris perlu diperbaiki
          </strong>
          <p>
            Periksa nilai pada baris berikut, lalu terapkan koreksi. Longitude
            harus antara −180 dan 180, latitude antara −90 dan 90.
          </p>
          {hasilPemetaan.masalah.slice(0, 20).map(({ index, baris, pesan }) => (
            <div className="import-issue" key={index}>
              <strong>Baris {baris}</strong>
              <p>{pesan}</p>
              <div className="form-grid three">
                {(
                  [
                    { key: "deskripsi", label: "Deskripsi" },
                    { key: "x", label: "Longitude" },
                    { key: "y", label: "Latitude" },
                  ] as const
                )
                  .filter(({ key }) => !!mapping[key])
                  .map(({ key, label }) => (
                    <label key={key}>
                      {label}
                      <input
                        aria-label={`${label} baris ${baris}`}
                        inputMode={key === "deskripsi" ? "text" : "decimal"}
                        value={
                          koreksi[index]?.[key] ??
                          String(buku.rows[index][mapping[key]] ?? "")
                        }
                        disabled={busy || !!lanjut.current}
                        onChange={(e) =>
                          setKoreksi((sebelumnya) => ({
                            ...sebelumnya,
                            [index]: {
                              ...sebelumnya[index],
                              [key]: e.target.value,
                            },
                          }))
                        }
                      />
                    </label>
                  ))}
              </div>
              <Button
                variant="secondary"
                disabled={busy || !!lanjut.current}
                aria-label={`Terapkan koreksi baris ${baris}`}
                onClick={() => terapkanKoreksi(index, baris)}
              >
                Terapkan koreksi
              </Button>
            </div>
          ))}
          {hasilPemetaan.masalah.length > 20 && (
            <p>
              Menampilkan 20 baris pertama. Baris berikutnya muncul setelah
              koreksi diterapkan.
            </p>
          )}
        </div>
      )}
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
      {busy && (
        <div
          className="import-progress"
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div style={{ width: `${progress}%` }} />
          <span>{progress}% · Memproses batch 2.500 baris…</span>
        </div>
      )}
    </Modal>
  );
}
