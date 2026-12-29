-- ============================================================
-- SIM-ALKES — 002_functions.sql
-- Fungsi bantu, trigger nomor otomatis, audit log, view status kalibrasi,
-- guard perubahan ruangan, dan RPC transaksi mutasi.
-- Acuan: PRD 6.5, 6.6, dan 7.2.
-- ============================================================

-- ------------------------------------------------------------
-- Cek allowlist pengguna (PRD 7.2).
-- security definer agar bisa membaca allowed_users tanpa membuka tabel itu ke client.
-- ------------------------------------------------------------
create or replace function public.is_allowed_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.allowed_users au
    where au.user_id = auth.uid()
      and au.is_active = true
  );
$$;

-- ------------------------------------------------------------
-- Tanggal hari ini menurut zona waktu aplikasi di settings.
-- ------------------------------------------------------------
create or replace function public.app_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone coalesce(
    (select s.timezone from public.settings s limit 1),
    'Asia/Makassar'
  ))::date;
$$;

-- ------------------------------------------------------------
-- Nomor catatan otomatis: PREFIX-YYYYMM-0001 (PRD 3.3, 3.4, 3.5).
-- Dipanggil oleh trigger sebelum insert.
-- ------------------------------------------------------------
create or replace function public.next_record_number(p_prefix text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period text;
  v_number integer;
begin
  if auth.uid() is not null and not public.is_allowed_user() then
    raise exception 'Akses ditolak.' using errcode = '42501';
  end if;

  v_period := to_char(now() at time zone coalesce(
    (select s.timezone from public.settings s limit 1),
    'Asia/Makassar'
  ), 'YYYYMM');

  insert into public.record_counters (prefix, period, last_number)
  values (p_prefix, v_period, 1)
  on conflict (prefix, period)
    do update set last_number = public.record_counters.last_number + 1
  returning last_number into v_number;

  return p_prefix || '-' || v_period || '-' || lpad(v_number::text, 4, '0');
end;
$$;

create or replace function public.set_maintenance_record_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.record_number is null or btrim(new.record_number) = '' then
    new.record_number := public.next_record_number('PM');
  end if;
  return new;
end;
$$;

create or replace function public.set_calibration_record_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.record_number is null or btrim(new.record_number) = '' then
    new.record_number := public.next_record_number('KAL');
  end if;
  return new;
end;
$$;

create or replace function public.set_mutation_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.mutation_number is null or btrim(new.mutation_number) = '' then
    new.mutation_number := public.next_record_number('MUT');
  end if;
  return new;
end;
$$;

drop trigger if exists maintenance_records_set_number on public.maintenance_records;
create trigger maintenance_records_set_number
  before insert on public.maintenance_records
  for each row execute function public.set_maintenance_record_number();

drop trigger if exists calibration_records_set_number on public.calibration_records;
create trigger calibration_records_set_number
  before insert on public.calibration_records
  for each row execute function public.set_calibration_record_number();

drop trigger if exists mutations_set_number on public.mutations;
create trigger mutations_set_number
  before insert on public.mutations
  for each row execute function public.set_mutation_number();

-- ------------------------------------------------------------
-- Audit log otomatis untuk aksi penting (PRD 6.2 H, 7.2).
-- ------------------------------------------------------------
create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb;
  v_label text;
  v_description text;
begin
  if tg_op = 'DELETE' then
    v_row := to_jsonb(old);
  else
    v_row := to_jsonb(new);
  end if;

  v_label := coalesce(
    v_row ->> 'inventory_code',
    v_row ->> 'record_number',
    v_row ->> 'mutation_number',
    v_row ->> 'name',
    v_row ->> 'institution_name',
    ''
  );

  v_description := lower(tg_op) || ' ' || tg_table_name;
  if v_label is not null and v_label <> '' then
    v_description := v_description || ': ' || v_label;
  end if;

  insert into public.audit_logs (user_id, action, table_name, record_id, description)
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    (v_row ->> 'id')::uuid,
    v_description
  );

  return coalesce(new, old);
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'asset_categories', 'rooms', 'technicians', 'calibration_providers',
    'assets', 'maintenance_records', 'calibration_records', 'mutations', 'settings'
  ] loop
    execute format('drop trigger if exists %I_audit on public.%I', t, t);
    execute format(
      'create trigger %I_audit after insert or update or delete on public.%I for each row execute function public.audit_row_change()',
      t, t
    );
  end loop;
