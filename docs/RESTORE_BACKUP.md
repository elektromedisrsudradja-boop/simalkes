# Prosedur Restore Backup SIM-ALKES

Backup JSON dari **Pengaturan → Backup** berisi 10 tabel dengan ID dan relasi:

1. `settings`
2. `asset_categories`
3. `rooms`
4. `technicians`
5. `calibration_providers`
6. `assets`
7. `maintenance_records`
8. `calibration_records`
9. `mutations`
10. `audit_logs`

File lampiran (foto alat, sertifikat, lampiran pemeliharaan, dokumen mutasi, logo) ada di bucket Storage dan **tidak** termasuk dalam JSON. Unduh dari Supabase Storage secara terpisah.

## Peringatan

- Uji prosedur ini di **project uji**, bukan langsung di project produksi.
- Restore menimpa data dengan ID yang sama. Buat backup baru sebelum restore.
- Urutan insert harus mengikuti urutan di atas agar foreign key terpenuhi.
- Jangan jalankan restore di project yang masih dipakai pengguna.

## Langkah restore ke project Supabase

1. Jalankan semua migration `supabase/migrations/001`–`005` di project tujuan.
2. Buka Supabase Dashboard → SQL Editor.
3. Tempel seluruh isi file backup JSON sebagai teks di dalam blok berikut. Ganti `ISI_BACKUP_JSON` dengan isi file.

```sql
do $$
declare
  p_data jsonb := 'ISI_BACKUP_JSON'::jsonb;
  t text;
  v_rows jsonb;
begin
  -- Kosongkan tabel anak lebih dulu.
  foreach t in array array[
    'audit_logs', 'mutations', 'calibration_records', 'maintenance_records',
    'assets', 'calibration_providers', 'technicians', 'rooms', 'asset_categories', 'settings'
  ] loop
    execute format('delete from public.%I', t);
  end loop;

  -- Insert sesuai urutan induk ke anak.
  foreach t in array array[
    'asset_categories', 'rooms', 'technicians', 'calibration_providers',
    'assets', 'maintenance_records', 'calibration_records', 'mutations', 'audit_logs'
  ] loop
    v_rows := coalesce(p_data -> 'tables' -> t, '[]'::jsonb);
    if jsonb_array_length(v_rows) > 0 then
      execute format(
        'insert into public.%I select * from jsonb_populate_recordset(null::public.%I, $1)',
        t, t
      ) using v_rows;
    end if;
  end loop;

  -- Pengaturan: satu baris tunggal.
  v_rows := coalesce(p_data -> 'tables' -> 'settings', '[]'::jsonb);
  if jsonb_array_length(v_rows) > 0 then
    insert into public.settings
    select * from jsonb_populate_recordset(null::public.settings, v_rows);
  end if;
end $$;
```

4. Periksa jumlah baris tiap tabel di Table Editor dan buka beberapa detail alat di aplikasi.
5. Jika ada kolom yang tidak cocok (backup dari versi skema lain), `jsonb_populate_recordset` akan gagal dan seluruh perintah dibatalkan. Perbaiki backup atau sesuaikan skema lebih dulu.
6. Untuk project yang memakai allowlist admin, pastikan baris `allowed_users` di project tujuan sudah berisi UUID admin yang benar. Tabel ini tidak ada di backup.

## Mengembalikan lampiran

1. Unduh file dari bucket project lama: `asset-photos`, `calibration-certificates`, `maintenance-attachments`, `mutation-documents`, `institution-assets`.
2. Unggah ke bucket yang sama di project baru dengan nama path yang sama seperti di kolom `photo_path`, `certificate_path`, `attachment_path`, `document_path`, dan `institution_logo_path`.
3. Uji dengan membuka detail alat dan mengunduh satu sertifikat.

## Uji yang disarankan setelah restore

- Login admin berhasil dan data tampil.
- Detail alat menampilkan riwayat pemeliharaan, kalibrasi, dan mutasi.
- Status kalibrasi di Dasbor dan Wajib Kalibrasi sesuai data.
- Mutasi baru berhasil dan mengubah lokasi alat.
- Lampiran bisa dibuka lewat signed URL.
