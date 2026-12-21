// Page chrome (header, footer), toasts, dialogs, and small DOM helpers.
import { configured } from './supabase.js';
import { getSettings } from './data.js';
import { signOut, currentProfile, homeFor, isStaff, isAdmin } from './auth.js';
import { esc, friendly } from './format.js';
import { avatar, hydrateAvatars } from './avatar.js';
import './fx.js';

export { countUp, reveal } from './fx.js';

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

// ---------- Toasts ----------
export function toast(message, tone = 'ok') {
  let box = $('#toasts');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toasts';
    box.setAttribute('aria-live', 'polite');
    document.body.append(box);
  }
  const el = document.createElement('div');
  el.className = `toast ${tone}`;
  el.textContent = message;
  box.append(el);
  setTimeout(() => el.classList.add('out'), 4600);
  setTimeout(() => el.remove(), 5000);
}

export const toastError = (err) => toast(friendly(err), 'bad');

// ---------- Tap a photo to see it large in the middle of the screen ----------
// Mark an <img> (or a button that holds one) with data-zoom. Click or Esc closes it.
document.addEventListener('click', (e) => {
  const hit = e.target.closest('[data-zoom]');
  const img = hit?.matches('img') ? hit : hit?.querySelector('img');
  if (!img) return;
  e.preventDefault();
  let d = $('#zoom');
  if (!d) {
    d = document.createElement('dialog');
    d.id = 'zoom';
    d.className = 'zoom';
    d.setAttribute('aria-label', 'Enlarged photo');
    d.innerHTML = '<button class="zoom-close" type="button" aria-label="Close photo">&times;</button><img alt="">';
    d.addEventListener('click', () => d.close());
    document.body.append(d);
  }
  const big = $('img', d);
  big.src = img.currentSrc || img.src;
  big.alt = img.alt;
  d.showModal();
});

// ---------- Copy to clipboard: <button data-copy="BC-2026-00001"> ----------
document.addEventListener('click', async (e) => {
  const button = e.target.closest('[data-copy]');
  if (!button) return;
  try {
    await navigator.clipboard.writeText(button.dataset.copy);
    toast(`Copied ${button.dataset.copy}`);
  } catch {
    toast('Could not copy. Select the number and copy it by hand.', 'warn');
  }
});

// ---------- Press / to jump to the search box on list pages ----------
document.addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable) return;
  const q = $('#q');
  if (!q) return;
  e.preventDefault();
  q.focus();
  q.select();
});

// A message that survives one page change (for example after saving a form).
export const flash = (message, tone = 'ok') => sessionStorage.setItem('bc-flash', JSON.stringify({ message, tone }));

// Disables a button while an async task runs.
export async function busy(button, task) {
  const label = button.textContent;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.textContent = 'Please wait...';
  try {
    return await task();
  } finally {
    button.disabled = false;
    button.removeAttribute('aria-busy');
    button.textContent = label;
  }
}

// ---------- Dialogs ----------
export function askReason({ title, label, confirmText = 'Confirm' }) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'small';
    d.innerHTML = `
      <form method="dialog">
        <div class="dialog-head"><h2>${esc(title)}</h2></div>
        <div class="dialog-body">
          <div class="field">
            <label for="reason-text">${esc(label)}</label>
            <textarea id="reason-text" rows="3" maxlength="200" required></textarea>
          </div>
        </div>
        <div class="dialog-actions">
          <button class="btn" value="cancel" formnovalidate>Cancel</button>
          <button class="btn btn-solid-danger" value="ok">${esc(confirmText)}</button>
        </div>
      </form>`;
    document.body.append(d);
    d.addEventListener('close', () => {
      const text = d.returnValue === 'ok' ? $('textarea', d).value.trim() : '';
      d.remove();
      resolve(text || null);
    });
    d.showModal();
  });
}

