-- ============================================================
-- SIM-ALKES — 006_reset_all_data.sql
-- Fungsi hapus seluruh data isian dari menu Pengaturan > Backup.
-- Yang dihapus: semua data operasional, master data, audit log,
-- dan counter nomor catatan.
-- Yang tetap: profil institusi + logo (tabel settings) dan akun admin
-- (auth.users, allowed_users).
-- Dijalankan sebagai security definer karena audit_logs dan
-- record_counters tidak punya hak delete untuk client.
-- ============================================================

create or replace function public.reset_all_data()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_allowed_user() then
    raise exception 'Akses ditolak.' using errcode = '42501';
  end if;

  -- Urutan hapus mengikuti relasi foreign key (anak dulu, lalu induk).
  -- Klausa WHERE wajib karena ekstensi safeupdate Supabase aktif.
  delete from public.mutations where id is not null;
  delete from public.calibration_records where id is not null;
  delete from public.maintenance_records where id is not null;
  delete from public.assets where id is not null;
  delete from public.calibration_providers where id is not null;
  delete from public.technicians where id is not null;
  delete from public.rooms where id is not null;
  delete from public.asset_categories where id is not null;

  -- Hapus jejak audit dan reset penomoran catatan otomatis.
  delete from public.audit_logs where id is not null;
  delete from public.record_counters where prefix is not null;
end;
$$;

revoke all on function public.reset_all_data() from public, anon;
grant execute on function public.reset_all_data() to authenticated;
