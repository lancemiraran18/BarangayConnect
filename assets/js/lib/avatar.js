// Optional profile photos. Private bucket, so photos are shown through short-lived signed links.
// Until the photo arrives (or when there is none) a circle with the person's initials is shown.
import { db } from './supabase.js';
import { esc } from './format.js';

const TONES = [['#dbe7ff', '#1a4fc4'], ['#d5e4f7', '#12336b'], ['#dff0f5', '#0f5f86'], ['#e4e1fa', '#3b3f9e']];
const urls = new Map(); // storage path -> signed link, kept for the page's lifetime

export function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts.at(-1)[0] : '')).toUpperCase() || '?';
}

const img = (url) => `<img src="${esc(url)}" alt="" decoding="async">`;

// Markup for one avatar. If the link is already known the photo is in place at once (no flicker
// when a list redraws); otherwise hydrateAvatars() fills it in.
export function avatar(name, path, size = 40) {
  const sum = [...String(name || '')].reduce((a, c) => a + c.charCodeAt(0), 0);
  const [bg, fg] = TONES[sum % TONES.length];
  const known = path && urls.get(path);
  return `<span class="avatar${known ? ' has-img' : ''}${path ? '' : ' is-empty'}${name ? '' : ' is-blank'}" style="--s:${size}px;--bg:${bg};--fg:${fg}"${path ? ` data-avatar="${esc(path)}"` : ''} aria-hidden="true">${name ? esc(initials(name)) : ''}${known ? img(known) : ''}</span>`;
}

// Puts a photo into an avatar element with a short fade.
export function showAvatarUrl(el, url) {
  el.querySelector('img')?.remove();
  el.classList.remove('is-empty');
  const photo = new Image();
  photo.alt = '';
  photo.onload = () => { el.append(photo); requestAnimationFrame(() => el.classList.add('has-img')); };
  photo.src = url;
}

// Finds avatars inside root that still show initials and loads their photos in one batch.
export async function hydrateAvatars(root = document) {
  const pending = [...root.querySelectorAll('[data-avatar]:not(.has-img):not([data-loading])')];
  if (!pending.length) return;
  pending.forEach((el) => { el.dataset.loading = '1'; });
  const need = [...new Set(pending.map((el) => el.dataset.avatar))].filter((p) => !urls.has(p));
  if (need.length) {
    const { data } = await db.storage.from('avatars').createSignedUrls(need, 3600);
    (data || []).forEach((d) => { if (d.signedUrl) urls.set(d.path, d.signedUrl); });
  }
  pending.forEach((el) => {
    delete el.dataset.loading;
    const url = urls.get(el.dataset.avatar);
    if (url) showAvatarUrl(el, url);
  });
}

// ---------- Choosing and saving a photo ----------
export const AVATAR_TYPES = 'image/jpeg,image/png,image/webp';

export function checkAvatar(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return 'Use a JPG, PNG, or WebP photo.';
  if (file.size > 15 * 1024 * 1024) return 'That photo is too large. Choose one under 15 MB.';
  return null;
}

// Crops to a centred square and shrinks it, so the upload stays small whatever the camera made.
export async function squareJpeg(file, px = 512) {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.min(px, side);
  canvas.getContext('2d').drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('That photo could not be read. Try another one.'))), 'image/jpeg', 0.86));
}

// Saves a new photo on the profile and removes the old one. Returns { path, blob }.
export async function saveAvatar(userId, file, oldPath) {
  const problem = checkAvatar(file);
  if (problem) throw new Error(problem);
  const blob = await squareJpeg(file);
  const path = `${userId}/avatar-${Date.now()}.jpg`;
  const up = await db.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg' });
  if (up.error) throw up.error;
  const { error } = await db.from('profiles').update({ avatar_path: path }).eq('id', userId);
  if (error) throw error;
  if (oldPath) await db.storage.from('avatars').remove([oldPath]);
  return { path, blob };
}

export async function removeAvatar(userId, oldPath) {
  const { error } = await db.from('profiles').update({ avatar_path: null }).eq('id', userId);
  if (error) throw error;
  if (oldPath) await db.storage.from('avatars').remove([oldPath]);
}

// Optional photo field for the registration form. The photo is uploaded once the account exists.
export function mountAvatarField(root) {
  root.insertAdjacentHTML('beforeend', `
    <div class="field avatar-field">
      <span class="label">Profile photo <span class="optional">Optional</span></span>
      <div class="avatar-pick">
        ${avatar('', null, 76)}
        <div>
          <div class="row-actions">
            <label class="btn btn-sm" for="avatar-file">Choose photo</label>
            <button class="btn btn-sm btn-quiet" type="button" data-avatar-clear hidden>Remove</button>
          </div>
          <p class="hint">A clear photo of your face. Staff use it to recognise you. You can skip this and add one later.</p>
          <p class="error-text" id="avatar-error" hidden></p>
        </div>
        <input class="sr-only" id="avatar-file" type="file" accept="${AVATAR_TYPES}">
      </div>
    </div>`);
  const input = root.querySelector('#avatar-file');
  const circle = root.querySelector('.avatar');
  const clear = root.querySelector('[data-avatar-clear]');
  const error = root.querySelector('#avatar-error');
  let file = null;
  let url = null;

  const reset = () => {
    file = null;
    input.value = '';
    if (url) URL.revokeObjectURL(url);
    url = null;
    circle.querySelector('img')?.remove();
    circle.classList.remove('has-img');
    circle.classList.add('is-empty');
    clear.hidden = true;
  };
  input.addEventListener('change', () => {
    const chosen = input.files[0];
    if (!chosen) return;
    const problem = checkAvatar(chosen);
    error.textContent = problem || '';
    error.hidden = !problem;
    if (problem) return reset();
    file = chosen;
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(chosen);
    showAvatarUrl(circle, url);
    clear.hidden = false;
  });
  clear.addEventListener('click', reset);
  return { read: () => file };
}
