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
    const { request_id } = await req.json();
    const admin = createClient(url, readKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'));
    const { data: request } = await admin
      .from('requests')
      .select('id, ref_no, type, status, resident:profiles!resident_id(full_name, phone)')
      .eq('id', request_id)
      .maybeSingle();
    if (!request) return json({ error: 'Request not found.' }, 404);
    if (request.status !== 'ready') return json({ error: 'Mark the request ready first.' }, 409);

    const resident = Array.isArray(request.resident) ? request.resident[0] : request.resident;
    const { data: settings } = await admin.from('settings').select('barangay_name').eq('id', 1).single();

    const message =
      `BarangayConnect: Your ${SHORT_NAMES[request.type] ?? 'certificate'} ${request.ref_no} is ready. ` +
      `Please bring a valid ID to the Barangay ${settings?.barangay_name ?? ''} Hall to sign and collect it.`;

    // 3. Send through Semaphore, or skip when no key is configured.
    const apiKey = Deno.env.get('SEMAPHORE_API_KEY');
    let status: 'sent' | 'failed' | 'skipped';
    let detail = '';

    if (!apiKey) {
      status = 'skipped';
      detail = 'SEMAPHORE_API_KEY is not set';
    } else {
      const body = new URLSearchParams({ apikey: apiKey, number: resident.phone, message });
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
      request_id: request.id, phone: resident.phone, message, status, detail, sent_by: user.id,
    });

    return json({ status, detail, phone: resident.phone });
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});