end;
$$;

-- ------------------------------------------------------------
-- Guard: lokasi alat tidak boleh diubah langsung tanpa transaksi mutasi
-- (PRD 3.5, aturan bisnis 13). Pengecualian:
--  - penempatan awal (current_room_id sebelumnya NULL)
--  - transaksi mutasi (RPC menyetel app.allow_room_change = 'on')
-- ------------------------------------------------------------
create or replace function public.guard_asset_room_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.current_room_id is distinct from old.current_room_id
     and old.current_room_id is not null
     and current_setting('app.allow_room_change', true) is distinct from 'on'
  then
    raise exception 'Lokasi alat hanya dapat diubah melalui transaksi mutasi.';
  end if;
  return new;
end;
$$;

drop trigger if exists assets_guard_room_change on public.assets;
create trigger assets_guard_room_change
  before update of current_room_id on public.assets
  for each row execute function public.guard_asset_room_change();

-- ------------------------------------------------------------
-- View status kalibrasi terpusat (PRD 6.6).
-- Status dihitung dinamis dari catatan kalibrasi terbaru per alat.
-- Prioritas:
--   calibration_required = false           -> not_required
--   tidak ada catatan                      -> no_data
--   valid_until < hari ini                 -> expired
--   valid_until <= hari ini + warning_days -> due_soon
--   selain itu                             -> valid
-- Hasil kalibrasi (calibration_result) ditampilkan terpisah dari masa berlaku.
-- ------------------------------------------------------------
create or replace view public.asset_calibration_status
with (security_invoker = true) as
with latest as (
  select distinct on (cr.asset_id)
    cr.asset_id,
    cr.id as calibration_id,
    cr.calibration_date,
    cr.valid_until,
    cr.result_status as calibration_result,
    cr.provider_name,
    cr.certificate_number,
    cr.certificate_path
  from public.calibration_records cr
  order by cr.asset_id, cr.calibration_date desc, cr.created_at desc, cr.id desc
),
params as (
  select
    coalesce((select s.calibration_warning_days from public.settings s limit 1), 30) as warning_days,
    coalesce((select s.timezone from public.settings s limit 1), 'Asia/Makassar') as tz
)
select
  a.id as asset_id,
  a.inventory_code,
  a.name,
  a.category_id,
  a.current_room_id,
  a.is_archived,
  a.calibration_required,
  a.calibration_interval_months,
  l.calibration_id,
  l.calibration_date,
  l.valid_until,
  l.calibration_result,
  l.provider_name,
  l.certificate_number,
  l.certificate_path,
  p.warning_days,
  (now() at time zone p.tz)::date as today,
  case
    when l.valid_until is not null
      then l.valid_until - (now() at time zone p.tz)::date
  end as days_remaining,
  case
    when not a.calibration_required then 'not_required'
    when l.asset_id is null then 'no_data'
    when l.valid_until < (now() at time zone p.tz)::date then 'expired'
    when l.valid_until <= (now() at time zone p.tz)::date + p.warning_days then 'due_soon'
    else 'valid'
  end as calibration_status
from public.assets a
left join latest l on l.asset_id = a.id
cross join params p;

-- ------------------------------------------------------------
-- RPC transaksi mutasi (PRD 6.5).
-- Insert mutasi + update assets.current_room_id berjalan atomik.
-- ------------------------------------------------------------
create or replace function public.record_mutation(
  p_asset_id uuid,
  p_mutation_date date,
  p_to_room_id uuid,
  p_handed_over_by text default null,
  p_received_by text default null,
  p_technician_name text default null,
  p_asset_officer text default null,
  p_reason text default null,
  p_notes text default null,
  p_document_path text default null
)
returns public.mutations
language plpgsql
set search_path = public
as $$
declare
  v_asset public.assets;
  v_mutation public.mutations;
