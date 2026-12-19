// Who is signed in, and keeping people on the pages their role may use.
import { db } from './supabase.js';

export async function currentProfile() {
  const { data: { session } } = await db.auth.getSession();
  if (!session) return null;
  const { data } = await db.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
  return data;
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
