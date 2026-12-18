import { db } from '../lib/supabase.js';
import { currentProfile, homeFor } from '../lib/auth.js';
import { uploadId, getSettings } from '../lib/data.js';
import { detailFields, readDetails, showErrors, wirePasswordToggles, wirePhotoPreview } from '../lib/forms.js';
import { mountShell, busy, flash, $ } from '../lib/ui.js';
import { friendly } from '../lib/format.js';

const existing = await currentProfile();
if (existing) location.replace(homeFor(existing));
await mountShell({ profile: null });

$('#details').insertAdjacentHTML('beforeend', detailFields());
$('#side-brgy').textContent = `Barangay ${(await getSettings()).barangay_name}`;
wirePasswordToggles();
wirePhotoPreview($('#id_photo'), $('#photo-preview'));

const form = $('#register');
const errorBox = $('#form-error');

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  errorBox.hidden = true;

  const { values, errors } = readDetails(form);
  const email = form.elements.email.value.trim();
  const file = form.elements.id_photo.files[0];
  if (!email) errors.email = 'Enter your email address.';
  if (form.elements.password.value.length < 8) errors.password = 'Use at least 8 characters.';
  if (form.elements.confirm.value !== form.elements.password.value) errors.confirm = 'The passwords do not match.';
  if (!file) errors.id_photo = 'Attach a photo of your ID.';
  if (!form.elements.consent.checked) errors.consent = 'Tick the box to continue.';
  if (showErrors(form, errors)) return;

  await busy($('button[type="submit"]', form), async () => {
    const { data, error } = await db.auth.signUp({ email, password: form.elements.password.value, options: { data: values } });
    // With email confirmation on, a repeated email returns a user with no identities instead of an error.
    if (error || data.user?.identities?.length === 0) {
      const taken = !error || /already/i.test(error.message);
      errorBox.textContent = taken ? 'This email is already registered. Log in instead.' : friendly(error);
      errorBox.hidden = false;
      return;
    }
    if (!data.session) {
      form.hidden = true;
      $('#done').hidden = false;
      return;
    }
    try {
      await uploadId(data.user.id, file);
      flash('Account created. Staff will check your ID before you can request a certificate.');
    } catch (uploadError) {
      flash(`Account created, but the ID photo did not upload: ${friendly(uploadError)} Upload it again below.`, 'warn');
    }
    location.href = '/resident/';
  });
});
