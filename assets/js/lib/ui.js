// Page chrome (header, footer), toasts, dialogs, and small DOM helpers.
import { configured } from './supabase.js';
import { getSettings } from './data.js';
import { signOut, currentProfile } from './auth.js';
import { esc, friendly } from './format.js';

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
  setTimeout(() => el.remove(), 5000);
}

export const toastError = (err) => toast(friendly(err), 'bad');

// A message that survives one page change (for example after saving a form).
export const flash = (message, tone = 'ok') => sessionStorage.setItem('bc-flash', JSON.stringify({ message, tone }));

// Disables a button while an async task runs.
export async function busy(button, task) {
  const label = button.textContent;
  button.disabled = true;
  button.textContent = 'Please wait...';
  try {
    return await task();
  } finally {
    button.disabled = false;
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
  resident: [['My requests', '/resident/'], ['New request', '/resident/new-request.html']],
  staff: [['Requests', '/staff/'], ['Residents', '/staff/residents.html'], ['Reports', '/staff/reports.html']],
  admin: [['Users', '/staff/users.html'], ['Settings', '/staff/settings.html']],
};

const samePage = (href) => location.pathname.replace(/index\.html$/, '') === href.replace(/index\.html$/, '');

// profile is passed by pages that already loaded it; public pages let this look it up.
export async function mountShell({ profile } = {}) {
  const shell = $('#shell');
  if (!shell) return;
  if (profile === undefined) profile = await currentProfile();
  const s = await getSettings();

  const staffArea = profile && ['staff', 'admin'].includes(profile.role) && profile.status === 'approved';
  let links;
  if (!profile) links = [['Verify a certificate', '/verify.html']];
  else if (!staffArea) links = NAV.resident;
  else links = [...NAV.staff, ...(profile.role === 'admin' ? NAV.admin : [])];

  const right = profile
    ? `<div class="who"><a class="name" href="/account.html" title="Your account">${esc(profile.full_name || profile.email)}</a><button class="btn btn-sm btn-light" id="signout" type="button">Sign out</button></div>`
    : `<div class="who"><a class="btn btn-sm btn-light" href="/login.html">Log in</a><a class="btn btn-sm btn-sun" href="/register.html">Register</a></div>`;

  document.body.insertAdjacentHTML('afterbegin', '<div class="flag-strip" aria-hidden="true"></div>');
  document.body.insertAdjacentHTML('afterbegin', '<a class="skip-link" href="#main">Skip to content</a>');
  shell.className = 'site-header';
  shell.innerHTML = `
    ${configured ? '' : '<div class="config-banner">Supabase is not connected yet. Open <code>assets/js/config.js</code> and paste your project URL and anon key.</div>'}
    <div class="bar">
      <a class="brand" href="${profile ? (staffArea ? '/staff/' : '/resident/') : '/'}">
        ${MARK}
        <span><b>BarangayConnect</b><small>Barangay ${esc(s.barangay_name)}</small></span>
      </a>
      <nav class="nav" aria-label="Main">
        ${links.map(([label, href]) => `<a href="${href}"${samePage(href) ? ' aria-current="page"' : ''}>${label}</a>`).join('')}
      </nav>
      ${right}
    </div>`;
  $('#signout')?.addEventListener('click', signOut);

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

// Placeholder rows shown while a table loads.
export const skeleton = (columns, rows = 4) =>
  Array.from({ length: rows }, () => `<tr class="skeleton">${'<td><span class="sk"></span></td>'.repeat(columns)}</tr>`).join('');

// A reusable status label. map is REQUEST_STATUS or ACCOUNT_STATUS.
export const badge = (map, key) => `<span class="badge ${map[key]?.tone || 'muted'}">${esc(map[key]?.label || key)}</span>`;
