-- ============================================================
-- SIM-ALKES — create_admin.sql
-- Membuat akun administrator lewat SQL Editor Supabase.
--
-- CARA PAKAI
-- 1. Ganti EMAIL_ADMIN dan KATA_SANDI_ADMIN di bawah.
-- 2. Tempel seluruh file ini ke SQL Editor, lalu klik Run.
-- 3. Login di aplikasi dengan email dan kata sandi itu.
--
-- Hasil yang benar: "Success. No rows returned".
-- Akun otomatis aktif, email otomatis terkonfirmasi, dan UUID-nya
-- otomatis masuk ke tabel allowed_users (akses penuh).
--
-- CATATAN: cara lewat Authentication > Users di dashboard tetap
-- lebih dianjurkan. File ini untuk kondisi Anda hanya bisa memakai
-- SQL Editor.
-- ============================================================

create extension if not exists pgcrypto with schema extensions;

do $$
declare
  v_email     text := 'admin@rsud.id';      -- GANTI
  v_password  text := 'rsud112233';     -- GANTI, minimal 6 karakter
  v_user_id   uuid := gen_random_uuid();
  v_has_provider_id boolean;
begin
  v_email := lower(trim(v_email));

  if v_password is null or length(v_password) < 6 then
    raise exception 'Kata sandi minimal 6 karakter.';
  end if;

  if exists (select 1 from auth.users u where lower(u.email) = v_email) then
    raise exception 'User dengan email % sudah ada. Hapus dulu atau pakai email lain.', v_email;
  end if;

  -- 1) Baris user di auth.users (email sudah dikonfirmasi).
  -- Kolom token WAJIB berisi string kosong, bukan NULL. Tanpa ini,
  -- login gagal dengan "Database error querying schema".
  insert into auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    created_at,
    updated_at,
    raw_app_meta_data,
    raw_user_meta_data,
    confirmation_token,
    recovery_token,
    email_change,
    email_change_token_new,
    email_change_token_current,
    phone_change,
    phone_change_token,
    reauthentication_token
  ) values (
    '00000000-0000-0000-0000-000000000000',
    v_user_id,
    'authenticated',
    'authenticated',
    v_email,
    extensions.crypt(v_password, extensions.gen_salt('bf')),
    now(),
    now(),
    now(),
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
    '{}'::jsonb,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    ''
  );

  -- 2) Baris identitas email. Struktur tabel berbeda antar versi
  --    Supabase, jadi kolom provider_id dicek dulu.
  select exists (
    select 1
    from information_schema.columns
    where table_schema = 'auth'
      and table_name = 'identities'
      and column_name = 'provider_id'
  ) into v_has_provider_id;

  if v_has_provider_id then
    execute
      'insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
       values (gen_random_uuid(), $1, $2, $3, $4, now(), now(), now())'
    using v_user_id,
          v_user_id::text,
          jsonb_build_object('sub', v_user_id::text, 'email', v_email),
          'email';
  else
    execute
      'insert into auth.identities (id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
       values ($1, $2, $3, $4, now(), now(), now())'
    using v_user_id::text,
          v_user_id,
          jsonb_build_object('sub', v_user_id::text, 'email', v_email),
          'email';
  end if;

  -- 3) Masukkan ke allowlist supaya RLS memberi akses penuh.
  insert into public.allowed_users (user_id, label)
  values (v_user_id, 'Administrator')
  on conflict (user_id) do update set is_active = true;

  raise notice 'Akun admin dibuat: % (UUID %)', v_email, v_user_id;
end;
$$;

-- Periksa hasilnya: harus ada satu baris dengan is_active = true.
select user_id, label, is_active, created_at
from public.allowed_users
order by created_at;

-- ============================================================
-- MENGGANTI KATA SANDI (jalankan terpisah bila perlu)
-- ============================================================
-- update auth.users
-- set encrypted_password = extensions.crypt('KATA_SANDI_BARU', extensions.gen_salt('bf')),
--     updated_at = now()
-- where lower(email) = lower('admin@instansi.id');
