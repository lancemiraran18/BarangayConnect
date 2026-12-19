// Who is signed in, and keeping people on the pages their role may use.
import { db } from './supabase.js';

// Reads the signed-in person's profile. A login that has no profile (made before the database was
// set up) asks the database to create its default one, then reads again.
export async function loadProfile() {
  const { data: { session } } = await db.auth.getSession();
  if (!session) return { profile: null, error: null };
  const read = () => db.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
  let { data, error } = await read();
  if (!data && !error) {
    await db.rpc('ensure_profile'); // fails quietly if schema.sql has not been updated yet
    ({ data, error } = await read());
  }
  return { profile: data, error };
}

export async function currentProfile() {
  return (await loadProfile()).profile;
}

export const isStaff = (p) => !!p && ['staff', 'admin'].includes(p.role) && p.status === 'approved';
export const isAdmin = (p) => !!p && p.role === 'admin' && p.status === 'approved';
export const homeFor = (p) => (isAdmin(p) ? '/admin/' : isStaff(p) ? '/staff/' : '/resident/');

// May this person open this path? Used to honor ?next= after login.
export const canOpen = (p, path) =>
  (path.startsWith('/resident/') && !isStaff(p)) || (path.startsWith('/staff/') && isStaff(p)) || (path.startsWith('/admin/') && isAdmin(p));

// area: 'resident' | 'staff' | 'admin'. Returns the profile, or redirects and never resolves.
// approved: also require an approved account (used by pages that create requests).
export async function guard(area, { approved = false } = {}) {
  const p = await currentProfile();
  if (!p) {
    location.replace(`/login.html?next=${encodeURIComponent(location.pathname)}`);
    return new Promise(() => {});
  }
  const allowed = area === 'admin' ? isAdmin(p) : area === 'staff' ? isStaff(p) : !isStaff(p);
  if (!allowed || (approved && p.status !== 'approved')) {
    location.replace(allowed ? '/resident/' : homeFor(p));
    return new Promise(() => {});
  }
  return p;
}

export async function signOut() {
  await db.auth.signOut();
  location.href = '/login.html';
}
