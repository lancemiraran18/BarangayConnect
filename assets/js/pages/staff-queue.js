import { db } from '../lib/supabase.js';
import { guard } from '../lib/auth.js';
import { rpc, fetchAll, sendSms, asHolder } from '../lib/data.js';
import { detailView } from '../lib/detail.js';
import { mountShell, badge, busy, askReason, toast, toastError, reveal, countUp, $ } from '../lib/ui.js';
import { skeleton, skeletonDesk, skeletonTabs } from '../lib/skeleton.js';
import { avatar, hydrateAvatars } from '../lib/avatar.js';
import { REQUEST_STATUS, TYPES, esc, fmtDate, fmtDateTime, ageOn, ago } from '../lib/format.js';

// Placeholders appear at once and have the same shape as the real list.
$('#desk').innerHTML = skeletonDesk(4);
$('#tabs').innerHTML = skeletonTabs([112, 118, 150, 112, 96, 58]);
$('#rows').innerHTML = skeleton(['two', 'person', 'two', 'badge', 'btn']);

const profile = await guard('staff');
await mountShell({ profile });

const SELECT = `id, ref_no, type, purpose, status, reject_reason, created_at, reviewed_at, ready_at, released_at,
  holder_name, holder_birthdate, holder_sex, holder_address, holder_phone, holder_relation,
  resident:profiles!resident_id(id, full_name, birthdate, sex, address, phone, avatar_path),
  certificate:certificates(id, cert_no, verify_code, valid_until, revoked_at)`;

const TABS = {
  pending:  { label: 'To review',        statuses: ['pending'] },
  approved: { label: 'To sign',          statuses: ['approved'] },
  ready:    { label: 'Ready for pickup', statuses: ['ready'] },
  released: { label: 'Released',         statuses: ['released'] },
  closed:   { label: 'Closed',           statuses: ['rejected', 'cancelled'] },
  all:      { label: 'All',              statuses: null },
};
const QUEUE_TABS = ['pending', 'approved', 'ready'];

let rows = [];
let tab = 'pending';
let currentId = null;
const view = detailView({ pane: $('#pane'), dialog: $('#detail') });
const one = (v) => (Array.isArray(v) ? v[0] : v) || null;

$('#type-filter').insertAdjacentHTML('beforeend', Object.entries(TYPES).map(([k, t]) => `<option value="${k}">${esc(t.label)}</option>`).join(''));

// ---------- List ----------
function visibleRows() {
  const wanted = TABS[tab].statuses;
  const type = $('#type-filter').value;
  const q = $('#q').value.trim().toLowerCase();
  const list = rows.filter((r) =>
    (!wanted || wanted.includes(r.status)) &&
    (!type || r.type === type) &&
    (!q || [r.resident?.full_name, r.ref_no, r.purpose].some((v) => String(v || '').toLowerCase().includes(q))));
  // Work queues show the longest-waiting request first; history shows the newest first.
  const dir = QUEUE_TABS.includes(tab) ? 1 : -1;
  return list.sort((a, b) => dir * (new Date(a.created_at) - new Date(b.created_at)));
}

function render() {
  const count = (statuses) => rows.filter((r) => !statuses || statuses.includes(r.status)).length;
  const monthAgo = Date.now() - 30 * 864e5;
  $('#desk').innerHTML = [
    ['pending', 'To review', count(['pending'])],
    ['approved', 'To sign', count(['approved'])],
    ['ready', 'Ready for pickup', count(['ready'])],
    ['released', 'Released in 30 days', rows.filter((r) => r.status === 'released' && new Date(r.released_at) > monthAgo).length],
  ].map(([key, label, n]) => `<button class="desk-item" type="button" data-tab="${key}" aria-pressed="${key === tab}"><b>${n}</b>${label}</button>`).join('');

  $('#tabs').innerHTML = Object.entries(TABS).map(([key, t]) =>
    `<button class="tab" role="tab" data-tab="${key}" aria-selected="${key === tab}">${t.label}<span class="count">${count(t.statuses)}</span></button>`).join('');

  const list = visibleRows();
  $('#rows').innerHTML = list.map((r) => `
    <tr class="click${view.wide && r.id === currentId ? ' selected' : ''}" data-id="${r.id}">
      <td data-label="Request"><span class="ref">${esc(r.ref_no)}</span><span class="sub${waitingTooLong(r) ? ' late' : ''}" title="${esc(fmtDateTime(r.created_at))}">${QUEUE_TABS.includes(r.status) ? ago(r.created_at) : fmtDate(r.created_at)}</span></td>
      <td data-label="Resident"><span class="who-cell">${avatar(r.resident?.full_name, r.resident?.avatar_path, 36)}<span>${esc(r.resident?.full_name)}<span class="sub">${esc(r.resident?.phone)}</span></span></span></td>
      <td data-label="Certificate">${esc(TYPES[r.type]?.label)}<span class="sub">${esc(r.purpose)}</span></td>
      <td data-label="Status">${badge(REQUEST_STATUS, r.status)}</td>
      <td class="no-label"><button class="btn btn-sm" type="button" data-open>Open</button></td>
    </tr>`).join('');
  $('.table').hidden = list.length === 0;
  $('#empty').hidden = list.length > 0;
  hydrateAvatars($('#rows'));
}

