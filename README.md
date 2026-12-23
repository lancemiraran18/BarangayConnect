# BarangayConnect

Online certificate requests for a barangay office. Residents ask for a certificate of residency, certificate of indigency, or barangay clearance from their phone. Staff review the request, print the certificate with a QR code, and the resident gets an SMS when it is ready. The signed certificate is still collected in person.

The site is plain HTML, CSS, and JavaScript with no build step. Supabase provides the database, login, file storage, and the SMS function.

## Set up

1. **Create a Supabase project** at supabase.com.
2. **Create the database.** Open SQL Editor, paste all of `supabase/schema.sql`, and run it. It is safe to run again later. If you set up an earlier version, run the new file over it: nothing is lost, and each saved ID photo becomes the front photo (residents are asked to add the back).
3. **Turn off email confirmation. This is required.** In Authentication, Sign In / Providers (older dashboards: Providers), open Email and turn off "Confirm email". Supabase's built-in email service sends only 2 emails an hour and only to people on your own project team, so with confirmation on, residents never receive the link and cannot log in. Staff check each resident's ID anyway, so email confirmation adds little here. If you have already registered accounts, run `supabase/confirm-users.sql` once so they can log in.
4. **Connect the site.** `assets/js/config.js` holds your project URL and publishable key (Project Settings, API Keys). The publishable key starts with `sb_publishable_` and is safe in a web page. Never put a secret or service_role key there.
5. **First admin.** `schema.sql` creates the administrator login itself, already confirmed: `lancemiraran96@gmail.com` with the password `Admin@123`. Nobody registers it. Run `schema.sql`, log in, and you land on the Admin overview. Change the password right away: open Account (click your name in the header). To use another email or password, edit the two values in the last section of `schema.sql` before running it. Running it again never resets a password you changed.
6. **Fill in the barangay.** Set `PUROK_COUNT` in `assets/js/config.js` to the number of puroks (the address forms list Purok 1 up to that number). Then log in, open Settings, and enter the barangay, municipality, province, Punong Barangay, hall address, and logo. These appear on every certificate. Open Users to give other people staff access after they register.
7. **Turn on SMS** (optional, see below).
8. **Publish.** On Vercel, drag this folder in, or import it from GitHub with no build command and the output directory left as `.`. Then in Supabase, Authentication, URL Configuration, set the Site URL to your Vercel address and add `https://YOUR-SITE/reset-password.html` to the Redirect URLs. Without that second entry the "Forgot password" email link will not work.

To try it on your computer, run `npx serve .` in this folder and open the address it prints. Opening the files directly will not work because the pages use ES modules.

## SMS with Semaphore

Texts are sent by one Supabase Edge Function, `supabase/functions/send-sms`, so the API key never reaches the browser.

```bash
supabase login
supabase link --project-ref YOUR-PROJECT-REF
supabase functions deploy send-sms --no-verify-jwt
supabase secrets set SEMAPHORE_API_KEY=your-semaphore-key
supabase secrets set SEMAPHORE_SENDER=YourSenderName   # optional, once Semaphore approves it
```

The `--no-verify-jwt` flag is needed because Supabase's built-in JWT check does not work with the newer publishable keys. The function checks for itself that the caller is signed-in staff, so it is still locked. You need a Semaphore account with credits. Until the key is set, "Mark ready" still works and the staff page says no text was sent. Every attempt, sent or not, is saved in the `sms_log` table and shown in the request details.

The message is sent once, when staff press "Mark ready and send SMS". A "Resend SMS" button appears while a request is ready.

## If sign-up or login fails

- **"Too many emails" or "email rate limit exceeded" when registering.** Confirmation is still on. Do step 3 above, then register again. Failed attempts also count toward the limit, so if it still happens, wait an hour.
- **"You are not allowed to do that" after registering, or the ID photo does not upload.** Supabase stopped giving new tables to the website's roles on its own in 2026. Run `supabase/schema.sql` again: it now grants what the site needs.
- **Login says the email has not been confirmed.** Run `supabase/confirm-users.sql` in the SQL Editor, then log in.
- **Login says the account has no profile.** Run `supabase/schema.sql` again. It creates the missing profile for every login that lacks one, and makes the administrator account an admin. Newer versions of the site also repair a missing profile by themselves once the schema is updated.
- **"Forgot password" shows the email limit message.** Reset links are emails too. To send more than 2 an hour, add your own email service under Authentication, SMTP Settings (for example Resend or Brevo, both have free plans). Until then an admin can change a password in Authentication, Users.
- **The message mentions `config.js`.** The URL or publishable key in `assets/js/config.js` is wrong. Copy them again from Project Settings, API Keys.

## How a request moves

| Status | Who acts | What happens |
| --- | --- | --- |
| Pending review | Staff | Approve (a certificate and QR code are created) or reject with a reason |
| Approved ("To sign") | Staff | Print the certificate, get it signed, then mark it ready. The resident is texted |
| Ready for pickup | Staff | The resident signs and collects in person. Staff mark it released |
| Released | none | Finished. A certificate issued by mistake can still be cancelled |
| Rejected or cancelled | none | A reason is always stored |

New residents register with the front and back of a valid ID (a passport needs only the photo page). Staff approve the account before the first request, which is how the system keeps non-residents out. Clearances ask staff to tick that they checked the barangay records, because blotter records are not kept in this system.

## Folder guide

```
index.html, login.html, register.html, verify.html    public pages
reset-password.html, account.html                      password reset, and each person's own account page
resident/        my requests, new request
staff/           requests, residents, reports, certificate print view
admin/           overview and setup checklist, users, settings
assets/css/      tokens.css (colors, fonts), base.css, components.css, pages.css, certificate.css
assets/js/lib/   shared code: supabase client, auth guard, formatting, forms, ID picker, QR, page chrome, list-and-detail view
assets/js/pages/ one file per page
assets/js/vendor supabase-js and qrcode-generator, copied in so the site has no CDN dependency
supabase/        schema.sql (database and first admin), confirm-users.sql, functions/send-sms (SMS), tests/ (database tests)
tests/           page smoke tests
docs/design.md   what the system does and why
```

## Safety

- Access rules live in the database (row level security), not just in the pages. A resident can only read their own requests, and nobody can change a request's status except through the approval functions.
- ID photos (front and back) are in a private bucket. Staff see them through links that expire after five minutes.
- The QR page shows the certificate number, type, name, dates, and issuing barangay. It never shows an address or birth date. A cancelled certificate shows no personal details at all.
- Certificate details are copied when it is issued, so editing a profile later never changes a printed certificate.

## Checks

- Database: create a scratch Postgres database, load `supabase/tests/stub.sql` and `supabase/schema.sql`, then run `supabase/tests/run-tests.sh`. It covers sign-up, roles, approvals, the QR check, and storage rules.
- Pages: `cd tests && npm install jsdom --no-save && node smoke.mjs`. It loads every page with a fake Supabase client and checks what appears.

## Not included

- One barangay per installation.
- Only the "ready" text is sent. Rejections and approvals are shown on the resident's page but not by SMS.
- Online payment, blotter or case management, and non-resident requests are out of scope, as in the proposal.
