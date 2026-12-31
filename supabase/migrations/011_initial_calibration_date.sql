-- ============================================================
-- SIM-ALKES — 011_initial_calibration_date.sql
-- Menambahkan kolom initial_calibration_date (tanggal kalibrasi pertama)
-- pada public.assets dan memperbarui view public.asset_calibration_status:
--   - Jika alat sudah punya catatan di calibration_records, gunakan catatan terbaru.
--   - Jika belum punya catatan, gunakan initial_calibration_date + 12 bulan
--     (atau calibration_interval_months bila diisi).
--   - Zona warna countdown (Opsi A):
--       valid    (Hijau)  : > 90 hari (> 3 bulan)
--       due_soon (Kuning) : 31 - 90 hari (1 - 3 bulan)
--       expired  (Merah)  : <= 30 hari (mendekati, hari-H, atau lewat)
--       no_data  (Biru)   : belum ada catatan & tanggal kalibrasi pertama kosong
--       not_required (Abu): calibration_required = false
-- ============================================================

alter table public.assets
  add column if not exists initial_calibration_date date;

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
),
computed as (
  select
    a.id as asset_id,
    a.inventory_code,
    a.name,
    a.category_id,
    a.current_room_id,
    a.is_archived,
    a.calibration_required,
    a.calibration_interval_months,
    a.initial_calibration_date,
    l.calibration_id,
    coalesce(l.calibration_date, a.initial_calibration_date) as effective_calibration_date,
    coalesce(
      l.valid_until,
      case
        when a.initial_calibration_date is not null then
          (a.initial_calibration_date + make_interval(months => coalesce(nullif(a.calibration_interval_months, 0), 12)))::date
      end
    ) as effective_valid_until,
    l.calibration_result,
    l.provider_name,
    l.certificate_number,
    l.certificate_path,
    p.warning_days,
    (now() at time zone p.tz)::date as today
  from public.assets a
  left join latest l on l.asset_id = a.id
  cross join params p
)
select
  c.asset_id,
  c.inventory_code,
  c.name,
  c.category_id,
  c.current_room_id,
  c.is_archived,
  c.calibration_required,
  c.calibration_interval_months,
  c.calibration_id,
  c.effective_calibration_date as calibration_date,
  c.effective_valid_until as valid_until,
  c.calibration_result,
  c.provider_name,
  c.certificate_number,
  c.certificate_path,
  c.warning_days,
  c.today,
  case
    when c.effective_valid_until is not null
      then c.effective_valid_until - c.today
  end as days_remaining,
  case
    when not c.calibration_required then 'not_required'
    when c.effective_valid_until is null then 'no_data'
    when (c.effective_valid_until - c.today) <= 30 then 'expired'
    when (c.effective_valid_until - c.today) <= 90 then 'due_soon'
    else 'valid'
  end as calibration_status,
  c.initial_calibration_date
from computed c;

