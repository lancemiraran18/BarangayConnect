import { db } from '../lib/supabase.js';
import { guard } from '../lib/auth.js';
import { rpc, fetchAll, signedIdUrl } from '../lib/data.js';
import { detailView } from '../lib/detail.js';
import { mountShell, badge, busy, askReason, skeleton, toast, toastError, $ } from '../lib/ui.js';
import { ACCOUNT_STATUS, esc, fmtDate, ageOn } from '../lib/format.js';

const profile = await guard('staff');
await mountShell({ profile });

const TABS = {
  pending:  { label: 'To approve', statuses: ['pending'] },
  approved: { label: 'Approved',   statuses: ['approved'] },
  rejected: { label: 'Rejected',   statuses: ['rejected'] },
  all:      { label: 'All',        statuses: null },
};

let rows = [];
let tab = 'pending';
let currentId = null;
const view = detailView({
  pane: $('#pane'),
  dialog: $('#detail'),
  emptyHtml: '<div class="pane-empty">Select a resident from the list to check their ID.</div>',
});

function render() {
  const count = (statuses) => rows.filter((r) => !statuses || statuses.includes(r.status)).length;
  $('#tabs').innerHTML = Object.entries(TABS).map(([key, t]) =>
    `<button class="tab" role="tab" data-tab="${key}" aria-selected="${key === tab}">${t.label}<span class="count">${count(t.statuses)}</span></button>`).join('');

  const wanted = TABS[tab].statuses;
  const q = $('#q').value.trim().toLowerCase();
  const list = rows
    .filter((r) => (!wanted || wanted.includes(r.status)) &&
      (!q || [r.full_name, r.address, r.phone].some((v) => String(v || '').toLowerCase().includes(q))))
    // Accounts waiting for approval: longest wait first.
    .sort((a, b) => (tab === 'pending' ? 1 : -1) * (new Date(a.created_at) - new Date(b.created_at)));

  $('#rows').innerHTML = list.map((r) => `
    <tr class="click${view.wide && r.id === currentId ? ' selected' : ''}" data-id="${r.id}">
      <td data-label="Resident">${esc(r.full_name || r.email)}<span class="sub">${esc(r.phone)}</span></td>
      <td data-label="Address">${esc(r.address)}</td>
      <td data-label="Registered">${fmtDate(r.created_at)}</td>
      <td data-label="Account">${badge(ACCOUNT_STATUS, r.status)}</td>
      <td class="no-label"><button class="btn btn-sm" type="button" data-open>Open</button></td>
    </tr>`).join('');
  $('.table').hidden = list.length === 0;
  $('#empty').hidden = list.length > 0;
}

async function load() {
  if (!rows.length) $('#rows').innerHTML = skeleton(5);
  try {
    rows = await fetchAll(() => db.from('profiles')
      .select('id, email, full_name, birthdate, sex, address, phone, id_photo_path, status, reject_reason, created_at')
      .eq('role', 'resident').order('created_at', { ascending: false }).order('id'));
    render();
  } catch (err) {
    toastError(err);
  }
}

function closeDetail() {
  currentId = null;
  view.close();
  render();
}

async function openDetail(id) {
  const r = rows.find((x) => x.id === id);
  if (!r) return;
  currentId = id;
  const canDecide = r.status !== 'approved';
  view.show(`
    <div class="dialog-head">
      <div><h2>${esc(r.full_name || r.email)}</h2><p class="muted small">${esc(r.email)}</p></div>
      <button class="btn btn-quiet btn-sm" type="button" data-close>Close</button>
    </div>
    <div class="dialog-body">
      <div>${badge(ACCOUNT_STATUS, r.status)}</div>
      <dl class="facts">
        <dt>Age and sex</dt><dd>${ageOn(r.birthdate) ?? '-'} years old, ${esc(r.sex)}</dd>
        <dt>Address</dt><dd>${esc(r.address)}</dd>
        <dt>Mobile</dt><dd>${esc(r.phone)}</dd>
        <dt>Registered</dt><dd>${fmtDate(r.created_at)}</dd>
      </dl>
      ${r.reject_reason ? `<div class="notice bad"><b>Reason given</b>${esc(r.reject_reason)}</div>` : ''}
      <div id="id-box"><p class="muted small">Loading ID photo...</p></div>
    </div>
    <div class="dialog-actions">
      ${canDecide ? '<button class="btn btn-danger" type="button" data-act="reject">Reject</button>' : ''}
      ${canDecide ? `<button class="btn btn-primary" type="button" data-act="approve"${r.id_photo_path ? '' : ' disabled'}>Approve resident</button>` : ''}
    </div>`);
  render();

  const url = await signedIdUrl(r.id_photo_path);
  const box = $('#id-box');
  if (!box) return;
  box.innerHTML = !r.id_photo_path
    ? '<div class="notice warn"><b>No ID photo yet</b>The resident has not uploaded one, so the account cannot be approved.</div>'
    : url
      ? `<p class="small muted" style="margin-bottom: var(--space-2)">Check that the name and address match the details above. <a href="${esc(url)}" target="_blank" rel="noopener">Open full size</a></p><img class="id-photo" src="${esc(url)}" alt="ID photo of ${esc(r.full_name)}">`
      : '<div class="notice bad">The ID photo could not be loaded.</div>';
}

const ACTIONS = {
  async approve(r) {
    await rpc('review_account', { p_id: r.id, p_approve: true });
    toast(`${r.full_name} can now request certificates.`);
  },
  async reject(r) {
    const reason = await askReason({ title: 'Reject this account', label: 'Reason (the resident will see this)', confirmText: 'Reject account' });
    if (!reason) return false;
    await rpc('review_account', { p_id: r.id, p_approve: false, p_reason: reason });
    toast('Account rejected. The resident can fix it and send it again.');
  },
};

view.onClick(async (e) => {
  if (e.target.closest('[data-close]')) return closeDetail();
  const button = e.target.closest('[data-act]');
  if (!button) return;
  const r = rows.find((x) => x.id === currentId);
  await busy(button, async () => {
    try {
      if ((await ACTIONS[button.dataset.act](r)) === false) return;
      await load();
      closeDetail();
    } catch (err) {
      toastError(err);
    }
  });
});

$('#tabs').addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab]');
  if (t) { tab = t.dataset.tab; render(); }
});
$('#q').addEventListener('input', render);
$('#rows').addEventListener('click', (e) => {
  const tr = e.target.closest('tr[data-id]');
  if (tr) openDetail(tr.dataset.id);
});

await load();
