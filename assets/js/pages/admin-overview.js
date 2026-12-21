import { db } from '../lib/supabase.js';
import { guard } from '../lib/auth.js';
import { fetchAll, getSettings, asHolder } from '../lib/data.js';
import { mountShell, badge, toastError, reveal, countUp, $ } from '../lib/ui.js';
import { skeleton, skeletonDesk, skeletonChecklist } from '../lib/skeleton.js';
import { REQUEST_STATUS, TYPES, esc, fmtDate, fmtDateTime } from '../lib/format.js';

$('#desk').innerHTML = skeletonDesk(4);
$('#checklist').innerHTML = skeletonChecklist(4);
$('#recent').innerHTML = skeleton(['two', 'one', 'one', 'badge'], 6);

const profile = await guard('admin');
await mountShell({ profile });

try {
  const [settings, accounts, requests, sms] = await Promise.all([
    getSettings(true),
    fetchAll(() => db.from('profiles').select('id, role, status').order('created_at').order('id')),
    fetchAll(() => db.from('requests')
      .select('id, ref_no, type, status, created_at, holder_name, resident:profiles!resident_id(full_name)')
      .order('created_at', { ascending: false }).order('id')),
    db.from('sms_log').select('status, detail, created_at').order('created_at', { ascending: false }).limit(1),
  ]);

  const count = (list, test) => list.filter(test).length;
  const toApprove = count(accounts, (a) => a.role === 'resident' && a.status === 'pending');
  const toReview = count(requests, (r) => r.status === 'pending');
  const ready = count(requests, (r) => r.status === 'ready');
  const staff = count(accounts, (a) => a.role === 'staff');

  $('#desk').innerHTML = [
    ['/staff/residents.html', toApprove, 'Accounts to approve'],
    ['/staff/', toReview, 'Requests to review'],
    ['/staff/', ready, 'Ready for pickup'],
    ['/admin/users.html', staff, 'Staff accounts'],
  ].map(([href, n, label]) => `<a class="desk-item" href="${href}"><b>${n}</b>${label}</a>`).join('');

  // ---------- Setup checklist ----------
  const placeholder = (v, fallback) => !v || v === fallback;
  const detailsDone = !placeholder(settings.barangay_name, 'Sample') && !placeholder(settings.municipality, 'Municipality')
    && !placeholder(settings.province, 'Province') && !placeholder(settings.captain_name, 'Punong Barangay');
  const last = sms.data?.[0];
  const smsState = !last
    ? { done: false, text: 'Not tested yet. The first text is sent when staff mark a request ready.', action: null }
    : last.status === 'sent'
      ? { done: true, text: `Working. The last text was sent on ${fmtDateTime(last.created_at)}.` }
      : last.status === 'skipped'
        ? { done: false, text: 'The SMS key is not set, so no texts are sent. Add SEMAPHORE_API_KEY to the send-sms function.' }
        : { done: false, text: `The last text failed${last.detail ? `: ${last.detail}` : '.'}` };

  const items = [
    { done: detailsDone, title: 'Barangay details', text: detailsDone ? 'Name, place, and Punong Barangay are set.' : 'The barangay name, municipality, province, or Punong Barangay still has its placeholder. These print on every certificate.', href: '/admin/settings.html', action: 'Open settings' },
    { done: !!settings.logo_url, title: 'Barangay seal', text: settings.logo_url ? 'The seal appears on printed certificates.' : 'Optional. Add the barangay seal so it prints at the top of each certificate.', href: '/admin/settings.html', action: 'Add seal' },
    { done: staff > 0, title: 'Staff team', text: staff > 0 ? `${staff} staff ${staff === 1 ? 'account is' : 'accounts are'} set up.` : 'No staff yet. Ask staff to register, then give them the Staff role so they can review requests.', href: '/admin/users.html', action: 'Manage users' },
    { done: smsState.done, title: 'Text messages', text: smsState.text, href: null, action: null },
  ];
  $('#checklist').innerHTML = items.map((i) => `
    <li class="${i.done ? 'done' : 'todo'}">
      <span class="mark" aria-hidden="true">&#10003;</span>
      <div><b>${i.title}<span class="sr-only">${i.done ? ' (done)' : ' (to do)'}</span></b><p>${esc(i.text)}</p></div>
      ${!i.done && i.href ? `<a class="btn btn-sm" href="${i.href}">${i.action}</a>` : ''}
    </li>`).join('');

  // ---------- Latest requests ----------
  const latest = requests.slice(0, 8);
  $('#recent').innerHTML = latest.map((r) => `
    <tr>
      <td data-label="Request"><span class="ref">${esc(r.ref_no)}</span><span class="sub">${fmtDate(r.created_at)}</span></td>
      <td data-label="Resident">${esc(asHolder(r).resident?.full_name)}</td>
      <td data-label="Certificate">${esc(TYPES[r.type]?.short)}</td>
      <td data-label="Status">${badge(REQUEST_STATUS, r.status)}</td>
    </tr>`).join('');
  $('#recent-empty').hidden = latest.length > 0;
  $('.table').hidden = latest.length === 0;
  [$('#desk'), $('#checklist'), $('#recent')].forEach(reveal);
  countUp($('#desk'));
} catch (err) {
  toastError(err);
  $('#desk').innerHTML = '';
  $('#checklist').innerHTML = '';
  $('#recent').innerHTML = '';
}
