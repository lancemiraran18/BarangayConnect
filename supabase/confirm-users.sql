-- Confirms every login that is still waiting for an email confirmation.
--
-- Use this once after turning off "Confirm email" (Authentication > Sign In / Providers > Email).
-- Accounts created while it was on stay unconfirmed, and their owners cannot log in, because
-- Supabase's built-in email service sends only 2 emails an hour and only to your own project team.
--
-- Run it in the SQL Editor. Safe to run again. The result shows every login and when it was confirmed.

update auth.users set email_confirmed_at = now() where email_confirmed_at is null;

select email, email_confirmed_at from auth.users order by created_at;
