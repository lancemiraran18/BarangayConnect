-- BarangayConnect database schema
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Safe to run again; it updates functions and policies in place.

-- ============================================================
-- 1. Tables
-- ============================================================

create table if not exists public.settings (
  id            int primary key default 1 check (id = 1),
  barangay_name text not null default 'Sample',
  municipality  text not null default 'Municipality',
  province      text not null default 'Province',
  captain_name  text not null default 'Punong Barangay',
  hall_address  text not null default '',
  contact_phone text not null default '',
  validity_days int  not null default 180 check (validity_days between 1 and 3650),
  logo_url      text,
  updated_at    timestamptz not null default now()
);
insert into public.settings (id) values (1) on conflict do nothing;

create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  email         text not null,
  full_name     text not null default '',
  birthdate     date,
  sex           text check (sex in ('Male', 'Female')),
  address       text,
  phone         text check (phone ~ '^09[0-9]{9}$'),
  id_type       text check (id_type in ('national', 'drivers', 'umid', 'passport', 'voters', 'postal', 'prc', 'senior', 'pwd', 'barangay', 'other')),
  id_front_path text,
  id_back_path  text,
  role          text not null default 'resident' check (role in ('resident', 'staff', 'admin')),
  status        text not null default 'pending'  check (status in ('pending', 'approved', 'rejected')),
  reject_reason text,
  reviewed_by   uuid references public.profiles (id),
  reviewed_at   timestamptz,
  created_at    timestamptz not null default now()
);

-- Upgrade from the first version, which kept a single ID photo. The old photo becomes the front.
do $$ begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'profiles' and column_name = 'id_photo_path')
     and not exists (select 1 from information_schema.columns
                      where table_schema = 'public' and table_name = 'profiles' and column_name = 'id_front_path') then
    alter table public.profiles rename column id_photo_path to id_front_path;
  end if;
end $$;
alter table public.profiles
  add column if not exists id_type text check (id_type in ('national', 'drivers', 'umid', 'passport', 'voters', 'postal', 'prc', 'senior', 'pwd', 'barangay', 'other')),
  add column if not exists id_front_path text,
  add column if not exists id_back_path text,
  add column if not exists avatar_path text;

create sequence if not exists public.request_seq;
create sequence if not exists public.certificate_seq;

create table if not exists public.requests (
  id            uuid primary key default gen_random_uuid(),
  ref_no        text not null unique
                default ('BC-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.request_seq')::text, 5, '0')),
  resident_id   uuid not null references public.profiles (id) on delete cascade,
  type          text not null check (type in ('residency', 'indigency', 'clearance')),
  purpose       text not null check (char_length(trim(purpose)) between 3 and 120),
  status        text not null default 'pending'
                check (status in ('pending', 'approved', 'ready', 'released', 'rejected', 'cancelled')),
  reject_reason text,
  created_at    timestamptz not null default now(),
  reviewed_by   uuid references public.profiles (id),
  reviewed_at   timestamptz,
  ready_at      timestamptz,
  released_at   timestamptz
);
-- A resident can have only one open request per certificate type.
create unique index if not exists one_open_request_per_type
  on public.requests (resident_id, type) where status in ('pending', 'approved', 'ready');
create index if not exists requests_status_created on public.requests (status, created_at desc);

-- One row per issued certificate. Holder details are copied from the profile
-- so a certificate never changes after it is issued.
create table if not exists public.certificates (
  id               uuid primary key default gen_random_uuid(),
  request_id       uuid not null unique references public.requests (id) on delete cascade,
  cert_no          text not null unique,
  verify_code      text not null unique,
  type             text not null,
  holder_name      text not null,
  holder_birthdate date,
  holder_sex       text,
  holder_address   text,
  purpose          text not null,
  issued_on        date not null default current_date,
  valid_until      date not null,
  issued_by        uuid references public.profiles (id),
  revoked_at       timestamptz,
  revoke_reason    text
);

create table if not exists public.sms_log (
  id         uuid primary key default gen_random_uuid(),
  request_id uuid references public.requests (id) on delete cascade,
  phone      text,
  message    text,
  status     text not null check (status in ('sent', 'failed', 'skipped')),
  detail     text,
  sent_by    uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

-- ============================================================
-- 2. Role helpers
-- ============================================================

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles
                 where id = auth.uid() and role in ('staff', 'admin') and status = 'approved');
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles
                 where id = auth.uid() and role = 'admin' and status = 'approved');
