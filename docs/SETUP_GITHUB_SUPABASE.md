# Tutorial Setup SIM-ALKES di Supabase dan GitHub

Ikuti langkah berikut dari awal sampai aplikasi berjalan di komputer Anda dan kode tersimpan di GitHub.

## Bagian A — Menyiapkan Supabase (penjelasan rinci)

Bagian ini menjelaskan setiap klik dan setiap perintah SQL. Ikuti berurutan. Total waktu sekitar 15 menit.

### A1. Buat akun dan project Supabase

1. Buka https://supabase.com di browser.
2. Klik **Start your project** atau **Sign in**. Daftar dengan GitHub atau email.
3. Setelah masuk ke dashboard, klik **New project**.
4. Isi formulir:
   - **Organization**: pilih organisasi Anda (biasanya nama akun).
   - **Name**: `sim-alkes`
   - **Database Password**: klik **Generate a password** atau buat sendiri. **Salin dan simpan** kata sandi ini. Kata sandi ini untuk database, bukan untuk login aplikasi.
   - **Region**: pilih `Southeast Asia (Singapore)` agar akses dari Indonesia cepat.
   - **Pricing Plan**: pilih **Free**.
5. Klik **Create new project**.
6. Tunggu 1–2 menit sampai status project **Active** (teks berubah dari "Setting up project").

### A2. Pahami isi folder `supabase/`

File SQL ada di folder `supabase/` pada project. Ada enam file yang harus dijalankan sesuai urutan. Jangan ubah urutannya karena file berikutnya bergantung pada file sebelumnya.

| Urutan | File | Isi |
|---|---|---|
| 1 | `migrations/001_schema.sql` | Tabel utama: `assets`, `rooms`, `asset_categories`, `technicians`, `calibration_providers`, `maintenance_records`, `calibration_records`, `mutations`, `settings`, `allowed_users`, `audit_logs`, `record_counters` |
| 2 | `migrations/002_functions.sql` | Fungsi allowlist, nomor otomatis, audit, view `asset_calibration_status`, RPC mutasi |
| 3 | `migrations/003_rls.sql` | Aturan keamanan baris (RLS) dan hak akses tabel |
| 4 | `migrations/004_storage.sql` | Lima bucket file privat dan policy-nya |
| 5 | `migrations/005_maintenance_attachment.sql` | Kolom lampiran pada catatan pemeliharaan |
| 6 | `seed.sql` | Pengaturan awal, 5 kategori contoh, 5 ruangan contoh |

### A3. Jalankan file SQL 001 sampai 005

Ulangi langkah ini untuk setiap file di bawah.

1. Di sidebar kiri dashboard Supabase, klik ikon **SQL Editor** (ikon seperti `>_`).
2. Klik **+ New query** (atau **New SQL snippet**).
3. Di komputer, buka file dengan Notepad atau editor teks lain, misalnya `supabase/migrations/001_schema.sql`.
4. Tekan **Ctrl+A** lalu **Ctrl+C** untuk menyalin semua isi file.
5. Klik di area tulis SQL Editor, lalu tekan **Ctrl+V** untuk menempel.
6. Periksa nama di tab: di dashboard baru, query ini akan tersimpan dengan nama seperti "Untitled query". Beri nama sesuai file, misalnya `001_schema`.
7. Klik tombol **Run** di kanan bawah editor (atau tekan **Ctrl+Enter**).
8. Lihat panel **Results** di bawah. Jika muncul **Success. No rows returned**, file berhasil. Jika muncul tulisan merah **ERROR**, lihat bagian "Jika ada error" di bawah.
9. Tutup tab query, lalu ulangi langkah 2–8 untuk file berikutnya sesuai urutan tabel di A2.

Catatan: file 001 membuat tabel. File 004 membuat bucket Storage. Semua file ini aman dijalankan satu kali. Jangan melewati file 003, karena tanpa file itu semua orang bisa membaca data.

### A4. Jalankan seed

1. Di SQL Editor, klik **New query**.
2. Salin seluruh isi `supabase/seed.sql` dan tempel.
3. Klik **Run**. Seed tidak membuat akun login. Seed hanya mengisi pengaturan awal (nama instansi contoh, zona waktu `Asia/Makassar`), kategori contoh, dan ruangan contoh.
4. Data contoh ini bisa diubah atau dihapus nanti dari menu **Pengaturan** dan **Ruangan** di aplikasi.

