"use client";

import { useState } from "react";
import { Check, Plus, Search } from "lucide-react";
import { jumlah } from "@/lib/klien";
import type { Master } from "@/lib/tipe";

export function PemilihMaster({ masters, ids, setIds, terkunci, onBuka, onTambah }: {
  masters: Master[];
  ids: string[];
  setIds: React.Dispatch<React.SetStateAction<string[]>>;
  terkunci: boolean;
  onBuka?: () => void;
  onTambah?: () => void;
}) {
  const [buka, setBuka] = useState(false);
  const [cari, setCari] = useState("");
  const dipilih = masters.filter((m) => ids.includes(m.id));
  const opsi = buka && !terkunci ? masters.filter((m) => `${m.nama} ${m.kategori}`.toLowerCase().includes(cari.trim().toLowerCase())) : [];
  return (
    <div className="master-picker">
      <span className="field-label">Sumber master acuan</span>
      {!masters.length ? <div className="error">Belum ada master. Tambahkan di Gudang Master.</div> : <>
        <div className="master-tags" role="group" aria-label="Master acuan terpilih">
          {dipilih.map((m) => (
            <span className="master-chip" key={m.id}>
              {m.nama}<small>{jumlah(m.total)} titik</small>
              <button type="button" className="master-chip-remove" aria-label={`Lepas ${m.nama}`} disabled={terkunci} onClick={() => setIds((current) => current.filter((id) => id !== m.id))}>×</button>
            </span>
          ))}
          <button type="button" className="master-add" data-tutorial="master-acuan" disabled={terkunci} aria-expanded={buka && !terkunci} onClick={() => { setBuka(!buka); if (!buka) onBuka?.(); }}>
            <Plus size={14} aria-hidden="true" /> Tambahkan Master Acuan
          </button>
        </div>
        <p className="master-total" aria-live="polite">
          {ids.length} master dipilih · {jumlah(dipilih.reduce((n, m) => n + m.total, 0))} titik acuan
          {ids.length >= 50 && " · Maksimal 50 master per sesi"}
        </p>
        {buka && !terkunci && <div className="master-options">
          <div className="master-search">
            <Search size={14} aria-hidden="true" />
            <input type="search" aria-label="Cari master acuan" value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama atau kategori…" />
          </div>
          <div className="master-option-list" role="group" aria-label="Pilih master acuan" data-tutorial="opsi-master">
            {opsi.map((m) => {
              const ada = ids.includes(m.id);
              return <button type="button" className="master-option" key={m.id} aria-pressed={ada} disabled={ada || ids.length >= 50} onClick={() => {
                setIds((current) => current.includes(m.id) || current.length >= 50 ? current : [...current, m.id]);
                onTambah?.();
              }}>
                <span>{m.nama}<small>{m.kategori} · {jumlah(m.total)} titik</small></span>
                {ada && <Check size={14} aria-hidden="true" />}
              </button>;
            })}
            {!opsi.length && <p className="master-total">Tidak ada master yang cocok.</p>}
          </div>
        </div>}
      </>}
    </div>
  );
}
