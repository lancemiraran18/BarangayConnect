import { db } from '../lib/supabase.js';
import { currentProfile, isStaff, homeFor } from '../lib/auth.js';
import { mountShell, toast, toastError, busy, flash, $ } from '../lib/ui.js';
import { TYPES, esc } from '../lib/format.js';
import { addressFields, joinAddress } from '../lib/forms.js';

const profile = await currentProfile();
if (profile?.status !== 'approved') {
  location.replace(profile ? '/resident/' : '/login.html');
  await new Promise(() => {});
}
await mountShell({ profile });

if (isStaff(profile)) {
  $('#heading').textContent = 'Walk-in request';
  $('#rel').hidden = true;
  $('#addr').hidden = $('#mob').hidden = false;
  $('#addr').innerHTML = addressFields();
}
$('#t').innerHTML = Object.entries(TYPES).map(([key, t]) => `<option value="${key}">${esc(t.label)}</option>`).join('');

$('#f').addEventListener('submit', (e) => {
  e.preventDefault();
  const args = Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, v.trim() || null]));
  if ('purok' in args) {
    args.p_address = joinAddress(args.purok, args.street);
    delete args.purok;
    delete args.street;
  }
  busy(e.submitter, async () => {
    const { data, error } = await db.rpc('file_for', args);
    if (error?.code === '23505') return toast('This person already has an open request of this type.', 'bad');
    if (error) return toastError(error);
    flash(`Request ${data} sent.`);
    location.href = homeFor(profile);
  });
});
