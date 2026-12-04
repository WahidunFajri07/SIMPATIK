"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useKlikDiLuar } from "@/lib/use-klik-luar";
import { motion, useReducedMotion } from "framer-motion";
import maplibregl, { type Map as Peta } from "maplibre-gl";
import { MapboxOverlay } from "@deck.gl/mapbox";
import { ScatterplotLayer, ArcLayer, TextLayer } from "@deck.gl/layers";
import type { Layer, PickingInfo } from "@deck.gl/core";
import {
  Plus,
  Minus,
  LocateFixed,
  Compass,
  Layers2,
  Mountain,
} from "lucide-react";
import { LABEL_STATUS, type Hasil, type Status } from "@/lib/tipe";
import { meter } from "@/lib/klien";
type Point = {
  id: string;
  x: number;
  y: number;
  deskripsi: string;
  jenis: string;
  status: string;
  keputusan?: string;
  sumber?: string | null;
  jarak?: number | null;
  deskripsiA?: string | null;
  deskripsiB?: string | null;
  ax?: number | null;
  ay?: number | null;
  bx?: number | null;
  by?: number | null;
};
const colors: Record<string, [number, number, number, number]> = {
  MASTER: [37, 99, 235, 255],
  AKURAT: [245, 158, 11, 255],
  PERLU_KOREKSI_JARAK: [245, 158, 11, 255],
  KANDIDAT_LOKASI_TERDEKAT: [245, 158, 11, 255],
  TIDAK_DITEMUKAN: [245, 158, 11, 255],
};
/** Titik yang sudah diputuskan berubah hijau agar terlihat selesai di peta. */
const TERKONFIRMASI: [number, number, number, number] = [16, 185, 129, 255];
const HANYA_MASTER: [number, number, number, number] = [99, 102, 241, 255];
const jarakLabel = (value?: number | null) => value === null || value === undefined ? "—" : `${value.toFixed(1)} m`;
const sudahDitinjau = (p: Point) =>
  p.jenis === "tinjauan" && p.status !== "HANYA_DI_MASTER" && !!p.keputusan && p.keputusan !== "BELUM_DITINJAU";
