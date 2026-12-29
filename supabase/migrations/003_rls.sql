-- ============================================================
-- SIM-ALKES — 003_rls.sql
-- Row Level Security untuk semua tabel (PRD 7.2).
-- Aturan:
--  - anon: tidak ada akses ke tabel/view mana pun.
--  - authenticated: hanya auth.uid() yang ada di allowed_users (aktif).
--  - allowed_users dan record_counters: tidak ada policy client.
-- ============================================================

-- Cabut akses anon pada semua tabel public (lapisan tambahan selain RLS).
revoke all on all tables in schema public from anon;

-- Tabel dengan akses penuh untuk pengguna yang diizinkan.
do $$
declare
  t text;
begin
  foreach t in array array[
    'asset_categories', 'rooms', 'technicians', 'calibration_providers',
    'assets', 'maintenance_records', 'calibration_records', 'mutations', 'settings'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "allowed_user_all" on public.%I', t);
    execute format(
      'create policy "allowed_user_all" on public.%I for all to authenticated using (public.is_allowed_user()) with check (public.is_allowed_user())',
      t
    );
  end loop;
end;
$$;

-- audit_logs: ditulis oleh trigger (security definer).
-- Pengguna yang diizinkan hanya boleh membaca.
alter table public.audit_logs enable row level security;
drop policy if exists "allowed_user_select" on public.audit_logs;
create policy "allowed_user_select"
  on public.audit_logs
  for select
  to authenticated
  using (public.is_allowed_user());

-- allowed_users dan record_counters: RLS aktif tanpa policy.
-- Akses hanya lewat SQL Editor / service role (server-side).
alter table public.allowed_users enable row level security;
alter table public.record_counters enable row level security;

-- Hak akses tabel untuk authenticated.
grant select, insert, update, delete on
  public.asset_categories,
  public.rooms,
  public.technicians,
  public.calibration_providers,
  public.assets,
  public.maintenance_records,
  public.calibration_records,
  public.mutations,
  public.settings
to authenticated;

grant select on public.audit_logs to authenticated;
revoke insert, update, delete on public.audit_logs from authenticated;
revoke all on public.allowed_users, public.record_counters from authenticated;

-- View status kalibrasi: baca saja untuk pengguna yang diizinkan.
revoke all on public.asset_calibration_status from anon;
grant select on public.asset_calibration_status to authenticated;

-- Fungsi: anon tidak boleh memanggil; authenticated boleh memanggil.
revoke all on function public.is_allowed_user() from public, anon;
revoke all on function public.next_record_number(text) from public, anon;
revoke all on function public.record_mutation(uuid, date, uuid, text, text, text, text, text, text, text) from public, anon;
revoke all on function public.cancel_mutation(uuid, text) from public, anon;
revoke all on function public.app_today() from public, anon;

grant execute on function public.is_allowed_user() to authenticated;
grant execute on function public.next_record_number(text) to authenticated;
grant execute on function public.record_mutation(uuid, date, uuid, text, text, text, text, text, text, text) to authenticated;
grant execute on function public.cancel_mutation(uuid, text) to authenticated;
grant execute on function public.app_today() to authenticated;
