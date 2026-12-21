// send-sms: texts a resident when their certificate is ready for pickup.
//
// Called from the staff page after "Mark ready". The Semaphore API key lives here, as a
// Supabase secret, so it never reaches the browser. Without a key the function logs the
// attempt as "skipped" and the rest of the system keeps working.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// Supabase's newer keys live in JSON variables ({"default": "..."}); older projects have plain ones.
function readKey(jsonName: string, legacyName: string): string {
  try {
    const key = JSON.parse(Deno.env.get(jsonName) ?? '').default;
    if (key) return key;
  } catch { /* not set, use the legacy variable */ }
  return Deno.env.get(legacyName)!;
}

const SHORT_NAMES: Record<string, string> = {
  residency: 'Residency certificate',
  indigency: 'Indigency certificate',
  clearance: 'Barangay clearance',
};

// One announcement, one broadcast: the row is claimed first so a double click cannot pay twice.
async function broadcast(admin: any, id: string, userId: string) {
  const apiKey = Deno.env.get('SEMAPHORE_API_KEY');
  if (!apiKey) return json({ status: 'skipped', detail: 'SEMAPHORE_API_KEY is not set' });
  const { data: a } = await admin.from('announcements').update({ sms_sent_at: new Date().toISOString() })
    .eq('id', id).is('sms_sent_at', null).select().maybeSingle();
  if (!a) return json({ error: 'Already texted, or not found.' }, 409);
  const release = () => admin.from('announcements').update({ sms_sent_at: null }).eq('id', id);

  const inPurok = new RegExp(`\\b(purok|prk)\\.?\\s*0*${a.purok}\\b`, 'i');
  const phones = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin.from('profiles').select('phone, address')
      .eq('status', 'approved').not('phone', 'is', null).order('id').range(from, from + 999);
    if (error) { await release(); throw error; }
    for (const p of data) if (!a.purok || inPurok.test(p.address ?? '')) phones.add(p.phone);
    if (data.length < 1000) break;
  }

  const message = `BarangayConnect: ${a.title}. ${a.body}`.slice(0, 300);
  const list = [...phones];
  let sent = 0;
  let detail = list.length ? '' : 'No matching numbers';
  for (let i = 0; i < list.length; i += 1000) {
    const batch = list.slice(i, i + 1000);
    const body = new URLSearchParams({ apikey: apiKey, number: batch.join(','), message });
    const sender = Deno.env.get('SEMAPHORE_SENDER');
    if (sender) body.set('sendername', sender);
    try {
      const res = await fetch('https://api.semaphore.co/api/v4/messages', { method: 'POST', body });
      if (res.ok) sent += batch.length;
      else detail = (await res.text()).slice(0, 300);
    } catch (err) {
      detail = String(err).slice(0, 300);
    }
  }
  if (!sent) await release();
  const status = sent ? 'sent' : 'failed';
  await admin.from('sms_log').insert({ message, status, detail: `${sent}/${list.length} ${detail}`, sent_by: userId });
  return json({ status, detail, sent, total: list.length });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  try {
    const url = Deno.env.get('SUPABASE_URL')!;

    // 1. Only signed-in, approved staff may send texts. This function is deployed with
    //    --no-verify-jwt, so this check is the lock: it must stay.
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!token) return json({ error: 'Sign in first.' }, 401);
    const asCaller = createClient(url, readKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: { user } } = await asCaller.auth.getUser(token);
    if (!user) return json({ error: 'Sign in first.' }, 401);
    const { data: isStaff } = await asCaller.rpc('is_staff');
    if (!isStaff) return json({ error: 'Staff only.' }, 403);

    // 2. Load the request. Only requests marked ready get a text.
    const { request_id, announcement_id } = await req.json();
    const admin = createClient(url, readKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'));
    if (announcement_id) return await broadcast(admin, announcement_id, user.id);
    const { data: request } = await admin
      .from('requests')
      .select('id, ref_no, type, status, holder_name, holder_phone, holder_relation, resident:profiles!resident_id(full_name, phone)')
      .eq('id', request_id)
      .maybeSingle();
    if (!request) return json({ error: 'Request not found.' }, 404);
    if (request.status !== 'ready') return json({ error: 'Mark the request ready first.' }, 409);

    const resident = Array.isArray(request.resident) ? request.resident[0] : request.resident;
    const phone = request.holder_phone || (request.holder_relation === 'Walk-in' ? null : resident.phone);
    const { data: settings } = await admin.from('settings').select('barangay_name').eq('id', 1).single();

    const message =
      `BarangayConnect: Your ${SHORT_NAMES[request.type] ?? 'certificate'} ${request.ref_no} ${request.holder_name ? `for ${request.holder_name} ` : ''}is ready. ` +
      `Please bring a valid ID to the Barangay ${settings?.barangay_name ?? ''} Hall to sign and collect it.`;

    // 3. Send through Semaphore, or skip when no key is configured.
    const apiKey = Deno.env.get('SEMAPHORE_API_KEY');
    let status: 'sent' | 'failed' | 'skipped';
    let detail = '';

    if (!phone) {
      status = 'skipped';
      detail = 'No mobile number';
    } else if (!apiKey) {
      status = 'skipped';
      detail = 'SEMAPHORE_API_KEY is not set';
    } else {
      const body = new URLSearchParams({ apikey: apiKey, number: phone, message });
      const sender = Deno.env.get('SEMAPHORE_SENDER');
      if (sender) body.set('sendername', sender);
      try {
        const res = await fetch('https://api.semaphore.co/api/v4/messages', { method: 'POST', body });
        const text = await res.text();
        status = res.ok ? 'sent' : 'failed';
        detail = res.ok ? '' : text.slice(0, 300);
      } catch (err) {
        status = 'failed';
        detail = String(err).slice(0, 300);
      }
    }

    // 4. Keep a record so staff can see what happened.
    await admin.from('sms_log').insert({
      request_id: request.id, phone, message, status, detail, sent_by: user.id,
    });

    return json({ status, detail, phone });
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});
