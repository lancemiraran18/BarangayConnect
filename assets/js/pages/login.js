import { db } from '../lib/supabase.js';
import { currentProfile, homeFor, canOpen } from '../lib/auth.js';
import { getSettings } from '../lib/data.js';
import { wirePasswordToggles } from '../lib/forms.js';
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
      errorBox.textContent = /confirm/i.test(error.message)
        ? 'Confirm your email first. Check your inbox for the link.'
        : 'The email or password is not correct.';
      errorBox.hidden = false;
      return;
    }
    const profile = await currentProfile();
    if (!profile) {
      // The login is valid but no profile row exists, so no page would accept this person.
      await db.auth.signOut();
      errorBox.textContent = 'Your login works, but this account has no profile yet. If you are the administrator, run supabase/schema.sql again in the Supabase SQL Editor. Otherwise register a new account.';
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
