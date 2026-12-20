// Labels, formatting helpers, and input checks shared by all pages.

export const TYPES = {
  residency: { label: 'Certificate of Residency', short: 'Residency', blurb: 'Proof that you live in the barangay.' },
  indigency: { label: 'Certificate of Indigency', short: 'Indigency', blurb: 'For medical, school, and other assistance programs.' },
  clearance: { label: 'Barangay Clearance', short: 'Clearance', blurb: 'For employment, business, and ID applications.' },
};

export const REQUEST_STATUS = {
  pending:   { label: 'Pending review',   tone: 'warn' },
  approved:  { label: 'Approved',         tone: 'info' },
  ready:     { label: 'Ready for pickup', tone: 'ok' },
  released:  { label: 'Released',         tone: 'muted' },
  rejected:  { label: 'Rejected',         tone: 'bad' },
  cancelled: { label: 'Cancelled',        tone: 'muted' },
};

export const ACCOUNT_STATUS = {
  pending:  { label: 'Awaiting approval', tone: 'warn' },
  approved: { label: 'Approved',          tone: 'ok' },
  rejected: { label: 'Rejected',          tone: 'bad' },
};

export const ID_TYPES = {
  national: 'PhilSys National ID',
  drivers: "Driver's license",
  umid: 'UMID',
  passport: 'Passport',
  voters: "Voter's ID",
  postal: 'Postal ID',
  prc: 'PRC ID',
  senior: 'Senior Citizen ID',
  pwd: 'PWD ID',
  barangay: 'Barangay ID',
  other: 'Other government ID',
};

// A passport is one page, so it needs no back photo.
export const idComplete = (p) => !!p && !!p.id_type && !!p.id_front_path && (p.id_type === 'passport' || !!p.id_back_path);

export const PURPOSES = {
  residency: ['Employment', 'School enrollment', 'Government ID or passport', 'Bank or loan application', 'Business permit', 'Other'],
  indigency: ['Medical assistance', 'Educational assistance', 'Burial assistance', 'Legal assistance', 'Other financial or social assistance', 'Other'],
  clearance: ['Employment', 'Business permit', 'Government ID or passport', 'Travel or abroad', 'Firearm or security license', 'Other'],
};

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Date-only values (YYYY-MM-DD) are read as local dates so they never shift a day.
const toDate = (v) => (typeof v === 'string' && v.length === 10 ? new Date(`${v}T00:00:00`) : new Date(v));

export const fmtDate = (v) =>
  v ? new Intl.DateTimeFormat('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }).format(toDate(v)) : '-';

export const fmtDateTime = (v) =>
  v ? new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short' }).format(toDate(v)) : '-';

// "just now", "5 min ago", "3 hours ago", "2 days ago", then the plain date.
export function ago(v) {
  const sec = (Date.now() - new Date(v)) / 1000;
  if (sec < 60) return 'just now';
  if (sec < 3600) return `${Math.floor(sec / 60)} min ago`;
  if (sec < 86400) { const h = Math.floor(sec / 3600); return `${h} hour${h === 1 ? '' : 's'} ago`; }
  const d = Math.floor(sec / 86400);
  return d < 14 ? `${d} day${d === 1 ? '' : 's'} ago` : fmtDate(v);
}

export function ageOn(birthdate, on = new Date()) {
  if (!birthdate) return null;
  const b = toDate(birthdate);
  const d = toDate(on);
  let age = d.getFullYear() - b.getFullYear();
  if (d.getMonth() < b.getMonth() || (d.getMonth() === b.getMonth() && d.getDate() < b.getDate())) age -= 1;
  return age;
}

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

// "18th day of December, 2026"
export function longDate(v) {
  const d = toDate(v);
  const month = new Intl.DateTimeFormat('en-PH', { month: 'long' }).format(d);
  return `${ordinal(d.getDate())} day of ${month}, ${d.getFullYear()}`;
}

// "A1B2C3D4E5F6" -> "A1B2-C3D4-E5F6"
export const formatCode = (code) => (code || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().match(/.{1,4}/g)?.join('-') ?? '';

// Accepts 09171234567, 0917 123 4567, +639171234567, 639171234567. Returns 09XXXXXXXXX or null.
export function normalizePhone(v) {
  let p = String(v || '').replace(/[\s\-()]/g, '');
  if (p.startsWith('+63')) p = `0${p.slice(3)}`;
  else if (p.startsWith('63') && p.length === 12) p = `0${p.slice(2)}`;
  return /^09\d{9}$/.test(p) ? p : null;
}

export function friendly(err) {
  const m = (err && err.message) || String(err);
  const code = (err && err.code) || '';
  const both = `${m} ${code}`;
  if (/one_open_request_per_type/.test(m)) return 'You already have an open request for this certificate.';
  if (/invalid login credentials|invalid_credentials/i.test(both)) return 'The email or password is not correct.';
  if (/email not confirmed|email_not_confirmed/i.test(both)) return 'This email has not been confirmed yet. If no confirmation email arrives, ask the site administrator to confirm it.';
  if (/rate limit|over_email_send|over_request_rate/i.test(both)) return 'Too many emails were sent just now. Please try again in an hour, or ask the barangay office for help.';
  if (/email address not authorized/i.test(both)) return 'The site cannot send email to this address yet. Ask the site administrator to turn off email confirmation.';
  if (/already (been )?registered|user_already_exists/i.test(both)) return 'This email is already registered. Log in instead.';
  if (/weak_password|password should be/i.test(both)) return 'Choose a stronger password of at least 8 characters.';
  if (/invalid api key|no api key/i.test(both)) return 'The site is not connected to Supabase correctly. The administrator should check assets/js/config.js.';
  if (/row-level security|permission denied/i.test(m)) return 'You are not allowed to do that.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Cannot reach the server. Check your internet connection.';
  return m;
}
