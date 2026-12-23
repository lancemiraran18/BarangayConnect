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
  address: 'Purok 3, Sample Street', phone: '09171234567', id_type: 'national', id_front_path: `${id}/front.jpg`, id_back_path: `${id}/back.jpg`, role, status,
  reject_reason: null, created_at: '2026-12-01T08:00:00Z', ...extra,
});
const maria = person('r-1', 'resident', 'approved', { full_name: 'Maria Santos' });
const fixtures = {
  settings: [{ id: 1, barangay_name: 'Poblacion', municipality: 'Sample Town', province: 'Sample Province', captain_name: 'Hon. Jose Reyes', hall_address: 'Rizal St.', contact_phone: '0917 000 0000', validity_days: 180, logo_url: null }],
  profiles: [
    maria,
    person('p-2', 'resident', 'pending', { full_name: 'Juan Dela Cruz' }),
    person('p-3', 'resident', 'pending', { full_name: 'No Photo', id_type: null, id_front_path: null, id_back_path: null }),
    person('p-4', 'resident', 'rejected', { full_name: 'Rejected One', reject_reason: 'ID is blurry' }),
    person('p-5', 'resident', 'pending', { full_name: 'Passport Holder', id_type: 'passport', id_back_path: null }),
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
function makeClient(uid, log, opts = {}) {
  const table = (name) => {
    const st = { filters: [], single: false, mode: 'select', payload: null, range: null, limit: null };
    const run = () => {
      log.push({ table: name, mode: st.mode, payload: st.payload });
      if (name === 'profiles' && opts.profileError) return { data: null, error: opts.profileError };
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
      signInWithPassword: async () => ({ error: opts.signInError || null }),
      signUp: async (a) => { log.push({ signUp: a }); return { data: { user: { id: 'new', identities: [{}] }, session: null }, error: opts.signUpError || null }; },
      signOut: async () => {},
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      resetPasswordForEmail: async (email, opts) => { log.push({ reset: email, opts }); return { error: null }; },
      updateUser: async (a) => { log.push({ updateUser: a }); return { error: null }; },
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
    t.ok($('.flag-strip'), 'flag strip drawn');
    t.ok($('#sample-qr svg'), 'sample QR drawn');
    t.eq(text('#sample-brgy'), 'Barangay Poblacion', 'barangay name on sample');
    t.eq(text('#validity'), '180', 'validity days from settings');
    t.ok(text('#foot').includes('Rizal St.'), 'footer shows hall address');
  } },
  'login page': { html: 'login.html', uid: null, async check(t, log) {
    t.eq(text('#side-brgy'), 'Barangay Poblacion', 'side panel names the barangay');
    $('#login').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await sleep(20);
    t.ok(!$('#login-error').hidden, 'empty submit shows a message');
    click($('.pw button'));
    t.eq($('#password').type, 'text', 'show password works');
    t.ok($('#forgot').hidden, 'forgot form starts hidden');
    click($('#forgot-toggle'));
    t.ok(!$('#forgot').hidden, 'forgot form opens');
    $('#forgot-email').value = 'someone@test.ph';
    $('#forgot').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await sleep(30);
    const sent = log.find((l) => l.reset);
    t.ok(sent && sent.reset === 'someone@test.ph' && sent.opts.redirectTo.endsWith('/reset-password.html'), 'reset link requested with the right redirect');
    t.ok(!$('#forgot-done').hidden, 'confirmation shown');
  } },
  'login: email not confirmed': { html: 'login.html', uid: null, signInError: { message: 'Email not confirmed', code: 'email_not_confirmed' }, async check(t) {
    $('#email').value = 'a@test.ph'; $('#password').value = 'Secret123';
    $('#login').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); await sleep(30);
    t.ok(text('#login-error').includes('has not been confirmed'), 'says the email is unconfirmed');
  } },
  'login: wrong password': { html: 'login.html', uid: null, signInError: { message: 'Invalid login credentials', code: 'invalid_credentials' }, async check(t) {
    $('#email').value = 'a@test.ph'; $('#password').value = 'Wrong1234';
    $('#login').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); await sleep(30);
    t.ok(text('#login-error').includes('not correct'), 'says the password is wrong');
  } },
  'login: bad API key': { html: 'login.html', uid: null, signInError: { message: 'Invalid API key' }, async check(t) {
    $('#email').value = 'a@test.ph'; $('#password').value = 'Secret123';
    $('#login').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); await sleep(30);
    t.ok(text('#login-error').includes('config.js'), 'points at the config file');
  } },
  'login: no profile and repair fails': { html: 'login.html', uid: 'ghost', async check(t, log) {
    $('#email').value = 'a@test.ph'; $('#password').value = 'Secret123';
    $('#login').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); await sleep(40);
    t.ok(log.some((l) => l.rpc === 'ensure_profile'), 'asks the database to create the missing profile');
    t.ok(text('#login-error').includes('has no profile yet'), 'explains the missing profile');
    t.ok(text('#login-error').includes('schema.sql'), 'tells the administrator what to run');
  } },
  'login: profile cannot be read': { html: 'login.html', uid: 'r-1', profileError: { message: 'permission denied for table profiles' }, async check(t) {
    $('#email').value = 'a@test.ph'; $('#password').value = 'Secret123';
    $('#login').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); await sleep(40);
    t.ok(text('#login-error').includes('could not be read') && text('#login-error').includes('permission denied'), 'shows the real database error');
  } },
  'register: email limit hit': { html: 'register.html', uid: null, signUpError: { message: 'email rate limit exceeded', code: 'over_email_send_rate_limit' }, async check(t, log) {
    const set = (id, v) => { $(id).value = v; };
    set('#email', 'new@test.ph'); set('#password', 'LongEnough1'); set('#confirm', 'LongEnough1');
    set('#full_name', 'Juan Dela Cruz'); set('#birthdate', '1990-01-01'); set('#sex', 'Male');
    set('#purok', '1'); set('#street', 'Main Street'); set('#phone', '09171234567'); $('#consent').checked = true;
    const national = document.querySelector('input[name="id_type"][value="national"]');
    national.checked = true; national.dispatchEvent(new window.Event('change', { bubbles: true }));
    for (const side of ['front', 'back']) {
      const input = document.querySelector(`#id-${side}`);
      Object.defineProperty(input, 'files', { value: [new window.File(['x'], `${side}.jpg`, { type: 'image/jpeg' })], configurable: true });
      input.dispatchEvent(new window.Event('change', { bubbles: true }));
    }
    $('#register').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); await sleep(40);
    t.ok(log.some((l) => l.signUp && l.signUp.email === 'new@test.ph'), 'sign-up was sent');
    t.eq(log.find((l) => l.signUp)?.signUp.options.data.address, 'Purok 1, Main Street', 'purok saved inside the address');
    t.ok(text('#form-error').includes('Too many emails'), 'explains the email limit in plain words');
    t.ok(!$('#done') || $('#done').hidden, 'does not claim the account was created');
  } },
  'register validation': { html: 'register.html', uid: null, async check(t, log) {
    t.ok($('#full_name') && $('#phone') && $('#birthdate'), 'detail fields injected');
    $('#register').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await sleep(20);
    const shown = $$('.error-text').filter((e) => !e.hidden).map((e) => e.dataset.for);
    for (const f of ['full_name', 'birthdate', 'sex', 'purok', 'phone', 'email', 'password', 'id_type', 'id_front', 'id_back', 'consent']) t.ok(shown.includes(f), `error shown for ${f}`);
    t.ok(!log.some((l) => l.signUp), 'no sign-up sent while invalid');
    const { splitAddress, joinAddress } = await import('../assets/js/lib/forms.js');
    t.eq(joinAddress('2', 'purok 5, Mabini St.'), 'Purok 2, Mabini St.', 'typed purok does not override the chosen one');
    t.eq(JSON.stringify(splitAddress('12 Rizal St., Prk. 3')), '{"purok":"3","street":"12 Rizal St."}', 'old address splits for editing');
  } },
  'verify page, valid code': { html: 'verify.html', uid: null, query: '?c=abcd-ef12-3456', async check(t, log) {
    t.eq($('#code').value, 'ABCD-EF12-3456', 'code formatted in the box');
    t.ok(text('#result').includes('This certificate is valid'), 'valid result');
    t.ok(text('#result').includes('Maria Santos'), 'holder shown');
    t.ok(log.some((l) => l.rpc === 'verify_certificate' && l.args.p_code === 'abcd-ef12-3456'), 'rpc called with code');
  } },
  'walk-in: purok dropdown': { html: 'for-someone.html', uid: 's-1', async check(t, log) {
    const { PUROK_COUNT } = await import('../assets/js/config.js');
    t.eq($$('#purok option').length, PUROK_COUNT + 1, 'one option per purok plus the prompt');
    const set = (id, v) => { $(id).value = v; };
    set('#n', 'Walk In'); set('#b', '1960-01-01'); set('#s', 'Female'); set('#purok', '4'); set('#street', 'Mabini St.'); set('#p', 'Work');
    $('#f button[type="submit"]').click(); await sleep(40);
    const call = log.find((l) => l.rpc === 'file_for');
    t.eq(call?.args.p_address, 'Purok 4, Mabini St.', 'purok sent inside the address');
    t.ok(call && !('purok' in call.args) && !('street' in call.args), 'only database parameters sent');
  } },
  'register: ID picker': { html: 'register.html', uid: null, async check(t) {
    t.eq($$('.id-type').length, 11, 'eleven ID types to choose from');
    t.eq($$('.dz').length, 2, 'front and back drop zones');
    t.ok(!$('.dz[data-side="back"]').hidden, 'back shown for a normal ID');
    const passport = document.querySelector('input[name="id_type"][value="passport"]');
    passport.checked = true; passport.dispatchEvent(new window.Event('change', { bubbles: true }));
    t.ok($('.dz[data-side="back"]').hidden, 'back hidden for a passport');
    const national = document.querySelector('input[name="id_type"][value="national"]');
    national.checked = true; national.dispatchEvent(new window.Event('change', { bubbles: true }));
    t.ok(!$('.dz[data-side="back"]').hidden, 'back returns for another type');
    const pick = (side, file) => {
      const input = document.querySelector(`#id-${side}`);
      Object.defineProperty(input, 'files', { value: [file], configurable: true });
      input.dispatchEvent(new window.Event('change', { bubbles: true }));
    };
    pick('front', new window.File(['x'], 'front.jpg', { type: 'image/jpeg' }));
    t.ok($('.dz[data-side="front"]').classList.contains('has'), 'front preview shown');
    t.ok(text('.dz[data-side="front"] .dz-name').includes('front.jpg'), 'file name shown');
    pick('back', new window.File(['x'], 'notes.pdf', { type: 'application/pdf' }));
    t.ok(!$('.dz[data-side="back"] .error-text').hidden, 'a PDF is refused');
    t.ok(!$('.dz[data-side="back"]').classList.contains('has'), 'refused file is not kept');
    pick('back', new window.File(['x'], 'back.png', { type: 'image/png' }));
    t.ok($('.dz[data-side="back"]').classList.contains('has'), 'back preview shown');
    click($('.dz[data-side="front"] [data-act="remove"]'));
    t.ok(!$('.dz[data-side="front"]').classList.contains('has'), 'remove clears the front');
  } },
  'routing rules': { html: 'index.html', uid: null, async check(t) {
    const { homeFor, canOpen, isStaff, isAdmin } = await import(pathToFileURL(path.join(ROOT, 'assets/js/lib/auth.js')).href);
    const admin = { role: 'admin', status: 'approved' };
    const staff = { role: 'staff', status: 'approved' };
    const resident = { role: 'resident', status: 'approved' };
    const pendingStaff = { role: 'staff', status: 'pending' };
    t.eq(homeFor(admin), '/admin/', 'admin lands on the admin overview');
    t.eq(homeFor(staff), '/staff/', 'staff land on the queue');
    t.eq(homeFor(resident), '/resident/', 'resident lands on their requests');
    t.eq(homeFor(pendingStaff), '/resident/', 'unapproved staff are treated as residents');
    t.ok(canOpen(admin, '/staff/reports.html') && canOpen(admin, '/admin/users.html'), 'admin can open staff and admin pages');
    t.ok(!canOpen(staff, '/admin/users.html'), 'staff cannot open admin pages');
    t.ok(!canOpen(resident, '/staff/') && canOpen(resident, '/resident/'), 'resident stays in their area');
    t.ok(isStaff(admin) && isAdmin(admin) && !isAdmin(staff), 'role checks');
  } },
  'admin overview': { html: 'admin/index.html', uid: 'a-1', async check(t) {
    await sleep(60);
    t.eq($$('#desk .desk-item b').map((e) => e.textContent).join(','), '3,2,1,1', 'counts: accounts, to review, ready, staff');
    t.ok(text('#checklist').includes('Barangay details'), 'checklist shown');
    t.eq($$('#checklist li.done').length, 3, 'details, staff, and texts are done');
    t.ok(text('#checklist').includes('Working. The last text was sent'), 'SMS state from the log');
    t.eq($$('#recent tr').length, 4, 'latest requests listed');
    t.ok($('#shell a[href="/admin/"][aria-current="page"]'), 'Overview highlighted');
    t.ok($('#shell a[href="/admin/users.html"]') && $('#shell a[href="/admin/settings.html"]'), 'admin links in the header');
  } },
  'admin blocked for staff': { html: 'admin/index.html', uid: 's-1', async check(t) {
    t.ok(!document.querySelector('#checklist li'), 'page halts for non-admin');
  } },
  'mobile menu': { html: 'staff/index.html', uid: 's-1', async check(t) {
    const btn = $('#menu-btn');
    t.ok(btn && btn.getAttribute('aria-expanded') === 'false', 'menu button starts closed');
    click(btn);
    t.ok($('#main-nav').classList.contains('open') && btn.getAttribute('aria-expanded') === 'true', 'menu opens');
    t.ok($('#signout-nav') && $('.nav-extra[href="/account.html"]'), 'account and sign out are inside the menu');
    click(btn);
    t.ok(!$('#main-nav').classList.contains('open'), 'menu closes');
  } },
  'resident home, approved': { html: 'resident/index.html', uid: 'r-1', async check(t, log) {
    t.ok(text('#hello').startsWith('Magandang'), 'greeting');
    t.ok(text('#hello').includes('Person r-1') || text('#hello').includes('Maria') , 'greeting uses first name');
    t.ok(!$('#requests').hidden, 'requests shown');
    t.eq($$('#stubs .stub').length, 3, 'opens on in-progress (3)');
    t.ok($('.next-step.is-ready'), 'ready banner shown');
    t.ok(text('.next-step').includes('Certificate of Indigency is ready'), 'banner names the certificate');
    t.eq($$('.stub.is-ready .track li.done').length, 3, 'ready request has 3 steps done');
    t.ok(text('.stub-no').length > 0 && $('.stub-no b').textContent === '00001', 'serial number shown on the stub');
    click($$('#tabs .tab')[3]); // All
    t.eq($$('#stubs .stub').length, 4, 'all tab shows 4');
    t.ok(text('#stubs').includes('Address not in barangay'), 'reject reason shown');
    click($('[data-cancel]'));
    await sleep(30);
    t.ok(log.some((l) => l.rpc === 'cancel_request' && l.args.p_id === 'q1'), 'cancel calls rpc');
  } },
  'resident home, no ID photo': { html: 'resident/index.html', uid: 'p-3', async check(t) {
    t.ok($('#account-form'), 'upload form shown');
    t.ok($('#requests').hidden, 'requests hidden');
    t.ok($('#id-picker .id-types') && $$('.dz').length === 2, 'ID picker shown');
    t.ok(text('#account').includes('Add your ID photos'), 'explains what to do');
  } },
  'resident home, rejected': { html: 'resident/index.html', uid: 'p-4', async check(t) {
    t.ok(text('#account').includes('ID is blurry'), 'reason shown');
    t.ok($('#account-form #full_name'), 'details editable');
    t.eq($('#full_name').value, 'Rejected One', 'details prefilled');
    t.eq($$('.dz.has').length, 2, 'earlier photos shown');
    t.ok(document.querySelector('input[name="id_type"][value="national"]').checked, 'earlier ID type selected');
  } },
  'resident home, waiting': { html: 'resident/index.html', uid: 'p-2', async check(t) {
    t.ok(text('#account').includes('Waiting for staff approval'), 'waiting notice');
    t.ok($('#requests').hidden, 'cannot create requests yet');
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
    t.eq($$('#desk .desk-item b').map((e) => e.textContent).join(','), '2,0,1,0', 'desk counts');
    click($$('#desk .desk-item')[2]);
    t.eq($$('#rows tr').length, 1, 'desk button switches to the ready list');
    click($$('#desk .desk-item')[0]);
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
    t.eq($$('#rows tr').length, 3, 'three accounts to approve');
    click($('#rows tr[data-id="p-2"]')); await sleep(30);
    t.eq($$('#id-box .id-pair img').length, 2, 'front and back loaded');
    t.ok(text('#id-box').includes('PhilSys National ID'), 'ID type named');
    click($('[data-act="approve"]')); await sleep(30);
    t.ok(log.some((l) => l.rpc === 'review_account' && l.args.p_id === 'p-2' && l.args.p_approve === true), 'approve calls rpc');
    click($('#rows tr[data-id="p-3"]')); await sleep(30);
    t.ok($('[data-act="approve"]').disabled, 'approve disabled without photos');
    click($('#rows tr[data-id="p-5"]')); await sleep(30);
    t.eq($$('#id-box .id-pair img').length, 1, 'passport shows one photo');
    t.ok(!$('[data-act="approve"]').disabled, 'passport can be approved with the front only');
  } },
  'staff queue, wide screen': { html: 'staff/index.html', uid: 's-1', wide: true, snapAfter: true, async check(t) {
    click($('#rows tr[data-id="q1"]')); await sleep(30);
    t.ok($('#pane .dialog-head') && text('#pane').includes('Maria Santos'), 'details appear in the side pane');
    t.ok(!$('#detail').open, 'no dialog on a wide screen');
    t.ok($('#rows tr[data-id="q1"]').classList.contains('selected'), 'selected row highlighted');
    click($('#pane [data-act="reject"]')); await sleep(10);
    t.ok(text('#pane').includes('Maria Santos'), 'pane stays open while reason is asked');
  } },
  'reset password, from email link': { html: 'reset-password.html', uid: 'r-1', query: '#access_token=abc&type=recovery', async check(t, log) {
    t.ok(!$('#reset').hidden, 'form shown');
    $('#password').value = 'short'; $('#confirm').value = 'short2';
    $('#reset').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); await sleep(20);
    t.ok(!$('[data-for="password"]').hidden && !$('[data-for="confirm"]').hidden, 'both problems shown');
    t.ok(!log.some((l) => l.updateUser), 'nothing saved while invalid');
    $('#password').value = 'LongEnough1'; $('#confirm').value = 'LongEnough1';
    $('#reset').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); await sleep(30);
    t.ok(log.some((l) => l.updateUser && l.updateUser.password === 'LongEnough1'), 'password saved');
  } },
  'reset password, no link': { html: 'reset-password.html', uid: null, async check(t) {
    await sleep(3000);
    t.ok($('#reset').hidden, 'form stays hidden');
    t.ok(text('#state').includes('not valid or has expired'), 'explains the link problem');
  } },
  'account page': { html: 'account.html', uid: 's-1', async check(t, log) {
    t.ok(text('#facts').includes('Staff One') && text('#facts').includes('Barangay staff'), 'details shown');
    $('#password').value = 'LongEnough1'; $('#confirm').value = 'different';
    $('#password-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); await sleep(20);
    t.ok(!$('[data-for="confirm"]').hidden, 'mismatch caught');
    $('#confirm').value = 'LongEnough1';
    $('#password-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); await sleep(30);
    t.ok(log.some((l) => l.updateUser && l.updateUser.password === 'LongEnough1'), 'password changed');
  } },
  'account page needs login': { html: 'account.html', uid: null, async check(t) {
    t.ok(!document.querySelector('#facts dt'), 'nothing shown to visitors');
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
  'users (admin)': { html: 'admin/users.html', uid: 'a-1', async check(t, log) {
    t.ok($(`select[data-user="a-1"]`).disabled, 'own role locked');
    const sel = $('select[data-user="s-1"]');
    sel.value = 'resident'; sel.dispatchEvent(new window.Event('change', { bubbles: true })); await sleep(30);
    t.ok(log.some((l) => l.rpc === 'set_user_role' && l.args.p_user === 's-1' && l.args.p_role === 'resident'), 'role change calls rpc');
  } },
  'users blocked for staff': { html: 'admin/users.html', uid: 's-1', async check(t) {
    t.ok(!document.querySelector('#rows tr'), 'page halts for non-admin');
  } },
  'settings (admin)': { html: 'admin/settings.html', uid: 'a-1', async check(t, log) {
    t.eq($('#barangay_name').value, 'Poblacion', 'form filled');
    $('#captain_name').value = 'Hon. New Captain';
    $('#settings-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); await sleep(40);
    const up = log.find((l) => l.table === 'settings' && l.mode === 'update');
    t.ok(up && up.payload.captain_name === 'Hon. New Captain' && up.payload.validity_days === 180, 'update payload');
  } },
};

// ---------- Runner ----------
// With SNAP_DIR set, each page's final HTML is saved so it can be rendered to an image for a visual check.
function snapshot(name) {
  if (!process.env.SNAP_DIR) return;
  const html = `<!doctype html>${document.documentElement.outerHTML}`.replace(/(href|src)="\/assets\//g, `$1="file://${ROOT}/assets/`);
  fs.mkdirSync(process.env.SNAP_DIR, { recursive: true });
  fs.writeFileSync(path.join(process.env.SNAP_DIR, `${name.replace(/\W+/g, '-')}.html`), html);
}

async function runOne(name) {
  const sc = SCENARIOS[name];
  const html = fs.readFileSync(path.join(ROOT, sc.html), 'utf8');
  const page = html.match(/<script type="module" src="([^"]+)"/)?.[1];
  const dom = new JSDOM(html, { url: `http://localhost/${sc.html.replace(/index\.html$/, '')}${sc.query || ''}`, pretendToBeVisual: true, runScripts: 'outside-only' });
  const w = dom.window;
  const log = [];
  w.supabase = { createClient: () => makeClient(sc.uid, log, sc) };
  w.eval(fs.readFileSync(path.join(ROOT, 'assets/js/vendor/qrcode.js'), 'utf8'));
  w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  w.HTMLDialogElement.prototype.close = function (v) { this.removeAttribute('open'); if (v !== undefined) this.returnValue = v; this.dispatchEvent(new w.Event('close')); };
  w.matchMedia = (q) => ({ matches: /reduced-motion/.test(q) || !!sc.wide, addEventListener() {}, addListener() {} });
  w.confirm = () => true;
  globalThis.URL.createObjectURL = () => 'blob:mock';
  globalThis.URL.revokeObjectURL = () => {};
  w.scrollTo = () => {};
  Object.assign(globalThis, { window: w, document: w.document, location: w.location, history: w.history, sessionStorage: w.sessionStorage, confirm: w.confirm, FormData: w.FormData, Blob: w.Blob, matchMedia: w.matchMedia, Image: w.Image });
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
    if (!sc.snapAfter) snapshot(name);
    await sc.check(t, log);
    if (sc.snapAfter) snapshot(name);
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