const OSM_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ESRI_TILES =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const jalanTiles = process.env.NEXT_PUBLIC_MAP_TILE_URL || OSM_TILES;
export function KanvasPeta({
  sesiId,
  selected,
  onSelect,
  refresh,
  drawerHeight,
  statusFilter,
  focus,
  clean = false,
  hudContainer,
  latihan,
}: {
  sesiId?: string;
  selected: Hasil | null;
  onSelect: (id: string, jenis: "master" | "tinjauan") => void;
  refresh: number;
  drawerHeight: number;
  statusFilter?: string;
  focus: { side: "A" | "B" };
  clean?: boolean;
  hudContainer?: HTMLElement | null;
  latihan?: Hasil | null;
}) {
  const reduceMotion = useReducedMotion();
  const container = useRef<HTMLDivElement>(null),
    map = useRef<Peta | null>(null),
    select = useRef(onSelect),
    overlay = useRef<MapboxOverlay | null>(null);
  const [points, setPoints] = useState<Point[]>([]),
    [hovered, setHovered] = useState<{ object: Point; x: number; y: number } | null>(null),
    [ready, setReady] = useState(false),
    [tilesReady, setTilesReady] = useState(false),
    [notice, setNotice] = useState(""),
    [pitch, setPitch] = useState(true),
    [satellite, setSatellite] = useState(false),
    [legendOpen, setLegendOpen] = useState(false),
    [cursor, setCursor] = useState<{ x: number; y: number } | null>(null),
    [position, setPosition] = useState({ x: 107.607, y: -6.91 });
  const legendRef = useKlikDiLuar<HTMLDivElement>(legendOpen, () =>
    setLegendOpen(false),
  );
  select.current = onSelect;
  useEffect(() => {
    if (!container.current) return;
    let m: Peta;
    try {
      m = new maplibregl.Map({
        container: container.current,
        center: [107.605, -6.91],
        zoom: 13.8,
        pitch: 45,
        bearing: -12,
        maxPitch: 60,
        maxZoom: 20,
        attributionControl: false,
        style: {
          version: 8,
          sources: {
            basemap: {
              type: "raster",
              tiles: [jalanTiles],
              tileSize: 256,
              maxzoom: 19,
              attribution: "© OpenStreetMap contributors",
            },
          },
          layers: [
            {
              id: "background",
              type: "background",
              paint: { "background-color": "#eaf0eb" },
            },
            {
              id: "basemap",
              type: "raster",
              source: "basemap",
              paint: { "raster-opacity": 1 },
            },
          ],
        },
      });
    } catch {
      setNotice(
        "WebGL tidak tersedia. Aktifkan akselerasi grafis untuk melihat peta.",
      );
      return;
    }
    map.current = m;
    const o = new MapboxOverlay({ interleaved: false, layers: [] });
    overlay.current = o;
    m.addControl(o);
    // style.load does not wait for remote tiles: data layers work even offline.
    m.on("style.load", () => setReady(true));
    m.on("idle", () => {
      if (m.areTilesLoaded()) setTilesReady(true);
    });
    m.on("error", (event) => {
      setNotice(
        "Peta dasar belum tersedia. Beralih ke citra cadangan; titik tetap dapat ditinjau.",
      );
      if (!satellite && event.error?.message && m.getSource("basemap")) {
        const source = m.getSource("basemap") as maplibregl.RasterTileSource;
        source.setTiles([ESRI_TILES]);
        m.setPaintProperty("basemap", "raster-saturation", 0);
        m.setPaintProperty("basemap", "raster-opacity", 1);
        setSatellite(true);
      }
    });
    const clearHover = () => {
      setHovered(null);
      if (container.current) container.current.style.cursor = "default";
      m.getCanvas().style.cursor = "";
    };
    m.on("movestart", clearHover);
    m.on("moveend", () => {
      const p = m.getCenter();
      setPosition({ x: p.lng, y: p.lat });
      setCursor(null);
    });
    m.on("mousemove", (e) => setCursor({ x: e.lngLat.lng, y: e.lngLat.lat }));
    m.on("mouseleave", () => {
      clearHover();
      setCursor({ x: m.getCenter().lng, y: m.getCenter().lat });
    });
    return () => {
      setReady(false);
      overlay.current = null;
      map.current = null;
      m.remove();
    };
  }, []);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    if (latihan !== undefined) {
      setHovered(null);
      setPoints(latihan ? [
        { id: latihan.masterId!, x: latihan.ax!, y: latihan.ay!, deskripsi: latihan.deskripsiA ?? "", jenis: "master", status: "MASTER" },
        { id: latihan.id, x: latihan.hasilX ?? latihan.bx!, y: latihan.hasilY ?? latihan.by!, deskripsi: latihan.deskripsiB ?? "", jenis: "tinjauan", status: latihan.status, keputusan: latihan.keputusan },
      ] : []);
      return;
    }
    let timer: ReturnType<typeof setTimeout>,
      controller: AbortController | undefined;
    async function fetchPoints() {
      if (!m) return;
      controller?.abort();
      controller = new AbortController();
      const b = m.getBounds();
      const q = new URLSearchParams({
        minX: String(Math.max(-180, b.getWest())),
        maxX: String(Math.min(180, b.getEast())),
        minY: String(Math.max(-90, b.getSouth())),
        maxY: String(Math.min(90, b.getNorth())),
        zoom: String(m.getZoom()),
      });
      if (sesiId) q.set("sesiId", sesiId);
      // Shortcut status hanya menyaring tabel; peta selalu menampilkan konteks B semua status.

      try {
        const r = await fetch("/api/titik-peta?" + q, {
          signal: controller.signal,
        });
        if (!r.ok) throw Error("Gagal memuat titik peta.");
        const d = await r.json();
        setPoints(d.points);
        if (d.terbatas)
          setNotice(
            "Tampilan dibatasi 8.000 titik per layer. Perbesar peta untuk melihat rincian.",
          );
        else
          setNotice((current) =>
            current.includes("8.000") || current.includes("Gagal memuat")
              ? ""
              : current,
          );
      } catch (e) {
        if ((e as Error).name !== "AbortError") setNotice((e as Error).message);
      }
    }
    const update = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void fetchPoints(), 180);
    };
    m.on("moveend", update);
    void fetchPoints();
    return () => {
      clearTimeout(timer);
      controller?.abort();
      m.off("moveend", update);
    };
  }, [ready, sesiId, refresh, statusFilter, selected?.id, latihan]);
  useEffect(() => {
    const o = overlay.current;
    if (!o) return;
    const onHover = ({ object, x, y }: PickingInfo<Point>) => {
      const m = map.current;
      const point = m && !m.isMoving() ? object : null;
      setHovered(point ? { object: point, x, y } : null);
      if (m) m.getCanvas().style.cursor = point ? "pointer" : "";
    };
    const onClick = ({ object }: PickingInfo<Point>) => {
      if (object) select.current(object.id, object.jenis === "master" ? "master" : "tinjauan");
    };
    const layers: Layer[] = [
      new ScatterplotLayer<Point>({
        id: "titik-master",
        data: points.filter((p) => p.jenis === "master"),
        getPosition: (p) => [p.x, p.y],
        getFillColor: colors.MASTER,
        parameters: { depthCompare: "always", depthWriteEnabled: false },
        getRadius: 6.5,
        radiusUnits: "pixels",
        radiusMinPixels: 6.5,
        stroked: true,
        getLineColor: [255, 255, 255, 240],
        getLineWidth: 1,
        lineWidthUnits: "pixels",
        pickable: true,
        onClick,
      }),
      new ScatterplotLayer<Point>({
        id: "titik-tinjauan",
        data: points.filter((p) => p.jenis === "tinjauan"),
        getPosition: (p) => [p.x, p.y],
        getFillColor: (p) =>
          p.status === "HANYA_DI_MASTER"
            ? HANYA_MASTER
            : sudahDitinjau(p)
              ? TERKONFIRMASI
              : (colors[p.status] ?? colors.MASTER),
        getRadius: 4.5,
        radiusUnits: "pixels",
        radiusMinPixels: 4.5,
        stroked: true,
        getLineColor: (p) => p.status === "HANYA_DI_MASTER" ? [255, 255, 255, 255] : [255, 255, 255, 230],
        getLineWidth: 1,
        lineWidthUnits: "pixels",
        pickable: true,
        parameters: { depthCompare: "always", depthWriteEnabled: false },
        onClick,
      }),
    ];
    if (selected) {
      // Posisi efektif: hasil koreksi bila sudah dikonfirmasi.
      const tx = selected.hasilX ?? selected.bx ?? selected.ax,
        ty = selected.hasilY ?? selected.by ?? selected.ay;
      if (tx === null || ty === null) return;
      const terkoreksi =
        tx !== selected.bx || ty !== selected.by ? true : false;
      const hanyaMaster = selected.status === "HANYA_DI_MASTER";
      const hasilAktif: Point & { label: string } = {
        ...selected,
        x: tx,
        y: ty,
        deskripsi: selected.hasilDeskripsi || selected.deskripsiB || selected.deskripsiA || "Tanpa deskripsi",
        jenis: "tinjauan",
        label: hanyaMaster ? "A · Tidak ada di Pembanding B" : terkoreksi ? "B · Terkoreksi" : "B · Tinjauan",
      };
      const masterAktif = !hanyaMaster && selected.ax !== null && selected.ay !== null
        ? [{ ...hasilAktif, id: selected.masterId ?? selected.id, x: selected.ax, y: selected.ay, jenis: "master", status: "MASTER", deskripsi: selected.deskripsiA ?? "Tanpa deskripsi", label: "A · Master" }]
        : [];
      const endpoints = [...masterAktif, hasilAktif];
      // Titik aktif tetap pada layer A/B masing-masing agar B tetangga tidak tertutup.
      const titikAktif = (id: string, data: Point[], radius: number, warna: [number, number, number, number]) =>
        new ScatterplotLayer<Point>({
          id,
          data,
          getPosition: (p) => [p.x, p.y],
          getFillColor: warna,
          getLineColor: [255, 255, 255, 255],
          stroked: true,
          getRadius: radius,
          radiusUnits: "pixels",
          getLineWidth: 1,
          lineWidthUnits: "pixels",
          pickable: true,
          parameters: { depthCompare: "always", depthWriteEnabled: false },
          onClick,
        });
      layers.splice(1, 0, titikAktif("master-aktif", masterAktif, 8, colors.MASTER));
      layers.push(titikAktif("hasil-aktif", [hasilAktif], 4.5,
        hanyaMaster ? HANYA_MASTER : sudahDitinjau(hasilAktif) ? TERKONFIRMASI : colors.PERLU_KOREKSI_JARAK));
      // Garis anomali disembunyikan setelah titik diputuskan.
      if (
        selected.status !== "HANYA_DI_MASTER" &&
        selected.ax !== null &&
        selected.ay !== null &&
        selected.keputusan === "BELUM_DITINJAU"
      ) {
        const garis = {
          data: [selected].filter((p) =>
            (p.hasilX ?? p.bx ?? p.ax) !== null &&
            (p.hasilY ?? p.by ?? p.ay) !== null,
          ),
          getSourcePosition: (p: Hasil): [number, number] => [p.ax!, p.ay!],
          getTargetPosition: (p: Hasil): [number, number] => [
            (p.hasilX ?? p.bx ?? p.ax)!,
            (p.hasilY ?? p.by ?? p.ay)!,
          ],
          getHeight: 0.5,
          greatCircle: false,
        };
        layers.push(
          new ArcLayer<Hasil>({
            ...garis,
            id: "garis-halo",
            getSourceColor: [255, 255, 255, 230],
            getTargetColor: [255, 255, 255, 230],
            getWidth: 5,
          }),
          new ArcLayer<Hasil>({
            ...garis,
            id: "garis-jarak",
            getSourceColor: colors.MASTER,
            getTargetColor: colors.PERLU_KOREKSI_JARAK,
            getWidth: 3,
          }),
        );
      }
      const labels = [
        ...endpoints,
        ...(selected.status !== "HANYA_DI_MASTER" && selected.ax !== null && selected.ay !== null && tx !== null && ty !== null
          ? [
              {
                x: (selected.ax + tx) / 2,
                y: (selected.ay + ty) / 2,
                label: `${meter(selected.jarak)} m`,
              },
            ]
          : []),
      ];
      layers.push(
        new TextLayer({
          id: "label-inspeksi",
          data: labels,
          getPosition: (p: { x: number; y: number }) => [p.x, p.y],
          getText: (p: { label: string }) => p.label,
          getColor: [24, 67, 57],
          getSize: 12,
          getPixelOffset: [0, -24],
          fontFamily: "sans-serif",
          fontWeight: 600,
          background: true,
          getBackgroundColor: [255, 255, 255, 235],
          backgroundPadding: [7, 5],
          billboard: true,
        }),
      );
    }
    o.setProps({ layers, onHover });
  }, [points, selected, ready]);
  useEffect(() => {
    if (!selected || !map.current || !ready) return;
    const m = map.current,
      hasMaster = selected.ax !== null && selected.ay !== null,
      fx = hasMaster ? selected.ax! : null,
      fy = hasMaster ? selected.ay! : null,
      tx = focus.side === "A" && fx != null ? fx : selected.hasilX ?? selected.bx ?? selected.ax,
      ty = focus.side === "A" && fy != null ? fy : selected.hasilY ?? selected.by ?? selected.ay,
      padding = clean
        ? { top: 105, bottom: 105, left: 105, right: 105 }
        : {
            top: 130,
            bottom: Math.min(
              (window.innerHeight * drawerHeight) / 100 + 45,
              window.innerHeight * 0.55,
            ),
            left: 130,
            right: window.innerWidth > 1100 ? 390 : 40,
          };
    if (tx === null || ty === null) return;
    m.flyTo({
      center: [tx, ty],
      zoom: 17,
      padding,
      duration: 1400,
    });
  }, [selected?.id, focus, ready, clean]);
  function toggleSatellite() {
    const m = map.current;
    if (!m) return;
    const source = m.getSource("basemap") as maplibregl.RasterTileSource;
    source.setTiles(satellite ? [jalanTiles] : [ESRI_TILES]);
    setSatellite(!satellite);
  }
  const mapReadouts = (
    <div
      className={`map-readouts ${satellite ? "map-satellite" : ""}`}
    >
      <div
        className={`map-location map-cursor-hud ${satellite ? "map-satellite" : ""}`}
      >
        <span className="tiny-dot" />
        <span>WGS84</span>
        <span className="mono">
          {cursor ? cursor.y.toFixed(4) : position.y.toFixed(4)}° /
          {cursor ? cursor.x.toFixed(4) : position.x.toFixed(4)}°
        </span>
      </div>
      <div className="map-legend" ref={legendRef}>
        <button
          className="legend-pill"
          onClick={() => setLegendOpen(!legendOpen)}
          aria-expanded={legendOpen}
          aria-label={`Info Peta · ${points.length} titik`}
        >
          <i style={{ background: "#2563EB" }} />
          <i style={{ background: "#F59E0B" }} />
          <i style={{ background: "#10B981" }} /> Info Peta ·{" "}
          {points.length} titik
        </button>
        {legendOpen && (
          <motion.div
            className="map-legend-details"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            transition={
              reduceMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 300, damping: 28 }
            }
          >
            <div>
              <i style={{ background: "#2563EB" }} /> Master A
            </div>
            <div>
              <i style={{ background: "#F59E0B" }} /> Tinjauan B
            </div>
            <div>
              <i style={{ background: "#10B981" }} /> Sudah dikonfirmasi
            </div>
            <div>
              <i style={{ background: "#6366F1" }} /> Tidak ada di Pembanding B
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
  const point = hovered?.object;
  const overlap = point?.jenis === "tinjauan" && point.status !== "HANYA_DI_MASTER" &&
    point.jarak != null && point.jarak <= 1 && point.deskripsiA != null;
  return (
    <>
      <div
        className="map-canvas"
        ref={container}
        role="region"
        aria-label="Peta koordinat interaktif"
        data-ready={ready}
        data-tiles-ready={tilesReady}
        data-points={points.length}
        data-map-mode={satellite ? "satellite" : "standard"}
      />
      <div className="map-gradient" />
      {hovered && point && (
        <div
          role="tooltip"
          className={`map-point-tooltip ${satellite ? "map-satellite" : ""}`}
          style={{
            left: hovered.x + 14,
            top: hovered.y + 14,
            translate: `${hovered.x + 255 > (container.current?.clientWidth ?? Infinity) ? "calc(-100% - 28px)" : "0"} ${hovered.y + 135 > (container.current?.clientHeight ?? Infinity) ? "calc(-100% - 28px)" : "0"}`,
          }}
        >
          {overlap && <span><b>Master A:</b> {point.deskripsiA}</span>}
          {point.jenis === "master" || point.status === "HANYA_DI_MASTER" ? (
            <>
              <strong>{point.jenis === "master" ? "Master A" : "Tidak ada di Pembanding B"}</strong>
              <span>{point.deskripsi}</span>
            </>
          ) : (
            <>
              <span><b>Pembanding B:</b> {point.deskripsiB || "Tanpa deskripsi"}</span>
              <small>{LABEL_STATUS[point.status as Status]} · Jarak: {jarakLabel(point.jarak)}</small>
            </>
          )}
          {(overlap || point.jenis === "master" || point.status === "HANYA_DI_MASTER") && (
            <small>Sumber Master: {point.sumber || "Tidak diketahui"}</small>
          )}
        </div>
      )}
      {!clean && hudContainer
        ? createPortal(mapReadouts, hudContainer)
        : mapReadouts}
      <div className={`map-controls ${satellite ? "map-satellite" : ""}`}>
        <div>
          <button
            aria-label="Perbesar peta"
            onClick={() => map.current?.zoomIn()}
          >
            <Plus size={18} />
          </button>
          <button
            aria-label="Perkecil peta"
            onClick={() => map.current?.zoomOut()}
          >
            <Minus size={18} />
          </button>
          <i />
          <button
            aria-label="Kembali ke Bandung"
            onClick={() =>
              map.current?.flyTo({
                center: [107.605, -6.91],
                zoom: 13.8,
                bearing: -12,
                pitch: 45,
                duration: 1200,
              })
            }
          >
            <LocateFixed size={18} />
          </button>
          <button
            aria-label="Arah utara"
            onClick={() => map.current?.easeTo({ bearing: 0 })}
          >
            <Compass size={18} />
          </button>
        </div>
        <button
          className={pitch ? "active" : ""}
          aria-label="Ubah kemiringan peta"
          onClick={() => {
            map.current?.easeTo({ pitch: pitch ? 0 : 45, duration: 600 });
            setPitch(!pitch);
          }}
        >
          <Mountain size={18} />
          <span>{pitch ? "3D" : "2D"}</span>
        </button>
        <button aria-label="Ubah peta dasar" onClick={toggleSatellite}>
          <Layers2 size={18} />
        </button>
      </div>
      {notice && (
        <div className="map-notice" role="status">
          {notice}
        </div>
      )}
      <div className="map-attribution">
        {satellite ? (
          <a href="https://www.esri.com/" target="_blank" rel="noreferrer">
            Citra © Esri, Maxar, Earthstar Geographics
          </a>
        ) : (
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
          >
            © OpenStreetMap contributors
          </a>
        )}{" "}
        · WGS84
      </div>
    </>
  );
}
