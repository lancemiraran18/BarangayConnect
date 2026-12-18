// Page smoke tests: loads each page in a simulated browser (jsdom) with a mock Supabase client
// and checks what appears on screen. Run from a folder where `jsdom` is installed:
//   node tests/smoke.mjs            run every scenario
//   node tests/smoke.mjs <name>     run one scenario
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Fixtures ----------
const person = (id, role, status, extra = {}) => ({
  id, email: `${id}@test.ph`, full_name: extra.full_name || `Person ${id}`, birthdate: '1990-05-14', sex: 'Female',
  address: 'Purok 3, Sample Street', phone: '09171234567', id_photo_path: `${id}/id.jpg`, role, status,
  reject_reason: null, created_at: '2026-12-01T08:00:00Z', ...extra,
});
const maria = person('r-1', 'resident', 'approved', { full_name: 'Maria Santos' });
const fixtures = {
  settings: [{ id: 1, barangay_name: 'Poblacion', municipality: 'Sample Town', province: 'Sample Province', captain_name: 'Hon. Jose Reyes', hall_address: 'Rizal St.', contact_phone: '0917 000 0000', validity_days: 180, logo_url: null }],
  profiles: [
    maria,
    person('p-2', 'resident', 'pending', { full_name: 'Juan Dela Cruz' }),
    person('p-3', 'resident', 'pending', { full_name: 'No Photo', id_photo_path: null }),
    person('p-4', 'resident', 'rejected', { full_name: 'Rejected One', reject_reason: 'ID is blurry' }),
    person('s-1', 'staff', 'approved', { full_name: 'Staff One' }),
    person('a-1', 'admin', 'approved', { full_name: 'Admin One' }),
  ],
  requests: [
    { id: 'q1', ref_no: 'BC-2026-00001', type: 'residency', purpose: 'Employment', status: 'pending', reject_reason: null, created_at: '2026-12-10T02:00:00Z', reviewed_at: null, ready_at: null, released_at: null, resident: maria, certificate: null },
    { id: 'q2', ref_no: 'BC-2026-00002', type: 'clearance', purpose: 'Business permit', status: 'pending', reject_reason: null, created_at: '2026-12-11T02:00:00Z', reviewed_at: null, ready_at: null, released_at: null, resident: maria, certificate: null },
    { id: 'q3', ref_no: 'BC-2026-00003', type: 'indigency', purpose: 'Medical assistance', status: 'ready', reject_reason: null, created_at: '2026-12-05T02:00:00Z', reviewed_at: '2026-12-06T02:00:00Z', ready_at: '2026-12-07T02:00:00Z', released_at: null, resident: maria, certificate: { id: 'c1', cert_no: 'IND-2026-00001', verify_code: 'ABCDEF123456', valid_until: '2027-06-05', revoked_at: null } },
    { id: 'q4', ref_no: 'BC-2026-00004', type: 'residency', purpose: 'School enrollment', status: 'rejected', reject_reason: 'Address not in barangay', created_at: '2026-12-02T02:00:00Z', reviewed_at: '2026-12-03T02:00:00Z', ready_at: null, released_at: null, resident: maria, certificate: null },
  ],
  certificates: [{
    id: 'c1', request_id: 'q3', cert_no: 'IND-2026-00001', verify_code: 'ABCDEF123456', type: 'indigency', holder_name: 'Maria Santos',
    holder_birthdate: '1990-05-14', holder_sex: 'Female', holder_address: 'Purok 3, Sample Street', purpose: 'Medical assistance',
    issued_on: '2026-12-07', valid_until: '2027-06-05', revoked_at: null, revoke_reason: null,
  }],
  sms_log: [{ request_id: 'q3', status: 'sent', phone: '09171234567', detail: '', created_at: '2026-12-07T03:00:00Z' }],
  rpc: { verify_certificate: { state: 'valid', cert_no: 'IND-2026-00001', type: 'indigency', holder_name: 'Maria Santos', issued_on: '2026-12-07', valid_until: '2027-06-05', barangay: 'Poblacion', municipality: 'Sample Town', province: 'Sample Province' } },
};

