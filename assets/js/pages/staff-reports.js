import { db } from '../lib/supabase.js';
import { guard } from '../lib/auth.js';
import { fetchAll, getSettings, asHolder } from '../lib/data.js';
import { mountShell, toast, toastError, countUp, $ } from '../lib/ui.js';
import { skeletonReport } from '../lib/skeleton.js';
import { REQUEST_STATUS, TYPES, esc, fmtDate, fmtDateTime } from '../lib/format.js';

$('#report').innerHTML = skeletonReport();

const profile = await guard('staff');
await mountShell({ profile });
const settings = await getSettings();

const localIso = (d) => d.toLocaleDateString('en-CA'); // YYYY-MM-DD in the local time zone
const now = new Date();
$('#from').value = localIso(new Date(now.getFullYear(), now.getMonth(), 1));
$('#to').value = localIso(now);

let rows = [];

function duration(ms) {
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `${minutes} min`;
  const hours = minutes / 60;
  if (hours < 48) return `${hours.toFixed(1)} hours`;
  return `${(hours / 24).toFixed(1)} days`;
}

// One bar per day, or per month when the range is long.
function buckets() {
  const start = new Date(`${$('#from').value}T00:00:00`);
  const end = new Date(`${$('#to').value}T00:00:00`);
  const days = Math.round((end - start) / 864e5) + 1;
  const monthly = days > 62;
  const key = (d) => (monthly ? localIso(d).slice(0, 7) : localIso(d));
  const map = new Map();
  if (monthly) {
    for (let d = new Date(start.getFullYear(), start.getMonth(), 1); d <= end; d.setMonth(d.getMonth() + 1)) map.set(key(d), 0);
  } else {
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) map.set(key(d), 0);
  }
  rows.forEach((r) => {
    const k = key(new Date(r.created_at));
    if (map.has(k)) map.set(k, map.get(k) + 1);
  });
  return { entries: [...map], monthly };
}

function render() {
  const by = (status) => rows.filter((r) => r.status === status).length;
  const open = rows.filter((r) => ['pending', 'approved', 'ready'].includes(r.status)).length;
  const timed = rows.filter((r) => r.ready_at);
  const avg = timed.length ? timed.reduce((sum, r) => sum + (new Date(r.ready_at) - new Date(r.created_at)), 0) / timed.length : null;

  const statuses = Object.keys(REQUEST_STATUS);
  const { entries, monthly } = buckets();
  const peak = Math.max(1, ...entries.map(([, n]) => n));
  const label = (k) => (monthly ? k : fmtDate(k));

  $('#print-range').textContent = `Barangay ${settings.barangay_name}, ${fmtDate($('#from').value)} to ${fmtDate($('#to').value)}`;
  $('#report').innerHTML = `
    <div class="figures">
      <div class="figure"><b>${rows.length}</b><span>Requests received</span></div>
      <div class="figure"><b>${by('released')}</b><span>Released</span></div>
      <div class="figure"><b>${by('rejected') + by('cancelled')}</b><span>Rejected or cancelled</span></div>
      <div class="figure"><b>${open}</b><span>Still open</span></div>
      <div class="figure"><b>${avg == null ? '-' : duration(avg)}</b><span>Average time to ready</span></div>
    </div>

    <div class="panel">
      <h2>Requests per ${monthly ? 'month' : 'day'}</h2>
      ${rows.length === 0 ? '<p class="muted" style="margin-top: var(--space-3)">No requests in this range.</p>' : `
        <div class="bars" role="img" aria-label="Bar chart of requests per ${monthly ? 'month' : 'day'}">
          ${entries.map(([k, n], i) => `<div class="col" style="height:${(n / peak) * 100}%;--i:${i}" title="${label(k)}: ${n}"></div>`).join('')}
        </div>
        <div class="bar-axis"><span>${label(entries[0][0])}</span><span>Busiest: ${peak} in one ${monthly ? 'month' : 'day'}</span><span>${label(entries.at(-1)[0])}</span></div>`}
    </div>

    <div class="panel flush">
      <table class="table">
        <thead><tr><th>Certificate</th>${statuses.map((s) => `<th class="num">${REQUEST_STATUS[s].label}</th>`).join('')}<th class="num">Total</th></tr></thead>
        <tbody>
          ${Object.entries(TYPES).map(([type, t]) => {
            const mine = rows.filter((r) => r.type === type);
            return `<tr><td data-label="Certificate">${esc(t.label)}</td>
              ${statuses.map((s) => `<td class="num" data-label="${REQUEST_STATUS[s].label}">${mine.filter((r) => r.status === s).length}</td>`).join('')}
              <td class="num" data-label="Total"><b>${mine.length}</b></td></tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
}

async function load() {
  const start = new Date(`${$('#from').value}T00:00:00`);
  const end = new Date(`${$('#to').value}T00:00:00`);
  if (end < start) return toast('The end date is before the start date.', 'warn');
  end.setDate(end.getDate() + 1);
  $('#report').innerHTML = skeletonReport();
  try {
    rows = await fetchAll(() => db.from('requests')
      .select('ref_no, type, purpose, status, created_at, ready_at, released_at, holder_name, resident:profiles!resident_id(full_name)')
      .gte('created_at', start.toISOString()).lt('created_at', end.toISOString())
      .order('created_at').order('id'));
    render();
    countUp($('#report .figures'));
  } catch (err) {
    toastError(err);
    $('#report').innerHTML = '';
  }
}

// Spreadsheet programs treat cells starting with = + - @ as formulas, so those get a leading apostrophe.
const cell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

$('#csv').addEventListener('click', () => {
  const head = ['Reference', 'Resident', 'Certificate', 'Purpose', 'Status', 'Submitted', 'Ready', 'Released'];
  const lines = rows.map((r) => [
    r.ref_no, asHolder(r).resident?.full_name, TYPES[r.type]?.label, r.purpose, REQUEST_STATUS[r.status]?.label,
    fmtDateTime(r.created_at), r.ready_at ? fmtDateTime(r.ready_at) : '', r.released_at ? fmtDateTime(r.released_at) : '',
  ].map(cell).join(','));
  const blob = new Blob([`\uFEFF${[head.map(cell).join(','), ...lines].join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `requests-${$('#from').value}-to-${$('#to').value}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
});

$('#print').addEventListener('click', () => window.print());
$('#range').addEventListener('submit', (e) => { e.preventDefault(); load(); });
await load();
