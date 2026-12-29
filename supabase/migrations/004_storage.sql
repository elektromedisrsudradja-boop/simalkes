-- ============================================================
-- SIM-ALKES — 004_storage.sql
-- Bucket Storage privat + policy (PRD 7.3).
-- Semua bucket private; akses file melalui signed URL.
-- Batas ukuran awal: 10 MB per file.
-- ============================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('asset-photos', 'asset-photos', false, 10485760,
    array['image/jpeg', 'image/png', 'image/webp']),
  ('calibration-certificates', 'calibration-certificates', false, 10485760,
    array['application/pdf', 'image/jpeg', 'image/png']),
  ('maintenance-attachments', 'maintenance-attachments', false, 10485760,
    array['application/pdf', 'image/jpeg', 'image/png']),
  ('mutation-documents', 'mutation-documents', false, 10485760,
    array['application/pdf', 'image/jpeg', 'image/png']),
  ('institution-assets', 'institution-assets', false, 10485760,
    array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Selalu pastikan bucket tetap privat.
update storage.buckets
set public = false
where id in (
  'asset-photos',
  'calibration-certificates',
  'maintenance-attachments',
  'mutation-documents',
  'institution-assets'
);

-- Policy pada storage.objects: hanya pengguna yang diizinkan, dan hanya
-- untuk bucket SIM-ALKES.
drop policy if exists "sim_alkes_objects_select" on storage.objects;
create policy "sim_alkes_objects_select"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id in (
      'asset-photos',
      'calibration-certificates',
      'maintenance-attachments',
      'mutation-documents',
      'institution-assets'
    )
    and public.is_allowed_user()
  );

drop policy if exists "sim_alkes_objects_insert" on storage.objects;
create policy "sim_alkes_objects_insert"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id in (
      'asset-photos',
      'calibration-certificates',
      'maintenance-attachments',
      'mutation-documents',
      'institution-assets'
    )
    and public.is_allowed_user()
  );

drop policy if exists "sim_alkes_objects_update" on storage.objects;
create policy "sim_alkes_objects_update"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id in (
      'asset-photos',
      'calibration-certificates',
      'maintenance-attachments',
      'mutation-documents',
      'institution-assets'
    )
    and public.is_allowed_user()
  )
  with check (
    bucket_id in (
      'asset-photos',
      'calibration-certificates',
      'maintenance-attachments',
      'mutation-documents',
      'institution-assets'
    )
    and public.is_allowed_user()
  );

drop policy if exists "sim_alkes_objects_delete" on storage.objects;
create policy "sim_alkes_objects_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id in (
      'asset-photos',
      'calibration-certificates',
      'maintenance-attachments',
      'mutation-documents',
      'institution-assets'
    )
    and public.is_allowed_user()
  );
