ALTER TYPE "Status" ADD VALUE 'HANYA_DI_MASTER';

ALTER TABLE sesi_pencocokan
  ADD COLUMN sertakan_sisa_master BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN total_master_acuan INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN total_pembanding_b INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN audit_selesai BOOLEAN NOT NULL DEFAULT false;

UPDATE sesi_pencocokan SET total_pembanding_b = total_data;

ALTER TABLE hasil_pencocokan
  ALTER COLUMN deskripsi_b DROP NOT NULL,
  ALTER COLUMN deskripsi_b DROP DEFAULT,
  ALTER COLUMN koordinat_b_x DROP NOT NULL,
  ALTER COLUMN koordinat_b_y DROP NOT NULL,
  DROP CONSTRAINT hasil_koordinat_valid,
  ADD CONSTRAINT hasil_koordinat_valid CHECK ((
    (status_keterangan::text = 'HANYA_DI_MASTER'
      AND koordinat_a_x BETWEEN -180 AND 180 AND koordinat_a_y BETWEEN -90 AND 90
      AND deskripsi_a IS NOT NULL AND sumber_master IS NOT NULL
      AND koordinat_b_x IS NULL AND koordinat_b_y IS NULL AND deskripsi_b IS NULL AND jarak_meter IS NULL)
    OR (status_keterangan::text <> 'HANYA_DI_MASTER'
      AND koordinat_b_x BETWEEN -180 AND 180 AND koordinat_b_y BETWEEN -90 AND 90)
  ) IS TRUE);

CREATE INDEX hasil_pencocokan_sesi_id_titik_master_id_idx
  ON hasil_pencocokan(sesi_id, titik_master_id);

CREATE OR REPLACE FUNCTION isi_geom_hasil() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.geom := ST_SetSRID(ST_MakePoint(
    COALESCE(NEW.hasil_x, NEW.koordinat_b_x, NEW.koordinat_a_x),
    COALESCE(NEW.hasil_y, NEW.koordinat_b_y, NEW.koordinat_a_y)
  ), 4326);
  RETURN NEW;
END $$;

DROP TRIGGER isi_geom_hasil ON hasil_pencocokan;
CREATE TRIGGER isi_geom_hasil BEFORE INSERT OR UPDATE OF
  hasil_x, hasil_y, koordinat_b_x, koordinat_b_y, koordinat_a_x, koordinat_a_y
  ON hasil_pencocokan FOR EACH ROW EXECUTE FUNCTION isi_geom_hasil();

UPDATE hasil_pencocokan SET hasil_x = hasil_x WHERE hasil_x IS NOT NULL OR hasil_y IS NOT NULL;
