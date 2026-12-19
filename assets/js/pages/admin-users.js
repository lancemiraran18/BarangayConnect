import { db } from '../lib/supabase.js';
import { guard } from '../lib/auth.js';
import { rpc, fetchAll } from '../lib/data.js';
import { mountShell, badge, toast, toastError, $ } from '../lib/ui.js';
import { ACCOUNT_STATUS, esc } from '../lib/format.js';

const profile = await guard('admin');
await mountShell({ profile });

const ROLES = { resident: 'Resident', staff: 'Staff', admin: 'Admin' };
let rows = [];

function render() {
  const q = $('#q').value.trim().toLowerCase();
  const role = $('#role-filter').value;
  const list = rows.filter((r) => (!role || r.role === role) &&
    (!q || [r.full_name, r.email].some((v) => String(v || '').toLowerCase().includes(q))));

  $('#rows').innerHTML = list.map((r) => `
    <tr>
      <td data-label="Name">${esc(r.full_name || '-')}</td>
      <td data-label="Email">${esc(r.email)}</td>
      <td data-label="Account">${badge(ACCOUNT_STATUS, r.status)}</td>
      <td data-label="Role">
        <label class="sr-only" for="role-${r.id}">Role for ${esc(r.full_name || r.email)}</label>
        <select id="role-${r.id}" data-user="${r.id}" data-current="${r.role}" style="width:auto"${r.id === profile.id ? ' disabled title="You cannot change your own role"' : ''}>
          ${Object.entries(ROLES).map(([k, label]) => `<option value="${k}"${k === r.role ? ' selected' : ''}>${label}</option>`).join('')}
        </select>
      </td>
    </tr>`).join('');
  $('.table').hidden = list.length === 0;
  $('#empty').hidden = list.length > 0;
}

async function load() {
  try {
    rows = await fetchAll(() => db.from('profiles')
      .select('id, email, full_name, role, status').order('created_at', { ascending: false }).order('id'));
    render();
  } catch (err) {
    toastError(err);
  }
}

$('#rows').addEventListener('change', async (e) => {
  const select = e.target.closest('select[data-user]');
  if (!select) return;
  const user = rows.find((r) => r.id === select.dataset.user);
  const role = select.value;
  if (role === 'admin' && !confirm(`Make ${user.full_name || user.email} an admin? Admins can manage users and settings.`)) {
    select.value = select.dataset.current;
    return;
  }
  try {
    await rpc('set_user_role', { p_user: user.id, p_role: role });
    toast(`${user.full_name || user.email} is now ${ROLES[role].toLowerCase()}.`);
    await load();
  } catch (err) {
    select.value = select.dataset.current;
    toastError(err);
  }
});

$('#q').addEventListener('input', render);
$('#role-filter').addEventListener('change', render);
await load();