// ---------- Header and footer ----------
const MARK = `<svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18.5" fill="#1d3a68" stroke="#f2b800" stroke-width="2"/><path d="M11 20.5 20 13l9 7.5V28H11z" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><path d="M16 24.2l3 2.8 5.5-5.8" fill="none" stroke="#f2b800" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const NAV = {
  resident: [['Announcements', '/announcements.html'], ['My requests', '/resident/'], ['New request', '/resident/new-request.html'], ['For family', '/for-someone.html']],
  staff: [['Announcements', '/announcements.html'], ['Requests', '/staff/'], ['Residents', '/staff/residents.html'], ['Reports', '/staff/reports.html'], ['Walk-in', '/for-someone.html']],
  admin: [['Announcements', '/announcements.html'], ['Overview', '/admin/']],
  adminMore: [['Users', '/admin/users.html'], ['Settings', '/admin/settings.html']],
};

const samePage = (href) => location.pathname.replace(/index\.html$/, '') === href.replace(/index\.html$/, '');

// profile is passed by pages that already loaded it; public pages let this look it up.
export async function mountShell({ profile } = {}) {
  const shell = $('#shell');
  if (!shell) return;
  if (profile === undefined) profile = await currentProfile();
  const s = await getSettings();

  let links;
  if (!profile) links = [['Announcements', '/announcements.html'], ['Verify a certificate', '/verify.html']];
  else if (isAdmin(profile)) links = [...NAV.admin, ...NAV.staff.slice(1), ...NAV.adminMore];
  else if (isStaff(profile)) links = NAV.staff;
  else links = NAV.resident;

  const right = profile
    ? `<div class="who"><a class="name" href="/account.html" title="Your account">${avatar(profile.full_name || profile.email, profile.avatar_path, 32)}<span>${esc(profile.full_name || profile.email)}</span></a><button class="btn btn-sm btn-light" id="signout" type="button">Sign out</button></div>`
    : `<div class="who"><a class="btn btn-sm btn-light" href="/login.html">Log in</a><a class="btn btn-sm btn-sun" href="/register.html">Register</a></div>`;

  document.body.insertAdjacentHTML('afterbegin', '<div class="flag-strip" aria-hidden="true"></div>');
  document.body.insertAdjacentHTML('afterbegin', '<a class="skip-link" href="#main">Skip to content</a>');
  shell.className = 'site-header';
  shell.dataset.auth = profile ? 'in' : 'out';
  shell.innerHTML = `
    ${configured ? '' : '<div class="config-banner">Supabase is not connected yet. Open <code>assets/js/config.js</code> and paste your project URL and anon key.</div>'}
    <div class="bar">
      <a class="brand" href="${profile ? homeFor(profile) : '/'}">
        ${MARK}
        <span><b>BarangayConnect</b><small>Barangay ${esc(s.barangay_name)}</small></span>
      </a>
      ${profile ? '<button class="btn btn-sm btn-light menu-btn" id="menu-btn" type="button" aria-expanded="false" aria-controls="main-nav">Menu</button>' : ''}
      <nav class="nav" id="main-nav" aria-label="Main">
        ${links.map(([label, href]) => `<a href="${href}"${samePage(href) ? ' aria-current="page"' : ''}>${label}</a>`).join('')}
        ${profile ? '<a class="nav-extra" href="/account.html">Your account</a><button class="nav-extra" id="signout-nav" type="button">Sign out</button>' : ''}
      </nav>
      ${right}
    </div>`;
  hydrateAvatars(shell);
  $('#signout')?.addEventListener('click', signOut);
  $('#signout-nav')?.addEventListener('click', signOut);
  $('#menu-btn')?.addEventListener('click', (e) => {
    const open = $('#main-nav').classList.toggle('open');
    e.currentTarget.setAttribute('aria-expanded', String(open));
    e.currentTarget.textContent = open ? 'Close' : 'Menu';
  });

  const foot = $('#foot');
  if (foot) {
    foot.className = 'site-footer';
    foot.innerHTML = `<div class="inner">
      <div><b>Barangay ${esc(s.barangay_name)}</b>${s.municipality ? `, ${esc(s.municipality)}` : ''}${s.province ? `, ${esc(s.province)}` : ''}<br>${esc(s.hall_address)}</div>
      <div>${s.contact_phone ? `Contact: ${esc(s.contact_phone)}<br>` : ''}Certificates are signed and released in person.</div>
    </div>`;
  }

  const saved = sessionStorage.getItem('bc-flash');
  if (saved) {
    sessionStorage.removeItem('bc-flash');
    const { message, tone } = JSON.parse(saved);
    toast(message, tone);
  }
}

// A reusable status label. map is REQUEST_STATUS or ACCOUNT_STATUS.
export const badge = (map, key) => `<span class="badge ${map[key]?.tone || 'muted'}">${esc(map[key]?.label || key)}</span>`;
