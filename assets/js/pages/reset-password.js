import { db } from '../lib/supabase.js';
import { currentProfile, homeFor } from '../lib/auth.js';
import { showErrors, wirePasswordToggles, wirePasswordMeters } from '../lib/forms.js';
import { mountShell, busy, flash, toastError, $ } from '../lib/ui.js';

// The reset email opens this page with a token in the address. Note it before the client clears it.
const cameFromEmail = /type=recovery/.test(location.hash);

await mountShell({ profile: null });
wirePasswordToggles();
wirePasswordMeters();

const form = $('#reset');
const state = $('#state');

function showForm() {
  state.hidden = true;
  form.hidden = false;
}

db.auth.onAuthStateChange((event) => {
  if (event === 'PASSWORD_RECOVERY') showForm();
});

// The sign-in from the email link can land just before or just after this point, so look a few times.
for (let tries = 0; tries < 6 && form.hidden; tries += 1) {
  const { data: { session } } = await db.auth.getSession();
  if (session && cameFromEmail) showForm();
  else await new Promise((resolve) => setTimeout(resolve, 400));
}
if (form.hidden) {
  state.textContent = 'This link is not valid or has expired. Ask for a new one from the log in page.';
  $('#back').hidden = false;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const password = form.elements.password.value;
  const errors = {};
  if (password.length < 8) errors.password = 'Use at least 8 characters.';
  if (form.elements.confirm.value !== password) errors.confirm = 'The passwords do not match.';
  if (showErrors(form, errors)) return;
  await busy($('button[type="submit"]', form), async () => {
    const { error } = await db.auth.updateUser({ password });
    if (error) return toastError(error);
    flash('Your password was changed.');
    location.href = homeFor(await currentProfile());
  });
});
