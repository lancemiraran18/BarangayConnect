-- Announcements. Run after schema.sql (and again if you ever re-run schema.sql).
create table if not exists public.announcements (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(trim(title)) between 3 and 80),
  body        text not null check (char_length(trim(body)) between 3 and 600),
  purok       int check (purok between 1 and 99), -- null = everyone
  created_by  uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  sms_sent_at timestamptz
);
alter table public.announcements enable row level security;
drop policy if exists ann_read on public.announcements;
drop policy if exists ann_add on public.announcements;
drop policy if exists ann_del on public.announcements;
create policy ann_read on public.announcements for select using (true);
create policy ann_add on public.announcements for insert with check (public.is_staff());
create policy ann_del on public.announcements for delete using (public.is_staff());
revoke all on public.announcements from anon, authenticated;
grant select on public.announcements to anon, authenticated;
grant insert (title, body, purok), delete on public.announcements to authenticated;
grant all on public.announcements to service_role;

-- Photos, categories, pinning, event dates.
alter table public.announcements
  add column if not exists category text not null default 'General'
    check (category in ('General', 'Health', 'Clean-up', 'Water and power', 'Emergency')),
  add column if not exists pinned boolean not null default false,
  add column if not exists event_on date,
  add column if not exists image_path text check (image_path ~ '^[a-z0-9-]+\.jpg$');
grant insert (category, pinned, event_on, image_path), update (pinned) on public.announcements to authenticated;
drop policy if exists ann_pin on public.announcements;
create policy ann_pin on public.announcements for update using (public.is_staff()) with check (public.is_staff());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('announcements', 'announcements', true, 2097152, array['image/jpeg'])
on conflict (id) do nothing;
drop policy if exists ann_photos on storage.objects;
create policy ann_photos on storage.objects for all to authenticated
  using (bucket_id = 'announcements' and public.is_staff())
  with check (bucket_id = 'announcements' and public.is_staff());
