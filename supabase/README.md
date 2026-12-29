# Supabase — Step 1

## Urutan menjalankan

Jalankan file di folder `migrations/` sesuai urutan, lalu `seed.sql`.
Cara paling mudah: buka Supabase Dashboard → SQL Editor, tempel isi file, klik Run.
Bisa juga lewat Supabase CLI: `supabase db push` (setelah `supabase link`).

1. `migrations/001_schema.sql` — tabel, constraint, index, trigger `updated_at`
2. `migrations/002_functions.sql` — allowlist, nomor otomatis, audit, view status kalibrasi, RPC mutasi
3. `migrations/003_rls.sql` — RLS dan hak akses
4. `migrations/004_storage.sql` — bucket privat dan policy
5. `migrations/005_maintenance_attachment.sql` — kolom lampiran pada catatan pemeliharaan
6. `seed.sql` — pengaturan awal, contoh kategori dan ruangan

## Setelah migration

1. Di Supabase Dashboard → Authentication → Users, tambah akun admin (email + password).
2. Salin UUID akun, lalu jalankan di SQL Editor:

   ```sql
   insert into public.allowed_users (user_id, label)
   values ('UUID_AKUN_ADMIN', 'Administrator')
   on conflict (user_id) do update set is_active = true;
   ```

3. Nonaktifkan pendaftaran publik: Authentication → Sign In / Providers → matikan "Allow new users to sign up".
4. Uji akses:
   - Dengan anon key tanpa login, `select * from assets` harus gagal/kosong (RLS menolak).
   - Dengan akun admin yang ada di allowlist, query berhasil.

## Catatan

- Jangan pernah memakai `service_role` key di frontend atau variabel `VITE_`.
- Lokasi alat tidak bisa diubah langsung lewat UPDATE biasa setelah terisi.
  Perubahan lokasi harus lewat RPC `record_mutation(...)`.
- Pembatalan mutasi lewat RPC `cancel_mutation(mutation_id, alasan)`.
- Status kalibrasi dibaca dari view `asset_calibration_status`.
- Format nomor otomatis: `PM-YYYYMM-0001`, `KAL-YYYYMM-0001`, `MUT-YYYYMM-0001`.
- Pengecualian darurat (koreksi admin dengan alasan) dapat dilakukan lewat SQL Editor
  oleh pemilik project: set `app.allow_room_change` dalam transaksi yang sama.
