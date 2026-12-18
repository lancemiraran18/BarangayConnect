import { db } from '../lib/supabase.js';
import { guard } from '../lib/auth.js';
import { rpc, uploadId, getSettings } from '../lib/data.js';
import { detailFields, readDetails, showErrors, wirePhotoPreview } from '../lib/forms.js';
import { mountShell, badge, busy, flash, toast, toastError, $ } from '../lib/ui.js';
import { REQUEST_STATUS, TYPES, esc, fmtDate } from '../lib/format.js';

const profile = await guard('resident');
await mountShell({ profile });
const settings = await getSettings();

// ---------- Greeting ----------
function greeting() {
  const hour = new Date().getHours();
  const word = hour < 12 ? 'umaga' : hour < 13 ? 'tanghali' : hour < 18 ? 'hapon' : 'gabi';
  const first = (profile.full_name || '').trim().split(/\s+/)[0];
  return `Magandang ${word}${first ? `, ${first}` : ''}.`;
}
$('#hello').textContent = greeting();

// ---------- Account state ----------
const account = $('#account');

function accountForm({ withDetails, requireFile, submit }) {
  account.insertAdjacentHTML('beforeend', `
    <form class="panel form" id="account-form" novalidate>
      ${withDetails ? `<h2>Check your details</h2>${detailFields(profile)}` : ''}
      <div class="field">
        <label for="id_photo">Photo of a valid ID${requireFile ? '' : ' (only if the old photo was unclear)'}</label>
        <input id="id_photo" name="id_photo" type="file" accept="image/jpeg,image/png,image/webp">
        <p class="hint">JPG, PNG, or WebP, up to 5 MB. Only barangay staff can see it.</p>
        <div id="photo-preview"></div>
        <p class="error-text" data-for="id_photo" hidden></p>
      </div>
      <div><button class="btn btn-primary" type="submit">${submit}</button></div>
    </form>`);

  const form = $('#account-form');
  wirePhotoPreview(form.elements.id_photo, $('#photo-preview'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const { values, errors } = withDetails ? readDetails(form) : { values: {}, errors: {} };
    const file = form.elements.id_photo.files[0];
    if (requireFile && !file) errors.id_photo = 'Attach a photo of your ID.';
    if (showErrors(form, errors)) return;
    await busy($('button[type="submit"]', form), async () => {
      try {
        if (withDetails) {
          const { error } = await db.from('profiles').update(values).eq('id', profile.id);
          if (error) throw error;
        }
        if (file) await uploadId(profile.id, file);
        if (profile.status === 'rejected') await rpc('resubmit_account');
        flash('Thank you. Staff will review your account.');
        location.reload();
      } catch (err) {
        toastError(err);
      }
    });
  });
}

if (profile.status === 'approved') {
  $('#requests').hidden = false;
  loadRequests();
} else if (profile.status === 'rejected') {
  $('#subtitle').textContent = 'Your account needs a change before you can request certificates.';
  account.innerHTML = `<div class="notice bad"><b>Staff could not approve your account</b>${esc(profile.reject_reason || 'No reason was given.')}</div>`;
  accountForm({ withDetails: true, requireFile: false, submit: 'Send for review again' });
} else if (!profile.id_photo_path) {
  $('#subtitle').textContent = 'One more step before you can request certificates.';
  account.innerHTML = '<div class="notice warn"><b>Upload a photo of your ID</b>Staff use it to confirm that you live in the barangay.</div>';
  accountForm({ withDetails: false, requireFile: true, submit: 'Upload ID photo' });
} else {
  $('#subtitle').textContent = 'Your account is being checked.';
  account.innerHTML = '<div class="notice"><b>Waiting for staff approval</b>Staff are checking your ID. You can request certificates once your account is approved. Open this page again later to see the change.</div>';
}

// ---------- Requests ----------
const GROUPS = {
  active: { label: 'In progress', statuses: ['pending', 'approved', 'ready'] },
  done: { label: 'Collected', statuses: ['released'] },
  closed: { label: 'Closed', statuses: ['rejected', 'cancelled'] },
  all: { label: 'All', statuses: null },
};
const DONE_STEPS = { pending: 1, approved: 2, ready: 3, released: 4 };
const STEP_NAMES = ['Sent', 'Reviewed', 'Ready', 'Collected'];

let requests = [];
let group = 'all';

