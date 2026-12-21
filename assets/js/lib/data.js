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

const ID_MIME = /^image\/(jpeg|png|webp)$/;

export function checkIdPhoto(file) {
  if (!ID_MIME.test(file.type)) return 'Use a JPG, PNG, or WebP photo.';
  if (file.size > 5 * 1024 * 1024) return 'The photo must be 5 MB or smaller.';
  return null;
}

async function uploadIdPhoto(userId, side, file) {
  const problem = checkIdPhoto(file);
  if (problem) throw new Error(problem);
  const ext = file.type.split('/')[1].replace('jpeg', 'jpg');
  const path = `${userId}/id-${side}-${Date.now()}.${ext}`;
  const up = await db.storage.from('ids').upload(path, file, { contentType: file.type });
  if (up.error) throw up.error;
  return path;
}

// Uploads whichever photos were chosen and saves the ID type and file paths on the profile.
export async function saveIdDocuments(userId, { type, front, back }) {
  const update = { id_type: type };
  if (front) update.id_front_path = await uploadIdPhoto(userId, 'front', front);
  if (type === 'passport') update.id_back_path = null;
  else if (back) update.id_back_path = await uploadIdPhoto(userId, 'back', back);
  const { error } = await db.from('profiles').update(update).eq('id', userId);
  if (error) throw error;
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

// Filed for someone else: show that person, and keep who filed it.
export function asHolder(r) {
  if (!r.holder_name) return r;
  const filer = r.resident || {};
  r.filer = filer.full_name;
  r.resident = {
    full_name: r.holder_name, birthdate: r.holder_birthdate, sex: r.holder_sex, address: r.holder_address,
    phone: r.holder_phone || (r.holder_relation === 'Walk-in' ? '' : filer.phone),
  };
  return r;
}