### A5. Buat akun admin

Akun admin dibuat terpisah dari SQL, lewat menu Authentication.

1. Di sidebar kiri, klik **Authentication**.
2. Klik **Users** (di bawah menu Authentication).
3. Klik tombol **Add user** di kanan atas, lalu pilih **Create new user**.
4. Isi **Email** (misalnya `admin@instansi.id`) dan **Password** (minimal 6 karakter).
5. Pastikan opsi **Auto Confirm User** aktif. Jika tidak ada, akun tetap bisa dipakai setelah Anda mengklik tautan konfirmasi di email, atau konfirmasi lewat menu user.
6. Klik **Create user**.
7. Di tabel Users, klik baris user yang baru dibuat. Salin nilai **User UID**, misalnya `8f14e45f-ceea-467a-9c3f-1234567890ab`. Nilai ini disebut UUID.

Simpan email, kata sandi, dan UUID ini. Ketiganya dipakai di langkah berikut.

**Cara 2 — hanya lewat SQL Editor (tanpa menu Users)**

Jika menu **Add user** tidak bisa dipakai, gunakan file `supabase/create_admin.sql`. File ini membuat user, mengonfirmasi email, dan memasukkan UUID ke `allowed_users` dalam satu langkah.

1. Buka `supabase/create_admin.sql` di editor teks.
2. Ganti `admin@instansi.id` dan `GantiKataSandi123!` dengan email dan kata sandi pilihan Anda. Kata sandi minimal 6 karakter.
3. Salin seluruh isi file ke SQL Editor, lalu klik **Run**.
4. Hasil yang benar: **Success. No rows returned**, lalu tabel `allowed_users` tampil di bawahnya dengan `is_active = true`.
5. Lewati langkah A6, karena file ini sudah mengisi allowlist.

Untuk mengganti kata sandi nanti, buka bagian komentar **MENGGANTI KATA SANDI** di akhir file, hapus tanda `--` di awal baris, ganti kata sandi, lalu Run.

Jika login muncul error **Database error querying schema**, artinya user dibuat lewat SQL dan kolom token di `auth.users` bernilai kosong (NULL). Jalankan `supabase/fix_admin.sql` di SQL Editor. File itu mengubah NULL menjadi string kosong, melengkapi identitas email, dan memastikan UUID ada di `allowed_users`. Setelah Run, tunggu 10 detik lalu login lagi.

Cara paling aman tetap membuat user lewat **Authentication → Users → Add user**, lalu jalankan hanya perintah `insert into public.allowed_users` dari langkah A6.

### A6. Masukkan admin ke allowlist

Aplikasi menolak semua akses kecuali UUID user ada di tabel `allowed_users`. Langkah ini wajib.

1. Salin perintah berikut ke SQL Editor (New query).
2. Ganti teks `UUID_AKUN_ADMIN` dengan UUID dari langkah A5. Pertahankan tanda kutip tunggal.

```sql
insert into public.allowed_users (user_id, label)
values ('UUID_AKUN_ADMIN', 'Administrator')
on conflict (user_id) do update set is_active = true;
```

Contoh hasil yang benar:

```sql
insert into public.allowed_users (user_id, label)
values ('8f14e45f-ceea-467a-9c3f-1234567890ab', 'Administrator')
on conflict (user_id) do update set is_active = true;
```

3. Klik **Run**. Hasil yang benar: **Success. No rows returned**.
4. Periksa dengan query ini:

```sql
select user_id, label, is_active from public.allowed_users;
```

Hasilnya harus menampilkan satu baris dengan UUID admin dan `is_active = true`.

Jika langkah ini terlewat, login di aplikasi akan berhasil tetapi data tidak muncul dan muncul pesan akses ditolak.

### A7. Matikan pendaftaran publik

Aplikasi hanya untuk satu admin. Tidak boleh ada orang lain yang bisa mendaftar sendiri.

1. Klik **Authentication** di sidebar.
2. Buka **Sign In / Providers** (di dashboard baru: **Authentication** → **Sign In / Providers**, lalu bagian **User Signups**).
3. Matikan opsi **Allow new users to sign up**.
4. Klik **Save**.