// ---------- Mock Supabase client ----------
function makeClient(uid, log) {
  const table = (name) => {
    const st = { filters: [], single: false, mode: 'select', payload: null, range: null, limit: null };
    const run = () => {
      log.push({ table: name, mode: st.mode, payload: st.payload });
      if (st.mode !== 'select') return { data: st.single ? { ref_no: 'BC-2026-00099' } : [st.payload], error: null };
      let out = (fixtures[name] || []).filter((r) => st.filters.every(([c, v]) => !(c in r) || r[c] === v));
      if (st.range) out = out.slice(st.range[0], st.range[1] + 1);
      if (st.limit != null) out = out.slice(0, st.limit);
      return { data: st.single ? out[0] ?? null : out, error: null };
    };
    const b = {
      select: () => b, order: () => b, gte: () => b, lt: () => b, in: () => b, neq: () => b,
      eq: (c, v) => { st.filters.push([c, v]); return b; },
      limit: (n) => { st.limit = n; return b; },
      range: (a, z) => { st.range = [a, z]; return b; },
      single: () => { st.single = true; return b; },
      maybeSingle: () => { st.single = true; return b; },
      insert: (p) => { st.mode = 'insert'; st.payload = p; return b; },
      update: (p) => { st.mode = 'update'; st.payload = p; return b; },
      then: (ok, bad) => Promise.resolve(run()).then(ok, bad),
    };
    return b;
  };
  return {
    auth: {
      getSession: async () => ({ data: { session: uid ? { user: { id: uid } } : null } }),
      signInWithPassword: async () => ({ error: null }),
      signUp: async (a) => { log.push({ signUp: a }); return { data: { user: { id: 'new', identities: [{}] }, session: null }, error: null }; },
      signOut: async () => {},
    },
    from: table,
    rpc: async (fn, args) => { log.push({ rpc: fn, args }); return { data: fixtures.rpc[fn] ?? null, error: null }; },
    storage: { from: () => ({ upload: async () => ({ error: null }), createSignedUrl: async () => ({ data: { signedUrl: 'http://x/id.jpg' }, error: null }), getPublicUrl: (p) => ({ data: { publicUrl: `http://x/${p}` } }) }) },
    functions: { invoke: async (name, o) => { log.push({ fn: name, body: o.body }); return { data: { status: 'sent', phone: '09171234567' }, error: null }; } },
  };
}

// ---------- Scenarios ----------
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const text = (s) => ($(s)?.textContent || '').replace(/\s+/g, ' ').trim();
const click = (el) => el.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
const type = (el, v) => { el.value = v; el.dispatchEvent(new window.Event('input', { bubbles: true })); el.dispatchEvent(new window.Event('change', { bubbles: true })); };