// Open requests that have waited more than three days are marked in the list.
const waitingTooLong = (r) => QUEUE_TABS.includes(r.status) && Date.now() - new Date(r.created_at) > 3 * 864e5;

async function load() {
  const first = !rows.length;
  try {
    rows = await fetchAll(() => db.from('requests').select(SELECT).order('created_at', { ascending: false }).order('id'));
    rows.forEach(asHolder);
    render();
    if (first) { reveal($('#desk')); reveal($('#rows')); countUp($('#desk')); }
  } catch (err) {
    toastError(err);
    if (first) render();
  }
}

document.addEventListener('click', (e) => {
  const t = e.target.closest('#tabs [data-tab], #desk [data-tab]');
  if (t) { tab = t.dataset.tab; render(); }
});
$('#q').addEventListener('input', render);
$('#type-filter').addEventListener('change', render);
$('#refresh').addEventListener('click', (e) => busy(e.currentTarget, load));
$('#rows').addEventListener('click', (e) => {
  const tr = e.target.closest('tr[data-id]');
  if (tr) openDetail(tr.dataset.id);
});

// ---------- Detail dialog ----------
function actionsFor(r) {
  const print = `<a class="btn" href="/staff/certificate.html?id=${r.id}" target="_blank" rel="noopener">Print certificate</a>`;
  const revoke = '<button class="btn btn-danger" type="button" data-act="revoke">Cancel certificate</button>';
  switch (r.status) {
    case 'pending':  return '<button class="btn btn-danger" type="button" data-act="reject">Reject</button><button class="btn btn-primary" type="button" data-act="approve">Approve</button>';
    case 'approved': return `${revoke}${print}<button class="btn btn-primary" type="button" data-act="ready">Mark ready and send SMS</button>`;
    case 'ready':    return `${revoke}${print}<button class="btn" type="button" data-act="resend">Resend SMS</button><button class="btn btn-primary" type="button" data-act="release">Mark released</button>`;
    case 'released': return `${revoke}${print}`;
    default:         return '';
  }
}

function openDetail(id) {
  const r = rows.find((x) => x.id === id);
  if (!r) return;
  currentId = id;
  const p = r.resident || {};
  const c = one(r.certificate);
  const steps = [
    ['Submitted', r.created_at],
    [r.status === 'rejected' ? 'Rejected' : 'Reviewed', r.reviewed_at],
    ['Marked ready', r.ready_at],
    ['Released', r.released_at],
  ].filter(([, when]) => when);

  const html = `
    <div class="dialog-head">
      <div><h2>${esc(TYPES[r.type]?.label)}</h2><p class="muted small">${esc(r.ref_no)} <button class="copy" type="button" data-copy="${esc(r.ref_no)}" aria-label="Copy reference number">Copy</button></p></div>
      <button class="btn btn-quiet btn-sm" type="button" data-close>Close</button>
    </div>
    <div class="dialog-body">
      <div>${badge(REQUEST_STATUS, r.status)}</div>
      <dl class="facts">
        <dt>Resident</dt><dd><span class="who-cell">${avatar(p.full_name, p.avatar_path, 36)}<span>${esc(p.full_name)}</span></span></dd>
        <dt>Age and sex</dt><dd>${ageOn(p.birthdate) ?? '-'} years old, ${esc(p.sex)}</dd>
        <dt>Address</dt><dd>${esc(p.address)}</dd>
        <dt>Mobile</dt><dd>${esc(p.phone)}</dd>
        ${r.holder_name ? `<dt>Filed by</dt><dd>${esc(r.filer)} (${esc(r.holder_relation)}). Check ID and relationship.</dd>` : ''}
        <dt>Purpose</dt><dd>${esc(r.purpose)}</dd>
        ${c ? `<dt>Certificate no.</dt><dd>${esc(c.cert_no)}${c.revoked_at ? ' (cancelled)' : ''}</dd><dt>Valid until</dt><dd>${fmtDate(c.valid_until)}</dd>` : ''}
      </dl>
      ${r.reject_reason ? `<div class="notice bad"><b>Reason</b>${esc(r.reject_reason)}</div>` : ''}
      <ul class="timeline">${steps.map(([label, when]) => `<li><b>${label}</b><span>${fmtDateTime(when)}</span></li>`).join('')}</ul>
      ${['ready', 'released'].includes(r.status) ? '<p class="small muted" id="sms-line"></p>' : ''}
      ${r.status === 'pending' && r.type === 'clearance'
        ? '<label class="check"><input type="checkbox" id="records-checked"><span>I checked the barangay records for this resident. A clearance states that no case or derogatory record is on file.</span></label>'
        : ''}
    </div>
    <div class="dialog-actions">${actionsFor(r)}</div>`;
  view.show(html);
  hydrateAvatars(view.wide ? $('#pane') : $('#detail'));
  render();
  if ($('#sms-line')) showSmsLine(r.id);
}

