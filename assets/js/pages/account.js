import { db } from '../lib/supabase.js';
import { currentProfile } from '../lib/auth.js';
import { showErrors, wirePasswordToggles, wirePasswordMeters } from '../lib/forms.js';
import { mountShell, busy, toast, toastError, $ } from '../lib/ui.js';
import { skeletonFacts } from '../lib/skeleton.js';
import { avatar, hydrateAvatars, showAvatarUrl, saveAvatar, removeAvatar, AVATAR_TYPES } from '../lib/avatar.js';
import { ACCOUNT_STATUS, esc } from '../lib/format.js';

$('#facts').innerHTML = skeletonFacts(6);

const profile = await currentProfile();
if (!profile) {
  location.replace('/login.html?next=/account.html');
  await new Promise(() => {});
}
await mountShell({ profile });
wirePasswordToggles();
wirePasswordMeters();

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

// ---------- Profile photo (optional) ----------
const displayName = profile.full_name || profile.email;
const card = $('#profile');
card.innerHTML = `
  <div class="avatar-xl">${avatar(displayName, profile.avatar_path, 104)}</div>
  <div class="profile-body">
    <h2>${esc(displayName)}</h2>
    <p class="muted">${esc(role)}${profile.role === 'resident' ? ` &middot; ${esc(ACCOUNT_STATUS[profile.status]?.label)}` : ''}</p>
    <div class="row-actions" style="margin-top: var(--space-3)">
      <label class="btn btn-sm" for="photo-file" id="photo-pick"></label>
      <button class="btn btn-sm btn-quiet" type="button" id="photo-remove">Remove photo</button>
    </div>
    <p class="hint" id="photo-hint">Optional. A clear photo of your face helps barangay staff recognise you.</p>
    <input class="sr-only" id="photo-file" type="file" accept="${AVATAR_TYPES}">
  </div>`;
hydrateAvatars(card);

const circle = () => $('.avatar', card);
function paintPhotoButtons() {
  $('#photo-pick').textContent = profile.avatar_path ? 'Change photo' : 'Add a photo';
  $('#photo-remove').hidden = !profile.avatar_path;
}
paintPhotoButtons();

$('#photo-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const pick = $('#photo-pick');
  card.classList.add('is-busy');
  pick.textContent = 'Uploading...';
  try {
    const { path, blob } = await saveAvatar(profile.id, file, profile.avatar_path);
    profile.avatar_path = path;
    const url = URL.createObjectURL(blob);
    showAvatarUrl(circle(), url);
    document.querySelectorAll('.who .avatar').forEach((el) => showAvatarUrl(el, url));
    toast('Your photo was updated.');
  } catch (err) {
    toastError(err);
  } finally {
    card.classList.remove('is-busy');
    paintPhotoButtons();
  }
});

$('#photo-remove').addEventListener('click', (e) => busy(e.currentTarget, async () => {
  try {
    await removeAvatar(profile.id, profile.avatar_path);
    profile.avatar_path = null;
    for (const el of [circle(), ...document.querySelectorAll('.who .avatar')]) {
      el.querySelector('img')?.remove();
      el.classList.remove('has-img');
      el.classList.add('is-empty');
    }
    toast('Your photo was removed.');
  } catch (err) {
    toastError(err);
  }
  paintPhotoButtons();
}));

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
