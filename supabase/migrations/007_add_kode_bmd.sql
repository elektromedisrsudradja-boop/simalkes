-- ============================================================
-- SIM-ALKES — 007_add_kode_bmd.sql
-- Tambah kolom kode BMD (Barang Milik Daerah) pada tabel assets.
-- ============================================================

alter table public.assets
  add column if not exists kode_bmd text;

-- Kode BMD opsional, tetapi unik bila diisi.
create unique index if not exists assets_kode_bmd_unique
  on public.assets (kode_bmd)
  where kode_bmd is not null and btrim(kode_bmd) <> '';

-- Validasi format: hanya angka dan titik, minimal 27 karakter.
-- (Pengecekan panjang/format juga dilakukan di frontend.)
alter table public.assets
  add constraint assets_kode_bmd_format
  check (kode_bmd is null or (btrim(kode_bmd) <> '' and kode_bmd ~ '^[0-9.]+$' and length(regexp_replace(btrim(kode_bmd), '[^0-9]', '', 'g')) >= 27))
  not valid;

alter table public.assets validate constraint assets_kode_bmd_format;