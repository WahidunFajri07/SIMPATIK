"use client";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Plus, ArrowUpRight, BookOpen, FolderClock, MapPin, X } from "lucide-react";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { LaciTabel } from "@/components/tabel/laci-tabel";
import { KartuInspeksi } from "@/components/peta/kartu-inspeksi";
import { PetakanKolom } from "@/components/modal/petakan-kolom";
import { TutorialRuangKerja, tutorialSudahDilihat, tandaiTurSelesai, langkahTur, masterLatihan, sesiLatihan, hasilLatihan } from "@/components/modal/tutorial-ruang-kerja";
import { Modal } from "@/components/ui/dialog";
import { api, jumlah } from "@/lib/klien";
import { mulaiUlangTutorial } from "@/components/modal/tutorial-ruang-kerja";
import type { Hasil, Master, Sesi } from "@/lib/tipe";
const KanvasPeta = dynamic(
  () => import("@/components/peta/kanvas-peta").then((m) => m.KanvasPeta),
  {
    ssr: false,
    loading: () => (
      <div className="map-loading">Menyiapkan kanvas koordinat…</div>
    ),
  },
);
export default function Page() {
  const [masters, setMasters] = useState<Master[]>([]),
    [sessions, setSessions] = useState<Sesi[]>([]),
    [sesi, setSesi] = useState<Sesi | null>(null),
    [hasil, setHasil] = useState<Hasil[]>([]),
    [selected, setSelected] = useState<Hasil | null>(null),
    [focus, setFocus] = useState<{ side: "A" | "B" }>({ side: "B" }),
    [clean, setClean] = useState(false),
    [height, setHeight] = useState(45),
    [upload, setUpload] = useState(false),
    [tutorial, setTutorial] = useState(false),
    [turLangkah, setTurLangkah] = useState(0),
    [hasilSimulasi, setHasilSimulasi] = useState<Hasil | null>(null),
    [sesiSimulasi, setSesiSimulasi] = useState<Sesi | null>(null),
    [akunEmail, setAkunEmail] = useState(""),
    [menu, setMenu] = useState(false),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [mode, setMode] = useState(""),
    [refresh, setRefresh] = useState(0),
    [filter, setFilter] = useState("SEMUA"),
    [visibleIds, setVisibleIds] = useState<string[]>([]),
    [toast, setToast] = useState(""),
    [sessionMenuStyle, setSessionMenuStyle] = useState<React.CSSProperties>({}),
    [toleransiOpen, setToleransiOpen] = useState(false),
    [toleransiDraft, setToleransiDraft] = useState("15"),
    [toleransiBusy, setToleransiBusy] = useState(false),
    [toleransiError, setToleransiError] = useState("");
  const [hudContainer, setHudContainer] = useState<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const sessionMenuRef = useRef<HTMLDivElement>(null);
  const sessionTriggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!menu) return;
    const cek = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        menuRef.current?.contains(target) ||
        sessionMenuRef.current?.contains(target)
      )
        return;
      setMenu(false);
    };
    document.addEventListener("pointerdown", cek);
    return () => document.removeEventListener("pointerdown", cek);
  }, [menu]);
  useEffect(() => {
    if (!menu) return;
    const posisi = () => {
      const rect = sessionTriggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      setSessionMenuStyle({
        top: rect.bottom + 8,
        left: rect.left,
        width: rect.width,
      });
    };
    posisi();
    window.addEventListener("resize", posisi);
    window.addEventListener("scroll", posisi, true);
    return () => {
      window.removeEventListener("resize", posisi);
      window.removeEventListener("scroll", posisi, true);
    };
  }, [menu]);
  const loadSession = useCallback(async (id: string, signal?: AbortSignal) => {
    setLoading(true);
    setSelected(null);
    setClean(false);
    setError("");
    setHasil([]);
    try {
      let all: Hasil[] = [];
      let offset = 0;
      let current: Sesi;
      do {
        const data = await api<{ sesi: Sesi; hasil: Hasil[] }>(
          `/api/sesi?id=${id}&offset=${offset}&limit=2500`,
          { signal },
        );
        current = data.sesi;
        all = all.concat(data.hasil);
        offset += data.hasil.length;
        setSesi(current);
        setHasil([...all]);
        if (!data.hasil.length) break;
      } while (offset < current.total);
      setRefresh((n) => n + 1);
      const url = new URL(window.location.href);
      url.search = "";
      url.searchParams.set("sesi", id);
      window.history.replaceState({}, "", url);
      return true;
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
      return false;
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);
  useEffect(() => {
    void api<{ email: string | null }>("/api/saya").then((me) => setAkunEmail(me.email ?? "")).catch(() => {});
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    async function init() {
      try {
        const [m, s] = await Promise.all([
          api<{ masters: Master[]; mode: string }>("/api/master", {
            signal: controller.signal,
          }),
          api<{ sesi: Sesi[] }>("/api/sesi", { signal: controller.signal }),
        ]);
        setMasters(m.masters);
        setMode(m.mode);
        setSessions(s.sesi);
        const q = new URLSearchParams(window.location.search);
        const id = q.get("sesi") || s.sesi[0]?.id;
        if (id) await loadSession(id, controller.signal);
        else setLoading(false);
      } catch (e) {
        if ((e as Error).name !== "AbortError") {
          setError((e as Error).message);
          setLoading(false);
        }
      }
    }
    void init();
    return () => controller.abort();
  }, [loadSession]);
  useEffect(() => {
    function bukaImporLangsung() {
      setTutorial(false);
      setSelected(null);
      setUpload(true);
    }
    function cekTautan() {
      const query = new URLSearchParams(location.search);
      if (query.has("baru")) bukaImporLangsung();
      else if (query.has("tutorial")) {
        const url = new URL(location.href);
        url.searchParams.delete("tutorial");
        window.history.replaceState(window.history.state, "", url);
        setTurLangkah(0);
        setTutorial(true);
      }
    }
    const query = new URLSearchParams(location.search);
    cekTautan();
    if (!query.has("baru") && !query.has("tutorial") && !akunEmail) return;
    if (!query.has("baru") && !query.has("tutorial") && !tutorialSudahDilihat(akunEmail)) {
      setTurLangkah(0);
      setTutorial(true);
    }
    window.addEventListener("popstate", cekTautan);
    window.addEventListener("simpatik:sesi-baru", bukaImporLangsung);
    return () => {
      window.removeEventListener("popstate", cekTautan);
      window.removeEventListener("simpatik:sesi-baru", bukaImporLangsung);
    };
  }, [akunEmail]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(t);
  }, [toast]);
  const auditIndex = selected ? visibleIds.indexOf(selected.id) : -1;
  const byId = useMemo(() => new Map(hasil.map((h) => [h.id, h])), [hasil]);
  const byMaster = useMemo(() => {
    const index = new Map<string, Hasil>();
    for (const h of hasil) {
      if (h.masterId === null) continue;
      const previous = index.get(h.masterId);
      if (!previous || (h.jarak ?? Infinity) < (previous.jarak ?? Infinity))
        index.set(h.masterId, h);
    }
    return index;
  }, [hasil]);
  function pilih(h: Hasil, side: "A" | "B" = "B") {
    setSelected(h);
    setFocus({ side: h.status === "HANYA_DI_MASTER" ? "A" : side });
    if (!clean && height >= 70) setHeight(45);
  }
  function tutupTur() {
    tandaiTurSelesai(akunEmail);
    setTutorial(false);
    setUpload(false);
    setSelected(null);
    setHasilSimulasi(null);
    setSesiSimulasi(null);
    setClean(false);
  }
  function majuTur(target: string) {
    const index = langkahTur.findIndex((step) => step[0] === target);
    if (index >= 0) setTurLangkah(index);
  }
  const panduanTur = tutorial && <TutorialRuangKerja
    indeks={turLangkah}
    inline={upload || langkahTur[turLangkah][0] === "format"}
    onClose={tutupTur}
    onNext={() => majuTur("cocokkan")}
  />;
  const hasilTampil = useMemo(() => tutorial ? (hasilSimulasi ? [hasilSimulasi] : []) : hasil, [tutorial, hasilSimulasi, hasil]);
  const sesiTampil = tutorial ? sesiSimulasi : sesi;
  const pilihanTampil = tutorial ? (selected?.id === hasilSimulasi?.id ? selected : null) : selected;
  function mulaiImpor() {
    if (tutorial) {
      setTurLangkah(1);
      setHasilSimulasi(null);
      setSesiSimulasi(null);
      setSelected(null);
      setClean(false);
      setFilter("SEMUA");
    }
    setUpload(true);
  }
  function bukaToleransi() {
    if (!sesi || tutorial) return;
    setMenu(false);
    setToleransiDraft(String(sesi.toleransi));
    setToleransiError("");
    setToleransiOpen(true);
  }
  async function simpanToleransi() {
    if (!sesi || toleransiBusy) return;
    const value = Number(toleransiDraft);
    if (!toleransiDraft.trim() || !Number.isFinite(value) || value < 0 || value > 10000) {
      setToleransiError("Toleransi harus antara 0–10.000 meter.");
      return;
    }
    setToleransiBusy(true);
    setToleransiError("");
    try {
      const updated = await api<Sesi>("/api/sesi", {
        method: "PATCH",
        body: JSON.stringify({ id: sesi.id, toleransi: value }),
      });
      setSesi(updated);
      setSessions((prev) => prev.map((s) => s.id === updated.id ? updated : s));
      const dimuat = await loadSession(updated.id);
      setToleransiOpen(false);
      setToast(dimuat
        ? "Toleransi diperbarui. Status hasil dihitung ulang."
        : "Toleransi tersimpan, tetapi hasil gagal dimuat. Muat ulang halaman.");
    } catch (e) {
      setToleransiError((e as Error).message);
    } finally {
      setToleransiBusy(false);
    }
  }
  function update(h: Hasil) {
    setHasil((prev) => prev.map((r) => (r.id === h.id ? h : r)));
    setSelected((prev) => prev?.id === h.id ? h : prev);
    const sebelumnya = byId.get(h.id);
    const baruDikonfirmasi = sebelumnya?.keputusan === "BELUM_DITINJAU" && h.keputusan !== "BELUM_DITINJAU";
    if (baruDikonfirmasi) {
      setSesi((prev) => prev?.id === h.sesiId
        ? { ...prev, dikonfirmasi: prev.dikonfirmasi + 1 }
        : prev);
    }
    setToast(sebelumnya?.keputusan !== h.keputusan ? "Keputusan tersimpan. Hasil siap diekspor." : "Perubahan tersimpan. Hasil siap diekspor.");
    setRefresh((n) => n + 1);
  }
  return (
    <main className={`workspace ${clean ? "workspace-clean" : ""}`}>
      <KanvasPeta
        sesiId={sesiTampil?.id}
        selected={pilihanTampil}
        clean={clean}
        onSelect={(id, jenis) => {
          const h = tutorial ? hasilSimulasi : jenis === "master" ? byMaster.get(id) : byId.get(id);
          if (h) {
            pilih(h, jenis === "master" ? "A" : "B");
            if (tutorial) majuTur("fokus-a");
          }
          else if (jenis === "master") setToast("Titik Master ini belum memiliki hasil pencocokan pada sesi ini.");
        }}
        focus={focus}
        refresh={refresh}
        drawerHeight={height}
        statusFilter={filter}
        hudContainer={hudContainer}
        latihan={tutorial ? hasilSimulasi : undefined}
      />
      <div className="workspace-top-row">
      <header className="workspace-topbar">
        <div className="topbar-brand">
          <Logo />
          <div>
            <strong>Ruang kerja</strong>
          </div>
        </div>
        <div className="topbar-session" ref={menuRef}>
          <button
            className="topbar-session-trigger"
            ref={sessionTriggerRef}
            disabled={tutorial}
            onClick={() => setMenu(!menu)}
            aria-expanded={menu}
          >
            <FolderClock size={14} />
            <span>
              <small>SESI AKTIF</small>
              <strong>{sesiTampil?.nama ?? "Pilih atau buat sesi baru"}</strong>
            </span>
            <ChevronDown size={13} />
          </button>
          {menu &&
            createPortal(
              <div className="session-menu" style={sessionMenuStyle} ref={sessionMenuRef}>
                {sesi && (
                  <div className="session-settings">
                    <strong>Sumber master</strong>
                    <span>Master Acuan: {jumlah(sesi.totalMasterAcuan ?? 0)} · Pembanding B: {jumlah(sesi.totalPembanding ?? sesi.total)}</span>
                    <ul>
                      {sesi.masterIds.map((id) => (
                        <li key={id}>{masters.find((m) => m.id === id)?.nama ?? "Sumber tidak tersedia"}</li>
                      ))}
                    </ul>
                    <div className="session-chips" data-tutorial="toleransi">
                      <button type="button" className="session-chip-toleransi session-chip-button" onClick={bukaToleransi}>
                        Toleransi <b className="mono">≤ {sesi.toleransi} m</b>
                      </button>
                      <span className="session-chip-status session-environment">
                        <span />
                        {mode === "demo" ? "Demo lokal" : mode ? "PostGIS aktif" : "Menghubungkan…"}
                      </span>
                    </div>
                  </div>
                )}
                <p className="session-list-title">PILIH SESI LAIN</p>
                <div className="session-list">
                  {sessions.map((s) => (
                    <button
                      key={s.id}
                      className={s.id === sesi?.id ? "active" : ""}
                      onClick={() => {
                        setMenu(false);
                        void loadSession(s.id);
                      }}
                    >
                      {s.nama}
                      <span>{s.total} titik</span>
                    </button>
                  ))}
                </div>
                <a href="/riwayat">
                  Lihat semua riwayat <ArrowUpRight size={12} />
                </a>
              </div>,
              document.body,
            )}
        </div>
        <div className="topbar-actions">
          <a href="/panduan" aria-disabled={tutorial} onClick={(e) => tutorial && e.preventDefault()} className="guide-link" title="Panduan" aria-label="Panduan">
            <BookOpen size={14} aria-hidden="true" /> <span>Panduan</span>
          </a>
          <Button aria-label="Sesi baru" data-tutorial="sesi-baru" onClick={mulaiImpor}>
            <Plus size={14} /> <span>Sesi baru</span>
          </Button>
        </div>
      </header>
      <div className="workspace-hud-slot" ref={setHudContainer} />
      </div>
      {clean && selected && (
        <nav className="clean-map-bar" aria-label="Mode peta bersih">
          <span className="clean-map-title">MODE PETA BERSIH</span>
          {selected.ax !== null && selected.ay !== null && (
            <button
              type="button"
              aria-pressed={focus.side === "A"}
              onClick={() => setFocus({ side: "A" })}
            >
              <MapPin size={13} /> Titik A · Master
            </button>
          )}
          {selected.bx !== null && selected.by !== null && (
            <button
              type="button"
              aria-pressed={focus.side === "B"}
              onClick={() => setFocus({ side: "B" })}
            >
              <MapPin size={13} /> Titik B · Tinjauan
            </button>
          )}
          <button
            type="button"
            className="clean-map-exit"
            onClick={() => setClean(false)}
          >
            Keluar mode peta
          </button>
        </nav>
      )}
      {!clean && pilihanTampil && (
        <KartuInspeksi
          hasil={pilihanTampil}
          focus={focus.side}
          onMapFocus={(side) => { setFocus({ side }); if (tutorial && side === "A") majuTur("konfirmasi"); }}
          onBersih={() => !tutorial && setClean(true)}
          onClose={() => { setSelected(null); if (tutorial) setTurLangkah(6); }}
          onUpdate={tutorial ? (h) => {
            setHasilSimulasi(h);
            setSelected(h);
            if (h.keputusan === "TERKONFIRMASI_VALID") majuTur("ekspor");
          } : update}
          index={auditIndex}
          total={visibleIds.length}
          onNavigate={(step) => {
            const h = byId.get(visibleIds[auditIndex + step]);
            if (h) pilih(h);
          }}
          latihan={tutorial}
        />
      )}
      <LaciTabel
        key={tutorial ? "latihan" : "kerja"}
        hasil={hasilTampil}
        sesi={sesiTampil}
        selectedId={pilihanTampil?.id}
        onSelect={(h) => { pilih(h); if (tutorial) majuTur("fokus-a"); }}
        height={height}
        onHeight={setHeight}
        loading={loading}
        filter={filter}
        onFilter={setFilter}
        onVisibleRows={setVisibleIds}
        panduanEkspor={langkahTur[turLangkah][0] === "format" ? panduanTur : undefined}
        latihan={tutorial}
        onEkspor={() => tutorial && majuTur("format")}
        onTutupEkspor={() => tutorial && majuTur("ekspor")}
      />
      {!upload && langkahTur[turLangkah][0] !== "format" && panduanTur}
      <PetakanKolom
        open={upload}
        onClose={() => { setUpload(false); if (tutorial) setTurLangkah(1); }}
        mode="tinjauan"
        masters={tutorial ? [masterLatihan] : masters}
        latihan={tutorial ? { contoh: sesiLatihan, onStep: (target) => majuTur(target === "contoh" ? "master-acuan" : target) } : undefined}
        panduan={upload ? panduanTur : undefined}
        onDone={(s, catatan) => {
          if (tutorial) {
            setSesiSimulasi(s as Sesi);
            setHasilSimulasi({ ...hasilLatihan, sesiId: (s as Sesi).id });
            setSelected(null);
            setUpload(false);
            majuTur("tabel");
            return;
          }
          if (catatan) setToast(catatan);
          setSessions((prev) => [s as Sesi, ...prev]);
          setHeight(45);
          void loadSession(s.id);
        }}
      />
      <Modal
        open={toleransiOpen}
        onClose={() => !toleransiBusy && setToleransiOpen(false)}
        title="Ubah toleransi jarak"
        description="Status hasil dengan pasangan yang sama akan dihitung ulang. Keputusan manual dan catatan tetap aman."
        footer={
          <div className="modal-actions">
            <Button variant="secondary" disabled={toleransiBusy} onClick={() => setToleransiOpen(false)}>Batal</Button>
            <Button disabled={toleransiBusy} onClick={() => void simpanToleransi()}>{toleransiBusy ? "Menyimpan…" : "Terapkan toleransi"}</Button>
          </div>
        }
      >
        <label>
          Toleransi jarak (meter)
          <input type="number" min="0" max="10000" step="any" required value={toleransiDraft} onChange={(e) => setToleransiDraft(e.target.value)} disabled={toleransiBusy} aria-invalid={!!toleransiError} aria-describedby={toleransiError ? "toleransi-error" : undefined} />
        </label>
        {toleransiError && <p className="error" id="toleransi-error" role="alert">{toleransiError}</p>}
      </Modal>
      {error && (
        <div className="workspace-error error" role="alert">
          {error}
          <button aria-label="Tutup pesan" onClick={() => setError("")}>
            <X size={14} />
          </button>
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </main>
  );
}
