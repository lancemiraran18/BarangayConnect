import { db } from '../lib/supabase.js';
import { currentProfile, isStaff } from '../lib/auth.js';
import { mountShell, toast, toastError, busy, $ } from '../lib/ui.js';
import { esc, fmtDateTime } from '../lib/format.js';

const profile = await currentProfile();
await mountShell({ profile });
const staff = isStaff(profile);
$('#post').hidden = !staff;

async function load() {
  const { data, error } = await db.from('announcements').select('*').order('created_at', { ascending: false }).limit(50);
  if (error) { $('#list').textContent = 'Could not load announcements.'; return toastError(error); }
  $('#list').innerHTML = data.map((a) => `
    <article class="panel">
      <h2>${esc(a.title)}</h2>
      <p><small>${esc(fmtDateTime(a.created_at))} · ${a.purok ? `Purok ${a.purok}` : 'Everyone'}${staff && a.sms_sent_at ? ' · Texted' : ''}</small></p>
      <p style="white-space: pre-line">${esc(a.body)}</p>
      ${staff ? `<p><button class="btn btn-sm" data-del="${a.id}" type="button">Delete</button>${a.sms_sent_at ? '' : ` <button class="btn btn-sm" data-sms="${a.id}" type="button">Send text</button>`}</p>` : ''}
    </article>`).join('') || '<p>No announcements yet.</p>';
}

async function sendSms(id) {
  const { data, error } = await db.functions.invoke('send-sms', { body: { announcement_id: id } });
  if (error) return toast('Text not sent. Check that send-sms is deployed, then use “Send text”.', 'bad');
  toast(data.status === 'sent' ? `Texted ${data.sent} of ${data.total} numbers` : `Text ${data.status}: ${data.detail}`, data.status === 'sent' ? 'ok' : 'warn');
}

$('#post').addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const purok = Number($('#purok').value) || null;
  const sms = $('#sms').checked;
  if (sms && !confirm(`Text ${purok ? `Purok ${purok}` : 'ALL approved residents'}? This uses SMS credits.`)) return;
  busy(e.submitter, async () => {
    const { data, error } = await db.from('announcements')
      .insert({ title: $('#title').value.trim(), body: $('#body').value.trim(), purok }).select('id').single();
    if (error) return toastError(error);
    form.reset();
    toast('Posted');
    if (sms) await sendSms(data.id);
    await load();
  });
});

$('#list').addEventListener('click', async (e) => {
  const { del, sms } = e.target.dataset;
  if (del && confirm('Delete this announcement?')) {
    const { error } = await db.from('announcements').delete().eq('id', del);
    if (error) return toastError(error);
    await load();
  }
  if (sms && confirm('Send this as a text? This uses SMS credits.')) await busy(e.target, async () => { await sendSms(sms); await load(); });
});

await load();
