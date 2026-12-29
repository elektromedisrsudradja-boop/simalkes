-- ============================================================
-- SIM-ALKES — 005_maintenance_attachment.sql
-- Kolom lampiran pada catatan pemeliharaan (PRD 3.3, 8.4).
-- File lampiran disimpan di bucket privat maintenance-attachments.
-- ============================================================

alter table public.maintenance_records
  add column if not exists attachment_path text;