function note(r) {
  switch (r.status) {
    case 'pending': return 'Waiting for staff to review it.';
    case 'approved': return 'Approved. The certificate is being prepared and signed. We will text you.';
    case 'ready': return `Ready. Bring a valid ID to the barangay hall${settings.hall_address ? ` at ${settings.hall_address}` : ''} to sign and collect it.`;
    case 'released': return `Collected on ${fmtDate(r.released_at)}.`;
    case 'rejected': return `Not approved. Reason: ${r.reject_reason || 'none given'}`;
    case 'cancelled': return r.reject_reason ? `Cancelled. ${r.reject_reason}` : 'You cancelled this request.';
    default: return '';
  }
}

function tracker(r) {
  const done = DONE_STEPS[r.status];
  if (done === undefined) return '';
  return `<ol class="track" aria-label="Progress">${STEP_NAMES.map((name, i) => {
    const state = i < done ? 'done' : i === done ? 'current' : '';
    const hint = state === 'done' ? ' (done)' : state === 'current' ? ' (now)' : '';
    return `<li class="${state}">${name}<span class="sr-only">${hint}</span></li>`;
  }).join('')}</ol>`;
}

function stub(r) {
  const parts = String(r.ref_no).split('-');
  const year = parts[1] ?? '';
  const serial = parts[2] ?? r.ref_no;
  return `
    <article class="stub${r.status === 'ready' ? ' is-ready' : ''}" aria-label="Request ${esc(r.ref_no)}">
      <div class="stub-no"><small>${year ? `BC ${esc(year)}` : 'Request'}</small><b>${esc(serial)}</b></div>
      <div class="stub-main">
        <div class="stub-top">
          <div><h3>${esc(TYPES[r.type]?.label)}</h3><p>For ${esc(r.purpose)}. Sent ${fmtDate(r.created_at)}.</p></div>
          ${badge(REQUEST_STATUS, r.status)}
        </div>
        ${tracker(r)}
        <div class="stub-foot">
          <p>${esc(note(r))}</p>
          ${r.status === 'pending' ? `<button class="btn btn-sm btn-danger" type="button" data-cancel="${r.id}">Cancel request</button>` : ''}
        </div>
      </div>
    </article>`;
}

function nextStep() {
  const ready = requests.find((r) => r.status === 'ready');
  const open = requests.filter((r) => GROUPS.active.statuses.includes(r.status));
  if (ready) {
    return `<div class="next-step is-ready"><div><b>Your ${esc(TYPES[ready.type]?.label)} is ready</b>Bring a valid ID to the barangay hall${settings.hall_address ? ` at ${esc(settings.hall_address)}` : ''} to sign and collect it.</div></div>`;
  }
  if (open.length) {
    return `<div class="next-step"><div><b>${open.length === 1 ? 'We are working on your request' : `We are working on ${open.length} requests`}</b>We send a text message to ${esc(profile.phone)} when it is ready.</div></div>`;
  }
  return '<div class="next-step"><div><b>Need a certificate?</b>It takes a few minutes. Staff review it and we text you when it is ready.</div><a class="btn btn-sun" href="/resident/new-request.html">New request</a></div>';
}

function render() {
  const wanted = GROUPS[group].statuses;
  const shown = requests.filter((r) => !wanted || wanted.includes(r.status));

  $('#next').innerHTML = nextStep();
  $('#subtitle').textContent = requests.length ? 'Here is where your requests stand.' : 'You have not sent a request yet.';
  $('#tabs').innerHTML = Object.entries(GROUPS).map(([key, g]) => {
    const count = requests.filter((r) => !g.statuses || g.statuses.includes(r.status)).length;
    return `<button class="tab" role="tab" data-group="${key}" aria-selected="${key === group}">${g.label}<span class="count">${count}</span></button>`;
  }).join('');
  $('#stubs').innerHTML = shown.map(stub).join('');
  $('#empty').hidden = shown.length > 0;
}

async function loadRequests() {
  const { data, error } = await db.from('requests')
    .select('id, ref_no, type, purpose, status, reject_reason, created_at, released_at')
    .order('created_at', { ascending: false });
  if (error) return toastError(error);
  requests = data;
  group = requests.some((r) => GROUPS.active.statuses.includes(r.status)) ? 'active' : 'all';
  render();
}

$('#tabs').addEventListener('click', (e) => {
  const tab = e.target.closest('[data-group]');
  if (!tab) return;
  group = tab.dataset.group;
  render();
});

$('#stubs').addEventListener('click', async (e) => {
  const button = e.target.closest('[data-cancel]');
  if (!button || !confirm('Cancel this request?')) return;
  await busy(button, async () => {
    try {
      await rpc('cancel_request', { p_id: button.dataset.cancel });
      toast('Request cancelled.');
      await loadRequests();
    } catch (err) {
      toastError(err);
    }
  });
});
