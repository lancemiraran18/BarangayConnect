import { db } from '../lib/supabase.js';
import { currentProfile, isStaff } from '../lib/auth.js';
import { mountShell, toast, toastError, busy, $ } from '../lib/ui.js';
import { esc, fmtDateTime } from '../lib/format.js';

const CATEGORIES = ['General', 'Health', 'Clean-up', 'Water and power', 'Emergency'];
const bucket = () => db.storage.from('announcements');

const profile = await currentProfile();
await mountShell({ profile });
const staff = isStaff(profile);
$('#new').hidden = !staff;
$('#category').innerHTML = CATEGORIES.map((c) => `<option>${c}</option>`).join('');
$('#chips').innerHTML = ['All', ...CATEGORIES].map((c, i) => `<button type="button" aria-pressed="${!i}">${c}</button>`).join('');

let rows = [];
let filter = 'All';
let photo = null;

function card(a) {
  const when = a.event_on && new Date(`${a.event_on}T00:00`);
  const src = a.image_path && bucket().getPublicUrl(a.image_path).data.publicUrl;
  const feature = a.pinned || a.category === 'Emergency';
  const isNew = Date.now() - new Date(a.created_at) < 3 * 864e5;
  return `<article class="ann${feature ? ' feature' : ''}${src ? ' has-photo' : ''}" data-cat="${esc(a.category)}" data-id="${a.id}">
    ${src ? `<button type="button" class="ann-photo" data-zoom><img src="${esc(src)}" alt="Photo for ${esc(a.title)}" loading="lazy"></button>` : ''}
    <div class="ann-body">
      <div class="ann-head">
        ${when ? `<time class="ann-date" datetime="${a.event_on}" title="Event date"><span>${when.toLocaleDateString('en-PH', { month: 'short' })}</span><b>${when.getDate()}</b></time>` : ''}
        <h2>${esc(a.title)}</h2>
      </div>
      <div class="ann-meta">${a.pinned ? '<span>Pinned</span>' : ''}${isNew ? '<span>New</span>' : ''}<span>${esc(a.category)}</span><span>${a.purok ? `Purok ${a.purok}` : 'Everyone'}</span>${staff && a.sms_sent_at ? '<span>Texted</span>' : ''}</div>
      <p class="ann-text">${esc(a.body)}</p>
      <small class="muted">Posted ${esc(fmtDateTime(a.created_at))}</small>
      <div class="ann-actions">
        <button class="btn btn-sm" type="button" data-act="share">Share</button>
        ${staff ? `<button class="btn btn-sm" type="button" data-act="pin">${a.pinned ? 'Unpin' : 'Pin'}</button>
        ${a.sms_sent_at ? '' : '<button class="btn btn-sm" type="button" data-act="sms">Send text</button>'}
        <button class="btn btn-sm btn-danger" type="button" data-act="del">Delete</button>` : ''}
      </div>
    </div>
  </article>`;
}

function render() {
  const q = $('#q').value.trim().toLowerCase();
  const list = rows.filter((a) => (filter === 'All' || a.category === filter) && `${a.title} ${a.body}`.toLowerCase().includes(q));
  $('#list').innerHTML = list.map(card).join('')
    || `<p>${rows.length ? 'Nothing matches. Try another category or word.' : 'No announcements yet.'}</p>`;
}

async function load() {
  const { data, error } = await db.from('announcements').select('*')
    .order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(100);
  if (error) { $('#list').textContent = 'Could not load announcements. Reload the page.'; return toastError(error); }
  rows = data;
  render();
}

async function sendSms(id) {
  const { data, error } = await db.functions.invoke('send-sms', { body: { announcement_id: id } });
  if (error) return toast('Text not sent. Check that send-sms is deployed, then use “Send text”.', 'bad');
  toast(data.status === 'sent' ? `Texted ${data.sent} of ${data.total} numbers` : `Text ${data.status}: ${data.detail}`, data.status === 'sent' ? 'ok' : 'warn');
}