const SCENARIOS = {
  'landing page': { html: 'index.html', uid: null, async check(t) {
    t.ok($('#shell a[href="/register.html"]'), 'header has Register');
    t.ok($('#sample-qr svg'), 'sample QR drawn');
    t.eq(text('#sample-brgy'), 'Barangay Poblacion', 'barangay name on sample');
    t.ok(text('#foot').includes('Rizal St.'), 'footer shows hall address');
  } },
  'login page': { html: 'login.html', uid: null, async check(t) {
    t.ok($('#login input[type=password]'), 'password field');
    $('#login').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await sleep(20);
    t.ok(!$('#login-error').hidden, 'empty submit shows a message');
  } },
  'register validation': { html: 'register.html', uid: null, async check(t, log) {
    t.ok($('#full_name') && $('#phone') && $('#birthdate'), 'detail fields injected');
    $('#register').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await sleep(20);
    const shown = $$('.error-text').filter((e) => !e.hidden).map((e) => e.dataset.for);
    for (const f of ['full_name', 'birthdate', 'sex', 'address', 'phone', 'email', 'password', 'id_photo', 'consent']) t.ok(shown.includes(f), `error shown for ${f}`);
    t.ok(!log.some((l) => l.signUp), 'no sign-up sent while invalid');
  } },
  'verify page, valid code': { html: 'verify.html', uid: null, query: '?c=abcd-ef12-3456', async check(t, log) {
    t.eq($('#code').value, 'ABCD-EF12-3456', 'code formatted in the box');
    t.ok(text('#result').includes('This certificate is valid'), 'valid result');
    t.ok(text('#result').includes('Maria Santos'), 'holder shown');
    t.ok(log.some((l) => l.rpc === 'verify_certificate' && l.args.p_code === 'abcd-ef12-3456'), 'rpc called with code');
  } },
  'resident home, approved': { html: 'resident/index.html', uid: 'r-1', async check(t, log) {
    t.ok(!$('#new-btn').hidden, 'new request button visible');
    t.eq($$('#rows tr').length, 4, 'four requests listed');
    t.ok(text('#rows').includes('Address not in barangay'), 'reject reason shown');
    t.ok(text('#rows').includes('Ready.'), 'ready note shown');
    click($$('#tabs .tab')[1]); // In progress
    t.eq($$('#rows tr').length, 3, 'in-progress tab shows 3');
    click($('[data-cancel]'));
    await sleep(30);
    t.ok(log.some((l) => l.rpc === 'cancel_request' && l.args.p_id === 'q1'), 'cancel calls rpc');
  } },
  'resident home, no ID photo': { html: 'resident/index.html', uid: 'p-3', async check(t) {
    t.ok($('#account-form'), 'upload form shown');
    t.ok($('#requests').hidden, 'requests hidden');
    t.ok(text('#account').includes('Upload a photo of your ID'), 'explains what to do');
  } },
  'resident home, rejected': { html: 'resident/index.html', uid: 'p-4', async check(t) {
    t.ok(text('#account').includes('ID is blurry'), 'reason shown');
    t.ok($('#account-form #full_name'), 'details editable');
    t.eq($('#full_name').value, 'Rejected One', 'details prefilled');
  } },
  'resident home, waiting': { html: 'resident/index.html', uid: 'p-2', async check(t) {
    t.ok(text('#account').includes('Waiting for staff approval'), 'waiting notice');
    t.ok($('#new-btn').hidden, 'cannot create requests yet');
  } },
  'new request': { html: 'resident/new-request.html', uid: 'r-1', async check(t, log) {
    t.eq($$('#types input').length, 3, 'three certificate types');
    $('#request-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await sleep(20);
    t.ok(!$('[data-for="type"]').hidden, 'must choose a type');
    const radio = $$('#types input')[2];
    radio.checked = true; radio.dispatchEvent(new window.Event('change', { bubbles: true }));
    t.ok($$('#purpose option').length > 3, 'purposes appear');
    type($('#purpose'), 'Other');
    t.ok(!$('#other-field').hidden, 'other box appears');
    type($('#other'), 'Scholarship form');
    $('#request-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await sleep(30);
    const ins = log.find((l) => l.table === 'requests' && l.mode === 'insert');
    t.ok(ins && ins.payload.type === 'clearance' && ins.payload.purpose === 'Scholarship form' && ins.payload.resident_id === 'r-1', 'insert payload correct');
  } },
  'new request blocked until approved': { html: 'resident/new-request.html', uid: 'p-2', async check(t) {
    t.ok(!document.querySelector('#types input'), 'page halts for pending account');
  } },
  'staff queue': { html: 'staff/index.html', uid: 's-1', async check(t, log) {
    t.eq($$('#rows tr').length, 2, 'two pending requests');
    t.eq($$('#figures .figure b').map((e) => e.textContent).join(','), '2,0,1,0', 'figures');
    t.ok($$('#rows tr')[0].textContent.includes('BC-2026-00001'), 'oldest first');
    type($('#q'), 'business');
    t.eq($$('#rows tr').length, 1, 'search filters');
    type($('#q'), '');
    click($$('#rows tr')[0]);
    await sleep(20);
    t.ok($('#detail').open, 'dialog opens');
    t.ok($('[data-act="approve"]') && $('[data-act="reject"]'), 'approve and reject shown');
    click($('[data-act="approve"]'));
    await sleep(40);
    t.ok(log.some((l) => l.rpc === 'review_request' && l.args.p_approve === true && l.args.p_id === 'q1'), 'approve calls rpc');
    // clearance needs the records checkbox
    click($$('#rows tr')[1]); await sleep(10);
    click($('#rows tr[data-id="q2"]')); await sleep(20);
    t.ok($('#records-checked'), 'clearance shows records checkbox');
    const before = log.filter((l) => l.rpc === 'review_request').length;
    click($('[data-act="approve"]')); await sleep(30);
    t.eq(log.filter((l) => l.rpc === 'review_request').length, before, 'clearance not approved without the box');
    $('#records-checked').checked = true;
    click($('[data-act="approve"]')); await sleep(30);
    t.eq(log.filter((l) => l.rpc === 'review_request').length, before + 1, 'clearance approved with the box ticked');
  } },
  'staff queue, ready request': { html: 'staff/index.html', uid: 's-1', async check(t, log) {
    click($$('#tabs .tab')[2]); // Ready for pickup
    click($('#rows tr')); await sleep(40);
    t.ok($('[data-act="release"]') && $('[data-act="resend"]'), 'release and resend shown');
    t.ok($('a[href="/staff/certificate.html?id=q3"]'), 'print link');
    t.ok(text('#sms-line').includes('Last SMS: sent'), 'last SMS shown');
    click($('[data-act="resend"]')); await sleep(30);
    t.ok(log.some((l) => l.fn === 'send-sms' && l.body.request_id === 'q3'), 'resend calls function');
  } },
  'staff blocked from resident area': { html: 'resident/index.html', uid: 's-1', async check(t) {
    t.ok(!document.querySelector('#tabs .tab'), 'page halts for staff');
  } },
  'resident blocked from staff area': { html: 'staff/index.html', uid: 'r-1', async check(t) {
    t.ok(!document.querySelector('#tabs .tab'), 'page halts for resident');
  } },
  'staff residents': { html: 'staff/residents.html', uid: 's-1', async check(t, log) {
    t.eq($$('#rows tr').length, 2, 'two accounts to approve');
    click($('#rows tr[data-id="p-2"]')); await sleep(30);
    t.ok($('#id-box img'), 'ID photo loaded');
    click($('[data-act="approve"]')); await sleep(30);
    t.ok(log.some((l) => l.rpc === 'review_account' && l.args.p_id === 'p-2' && l.args.p_approve === true), 'approve calls rpc');
    click($('#rows tr[data-id="p-3"]')); await sleep(30);
    t.ok($('[data-act="approve"]').disabled, 'approve disabled without photo');
  } },
  'certificate print page': { html: 'staff/certificate.html', uid: 's-1', query: '?id=q3', async check(t) {
    t.eq(text('.cert-title'), 'Certificate of Indigency', 'title');
    t.ok(text('.cert-body').includes('MARIA SANTOS, 36 years old'), 'name and age');
    t.ok(text('.cert-body').includes('belongs to the indigent families'), 'indigency wording');
    t.ok(text('.cert-body').includes('for medical assistance purposes'), 'purpose phrase');
    t.ok(text('.cert-body').includes('7th day of December, 2026'), 'long date');
    t.ok($('.cert-qr svg'), 'QR drawn');
    t.ok(text('.cert-qr').includes('ABCD-EF12-3456'), 'code printed under QR');
    t.eq(text('.cert-sign .name'), 'Hon. Jose Reyes', 'captain name');
    t.ok(!$('#print').hidden, 'print button shown');
  } },
  'certificate page, none yet': { html: 'staff/certificate.html', uid: 's-1', query: '?id=q1', async check(t) {
    t.ok(text('#sheet').includes('No certificate yet'), 'explains');
  } },
  'reports': { html: 'staff/reports.html', uid: 's-1', async check(t) {
    $('#from').value = '2026-12-01'; $('#to').value = '2026-12-31';
    $('#range').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await sleep(30);
    t.eq($$('#report .figure b')[0].textContent, '4', 'total requests');
    t.ok($$('#report .bars .col').length === 31, 'one bar per day');
    t.ok(text('#report').includes('Average time to ready'), 'average shown');
    t.eq($$('#report tbody tr').length, 3, 'one row per certificate type');
  } },
  'users (admin)': { html: 'staff/users.html', uid: 'a-1', async check(t, log) {
    t.ok($(`select[data-user="a-1"]`).disabled, 'own role locked');
    const sel = $('select[data-user="s-1"]');
    sel.value = 'resident'; sel.dispatchEvent(new window.Event('change', { bubbles: true })); await sleep(30);
    t.ok(log.some((l) => l.rpc === 'set_user_role' && l.args.p_user === 's-1' && l.args.p_role === 'resident'), 'role change calls rpc');
  } },
  'users blocked for staff': { html: 'staff/users.html', uid: 's-1', async check(t) {
    t.ok(!document.querySelector('#rows tr'), 'page halts for non-admin');
  } },
  'settings (admin)': { html: 'staff/settings.html', uid: 'a-1', async check(t, log) {
    t.eq($('#barangay_name').value, 'Poblacion', 'form filled');
    $('#captain_name').value = 'Hon. New Captain';
    $('#settings-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); await sleep(40);
    const up = log.find((l) => l.table === 'settings' && l.mode === 'update');
    t.ok(up && up.payload.captain_name === 'Hon. New Captain' && up.payload.validity_days === 180, 'update payload');
  } },
};

// ---------- Runner ----------
async function runOne(name) {
  const sc = SCENARIOS[name];
  const html = fs.readFileSync(path.join(ROOT, sc.html), 'utf8');
  const page = html.match(/<script type="module" src="([^"]+)"/)?.[1];
  const dom = new JSDOM(html, { url: `http://localhost/${sc.html.replace(/index\.html$/, '')}${sc.query || ''}`, pretendToBeVisual: true, runScripts: 'outside-only' });
  const w = dom.window;
  const log = [];
  w.supabase = { createClient: () => makeClient(sc.uid, log) };
  w.eval(fs.readFileSync(path.join(ROOT, 'assets/js/vendor/qrcode.js'), 'utf8'));
  w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  w.HTMLDialogElement.prototype.close = function (v) { this.removeAttribute('open'); if (v !== undefined) this.returnValue = v; this.dispatchEvent(new w.Event('close')); };
  w.confirm = () => true;
  w.scrollTo = () => {};
  Object.assign(globalThis, { window: w, document: w.document, location: w.location, history: w.history, sessionStorage: w.sessionStorage, confirm: w.confirm, FormData: w.FormData, Blob: w.Blob });
  globalThis.document.$ = undefined;
  Object.assign(globalThis, { $, $$, text, click, type, sleep, log });

  const errors = [];
  process.on('unhandledRejection', (e) => errors.push(`unhandled rejection: ${e?.stack || e}`));
  w.addEventListener('error', (e) => errors.push(`page error: ${e.error?.stack || e.message}`));

  const results = [];
  const t = {
    ok: (cond, msg) => results.push([!!cond, msg]),
    eq: (a, b, msg) => results.push([a === b, `${msg} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`]),
  };
  try {
    // Pages that redirect never finish loading, so do not wait for them forever.
    await Promise.race([import(pathToFileURL(path.join(ROOT, page.replace(/^\//, ''))).href), sleep(150)]);
    await sleep(60);
    await sc.check(t, log);
  } catch (e) {
    results.push([false, `threw: ${e.stack}`]);
  }
  await sleep(30);
  errors.forEach((e) => results.push([false, e]));
  const bad = results.filter(([ok]) => !ok);
  console.log(JSON.stringify({ name, passed: results.length - bad.length, failed: bad.map(([, m]) => m) }));
  process.exit(0);
}

const arg = process.argv[2];
if (arg) {
  await runOne(arg);
} else {
  let pass = 0, fail = 0;
  for (const name of Object.keys(SCENARIOS)) {
    let out;
    try {
      out = execFileSync(process.execPath, [fileURLToPath(import.meta.url), name], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n').pop();
    } catch (e) { out = JSON.stringify({ name, passed: 0, failed: [`process crashed: ${String(e.stdout || e.message).slice(-400)}`] }); }
    const r = JSON.parse(out);
    pass += r.passed; fail += r.failed.length;
    console.log(`${r.failed.length ? 'FAIL' : 'ok  '} ${name} (${r.passed} checks)`);
    r.failed.forEach((m) => console.log(`       - ${m}`));
  }
  console.log(`\nchecks passed: ${pass}  failed: ${fail}`);
  process.exit(fail ? 1 : 0);
}
