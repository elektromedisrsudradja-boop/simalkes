-- ============================================================
-- SIM-ALKES — 001_schema.sql
-- Tabel inti, constraint, index, trigger updated_at.
-- Acuan: PRD bab 6.2 dan 6.3.
-- ============================================================

-- ------------------------------------------------------------
-- Allowlist akun (PRD 7.2).
-- Hanya user_id yang ada di tabel ini dan aktif yang boleh mengakses data.
-- Tabel ini tidak punya policy untuk client; kelola lewat SQL Editor / service role.
-- ------------------------------------------------------------
create table if not exists public.allowed_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  label text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- Counter nomor catatan otomatis (PM / KAL / MUT).
-- Diisi lewat fungsi public.next_record_number(). Tidak diakses client langsung.
-- ------------------------------------------------------------
create table if not exists public.record_counters (
  prefix text not null,
  period text not null,
  last_number integer not null default 0,
  primary key (prefix, period)
);

-- ------------------------------------------------------------
-- A. asset_categories
-- ------------------------------------------------------------
create table if not exists public.asset_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (btrim(name) <> ''),
  description text,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- B. rooms
-- ------------------------------------------------------------
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  building text,
  floor text,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Nama ruangan unik dalam kombinasi gedung/lantai (case-insensitive).
create unique index if not exists rooms_unique_name_location
  on public.rooms (lower(name), coalesce(lower(building), ''), coalesce(lower(floor), ''));

-- ------------------------------------------------------------
-- C. assets
-- ------------------------------------------------------------
create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  inventory_code text not null unique check (btrim(inventory_code) <> ''),
  name text not null check (btrim(name) <> ''),
  category_id uuid references public.asset_categories(id) on delete restrict,
  brand text,
  model_type text,
  serial_number text,
  procurement_year smallint check (procurement_year is null or procurement_year between 1900 and 2200),
  procurement_date date,
  procurement_source text,
  procurement_value numeric(15,2) check (procurement_value is null or procurement_value >= 0),
  current_room_id uuid references public.rooms(id) on delete restrict,
  condition_status text not null default 'unknown'
    check (condition_status in ('good', 'minor_damage', 'major_damage', 'unknown')),
  usage_status text not null default 'in_use'
    check (usage_status in ('in_use', 'unused', 'under_repair', 'loaned', 'disposed')),
  calibration_required boolean not null default false,
  calibration_interval_months integer check (calibration_interval_months is null or calibration_interval_months > 0),
  manufacturer text,
  specification text,
  notes text,
  photo_path text,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists assets_category_id_idx on public.assets (category_id);
create index if not exists assets_current_room_id_idx on public.assets (current_room_id);
create index if not exists assets_condition_status_idx on public.assets (condition_status);
create index if not exists assets_usage_status_idx on public.assets (usage_status);
create index if not exists assets_calibration_required_idx on public.assets (calibration_required);
create index if not exists assets_is_archived_idx on public.assets (is_archived);
create index if not exists assets_name_idx on public.assets (lower(name));
create index if not exists assets_serial_number_idx on public.assets (serial_number);

-- Nomor seri opsional, tetapi unik bila diisi di antara alat aktif (PRD 3.2).
create unique index if not exists assets_serial_number_unique
  on public.assets (upper(btrim(serial_number)))
  where serial_number is not null and btrim(serial_number) <> '' and is_archived = false;

