-- ============================================================
-- SIM-ALKES — seed.sql
-- Data awal. Aman dijalankan berulang (idempotent).
-- Jalankan setelah migration 001–004.
-- ============================================================

-- Baris pengaturan tunggal (PRD 6.2 G).
insert into public.settings (
  institution_name, calibration_warning_days, timezone, date_format
)
values (
  'Instansi Contoh', 30, 'Asia/Makassar', 'dd MMM yyyy'
)
on conflict (is_singleton) do nothing;

-- Contoh kategori alat.
insert into public.asset_categories (name, description)
values
  ('Alat Diagnostik', 'Alat untuk menegakkan diagnosis'),
  ('Alat Terapi', 'Alat untuk tindakan terapi'),
  ('Alat Monitor', 'Alat pemantau pasien'),
  ('Alat Laboratorium', 'Alat untuk pemeriksaan laboratorium'),
  ('Peralatan Bedah', 'Instrumen dan peralatan bedah')
on conflict (name) do nothing;

-- Contoh ruangan.
insert into public.rooms (name, building, floor, description)
values
  ('Poli Umum', 'Gedung A', 'Lantai 1', 'Ruang pemeriksaan umum'),
  ('IGD', 'Gedung A', 'Lantai 1', 'Instalasi gawat darurat'),
  ('Ruang Rawat Inap', 'Gedung B', 'Lantai 2', 'Rawat inap umum'),
  ('Laboratorium', 'Gedung B', 'Lantai 1', 'Laboratorium klinik'),
  ('Ruang Elektromedis', 'Gedung C', 'Lantai 1', 'Unit pengelola alat kesehatan')
on conflict do nothing;

-- ------------------------------------------------------------
-- Akun administrator tunggal (PRD 2.3, 7.1).
-- 1) Buat user di Supabase Dashboard > Authentication > Users (Add user).
-- 2) Salin UUID user, lalu jalankan:
--
--    insert into public.allowed_users (user_id, label)
--    values ('REPLACE_WITH_ADMIN_USER_UUID', 'Administrator')
--    on conflict (user_id) do update set is_active = true;
--
-- 3) Nonaktifkan signup publik di Authentication > Providers / User Signups.
-- ------------------------------------------------------------
