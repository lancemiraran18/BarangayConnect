import { db } from '../lib/supabase.js';
import { currentProfile } from '../lib/auth.js';
import { showErrors, wirePasswordToggles } from '../lib/forms.js';
import { mountShell, busy, toast, toastError, $ } from '../lib/ui.js';
import { ACCOUNT_STATUS, esc } from '../lib/format.js';

const profile = await currentProfile();
if (!profile) {
  location.replace('/login.html?next=/account.html');
  await new Promise(() => {});
}
await mountShell({ profile });
wirePasswordToggles();

const role = { resident: 'Resident', staff: 'Barangay staff', admin: 'Administrator' }[profile.role];
const rows = [
  ['Name', profile.full_name || '-'],
  ['Email', profile.email],
  ['Mobile', profile.phone || '-'],
  ['Address', profile.address || '-'],
  ['Role', role],
  ...(profile.role === 'resident' ? [['Account', ACCOUNT_STATUS[profile.status]?.label]] : []),
];
$('#facts').innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('');

const form = $('#password-form');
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
    form.reset();
    toast('Your password was changed.');
  });
});