$$;

-- ============================================================
-- 3. Triggers
-- ============================================================

-- Creates the resident profile for one login, from the details given at sign-up.
-- Role and status can never come from the browser. Does nothing if the profile exists.
create or replace function public.create_profile(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name, birthdate, sex, address, phone)
  select u.id, u.email,
         coalesce(u.raw_user_meta_data ->> 'full_name', ''),
         nullif(u.raw_user_meta_data ->> 'birthdate', '')::date,
         nullif(u.raw_user_meta_data ->> 'sex', ''),
         nullif(u.raw_user_meta_data ->> 'address', ''),
         nullif(u.raw_user_meta_data ->> 'phone', '')
    from auth.users u
   where u.id = p_user
  on conflict (id) do nothing;
end $$;
revoke execute on function public.create_profile(uuid) from public, anon, authenticated;

-- Every new login gets a resident profile.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.create_profile(new.id);
  return new;
end $$;

-- A signed-in person whose profile is missing (for example, a login made before this schema
-- was installed) can ask for it. They can only create their own, and only the default one.
create or replace function public.ensure_profile() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then perform public.create_profile(auth.uid()); end if;
end $$;
revoke execute on function public.ensure_profile() from public, anon;
grant execute on function public.ensure_profile() to authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- After staff approve an account, the resident can no longer edit identity details.
create or replace function public.lock_approved_details() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and old.status = 'approved' and not public.is_staff()
     and (new.full_name, new.birthdate, new.sex, new.address, new.phone, new.id_type, new.id_front_path, new.id_back_path)
         is distinct from (old.full_name, old.birthdate, old.sex, old.address, old.phone, old.id_type, old.id_front_path, old.id_back_path) then
    raise exception 'Your details are approved. Ask barangay staff to change them.';
  end if;
  return new;
end $$;

drop trigger if exists lock_approved_details on public.profiles;
create trigger lock_approved_details before update on public.profiles
  for each row execute function public.lock_approved_details();

-- ============================================================
-- 4. Row level security
-- ============================================================

alter table public.settings     enable row level security;
alter table public.profiles     enable row level security;
alter table public.requests     enable row level security;
alter table public.certificates enable row level security;
alter table public.sms_log      enable row level security;

drop policy if exists settings_read   on public.settings;
drop policy if exists settings_update on public.settings;
create policy settings_read   on public.settings for select using (true);
create policy settings_update on public.settings for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists profiles_read   on public.profiles;
drop policy if exists profiles_update on public.profiles;
create policy profiles_read   on public.profiles for select using (id = auth.uid() or public.is_staff());
create policy profiles_update on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists requests_read   on public.requests;
drop policy if exists requests_insert on public.requests;
create policy requests_read on public.requests for select
  using (resident_id = auth.uid() or public.is_staff());
create policy requests_insert on public.requests for insert
  with check (resident_id = auth.uid()
              and exists (select 1 from profiles p where p.id = auth.uid() and p.status = 'approved'));

drop policy if exists certificates_read on public.certificates;
create policy certificates_read on public.certificates for select using (public.is_staff());

drop policy if exists sms_log_read on public.sms_log;
create policy sms_log_read on public.sms_log for select using (public.is_staff());

-- Browsers get only the writes they need. Everything else goes through the functions below.
revoke insert, update, delete on all tables in schema public from anon, authenticated;
grant insert (resident_id, type, purpose) on public.requests to authenticated;
grant update (full_name, birthdate, sex, address, phone, id_type, id_front_path, id_back_path, avatar_path) on public.profiles to authenticated;
grant update (barangay_name, municipality, province, captain_name, hall_address,
              contact_phone, validity_days, logo_url, updated_at) on public.settings to authenticated;
grant usage on sequence public.request_seq to authenticated;
-- Supabase no longer grants new tables to the API roles on its own (changed in 2026). Without these
-- lines every read fails with "permission denied" and sign-up cannot save the ID photo.
grant select on public.settings to anon, authenticated;
grant select on public.profiles, public.requests, public.certificates, public.sms_log to authenticated;
grant all on all tables in schema public to service_role; -- the send-sms function

