// Everything that talks to Supabase besides login. Pages call these, not db directly, where it repeats.
import { db } from './supabase.js';

let settingsCache;
const FALLBACK = { barangay_name: 'Sample', municipality: '', province: '', captain_name: '', hall_address: '', contact_phone: '', validity_days: 180, logo_url: null };

export async function getSettings(force = false) {
  if (settingsCache && !force) return settingsCache;
  const { data } = await db.from('settings').select('*').eq('id', 1).maybeSingle();
  settingsCache = data || FALLBACK;
  return settingsCache;
}

// Calls a database function and throws its message on failure.
export async function rpc(fn, args = {}) {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw error;
  return data;
}

// Reads every row of a query in pages of 1000 (Supabase's default row cap).
export async function fetchAll(makeQuery) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await makeQuery().range(from, from + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

export async function uploadId(userId, file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Use a JPG, PNG, or WebP photo.');
  if (file.size > 5 * 1024 * 1024) throw new Error('The photo must be 5 MB or smaller.');
  const ext = file.type.split('/')[1].replace('jpeg', 'jpg');
  const path = `${userId}/id-${Date.now()}.${ext}`;
  const up = await db.storage.from('ids').upload(path, file, { contentType: file.type });
  if (up.error) throw up.error;
  const { error } = await db.from('profiles').update({ id_photo_path: path }).eq('id', userId);
  if (error) throw error;
  return path;
}

// ID photos are private. Staff get a link that stops working after 5 minutes.
export async function signedIdUrl(path) {
  if (!path) return null;
  const { data, error } = await db.storage.from('ids').createSignedUrl(path, 300);
  return error ? null : data.signedUrl;
}

export async function sendSms(requestId) {
  const { data, error } = await db.functions.invoke('send-sms', { body: { request_id: requestId } });
  if (error) return { status: 'failed', detail: 'The SMS service could not be reached.' };
  return data;
}
