import { db } from '../lib/supabase.js';
import { currentProfile, loadProfile, homeFor, canOpen } from '../lib/auth.js';
import { getSettings } from '../lib/data.js';
import { wirePasswordToggles } from '../lib/forms.js';
import { friendly } from '../lib/format.js';
import { mountShell, busy, toastError, $ } from '../lib/ui.js';

const existing = await currentProfile();
if (existing) location.replace(homeFor(existing));
await mountShell({ profile: null });
$('#side-brgy').textContent = `Barangay ${(await getSettings()).barangay_name}`;
wirePasswordToggles();

// Only follow ?next= when it stays inside an area this person may use. Otherwise go to their own home.
function destination(profile) {
  const next = new URLSearchParams(location.search).get('next');
  return next && !next.startsWith('//') && canOpen(profile, next) ? next : homeFor(profile);
}

const form = $('#login');
const errorBox = $('#login-error');

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  errorBox.hidden = true;
  const email = form.elements.email.value.trim();
  const password = form.elements.password.value;
  if (!email || !password) {
    errorBox.textContent = 'Enter your email and password.';
    errorBox.hidden = false;
    return;
  }
  await busy($('button[type="submit"]', form), async () => {
    const { error } = await db.auth.signInWithPassword({ email, password });
    if (error) {
      errorBox.textContent = friendly(error);
      errorBox.hidden = false;
      return;
    }
    const { profile, error: profileError } = await loadProfile();
    if (!profile) {
      // The login is valid but its profile cannot be read, so no page would accept this person.
      await db.auth.signOut();
      errorBox.textContent = profileError
        ? `Your login works, but your profile could not be read: ${profileError.message}`
        : 'Your login works, but your account has no profile yet. The site administrator should run supabase/schema.sql again in the Supabase SQL Editor. It creates missing profiles.';
      errorBox.hidden = false;
      return;
    }
    location.href = destination(profile);
  });
});

// ---------- Forgot password ----------
const forgot = $('#forgot');
$('#forgot-toggle').addEventListener('click', () => {
  forgot.hidden = !forgot.hidden;
  if (!forgot.hidden) $('#forgot-email').focus();
});

forgot.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('#forgot-email').value.trim();
  if (!email) return;
  await busy($('button[type="submit"]', forgot), async () => {
    const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/reset-password.html` });
    if (error && !/not found/i.test(error.message)) return toastError(error);
    $('#forgot-done').hidden = false; // same message whether or not the email exists
  });
});