-- ============================================================
-- 5. Actions (called from the browser with db.rpc)
-- ============================================================

-- Staff: approve or reject a resident account.
create or replace function public.review_account(p_id uuid, p_approve boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare p profiles;
begin
  if not is_staff() then raise exception 'Not allowed'; end if;
  select * into p from profiles where id = p_id for update;
  if not found then raise exception 'Account not found'; end if;
  if p_approve then
    if p.id_type is null or p.id_front_path is null or (p.id_type <> 'passport' and p.id_back_path is null) then
      raise exception 'This account is missing ID photos';
    end if;
    update profiles set status = 'approved', reject_reason = null,
           reviewed_by = auth.uid(), reviewed_at = now() where id = p_id;
  else
    if coalesce(trim(p_reason), '') = '' then raise exception 'A reason is required'; end if;
    update profiles set status = 'rejected', reject_reason = trim(p_reason),
           reviewed_by = auth.uid(), reviewed_at = now() where id = p_id;
  end if;
end $$;

-- Resident: send a rejected account back for review after fixing it.
create or replace function public.resubmit_account() returns void
language plpgsql security definer set search_path = public as $$
begin
  update profiles set status = 'pending', reject_reason = null
   where id = auth.uid() and status = 'rejected'
     and id_type is not null and id_front_path is not null and (id_type = 'passport' or id_back_path is not null);
  if not found then raise exception 'Nothing to resubmit'; end if;
end $$;

-- Staff: approve a request (this issues the certificate and its QR code) or reject it.
create or replace function public.review_request(p_id uuid, p_approve boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare r requests; p profiles; s settings;
begin
  if not is_staff() then raise exception 'Not allowed'; end if;
  select * into r from requests where id = p_id for update;
  if not found or r.status <> 'pending' then raise exception 'This request is no longer pending'; end if;

  if not p_approve then
    if coalesce(trim(p_reason), '') = '' then raise exception 'A reason is required'; end if;
    update requests set status = 'rejected', reject_reason = trim(p_reason),
           reviewed_by = auth.uid(), reviewed_at = now() where id = p_id;
    return;
  end if;

  select * into p from profiles where id = r.resident_id;
  select * into s from settings where id = 1;
  update requests set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now() where id = p_id;
  insert into certificates (request_id, cert_no, verify_code, type, holder_name, holder_birthdate,
                            holder_sex, holder_address, purpose, issued_on, valid_until, issued_by)
  values (
    p_id,
    upper(left(r.type, 3)) || '-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('certificate_seq')::text, 5, '0'),
    upper(left(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 12)),
    r.type, p.full_name, p.birthdate, p.sex, p.address, r.purpose,
    current_date, current_date + s.validity_days, auth.uid()
  );
end $$;

-- Staff: signed certificate is ready for the resident to collect.
create or replace function public.mark_ready(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Not allowed'; end if;
  update requests set status = 'ready', ready_at = now() where id = p_id and status = 'approved';
  if not found then raise exception 'Only approved requests can be marked ready'; end if;
end $$;

-- Staff: resident collected the signed certificate.
create or replace function public.mark_released(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Not allowed'; end if;
  update requests set status = 'released', released_at = now() where id = p_id and status = 'ready';
  if not found then raise exception 'Only ready requests can be released'; end if;
end $$;

-- Staff: cancel a certificate issued in error. The QR code then shows as cancelled.
create or replace function public.revoke_certificate(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Not allowed'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'A reason is required'; end if;
  update certificates set revoked_at = now(), revoke_reason = trim(p_reason)
   where request_id = p_id and revoked_at is null;
  if not found then raise exception 'No active certificate for this request'; end if;
  update requests set status = 'cancelled', reject_reason = trim(p_reason) where id = p_id;
end $$;

-- Resident: cancel own request while it is still pending.
create or replace function public.cancel_request(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update requests set status = 'cancelled'
   where id = p_id and resident_id = auth.uid() and status = 'pending';
  if not found then raise exception 'Only pending requests can be cancelled'; end if;
end $$;

-- Admin: change a user's role. Staff and admin accounts are approved automatically.
create or replace function public.set_user_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Not allowed'; end if;
  if p_user = auth.uid() then raise exception 'You cannot change your own role'; end if;
  if p_role not in ('resident', 'staff', 'admin') then raise exception 'Unknown role'; end if;
  update profiles
     set role = p_role,
         status = case when p_role = 'resident' then status else 'approved' end
   where id = p_user;
end $$;

-- Public: what the QR code page shows. Returns the minimum needed to check a certificate.
create or replace function public.verify_certificate(p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c certificates; s settings;
begin
  select * into c from certificates
   where verify_code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if not found then return jsonb_build_object('state', 'not_found'); end if;
  if c.revoked_at is not null then
    return jsonb_build_object('state', 'revoked', 'cert_no', c.cert_no);
  end if;
  select * into s from settings where id = 1;
  return jsonb_build_object(
    'state', case when c.valid_until < current_date then 'expired' else 'valid' end,
    'cert_no', c.cert_no, 'type', c.type, 'holder_name', c.holder_name,
    'issued_on', c.issued_on, 'valid_until', c.valid_until,
    'barangay', s.barangay_name, 'municipality', s.municipality, 'province', s.province
  );
end $$;

grant execute on function public.verify_certificate(text) to anon, authenticated;
-- Same reason as the table grants above: the browser calls these, and the row policies call is_staff / is_admin.
grant execute on function public.is_staff(), public.is_admin(),
  public.review_account(uuid, boolean, text), public.resubmit_account(),
  public.review_request(uuid, boolean, text), public.mark_ready(uuid), public.mark_released(uuid),
  public.revoke_certificate(uuid, text), public.cancel_request(uuid), public.set_user_role(uuid, text)
  to authenticated;

-- ============================================================
-- 6. File storage
-- ============================================================

-- ID photos: private. A resident reaches only their own folder; staff reach all.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ids', 'ids', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit,
                               allowed_mime_types = excluded.allowed_mime_types;

-- Barangay logo: public, only admins write.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('branding', 'branding', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit,
                               allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists ids_insert      on storage.objects;
drop policy if exists ids_read        on storage.objects;
drop policy if exists branding_insert on storage.objects;
drop policy if exists avatars_insert  on storage.objects;
drop policy if exists avatars_read    on storage.objects;
drop policy if exists avatars_delete  on storage.objects;
create policy ids_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'ids' and (storage.foldername(name))[1] = auth.uid()::text);
create policy ids_read on storage.objects for select to authenticated
  using (bucket_id = 'ids' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff()));
create policy branding_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'branding' and public.is_admin());

-- Profile photos (optional): private. A person reaches only their own folder; staff reach all.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit,
                               allowed_mime_types = excluded.allowed_mime_types;
create policy avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_read on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff()));
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ============================================================
-- 7. Repair, then first administrator
-- ============================================================
-- Give every existing login that has no profile its default resident profile.

select public.create_profile(id) from auth.users;

-- First administrator. The login is created here, already confirmed, so the admin never registers:
-- just log in. Safe to run again: an existing login keeps its password and is made admin again.
-- To use another email or password, change the two values below, and nothing else.
-- Change the password after the first login (Account page).
-- Leave the email unregistered by anyone else until this has run: whoever holds it is the admin.

create extension if not exists pgcrypto with schema extensions;

do $$
declare
  v_email text := 'lancemiraran96@gmail.com';
  v_pass  text := 'Admin@123';
  v_id    uuid;
begin
  select id into v_id from auth.users where email = v_email;
  if v_id is null then
    v_id := gen_random_uuid();
    -- The empty strings matter: Supabase login fails with "Database error querying schema" on NULL tokens.
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change, email_change_token_new,
                            email_change_token_current, phone_change, phone_change_token, reauthentication_token)
    values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
            extensions.crypt(v_pass, extensions.gen_salt('bf')), now(),
            '{"provider":"email","providers":["email"]}', '{"full_name":"Administrator"}', now(), now(),
            '', '', '', '', '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_id, v_id::text, 'email',
            jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true), now(), now(), now());
  end if;

  insert into public.profiles (id, email, full_name, role, status)
  values (v_id, v_email, 'Administrator', 'admin', 'approved')
  on conflict (id) do update
     set role = 'admin',
         status = 'approved',
         full_name = case when public.profiles.full_name = '' then 'Administrator' else public.profiles.full_name end;
end $$;

-- One row with role "admin" and status "approved" means it worked.
select email, role, status from public.profiles where role = 'admin';
