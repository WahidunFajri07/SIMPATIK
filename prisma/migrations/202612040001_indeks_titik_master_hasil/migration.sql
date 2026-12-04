-- Speed up ON DELETE SET NULL when deleting Master sources.
CREATE INDEX "hasil_pencocokan_titik_master_id_idx"
ON "hasil_pencocokan"("titik_master_id");