// Shrink before upload: residents on prepaid data download these.
async function shrink(file) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1280 / Math.max(img.width, img.height));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('Photo failed'))), 'image/jpeg', 0.8));
}

function setPhoto(blob) {
  photo = blob;
  const img = $('#preview');
  URL.revokeObjectURL(img.src);
  if (blob) img.src = URL.createObjectURL(blob);
  img.hidden = $('#unphoto').hidden = !blob;
  $('#drop-text').hidden = !!blob;
}

function count() {
  const body = $('#body').value;
  const message = `BarangayConnect: ${$('#title').value.trim()}. ${body.trim()}`.slice(0, 300);
  $('#count').textContent = `${body.length}/600${$('#sms').checked ? `. Text uses about ${Math.ceil(message.length / 160)} credit(s) per number.` : ''}`;
}

$('#new').addEventListener('click', () => {
  const open = $('#post').hidden;
  $('#post').hidden = !open;
  $('#new').setAttribute('aria-expanded', String(open));
  $('#new').textContent = open ? 'Close' : 'New announcement';
  if (open) $('#title').focus();
});
$('#photo').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try { setPhoto(await shrink(file)); } catch { toast('That photo cannot be read. Use a JPG or PNG.', 'bad'); }
});
$('#unphoto').addEventListener('click', () => setPhoto(null));
$('#post').addEventListener('input', count);

$('#post').addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const purok = Number($('#purok').value) || null;
  const sms = $('#sms').checked;
  if (sms && !confirm(`Text ${purok ? `Purok ${purok}` : 'ALL approved residents'}? This uses SMS credits.`)) return;
  busy(e.submitter, async () => {
    const image_path = photo ? `${crypto.randomUUID()}.jpg` : null;
    if (photo) {
      const { error } = await bucket().upload(image_path, photo, { contentType: 'image/jpeg' });
      if (error) return toastError(error);
    }
    const { data, error } = await db.from('announcements').insert({
      title: $('#title').value.trim(), body: $('#body').value.trim(), purok, image_path,
      category: $('#category').value, pinned: $('#pinned').checked, event_on: $('#event').value || null,
    }).select('id').single();
    if (error) { if (image_path) await bucket().remove([image_path]); return toastError(error); }
    form.reset();
    setPhoto(null);
    count();
    $('#new').click();
    toast('Posted');
    if (sms) await sendSms(data.id);
    await load();
  });
});

$('#chips').addEventListener('click', (e) => {
  const chip = e.target.closest('button');
  if (!chip) return;
  filter = chip.textContent;
  for (const b of $('#chips').children) b.setAttribute('aria-pressed', String(b === chip));
  render();
});
$('#q').addEventListener('input', render);

$('#list').addEventListener('click', async (e) => {
  const button = e.target.closest('[data-act]');
  if (!button) return;
  const a = rows.find((r) => r.id === button.closest('.ann').dataset.id);
  const { act } = button.dataset;
  if (act === 'share') {
    const text = `${a.title}\n${a.body}`;
    try {
      if (navigator.share) await navigator.share({ text, url: location.href });
      else { await navigator.clipboard.writeText(`${text}\n${location.href}`); toast('Copied'); }
    } catch (err) { if (err.name !== 'AbortError') toast('Could not share.', 'warn'); }
    return;
  }
  if (act === 'sms') {
    if (!confirm('Send this as a text? This uses SMS credits.')) return;
    await busy(button, () => sendSms(a.id));
  }
  if (act === 'pin') {
    const { error } = await db.from('announcements').update({ pinned: !a.pinned }).eq('id', a.id);
    if (error) return toastError(error);
  }
  if (act === 'del') {
    if (!confirm('Delete this announcement?')) return;
    const { error } = await db.from('announcements').delete().eq('id', a.id);
    if (error) return toastError(error);
    if (a.image_path) await bucket().remove([a.image_path]);
  }
  await load();
});

count();
await load();
