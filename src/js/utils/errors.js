export function toFriendlyError(error, fallback = 'Terjadi kesalahan. Coba lagi.') {
  if (!error) return fallback;

  const code = error.code || '';
  const message = error.message || '';

  if (code === '23505' || /duplicate key/i.test(message)) {
    return 'Data dengan nama yang sama sudah ada.';
  }
  if (code === '23503' || /foreign key/i.test(message)) {
    return 'Data masih dipakai oleh data lain dan tidak dapat dihapus.';
  }
  if (code === '23514' || /violates check constraint/i.test(message)) {
    return 'Data tidak memenuhi aturan. Periksa isian formulir.';
  }
  if (code === '23502' || /null value in column/i.test(message)) {
    return 'Ada kolom wajib yang belum diisi.';
  }
  if (code === '42501' || /row-level security|Akses ditolak/i.test(message)) {
    return 'Akses ditolak. Pastikan akun Anda terdaftar sebagai admin.';
  }
  if (/Failed to fetch|NetworkError|fetch failed/i.test(message)) {
    return 'Tidak dapat terhubung ke server. Periksa koneksi internet.';
  }
  return message || fallback;
}