### A8. Ambil URL dan anon key (langkah rinci)

Nilai ini ada di dashboard project, bukan di halaman daftar project. Pastikan Anda sudah membuka project `sim-alkes`.

**Cara 1 — dari Project Settings**

1. Lihat sidebar kiri dashboard. Di bagian paling bawah ada ikon **gigi** dengan tulisan **Project Settings**. Klik ikon itu.
2. Di halaman pengaturan, cari menu **API** atau **API Keys** di daftar menu kiri/atas halaman.
   - Di tampilan lama: menu **API** ada di daftar menu Project Settings.
   - Di tampilan baru: menu bernama **API Keys**.
3. Di bagian atas halaman **API**, ada kotak bernama **Project URL** (atau **API URL**). Isinya seperti:
   `https://abcdefghijklmn.supabase.co`
   Klik tombol **Copy** di kanan kotak itu.
4. Di bagian **Project API keys** (atau **API Keys**), ada dua baris:
   - Baris dengan label **anon** / **public** / **Publishable key**. Kuncinya panjang dan diawali `eyJ...` (tampilan lama) atau `sb_publishable_...` (tampilan baru). **Ini yang Anda pakai.**
   - Baris dengan label **service_role** / **secret** / **Secret key**. **Jangan pakai baris ini.**
5. Klik tombol **Copy** pada baris **anon** / **Publishable key** saja.

**Cara 2 — dari tombol Connect (tampilan baru)**

1. Klik tombol **Connect** di bagian atas dashboard project.
2. Pilih tab **App Frameworks** atau **API**.
3. Salin **Project URL** dan **Publishable key** yang tampil.

**Cara memastikan nilai benar**

- **Project URL** selalu diawali `https://` dan diakhiri `.supabase.co`. Bukan alamat `supabase.com/dashboard/...`.
- **anon/publishable key** panjang (ratusan karakter) dan tidak berisi spasi.
- Jika key yang Anda salin diawali `sb_secret_` atau labelnya **service_role**, Anda salah baris. Hapus dan salin baris **anon/public/publishable**.
- Anda juga bisa mengklik ikon **mata** di sebelah key untuk melihat isinya, lalu menyalin manual dengan **Ctrl+C**.

**Mengapa tidak boleh service_role key**

Kunci `service_role` / `secret` melewati semua aturan keamanan (RLS). Siapa pun yang membuka aplikasi di browser bisa melihat kunci yang tertanam di file JavaScript. Jika kunci itu dipakai, orang lain bisa membaca, mengubah, dan menghapus seluruh database. Kunci anon/publishable hanya boleh mengakses data yang diizinkan aturan RLS, yaitu hanya akun admin yang ada di `allowed_users`.

Jika menu **API** tidak terlihat: pastikan Anda berada di dalam project, bukan di halaman utama Supabase. Klik nama project `sim-alkes` dulu di halaman **Projects**.

### A9. Isi file `.env` di komputer

1. Buka folder project `sim-alkes` di File Explorer.
2. Salin file `.env.example`, lalu ganti namanya menjadi `.env` (tanpa `.example`). Di Windows, aktifkan **View → Show → File name extensions** dulu.
3. Buka `.env` dengan Notepad, lalu isi:

```env
VITE_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=isi_anon_atau_publishable_key_di_sini
```

4. Simpan file (**Ctrl+S**). Pastikan tidak ada spasi di awal atau akhir baris.
5. Jangan menaruh tanda kutip di sekitar nilai.
6. File `.env` sudah tercantum di `.gitignore`, jadi tidak akan ikut ke GitHub.
7. Letak file harus di folder project: `sim-alkes/.env`, bukan `sim-alkes/src/.env`. Vite memakai `root: 'src'`, jadi `vite.config.js` sudah berisi `envDir: '..'` agar `.env` dibaca dari folder project.
8. Setelah mengubah `.env`, **hentikan dev server** (Ctrl+C) lalu jalankan `npm run dev` lagi. Vite hanya membaca `.env` saat server mulai.

### A10. Jalankan aplikasi dan uji login

1. Buka terminal (Git Bash atau PowerShell) di folder project `sim-alkes`.
2. Jalankan:

```bash
npm install
npm run dev
```