-- ------------------------------------------------------------
-- D. maintenance_records
-- ------------------------------------------------------------
create table if not exists public.maintenance_records (
  id uuid primary key default gen_random_uuid(),
  record_number text not null unique check (btrim(record_number) <> ''),
  asset_id uuid not null references public.assets(id) on delete restrict,
  maintenance_type text not null
    check (maintenance_type in ('preventive', 'corrective', 'inspection', 'other')),
  start_date date not null,
  completion_date date,
  problem_description text,
  inspection_result text,
  action_taken text not null,
  technician_name text,
  parts_used text,
  cost numeric(15,2) check (cost is null or cost >= 0),
  result_status text not null default 'completed'
    check (result_status in ('completed', 'follow_up', 'waiting_parts', 'third_party')),
  condition_after text
    check (condition_after is null or condition_after in ('good', 'minor_damage', 'major_damage', 'unknown')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (completion_date is null or completion_date >= start_date)
);

create index if not exists maintenance_records_asset_id_idx on public.maintenance_records (asset_id);
create index if not exists maintenance_records_start_date_idx on public.maintenance_records (start_date desc);
create index if not exists maintenance_records_type_idx on public.maintenance_records (maintenance_type);
create index if not exists maintenance_records_result_idx on public.maintenance_records (result_status);
create index if not exists maintenance_records_technician_idx on public.maintenance_records (technician_name);

-- ------------------------------------------------------------
-- E. calibration_records
-- ------------------------------------------------------------
create table if not exists public.calibration_records (
  id uuid primary key default gen_random_uuid(),
  record_number text not null unique check (btrim(record_number) <> ''),
  asset_id uuid not null references public.assets(id) on delete restrict,
  calibration_date date not null,
  provider_name text,
  certificate_number text,
  result_status text not null default 'unknown'
    check (result_status in ('pass', 'fail', 'conditional', 'unknown')),
  valid_until date not null,
  certificate_path text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (valid_until >= calibration_date)
);

create index if not exists calibration_records_asset_id_idx on public.calibration_records (asset_id);
create index if not exists calibration_records_date_idx on public.calibration_records (calibration_date desc);
create index if not exists calibration_records_valid_until_idx on public.calibration_records (valid_until);
create index if not exists calibration_records_result_idx on public.calibration_records (result_status);

-- ------------------------------------------------------------
-- F. mutations
-- ------------------------------------------------------------
create table if not exists public.mutations (
  id uuid primary key default gen_random_uuid(),
  mutation_number text not null unique check (btrim(mutation_number) <> ''),
  asset_id uuid not null references public.assets(id) on delete restrict,
  mutation_date date not null,
  from_room_id uuid not null references public.rooms(id) on delete restrict,
  to_room_id uuid not null references public.rooms(id) on delete restrict,
  handed_over_by text,
  received_by text,
  technician_name text,
  asset_officer text,
  reason text,
  notes text,
  document_path text,
  status text not null default 'completed' check (status in ('completed', 'cancelled')),
  cancelled_reason text,
  created_at timestamptz not null default now(),
  check (from_room_id <> to_room_id),
  check (status = 'completed' or (cancelled_reason is not null and btrim(cancelled_reason) <> ''))
);

create index if not exists mutations_asset_id_idx on public.mutations (asset_id);
create index if not exists mutations_date_idx on public.mutations (mutation_date desc);
create index if not exists mutations_from_room_idx on public.mutations (from_room_id);
create index if not exists mutations_to_room_idx on public.mutations (to_room_id);
create index if not exists mutations_status_idx on public.mutations (status);

-- ------------------------------------------------------------
-- G. settings (satu baris untuk single-user)
-- ------------------------------------------------------------
create table if not exists public.settings (
  id uuid primary key default gen_random_uuid(),
  is_singleton boolean not null default true unique check (is_singleton),
  institution_name text,
  institution_logo_path text,
  calibration_warning_days integer not null default 30
    check (calibration_warning_days between 1 and 365),
  timezone text not null default 'Asia/Makassar',
  date_format text not null default 'dd MMM yyyy',
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- H. audit_logs (PRD 6.2 H)
-- ------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  action text not null,
  table_name text not null,
  record_id uuid,
  description text,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_created_at_idx on public.audit_logs (created_at desc);
create index if not exists audit_logs_table_name_idx on public.audit_logs (table_name);
create index if not exists audit_logs_record_id_idx on public.audit_logs (record_id);

-- ------------------------------------------------------------
-- Master tambahan (PRD 3.7): teknisi/petugas dan penyelenggara kalibrasi.
-- ------------------------------------------------------------
create table if not exists public.technicians (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (btrim(name) <> ''),
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.calibration_providers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (btrim(name) <> ''),
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- Trigger updated_at
-- ------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists assets_set_updated_at on public.assets;
create trigger assets_set_updated_at
  before update on public.assets
  for each row execute function public.set_updated_at();

drop trigger if exists maintenance_records_set_updated_at on public.maintenance_records;
create trigger maintenance_records_set_updated_at
  before update on public.maintenance_records
  for each row execute function public.set_updated_at();

drop trigger if exists calibration_records_set_updated_at on public.calibration_records;
create trigger calibration_records_set_updated_at
  before update on public.calibration_records
  for each row execute function public.set_updated_at();

drop trigger if exists settings_set_updated_at on public.settings;
create trigger settings_set_updated_at
  before update on public.settings
  for each row execute function public.set_updated_at();
