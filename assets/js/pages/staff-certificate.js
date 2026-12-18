import { db } from '../lib/supabase.js';
import { guard } from '../lib/auth.js';
import { getSettings } from '../lib/data.js';
import { qrSvg, verifyUrl } from '../lib/qr.js';
import { mountShell, $ } from '../lib/ui.js';
import { TYPES, PURPOSES, esc, fmtDate, longDate, ageOn, formatCode } from '../lib/format.js';

const profile = await guard('staff');
await mountShell({ profile });

const sheet = $('#sheet');
const notice = (tone, title, text) => { sheet.innerHTML = `<div class="notice ${tone} no-print"><b>${esc(title)}</b>${esc(text)}</div>`; };

const requestId = new URLSearchParams(location.search).get('id');
const [{ data: cert }, s] = await Promise.all([
  db.from('certificates').select('*').eq('request_id', requestId || '').maybeSingle(),
  getSettings(true),
]);

if (!cert) {
  notice('warn', 'No certificate yet', 'Approve the request first. The certificate is created when staff approve it.');
} else if (cert.revoked_at) {
  notice('bad', 'This certificate was cancelled', cert.revoke_reason || 'It can no longer be printed.');
} else {
  const place = `Barangay ${s.barangay_name}, ${s.municipality}, ${s.province}`;
  const age = ageOn(cert.holder_birthdate, cert.issued_on);
  const who = `<strong>${esc(cert.holder_name.toUpperCase())}</strong>${age != null ? `, ${age} years old` : ''}`;
  const home = `${esc(cert.holder_address || '')}, ${esc(place)}`;

  const statement = {
    residency: `This is to certify that ${who}, is a bona fide resident of ${home}.`,
    indigency: `This is to certify that ${who}, is a resident of ${home}, and belongs to the indigent families of this barangay.`,
    clearance: `This is to certify that ${who}, is a resident of ${home}, and has no pending case or derogatory record on file in this barangay as of this date.`,
  }[cert.type];

  // Listed purposes read better in lower case; text the resident typed is kept as written.
  const purpose = PURPOSES[cert.type]?.includes(cert.purpose) ? cert.purpose.toLowerCase() : cert.purpose;

  sheet.innerHTML = `
    <article class="cert">
      <header class="cert-head${s.logo_url ? '' : ' no-logo'}">
        ${s.logo_url ? `<img src="${esc(s.logo_url)}" alt="">` : ''}
        <div class="cert-gov">
          Republic of the Philippines<br>Province of ${esc(s.province)}<br>Municipality of ${esc(s.municipality)}
          <div class="brgy">Barangay ${esc(s.barangay_name)}</div>
          <div class="office">Office of the Punong Barangay</div>
        </div>
        ${s.logo_url ? '<span></span>' : ''}
      </header>
      <hr class="cert-rule">
      <h1 class="cert-title">${esc(TYPES[cert.type].label)}</h1>
      <div class="cert-body">
        <p class="to">To whom it may concern:</p>
        <p>${statement}</p>
        <p>This certification is issued upon the request of the above-named person for ${esc(purpose)} purposes.</p>
        <p>Issued this ${longDate(cert.issued_on)} at ${esc(place)}.</p>
      </div>
      <div class="cert-foot">
        <div class="cert-qr">${qrSvg(verifyUrl(cert.verify_code), 'QR code to verify this certificate')}Scan to verify<br>${esc(formatCode(cert.verify_code))}</div>
        <div class="cert-sign">
          <div class="line"></div>
          <div class="name">${esc(s.captain_name)}</div>
          Punong Barangay
        </div>
      </div>
      <div class="cert-meta">
        <div><b>Certificate no.</b>${esc(cert.cert_no)}</div>
        <div><b>Date issued</b>${fmtDate(cert.issued_on)}</div>
        <div><b>Valid until</b>${fmtDate(cert.valid_until)}</div>
      </div>
      <p class="cert-note">Not valid without the signature of the Punong Barangay.</p>
    </article>`;
  $('#print').hidden = false;
  $('#print').addEventListener('click', () => window.print());
}
