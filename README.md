# BarangayConnect

Online certificate requests for a barangay office. Residents ask for a certificate of residency, certificate of indigency, or barangay clearance from their phone. Staff review the request, print the certificate with a QR code, and the resident gets an SMS when it is ready. The signed certificate is still collected in person.

The site is plain HTML, CSS, and JavaScript with no build step. Supabase provides the database, login, file storage, and the SMS function.

## Set up

1. **Create a Supabase project** at supabase.com.
2. **Create the database.** Open SQL Editor, paste all of `supabase/schema.sql`, and run it. It is safe to run again later.
3. **Email confirmation.** In Authentication, Providers, Email, turn off "Confirm email". Residents can then upload their ID photo right after they sign up. If you leave it on, residents confirm their email first and upload the photo after their first login. Both work.
4. **Connect the site.** `assets/js/config.js` holds your project URL and publishable key (Project Settings, API Keys). The publishable key starts with `sb_publishable_` and is safe in a web page. Never put a secret or service_role key there.
5. **Make the first admin.** Register on the site, then run this in SQL Editor with your own email:

   ```sql
   update public.profiles set role = 'admin', status = 'approved' where email = 'you@example.com';
   ```

6. **Fill in the barangay.** Log in, open Settings, and enter the barangay, municipality, province, Punong Barangay, hall address, and logo. These appear on every certificate. Open Users to give other people staff access after they register.
7. **Turn on SMS** (optional, see below).
8. **Publish.** On Vercel, drag this folder in, or import it from GitHub with no build command and the output directory left as `.`. Then in Supabase, Authentication, URL Configuration, set the Site URL to your Vercel address.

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

## How a request moves

| Status | Who acts | What happens |
| --- | --- | --- |
| Pending review | Staff | Approve (a certificate and QR code are created) or reject with a reason |
| Approved ("To sign") | Staff | Print the certificate, get it signed, then mark it ready. The resident is texted |
| Ready for pickup | Staff | The resident signs and collects in person. Staff mark it released |
| Released | none | Finished. A certificate issued by mistake can still be cancelled |
| Rejected or cancelled | none | A reason is always stored |

New residents register with a photo of a valid ID. Staff approve the account before the first request, which is how the system keeps non-residents out. Clearances ask staff to tick that they checked the barangay records, because blotter records are not kept in this system.

## Folder guide

```
index.html, login.html, register.html, verify.html    public pages
resident/        my requests, new request
staff/           requests, residents, reports, certificate print view, users, settings
assets/css/      tokens.css (colors, fonts), base.css, components.css, pages.css, certificate.css
assets/js/lib/   shared code: supabase client, auth guard, formatting, forms, QR, page chrome
assets/js/pages/ one file per page
assets/js/vendor supabase-js and qrcode-generator, copied in so the site has no CDN dependency
supabase/        schema.sql (database), functions/send-sms (SMS), tests/ (database tests)
tests/           page smoke tests
docs/design.md   what the system does and why
```

## Safety

- Access rules live in the database (row level security), not just in the pages. A resident can only read their own requests, and nobody can change a request's status except through the approval functions.
- ID photos are in a private bucket. Staff see them through links that expire after five minutes.
- The QR page shows the certificate number, type, name, dates, and issuing barangay. It never shows an address or birth date. A cancelled certificate shows no personal details at all.
- Certificate details are copied when it is issued, so editing a profile later never changes a printed certificate.

## Checks

- Database: create a scratch Postgres database, load `supabase/tests/stub.sql` and `supabase/schema.sql`, then run `supabase/tests/run-tests.sh`. It covers sign-up, roles, approvals, the QR check, and storage rules.
- Pages: `cd tests && npm install jsdom --no-save && node smoke.mjs`. It loads every page with a fake Supabase client and checks what appears.

## Not included

- No forgot-password page yet. A resident who loses a password needs help from an admin in the Supabase dashboard.
- One barangay per installation.
- Only the "ready" text is sent. Rejections and approvals are shown on the resident's page but not by SMS.
- Online payment, blotter or case management, and non-resident requests are out of scope, as in the proposal.
