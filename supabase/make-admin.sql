-- Makes one account the administrator.
--
-- 1. In Supabase open Authentication > Users > Add user > Create new user.
--    Enter the email below and a password, and tick "Auto Confirm User".
-- 2. Paste this file into the SQL Editor and run it.
--
-- Safe to run again. The last line shows the result: one row with role "admin" means it worked.

insert into public.profiles (id, email, full_name, role, status)
select id, email, 'Administrator', 'admin', 'approved'
  from auth.users
 where email = 'takashisendo118@gmail.com'
on conflict (id) do update
   set role = 'admin',
       status = 'approved',
       full_name = case when public.profiles.full_name = '' then 'Administrator' else public.profiles.full_name end;

select email, role, status from public.profiles where email = 'takashisendo118@gmail.com';
