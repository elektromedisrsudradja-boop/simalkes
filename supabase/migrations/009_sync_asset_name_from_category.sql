-- ============================================================
-- SIM-ALKES — 009_sync_asset_name_from_category.sql
-- Menyesuaikan tabel asset_categories sebagai master "Nama Alat"
-- dan menjaga assets.name selalu sinkron dengan assets.category_id.
-- ============================================================

-- 1. Nama alat unik tanpa membedakan huruf besar/kecil dan spasi tepi.
create unique index if not exists asset_categories_name_unique_ci
  on public.asset_categories (upper(btrim(name)));

-- 2. Backfill: daftarkan nama alat lama yang belum terhubung ke asset_categories.
insert into public.asset_categories (name)
select distinct btrim(a.name)
from public.assets a
where a.category_id is null
  and a.name is not null
  and btrim(a.name) <> ''
  and not exists (
    select 1
    from public.asset_categories c
    where upper(btrim(c.name)) = upper(btrim(a.name))
  );

-- 3. Hubungkan aset lama yang category_id-nya masih kosong ke asset_categories.
update public.assets a
set category_id = c.id
from public.asset_categories c
where a.category_id is null
  and upper(btrim(c.name)) = upper(btrim(a.name));

-- 4. Sinkronkan assets.name agar sama persis dengan master nama alat.
update public.assets a
set name = c.name
from public.asset_categories c
where a.category_id = c.id
  and a.name is distinct from c.name;

-- 5. Trigger: saat insert/update assets, bila category_id diisi maka
--    assets.name otomatis mengikuti asset_categories.name.
create or replace function public.sync_asset_name_from_category()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_category_name text;
begin
  if new.category_id is not null then
    select c.name into v_category_name
    from public.asset_categories c
    where c.id = new.category_id;

    if v_category_name is not null then
      new.name := v_category_name;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists assets_sync_name_from_category on public.assets;
create trigger assets_sync_name_from_category
  before insert or update of category_id, name on public.assets
  for each row execute function public.sync_asset_name_from_category();

-- 6. Trigger: saat nama alat diubah di Pengaturan (asset_categories),
--    semua assets yang memakainya otomatis ikut diperbarui.
create or replace function public.propagate_category_name_to_assets()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.name is distinct from old.name then
    update public.assets
    set name = new.name
    where category_id = new.id
      and name is distinct from new.name;
  end if;
  return new;
end;
$$;

drop trigger if exists asset_categories_propagate_name on public.asset_categories;
create trigger asset_categories_propagate_name
  after update of name on public.asset_categories
  for each row execute function public.propagate_category_name_to_assets();

