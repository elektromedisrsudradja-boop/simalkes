-- ============================================================
-- SIM-ALKES — 008_unique_inventory_code_ci.sql
-- Memastikan kode inventaris unik tanpa membedakan huruf besar/kecil
-- dan mengabaikan spasi di awal/akhir pada tingkat database.
-- Melengkapi constraint unique bawaan pada kolom assets.inventory_code.
-- ============================================================

create unique index if not exists assets_inventory_code_unique_ci
  on public.assets (upper(btrim(inventory_code)));

