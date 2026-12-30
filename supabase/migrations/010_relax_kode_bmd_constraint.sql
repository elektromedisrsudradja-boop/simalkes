-- ============================================================
-- SIM-ALKES — 010_relax_kode_bmd_constraint.sql
-- Melonggarkan validasi format kode_bmd agar dinamis:
-- tidak ada batas minimal panjang/jumlah digit, cukup angka dan titik.
-- Contoh valid: 1.3.2.07.001.005.081.000009
-- ============================================================

alter table public.assets
  drop constraint if exists assets_kode_bmd_format;

alter table public.assets
  add constraint assets_kode_bmd_format
  check (
    kode_bmd is null
    or (
      btrim(kode_bmd) <> ''
      and btrim(kode_bmd) ~ '^[0-9.]+$'
      and btrim(kode_bmd) ~ '[0-9]'
    )
  );