3. Tunggu sampai muncul baris `Local: http://127.0.0.1:5173/`.
4. Buka alamat itu di browser.
5. Login dengan email dan kata sandi dari langkah A5.
6. Jika berhasil, aplikasi membuka halaman **Dasbor**. Buka menu **Inventaris** atau **Pengaturan** untuk memastikan data bisa dibaca.

### Jika ada error

| Gejala | Penyebab dan perbaikan |
|---|---|
| Halaman putih atau pesan "Supabase belum dikonfigurasi" | `.env` belum ada atau salah isi. Periksa URL dan key, simpan file, lalu hentikan server (Ctrl+C) dan jalankan `npm run dev` lagi. Pastikan file ada di folder project, bukan di `src/`, dan `vite.config.js` berisi `envDir: '..'`. |
| Login gagal "Invalid login credentials" | Email atau kata sandi salah, atau user belum dikonfirmasi. Periksa di **Authentication → Users**, lalu edit user dan atur ulang kata sandi. |
| Login berhasil, tetapi data kosong dan muncul pesan akses ditolak | UUID admin belum ada di `allowed_users`. Ulangi langkah A6 dan pastikan UUID disalin lengkap. |
| Error "relation ... does not exist" saat menjalankan SQL | File migration belum dijalankan sesuai urutan. Jalankan ulang dari 001 sampai 005. |
| Error "permission denied" saat upload file | File `004_storage.sql` belum dijalankan atau gagal. Jalankan ulang file itu. |
| Login berhasil tetapi muncul "Email not confirmed" | Buka **Authentication → Users**, klik user, lalu konfirmasi email atau buat ulang user dengan **Auto Confirm User** aktif. |

Setelah aplikasi berjalan normal, lanjut ke Bagian B untuk menyimpan kode di GitHub.

## Bagian B — Menyimpan kode di GitHub

Project ini sudah memiliki remote GitHub: `https://github.com/mdy012/jdwlpolinew.git` dengan branch `main`. Jika Anda ingin memakai repositori lain, ganti alamat remote di langkah B3.

### B1. Periksa status

```bash
git status
```

Pastikan `.env` tidak muncul di daftar file yang akan di-commit.

### B2. Commit perubahan

```bash
git add .
git commit -m "Selesaikan SIM-ALKES step 0-11"
```

### B3. Atur remote dan push

Jika memakai repo yang sudah ada:

```bash
git remote -v
```

Pastikan alamatnya benar. Jika ingin mengganti:

```bash
git remote set-url origin https://github.com/USERNAME/NAMA_REPO.git
```

Lalu push:

```bash
git push -u origin main
```

Jika push ditolak karena branch lokal tertinggal dari remote, tarik perubahan dulu, lalu push lagi:

```bash
git pull --rebase origin main
git push -u origin main
```

### B4. Jika belum punya repositori GitHub

1. Buka https://github.com, login, klik **+** → **New repository**.
2. Isi nama repo, pilih **Private** bila kode tidak boleh publik. Jangan centang "Add a README".
3. Klik **Create repository**.
4. Jalankan di folder project (ganti `USERNAME` dan `NAMA_REPO`):

```bash
git remote add origin https://github.com/USERNAME/NAMA_REPO.git
git branch -M main
git push -u origin main
```

Saat diminta login, gunakan akun GitHub Anda. Jika GitHub meminta token, buat **Personal Access Token** di GitHub → Settings → Developer settings → Tokens (classic), lalu pakai token itu sebagai kata sandi.

### B5. Periksa hasil

Buka halaman repositori di GitHub. Pastikan file kode ada, dan file `.env` tidak ada.

## Bagian C — (Opsional) Deploy ke Vercel

Setelah kode ada di GitHub, ikuti `docs/DEPLOY_VERCEL.md`:

1. Import repo di Vercel.
2. Isi environment variable `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`.
3. Deploy, lalu isi **Site URL** di Supabase Authentication dengan alamat Vercel.

## Daftar periksa cepat

- [ ] Enam file SQL dijalankan tanpa error
- [ ] Akun admin dibuat dan UID-nya ada di `allowed_users`
- [ ] Pendaftaran publik dimatikan
- [ ] `.env` berisi URL dan anon key, tidak ikut di-commit
- [ ] `npm run dev` berjalan dan login berhasil
- [ ] Kode sudah di-push ke GitHub
