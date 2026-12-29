# Panduan Pengguna SIM-ALKES

SIM-ALKES dipakai oleh satu admin untuk mencatat inventaris alat kesehatan beserta riwayat pemeliharaan, kalibrasi, dan mutasi.

## 1. Masuk dan keluar

1. Buka alamat aplikasi.
2. Isi email dan kata sandi admin, lalu klik **Masuk**.
3. Untuk keluar, klik **Keluar** di pojok menu.
4. Untuk lupa kata sandi, klik tautan **Lupa kata sandi** di halaman masuk, lalu ikuti email pemulihan.

Tidak ada pendaftaran akun baru. Akun admin hanya dibuat di Supabase.

## 2. Halaman utama

| Menu | Isi |
|---|---|
| Dasbor | Ringkasan jumlah alat, status kalibrasi, alat rusak, pemeliharaan, mutasi, dan grafik. |
| Inventaris | Daftar alat, pencarian, filter, tambah, ubah, arsipkan, detail, import, QR, cetak kartu. |
| Pemeliharaan | Catatan perbaikan dan perawatan per alat, dengan lampiran. |
| Kalibrasi | Catatan kalibrasi dan sertifikat. Status dihitung dari tanggal berlaku. |
| Wajib Kalibrasi | Daftar alat wajib kalibrasi beserta status jatuh tempo. |
| Mutasi | Perpindahan lokasi alat. Lokasi alat berubah otomatis lewat mutasi. |
| Laporan | 14 laporan siap pakai dengan filter, export PDF, XLSX, dan CSV. |
| Pengaturan | Kategori, ruangan, teknisi, penyelenggara kalibrasi, identitas institusi, dan backup. |

## 3. Mengisi data awal

1. Buka **Pengaturan**.
2. Isi **Identitas institusi**: nama institusi, logo, ambang peringatan kalibrasi (hari), zona waktu, dan format tanggal.
3. Isi master data: **Kategori**, **Ruangan**, **Teknisi**, dan **Penyelenggara kalibrasi**.

Data kategori dan ruangan harus ada sebelum mengisi alat.

## 4. Inventaris

### Tambah alat

1. Buka **Inventaris**, klik **Tambah alat**.
2. Isi kode inventaris (wajib, unik) dan nama alat (wajib).
3. Isi data lain: kategori, merek, model, nomor seri, pengadaan, ruangan awal, kondisi, status penggunaan, wajib kalibrasi dan intervalnya, foto.
4. Simpan. Ruangan awal menjadi lokasi alat. Setelah tersimpan, ruangan tidak bisa diubah lewat form ubah. Perubahan lokasi hanya lewat **Mutasi**.

### Cari dan filter

Gunakan kotak pencarian dan filter kategori, ruangan, kondisi, status penggunaan, wajib kalibrasi, serta tampilan arsip.

### Arsipkan alat

Buka detail alat, klik **Arsipkan**, lalu konfirmasi. Alat arsip tidak tampil di daftar aktif, tetapi riwayat dan laporannya tetap ada. Klik **Aktifkan kembali** untuk memulihkan.

### Import dari Excel

1. Klik **Import Excel**.
2. Pilih file Excel (.xlsx atau .xls). Baris pertama harus berisi nama kolom.
3. Periksa pemetaan kolom, lalu klik **Validasi & Pratinjau**.
4. Baris bermasalah ditandai merah beserta alasannya. Untuk kode yang sudah ada, pilih **Lewati** atau **Perbarui**. Perbarui tidak mengubah ruangan alat.
5. Pilih baris yang akan disimpan, klik **Simpan**. Ringkasan dan daftar baris gagal ditampilkan di akhir.

Kolom wajib: kode inventaris dan nama alat. Kategori dan ruangan dicocokkan dengan nama yang sudah ada di Pengaturan.

#### Format Excel yang dianjurkan

Klik **Unduh template Excel** di halaman Import. Template berisi nama kolom dan 2 baris contoh. Ganti contoh dengan data asli, atau hapus baris contoh.

Aturan file:

