# BarangayConnect design

## Goal

Reduce queues and paperwork at a barangay hall. Residents request certificates online, staff process them at a desk, and the resident comes in once to sign and collect.

## People

- **Resident.** Registers with a valid ID photo, requests certificates, follows their status.
- **Staff.** Approves resident accounts, reviews requests, prints certificates, marks them ready and released, runs reports.
- **Admin.** Everything staff do, plus managing who is staff and editing the barangay settings. Admins start on an overview page with counts, a setup checklist, and the latest requests.

## Choices made

- Residents self-register with the type, front, and back of a valid ID (passport: photo page only), and staff approve the account before the first request. This keeps non-residents out without needing an existing resident list.
- One open request per resident per certificate type, enforced by the database.
- The certificate record is created when staff approve, and its holder details are copied from the profile at that moment.
- The QR code points to a public page that looks the certificate up by a random 12-character code. Cancelling a certificate turns that page red.
- The signature happens on paper. The system never marks a certificate as signed; "ready for pickup" means signed and waiting.
- SMS runs in a server function so the Semaphore key stays secret. A missing key never blocks the workflow.

## Look and feel

The site borrows from a barangay hall counter: a navy header with a thin flag-colored strip, serif headings like a printed form, and plain ledger tables for staff. Each resident request is drawn as a claim stub, like a queue ticket, with a four-step tracker (sent, reviewed, ready, collected). Staff see the request list and the selected request side by side on a wide screen, and in a dialog on a phone.

## Request flow

```
pending -> approved -> ready -> released
   |          |          |         |
   +-> rejected          +---------+--> cancelled (certificate cancelled by staff)
   +-> cancelled (by the resident, only while pending)
```

## Data

| Table | Purpose |
| --- | --- |
| settings | One row. Barangay name, place, Punong Barangay, validity days, logo |
| profiles | One per login. Identity details, ID photo path, role, account status |
| requests | One per certificate request, with reference number and status |
| certificates | One per approved request. Holder details, certificate number, QR code, validity, cancellation |
| sms_log | Every text attempt and its result |

## Out of scope

Online payment, blotter or case management, requests from non-residents, digital signatures.
