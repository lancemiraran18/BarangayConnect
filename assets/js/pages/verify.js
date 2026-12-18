import { db } from '../lib/supabase.js';
import { mountShell, $ } from '../lib/ui.js';
import { TYPES, esc, fmtDate, formatCode, friendly } from '../lib/format.js';

await mountShell();

const result = $('#result');
const input = $('#code');

const facts = (c) => `
  <dl class="facts">
    <dt>Certificate no.</dt><dd>${esc(c.cert_no)}</dd>
    <dt>Type</dt><dd>${esc(TYPES[c.type]?.label || c.type)}</dd>
    <dt>Issued to</dt><dd>${esc(c.holder_name)}</dd>
    <dt>Date issued</dt><dd>${fmtDate(c.issued_on)}</dd>
    <dt>Valid until</dt><dd>${fmtDate(c.valid_until)}</dd>
    <dt>Issued by</dt><dd>Barangay ${esc(c.barangay)}, ${esc(c.municipality)}, ${esc(c.province)}</dd>
  </dl>`;

const VIEWS = {
  valid: (c) => `<div class="result valid"><h2>This certificate is valid</h2>${facts(c)}
    <p class="small muted" style="margin-top: var(--space-4)">Compare these details with the paper copy. A certificate is official only when it carries the signature of the Punong Barangay.</p></div>`,
  expired: (c) => `<div class="result expired"><h2>This certificate has expired</h2>${facts(c)}
    <p class="small muted" style="margin-top: var(--space-4)">It was issued by the barangay but is past its validity date. The resident should request a new one.</p></div>`,
  revoked: (c) => `<div class="result bad"><h2>This certificate was cancelled</h2>
    <p>Certificate no. ${esc(c.cert_no)} is no longer valid. Contact the barangay hall for details.</p></div>`,
  not_found: () => `<div class="result bad"><h2>No certificate found</h2>
    <p>Check the code and try again. If the code on the paper is correct, the certificate may not be genuine. Contact the barangay hall.</p></div>`,
};

async function check(code) {
  result.innerHTML = '<p class="muted">Checking...</p>';
  const { data, error } = await db.rpc('verify_certificate', { p_code: code });
  if (error) {
    result.innerHTML = `<div class="notice bad">${esc(friendly(error))}</div>`;
    return;
  }
  result.innerHTML = (VIEWS[data.state] || VIEWS.not_found)(data);
}

$('#verify-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const code = input.value.trim();
  if (!code) return;
  history.replaceState(null, '', `?c=${encodeURIComponent(code)}`);
  check(code);
});

const initial = new URLSearchParams(location.search).get('c');
if (initial) {
  input.value = formatCode(initial);
  check(initial);
}
