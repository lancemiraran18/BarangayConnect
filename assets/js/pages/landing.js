import { mountShell, $ } from '../lib/ui.js';
import { getSettings } from '../lib/data.js';
import { qrSvg, verifyUrl } from '../lib/qr.js';

await mountShell();

const settings = await getSettings();
$('#sample-brgy').textContent = `Barangay ${settings.barangay_name}`;
$('#validity').textContent = settings.validity_days;
$('#sample-qr').innerHTML = qrSvg(verifyUrl(), 'Sample QR code');

$('#verify-form').addEventListener('submit', (e) => {
  e.preventDefault();
  location.href = `/verify.html?c=${encodeURIComponent($('#code').value.trim())}`;
});