function closeDetail() {
  currentId = null;
  view.close();
  render();
}

async function showSmsLine(requestId) {
  const { data } = await db.from('sms_log').select('status, phone, detail, created_at')
    .eq('request_id', requestId).order('created_at', { ascending: false }).limit(1);
  const log = data?.[0];
  const el = $('#sms-line');
  if (!el) return;
  el.textContent = log
    ? `Last SMS: ${log.status} to ${log.phone} on ${fmtDateTime(log.created_at)}${log.status === 'sent' || !log.detail ? '' : ` (${log.detail})`}`
    : 'No SMS has been sent for this request.';
}

function reportSms(result, phone) {
  if (result.status === 'sent') toast(`SMS sent to ${phone}.`);
  else if (result.status === 'skipped') toast(`Marked ready. No text sent: ${result.detail}.`, 'warn');
  else toast(`The SMS was not sent. ${result.detail || ''}`.trim(), 'warn');
}

const ACTIONS = {
  async approve(r) {
    if (r.type === 'clearance' && !$('#records-checked').checked) {
      toast('Tick the box to confirm you checked the barangay records.', 'warn');
      return;
    }
    await rpc('review_request', { p_id: r.id, p_approve: true });
    toast('Approved. The certificate is ready to print.');
    await load();
    openDetail(r.id);
  },
  async reject(r) {
    const reason = await askReason({ title: 'Reject this request', label: 'Reason (the resident will see this)', confirmText: 'Reject request' });
    if (!reason) return;
    await rpc('review_request', { p_id: r.id, p_approve: false, p_reason: reason });
    toast('Request rejected.');
    await load();
    closeDetail();
  },
  async ready(r) {
    await rpc('mark_ready', { p_id: r.id });
    reportSms(await sendSms(r.id), r.resident?.phone);
    await load();
    openDetail(r.id);
  },
  async resend(r) {
    reportSms(await sendSms(r.id), r.resident?.phone);
    openDetail(r.id);
  },
  async release(r) {
    await rpc('mark_released', { p_id: r.id });
    toast('Marked as released.');
    await load();
    closeDetail();
  },
  async revoke(r) {
    const reason = await askReason({ title: 'Cancel this certificate', label: 'Reason', confirmText: 'Cancel certificate' });
    if (!reason) return;
    await rpc('revoke_certificate', { p_id: r.id, p_reason: reason });
    toast('Certificate cancelled. Its QR code now shows as cancelled.');
    await load();
    closeDetail();
  },
};

view.onClick(async (e) => {
  if (e.target.closest('[data-close]')) return closeDetail();
  const button = e.target.closest('[data-act]');
  if (!button) return;
  const r = rows.find((x) => x.id === currentId);
  await busy(button, async () => {
    try {
      await ACTIONS[button.dataset.act](r);
    } catch (err) {
      toastError(err);
    }
  });
});

await load();
// Keep the list fresh while the page is open.
setInterval(() => { if (!document.hidden) load(); }, 60000);
