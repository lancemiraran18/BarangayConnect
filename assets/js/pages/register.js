import { db } from '../lib/supabase.js';
import { currentProfile, homeFor } from '../lib/auth.js';
import { saveIdDocuments, getSettings } from '../lib/data.js';
import { mountAvatarField, saveAvatar } from '../lib/avatar.js';
import { mountIdPicker } from '../lib/idpicker.js';
import { detailFields, readDetails, showErrors, wirePasswordToggles, wirePasswordMeters } from '../lib/forms.js';
import { mountShell, busy, flash, $ } from '../lib/ui.js';
import { friendly } from '../lib/format.js';

const existing = await currentProfile();
if (existing) location.replace(homeFor(existing));
await mountShell({ profile: null });

$('#details').insertAdjacentHTML('beforeend', detailFields());
const photoField = mountAvatarField($('#details'));
$('#side-brgy').textContent = `Barangay ${(await getSettings()).barangay_name}`;
wirePasswordToggles();
wirePasswordMeters();
const idPicker = mountIdPicker($('#id-picker'));

const form = $('#register');
const errorBox = $('#form-error');

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  errorBox.hidden = true;

  const { values, errors } = readDetails(form);
  const email = form.elements.email.value.trim();
  if (!email) errors.email = 'Enter your email address.';
  if (form.elements.password.value.length < 8) errors.password = 'Use at least 8 characters.';
  if (form.elements.confirm.value !== form.elements.password.value) errors.confirm = 'The passwords do not match.';
  Object.assign(errors, idPicker.check());
  if (!form.elements.consent.checked) errors.consent = 'Tick the box to continue.';
  if (showErrors(form, errors)) return;

  await busy($('button[type="submit"]', form), async () => {
    const { data, error } = await db.auth.signUp({ email, password: form.elements.password.value, options: { data: values } });
    // With email confirmation on, a repeated email returns a user with no identities instead of an error.
    if (error || data.user?.identities?.length === 0) {
      errorBox.textContent = error ? friendly(error) : 'This email is already registered. Log in instead.';
      errorBox.hidden = false;
      return;
    }
    if (!data.session) {
      form.hidden = true;
      $('#done').hidden = false;
      return;
    }
    let idFailed = false;
    try {
      await saveIdDocuments(data.user.id, idPicker.read());
      flash('Account created. Staff will check your ID before you can request a certificate.');
    } catch (uploadError) {
      idFailed = true;
      flash(`Account created, but the ID photo did not upload: ${friendly(uploadError)} Upload it again below.`, 'warn');
    }
    // The profile photo is optional, so a failure here never blocks registration.
    if (photoField.read()) {
      try {
        await saveAvatar(data.user.id, photoField.read());
      } catch {
        if (!idFailed) flash('Account created, but your profile photo did not upload. You can add it on the Your account page.', 'warn');
      }
    }
    location.href = '/resident/';
  });
});
