import { db } from '../lib/supabase.js';
import { currentProfile, homeFor } from '../lib/auth.js';
import { mountShell, busy, $ } from '../lib/ui.js';

const existing = await currentProfile();
if (existing) location.replace(homeFor(existing));
await mountShell({ profile: null });

// Only follow ?next= when it stays inside the area this person may use.
function destination(profile) {
  const next = new URLSearchParams(location.search).get('next');
  return next && next.startsWith(homeFor(profile)) && !next.startsWith('//') ? next : homeFor(profile);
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
    location.href = destination(await currentProfile());
  });
});