begin
  if auth.uid() is not null and not public.is_allowed_user() then
    raise exception 'Akses ditolak.' using errcode = '42501';
  end if;

  if p_mutation_date is null then
    raise exception 'Tanggal mutasi wajib diisi.';
  end if;

  -- Kunci baris aset agar konsisten dengan mutasi lain.
  select * into v_asset
  from public.assets
  where id = p_asset_id
  for update;

  if not found then
    raise exception 'Alat tidak ditemukan.';
  end if;

  if v_asset.is_archived then
    raise exception 'Alat sudah diarsipkan dan tidak dapat dimutasi.';
  end if;

  if v_asset.current_room_id is null then
    raise exception 'Lokasi alat saat ini belum ditentukan. Tetapkan lokasi awal terlebih dahulu.';
  end if;

  if p_to_room_id is null then
    raise exception 'Lokasi tujuan wajib dipilih.';
  end if;

  if v_asset.current_room_id = p_to_room_id then
    raise exception 'Lokasi tujuan harus berbeda dari lokasi asal.';
  end if;

  if not exists (
    select 1 from public.rooms r where r.id = p_to_room_id and r.is_active = true
  ) then
    raise exception 'Ruangan tujuan tidak valid atau nonaktif.';
  end if;

  -- Izinkan perubahan ruangan hanya di dalam transaksi ini.
  perform set_config('app.allow_room_change', 'on', true);

  insert into public.mutations (
    asset_id, mutation_date, from_room_id, to_room_id,
    handed_over_by, received_by, technician_name, asset_officer,
    reason, notes, document_path
  )
  values (
    p_asset_id, p_mutation_date, v_asset.current_room_id, p_to_room_id,
    p_handed_over_by, p_received_by, p_technician_name, p_asset_officer,
    p_reason, p_notes, p_document_path
  )
  returning * into v_mutation;

  update public.assets
  set current_room_id = p_to_room_id
  where id = p_asset_id;

  perform set_config('app.allow_room_change', 'off', true);

  return v_mutation;
end;
$$;

-- ------------------------------------------------------------
-- RPC batalkan mutasi (PRD 3.5).
-- Hanya mutasi terbaru yang berstatus completed yang boleh dibatalkan.
-- Jika lokasi alat masih sama dengan tujuan mutasi yang dibatalkan, lokasi
-- dikembalikan ke ruangan asal. Jejak mutasi tetap disimpan.
-- ------------------------------------------------------------
create or replace function public.cancel_mutation(
  p_mutation_id uuid,
  p_reason text
)
returns public.mutations
language plpgsql
set search_path = public
as $$
declare
  v_mutation public.mutations;
  v_asset public.assets;
begin
  if auth.uid() is not null and not public.is_allowed_user() then
    raise exception 'Akses ditolak.' using errcode = '42501';
  end if;

  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'Alasan pembatalan wajib diisi.';
  end if;

  select * into v_mutation
  from public.mutations
  where id = p_mutation_id
  for update;

  if not found then
    raise exception 'Mutasi tidak ditemukan.';
  end if;

  if v_mutation.status <> 'completed' then
    raise exception 'Mutasi sudah dibatalkan.';
  end if;

  select * into v_asset
  from public.assets
  where id = v_mutation.asset_id
  for update;

  if exists (
    select 1 from public.mutations m
    where m.asset_id = v_mutation.asset_id
      and m.status = 'completed'
      and m.created_at > v_mutation.created_at
  ) then
    raise exception 'Batalkan mutasi yang lebih baru terlebih dahulu.';
  end if;

  perform set_config('app.allow_room_change', 'on', true);

  if v_asset.current_room_id = v_mutation.to_room_id then
    update public.assets
    set current_room_id = v_mutation.from_room_id
    where id = v_asset.id;
  end if;

  update public.mutations
  set status = 'cancelled',
      cancelled_reason = btrim(p_reason)
  where id = p_mutation_id
  returning * into v_mutation;

  perform set_config('app.allow_room_change', 'off', true);

  return v_mutation;
end;
$$;