- Simpan sebagai Excel Workbook (.xlsx). File CSV tidak diterima di halaman Import.
- Baris pertama berisi nama kolom. Jangan ubah nama kolom template.
- Satu baris berisi satu alat. Jangan ada baris kosong di tengah data.
- Tanggal ditulis `YYYY-MM-DD` (contoh `2024-01-15`). Format `DD/MM/YYYY` juga diterima.
- Nilai uang berupa angka tanpa titik dan tanpa `Rp` (contoh `125000000`).
- Kondisi: `Baik`, `Rusak ringan`, `Rusak berat`, atau `Tidak diketahui`.
- Status penggunaan: `Digunakan`, `Tidak digunakan`, `Dalam perbaikan`, `Dipinjamkan`, atau `Dihapuskan`.
- Wajib kalibrasi: `Ya` atau `Tidak`.
- Kategori dan ruangan harus sama dengan nama di Pengaturan. Bila belum ada, kosongkan dahulu.

### QR dan kartu alat

Di detail alat ada QR yang mengarah ke halaman detail. Klik **Cetak kartu** untuk mencetak kartu identitas alat, lalu pilih printer atau simpan sebagai PDF.

## 5. Pemeliharaan

1. Buka **Pemeliharaan**, klik **Catat pemeliharaan**.
2. Pilih alat, jenis, tanggal, teknisi, hasil, biaya, tindak lanjut, dan lampiran bila ada.
3. Saat menandai selesai, aplikasi menawarkan pembaruan kondisi alat. Pilih **Ya** bila kondisi berubah.

## 6. Kalibrasi

1. Buka **Kalibrasi**, klik **Catat kalibrasi**.
2. Pilih alat, isi tanggal kalibrasi, penyelenggara, nomor sertifikat, hasil, dan tanggal berlaku. Unggah sertifikat.
3. Status dihitung dari tanggal berlaku: belum ada data, berlaku, segera jatuh tempo, atau kedaluwarsa. Hasil **Tidak memenuhi** ditampilkan terpisah.

Import kalibrasi: klik **Import Excel** di halaman Kalibrasi. Alat dicocokkan lewat kode inventaris.

Klik **Unduh template Excel** di halaman Import Kalibrasi untuk mendapat file contoh. Kolomnya: kode inventaris, tanggal kalibrasi, berlaku sampai, penyelenggara, nomor sertifikat, hasil kalibrasi, dan catatan. Tanggal ditulis `YYYY-MM-DD`. Hasil kalibrasi diisi `Memenuhi`, `Tidak memenuhi`, `Perlu tindak lanjut`, atau `Tidak diketahui`.

## 7. Mutasi

1. Buka **Mutasi**, klik **Catat mutasi**.
2. Pilih alat. Lokasi asal terisi otomatis dari lokasi alat saat ini.
3. Pilih ruangan tujuan (tidak boleh sama dengan asal), isi tanggal, penanggung jawab, dan data pendukung. Unggah dokumen bila ada.
4. Simpan. Catatan mutasi dan perubahan lokasi alat tersimpan sekaligus.
5. Untuk membatalkan, buka detail mutasi, klik **Batalkan mutasi**, dan tulis alasan. Lokasi alat kembali ke ruangan asal.

## 8. Laporan

1. Buka **Laporan**, pilih jenis laporan.
2. Isi filter, klik **Tampilkan**. Pratinjau menampilkan maksimal 200 baris.
3. Klik **PDF**, **XLSX**, atau **CSV** untuk mengunduh seluruh data sesuai filter.

## 9. Backup

1. Buka **Pengaturan → Backup**.
2. Klik **Download backup JSON** untuk mengunduh semua tabel.
3. Untuk satu tabel saja, pilih tabel lalu klik **Download CSV tabel**.

File lampiran di Storage tidak ikut dalam backup JSON. Unduh lampiran secara terpisah dari Supabase Storage. Prosedur restore ada di `docs/RESTORE_BACKUP.md`.

## 10. Catatan penting

- Jangan menyimpan data pasien di catatan atau lampiran.
- Simpan backup di media yang terpisah dari komputer ini.
- Pakai browser modern: Chrome, Edge, Firefox, atau Safari.
