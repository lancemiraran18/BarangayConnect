import { db } from '../lib/supabase.js';
import { guard } from '../lib/auth.js';
import { getSettings } from '../lib/data.js';
import { showErrors } from '../lib/forms.js';
import { mountShell, busy, flash, toastError, $ } from '../lib/ui.js';
import { TYPES, PURPOSES, esc } from '../lib/format.js';

const profile = await guard('resident', { approved: true });
await mountShell({ profile });
const settings = await getSettings();

const form = $('#request-form');
const purpose = $('#purpose');

$('#types').innerHTML = Object.entries(TYPES).map(([key, t]) => `
  <label class="choice">
    <input type="radio" name="type" value="${key}">
    <span><b>${esc(t.label)}</b><small>${esc(t.blurb)}</small></span>
  </label>`).join('');

$('#info').innerHTML = `A certificate is valid for ${settings.validity_days} days after it is issued. We will text <strong>${esc(profile.phone)}</strong> when it is ready. Bring a valid ID when you collect it.`;

form.addEventListener('change', (e) => {
  if (e.target.name === 'type') {
    purpose.disabled = false;
    purpose.innerHTML = `<option value="">Choose one</option>${PURPOSES[e.target.value].map((p) => `<option>${esc(p)}</option>`).join('')}`;
    $('#other-field').hidden = true;
  }
  if (e.target === purpose) $('#other-field').hidden = purpose.value !== 'Other';
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const type = form.elements.type.value;
  const errors = {};
  if (!type) errors.type = 'Choose a certificate.';
  if (type && !purpose.value) errors.purpose = 'Choose what you need it for.';
  let reason = purpose.value;
  if (reason === 'Other') {
    reason = form.elements.other.value.trim();
    if (reason.length < 3) errors.other = 'Write a few words, at least 3 letters.';
  }
  if (showErrors(form, errors)) return;

  await busy($('button[type="submit"]', form), async () => {
    const { data, error } = await db.from('requests')
      .insert({ resident_id: profile.id, type, purpose: reason })
      .select('ref_no')
      .single();
    if (error) return toastError(error);
    flash(`Request ${data.ref_no} sent. Staff will review it soon.`);
    location.href = '/resident/';
  });
});
