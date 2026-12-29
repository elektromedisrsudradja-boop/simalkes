-- ============================================================
-- SIM-ALKES — fix_admin.sql
-- Memperbaiki error "Database error querying schema" pada login.
--
-- Penyebab: user dibuat lewat SQL, sehingga kolom token di
-- auth.users bernilai NULL. Auth Supabase butuh string kosong ('').
--
-- CARA PAKAI
-- 1. Ganti EMAIL_ADMIN di bawah bila perlu.
-- 2. Tempel seluruh file ini ke SQL Editor, lalu klik Run.
-- 3. Tunggu 10 detik, lalu coba login lagi.
-- ============================================================

do $$
declare
  v_email text := 'admin@rsud.id';   -- GANTI bila email berbeda
  v_col   text;
  v_token_cols text[] := array[
    'confirmation_token',
    'recovery_token',
    'email_change',
    'email_change_token_new',
    'email_change_token_current',
    'phone_change',
    'phone_change_token',
    'reauthentication_token'
  ];
begin
  -- 1) Ganti NULL menjadi string kosong pada kolom token.
  foreach v_col in array v_token_cols loop
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'auth' and table_name = 'users' and column_name = v_col
    ) then
      execute format('update auth.users set %I = coalesce(%I, '''') where %I is null',
                     v_col, v_col, v_col);
    end if;
  end loop;

  -- 2) Pastikan email dan role tidak NULL.
  execute 'update auth.users set email = coalesce(email, '''') where email is null';
  execute 'update auth.users set aud = coalesce(aud, ''authenticated'') where aud is null';
  execute 'update auth.users set role = coalesce(role, ''authenticated'') where role is null';
end;
$$;

-- 3) Pastikan user punya identitas email.
do $$
declare
  v_email text := 'admin@rsud.id';   -- GANTI bila email berbeda
  v_user_id uuid;
  v_has_provider_id boolean;
begin
  select id into v_user_id from auth.users where lower(email) = lower(v_email) limit 1;

  if v_user_id is null then
    raise notice 'User % tidak ditemukan. Jalankan create_admin.sql dulu.', v_email;
    return;
  end if;

  if exists (select 1 from auth.identities where user_id = v_user_id and provider = 'email') then
    raise notice 'Identitas email sudah ada untuk %', v_email;
    return;
  end if;

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'auth' and table_name = 'identities' and column_name = 'provider_id'
  ) into v_has_provider_id;

  if v_has_provider_id then
    execute
      'insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
       values (gen_random_uuid(), $1, $2, $3, $4, now(), now(), now())'
    using v_user_id, v_user_id::text,
          jsonb_build_object('sub', v_user_id::text, 'email', v_email), 'email';
  else
    execute
      'insert into auth.identities (id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
       values ($1, $2, $3, $4, now(), now(), now())'
    using v_user_id::text, v_user_id,
          jsonb_build_object('sub', v_user_id::text, 'email', v_email), 'email';
  end if;

  raise notice 'Identitas email dibuat untuk %', v_email;
end;
$$;

-- 4) Pastikan user ada di allowlist (akses penuh).
insert into public.allowed_users (user_id, label)
select id, 'Administrator'
from auth.users
where lower(email) = lower('admin@rsud.id')   -- GANTI bila email berbeda
on conflict (user_id) do update set is_active = true;

-- 5) Periksa hasil. Baris admin harus is_active = true.
select u.id, u.email, u.email_confirmed_at, a.label, a.is_active
from auth.users u
left join public.allowed_users a on a.user_id = u.id
where lower(u.email) = lower('admin@rsud.id');   -- GANTI bila email berbeda

-- Periksa kolom yang masih NULL. Hasil harus 0.
select count(*) as jumlah_baris_rusak
from auth.users
where confirmation_token is null
   or recovery_token is null
   or email_change is null
   or email_change_token_new is null;
