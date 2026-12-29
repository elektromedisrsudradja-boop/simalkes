# Panduan Deploy ke Vercel

Aplikasi ini hanya frontend statis. Database, Auth, dan Storage memakai Supabase.

## Prasyarat

- Project Supabase sudah dibuat dan semua migration `supabase/migrations/001`–`005` serta `supabase/seed.sql` sudah dijalankan (lihat `supabase/README.md`).
- Akun admin sudah dibuat di Supabase Authentication, UUID-nya sudah masuk `public.allowed_users`, dan pendaftaran publik sudah dimatikan.
- Kode sudah di repositori GitHub.
- `.env` tidak ikut di-commit (sudah ada di `.gitignore`).

## Langkah deploy

1. Buka https://vercel.com dan login, lalu pilih **Add New → Project**.
2. Pilih repositori GitHub SIM-ALKES.
3. Vercel membaca `vercel.json`: framework Vite, perintah build `npm run build`, folder output `dist`.
4. Di bagian **Environment Variables**, tambahkan:
   - `VITE_SUPABASE_URL` = URL project Supabase
   - `VITE_SUPABASE_ANON_KEY` = anon key project Supabase
5. Klik **Deploy**.
6. Setelah selesai, buka URL Vercel, login dengan akun admin, lalu uji: Dasbor, Inventaris, Kalibrasi, Mutasi, Laporan, dan Backup.

## Setelah deploy

- Di Supabase Dashboard → Authentication → URL Configuration, isi **Site URL** dengan alamat Vercel, dan tambahkan alamat Vercel ke **Redirect URLs**. Ini diperlukan untuk email lupa kata sandi.
- Jangan pernah menambahkan `service_role` key ke environment variable Vercel.
- Setiap push ke branch utama akan otomatis di-deploy ulang.
- Build ulang secara manual setiap kali dependency atau kode berubah.

## Catatan paket gratis

Vercel Hobby untuk penggunaan personal/non-komersial dan Supabase Free dapat di-pause setelah tidak aktif. Periksa ketentuan paket sebelum dipakai sebagai layanan operasional institusi.
