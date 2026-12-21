-- Walk-in and on-behalf requests. Run after schema.sql. Safe to run again.
-- resident_id = the account that filed. holder_* = the person it is for (null = the filer).
alter table public.requests
  add column if not exists holder_name text,
  add column if not exists holder_birthdate date,
  add column if not exists holder_sex text check (holder_sex in ('Male', 'Female')),
  add column if not exists holder_address text,
  add column if not exists holder_phone text check (holder_phone ~ '^09[0-9]{9}$'),
  add column if not exists holder_relation text;

-- One open request per type per person, not per login.
drop index if exists public.one_open_request_per_type;
create unique index one_open_request_per_type on public.requests
  (resident_id, type, lower(coalesce(holder_name, ''))) where status in ('pending', 'approved', 'ready');

create or replace function public.file_for(p_type text, p_purpose text, p_name text, p_birthdate date, p_sex text,
  p_relation text default null, p_address text default null, p_phone text default null)
returns text language plpgsql security definer set search_path = public as $$
declare me profiles; v_ref text;
begin
  select * into me from profiles where id = auth.uid() and status = 'approved';
  if not found then raise exception 'Your account is not approved'; end if;
  if coalesce(char_length(trim(p_name)), 0) < 3 or p_sex is null or p_birthdate is null or p_birthdate > current_date then
    raise exception 'Enter the person''s name, birthdate and sex';
  end if;
  if me.role in ('staff', 'admin') then
    if coalesce(trim(p_address), '') = '' then raise exception 'Address is required'; end if;
    p_relation := 'Walk-in';
  else
    if p_relation is null or p_relation not in ('Parent', 'Child', 'Spouse', 'Sibling', 'Grandparent') then
      raise exception 'Choose how you are related';
    end if;
    if (select count(*) from requests where resident_id = me.id and holder_name is not null
          and status in ('pending', 'approved', 'ready')) >= 5 then
      raise exception 'You have 5 open family requests. Wait for one to finish.';
    end if;
    p_address := me.address; p_phone := null; -- same household, texts go to the filer
  end if;
  insert into requests (resident_id, type, purpose, holder_name, holder_birthdate, holder_sex, holder_address, holder_phone, holder_relation)
  values (me.id, p_type, trim(p_purpose), trim(p_name), p_birthdate, p_sex, trim(p_address), p_phone, p_relation)
  returning ref_no into v_ref;
  return v_ref;
end $$;
revoke execute on function public.file_for from public, anon;
grant execute on function public.file_for to authenticated;

-- A trigger, so re-running schema.sql cannot put the filer's name on the certificate.
create or replace function public.use_request_holder() returns trigger
language plpgsql security definer set search_path = public as $$
declare r requests;
begin
  select * into r from requests where id = new.request_id;
  if r.holder_name is not null then
    new.holder_name := r.holder_name; new.holder_birthdate := r.holder_birthdate;
    new.holder_sex := r.holder_sex;   new.holder_address := r.holder_address;
  end if;
  return new;
end $$;
drop trigger if exists use_request_holder on public.certificates;
create trigger use_request_holder before insert on public.certificates
  for each row execute function public.use_request_holder();

-- Deleting a staff account would cascade away the walk-in certificates it encoded.
create or replace function public.keep_walk_ins() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from requests where resident_id = old.id and holder_relation = 'Walk-in') then
    raise exception 'This account encoded walk-in requests. Change its role instead of deleting it.';
  end if;
  return old;
end $$;
drop trigger if exists keep_walk_ins on public.profiles;
create trigger keep_walk_ins before delete on public.profiles
  for each row execute function public.keep_walk_ins();
