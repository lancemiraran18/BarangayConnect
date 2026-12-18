import { db } from '../lib/supabase.js';
import { guard } from '../lib/auth.js';
import { rpc, uploadId, getSettings } from '../lib/data.js';
import { detailFields, readDetails, showErrors } from '../lib/forms.js';
import { mountShell, badge, busy, flash, toast, toastError, $, $$ } from '../lib/ui.js';
import { REQUEST_STATUS, TYPES, esc, fmtDate } from '../lib/format.js';

const profile = await guard('resident');
await mountShell({ profile });
const settings = await getSettings();

// ---------- Account state ----------
const account = $('#account');

function accountForm({ withDetails, requireFile, submit }) {
  account.insertAdjacentHTML('beforeend', `
    <form class="panel form" id="account-form" novalidate>
      ${withDetails ? `<h2>Fix your details</h2>${detailFields(profile)}` : ''}
      <div class="field">
        <label for="id_photo">Photo of a valid ID${requireFile ? '' : ' (optional if the old one was clear)'}</label>
        <input id="id_photo" name="id_photo" type="file" accept="image/jpeg,image/png,image/webp">
        <p class="hint">JPG, PNG, or WebP, up to 5 MB. Only barangay staff can see it.</p>
        <p class="error-text" data-for="id_photo" hidden></p>
      </div>
      <div><button class="btn btn-primary" type="submit">${submit}</button></div>
    </form>`);

  const form = $('#account-form');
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
  $('#subtitle').textContent = 'Follow each request from review to pickup.';
  $('#new-btn').hidden = false;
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
  account.innerHTML = '<div class="notice"><b>Waiting for staff approval</b>Staff are checking your ID. You can request certificates once your account is approved. This page updates when you open it again.</div>';
}

// ---------- Requests ----------
const GROUPS = {
  all: { label: 'All', statuses: null },
  active: { label: 'In progress', statuses: ['pending', 'approved', 'ready'] },
  done: { label: 'Released', statuses: ['released'] },
  closed: { label: 'Closed', statuses: ['rejected', 'cancelled'] },
};
let requests = [];
let group = 'all';

function note(r) {
  switch (r.status) {
    case 'pending': return 'Waiting for staff review.';
    case 'approved': return 'Approved. We will text you when it is ready.';
    case 'ready': return `Ready. Bring a valid ID to the barangay hall${settings.hall_address ? ` at ${settings.hall_address}` : ''} to sign and collect it.`;
    case 'released': return `Collected on ${fmtDate(r.released_at)}.`;
    case 'rejected': return `Reason: ${r.reject_reason || 'none given'}`;
    case 'cancelled': return r.reject_reason ? `Cancelled: ${r.reject_reason}` : 'You cancelled this request.';
    default: return '';
  }
}

function renderRequests() {
  const wanted = GROUPS[group].statuses;
  const shown = requests.filter((r) => !wanted || wanted.includes(r.status));

  $('#tabs').innerHTML = Object.entries(GROUPS).map(([key, g]) => {
    const count = requests.filter((r) => !g.statuses || g.statuses.includes(r.status)).length;
    return `<button class="tab" role="tab" data-group="${key}" aria-selected="${key === group}">${g.label}<span class="count">${count}</span></button>`;
  }).join('');

  $('#rows').innerHTML = shown.map((r) => `
    <tr>
      <td data-label="Request"><span class="ref">${esc(r.ref_no)}</span><span class="sub">${fmtDate(r.created_at)}</span></td>
      <td data-label="Certificate">${esc(TYPES[r.type]?.label)}<span class="sub">${esc(r.purpose)}</span></td>
      <td data-label="Status">${badge(REQUEST_STATUS, r.status)}<span class="sub">${esc(note(r))}</span></td>
      <td class="no-label">${r.status === 'pending' ? `<button class="btn btn-sm btn-danger" data-cancel="${r.id}">Cancel request</button>` : ''}</td>
    </tr>`).join('');
  $('#empty').hidden = shown.length > 0;
  $('.table').hidden = shown.length === 0;
}

async function loadRequests() {
  const { data, error } = await db.from('requests')
    .select('id, ref_no, type, purpose, status, reject_reason, created_at, released_at')
    .order('created_at', { ascending: false });
  if (error) return toastError(error);
  requests = data;
  renderRequests();
}

$('#tabs').addEventListener('click', (e) => {
  const tab = e.target.closest('[data-group]');
  if (!tab) return;
  group = tab.dataset.group;
  renderRequests();
});

$('#rows').addEventListener('click', async (e) => {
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
