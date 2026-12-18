import { db } from '../lib/supabase.js';
import { guard } from '../lib/auth.js';
import { getSettings } from '../lib/data.js';
import { mountShell, busy, toast, toastError, $ } from '../lib/ui.js';
import { esc } from '../lib/format.js';

const profile = await guard('admin');
await mountShell({ profile });

const form = $('#settings-form');
let settings = await getSettings(true);
let logoUrl = settings.logo_url;

const FIELDS = ['barangay_name', 'municipality', 'province', 'captain_name', 'hall_address', 'contact_phone', 'validity_days'];
FIELDS.forEach((name) => { form.elements[name].value = settings[name] ?? ''; });

function showLogo() {
  $('#logo-preview').innerHTML = logoUrl ? `<img src="${esc(logoUrl)}" alt="Current logo" width="96" height="96" style="object-fit:contain;border:1px solid var(--line);border-radius:6px;padding:4px;background:#fff">` : '';
  $('#remove-logo').hidden = !logoUrl;
}
showLogo();

$('#remove-logo').addEventListener('click', () => { logoUrl = null; form.elements.logo.value = ''; showLogo(); });

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const values = Object.fromEntries(FIELDS.map((name) => [name, String(form.elements[name].value).trim()]));
  const days = Number(values.validity_days);
  if (!values.barangay_name || !values.municipality || !values.province || !values.captain_name) {
    return toast('Fill in the barangay, municipality, province, and Punong Barangay.', 'warn');
  }
  if (!Number.isInteger(days) || days < 1 || days > 3650) return toast('Validity must be a whole number of days from 1 to 3650.', 'warn');

  await busy($('button[type="submit"]', form), async () => {
    try {
      const file = form.elements.logo.files[0];
      if (file) {
        if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 2 * 1024 * 1024) throw new Error('Use a JPG, PNG, or WebP image up to 2 MB.');
        const path = `logo-${Date.now()}.${file.type.split('/')[1].replace('jpeg', 'jpg')}`;
        const up = await db.storage.from('branding').upload(path, file, { contentType: file.type });
        if (up.error) throw up.error;
        logoUrl = db.storage.from('branding').getPublicUrl(path).data.publicUrl;
      }
      const { error } = await db.from('settings')
        .update({ ...values, validity_days: days, logo_url: logoUrl, updated_at: new Date().toISOString() }).eq('id', 1);
      if (error) throw error;
      settings = await getSettings(true);
      form.elements.logo.value = '';
      showLogo();
      toast('Settings saved.');
    } catch (err) {
      toastError(err);
    }
  });
});
