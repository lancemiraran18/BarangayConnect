import { mountShell, $ } from '../lib/ui.js';
import { getSettings } from '../lib/data.js';
import { qrSvg, verifyUrl } from '../lib/qr.js';

await mountShell();

const settings = await getSettings();
$('#sample-brgy').textContent = `Barangay ${settings.barangay_name}`;
$('#validity').textContent = settings.validity_days;
$('#sample-qr').innerHTML = qrSvg(verifyUrl(), 'Sample QR code');

// Sections slide in as they scroll into view. Without IntersectionObserver everything just shows.
if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const seen = new IntersectionObserver((entries) => entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add('in');
    seen.unobserve(entry.target);
    // Once it has settled, hand the element back to its normal hover styles.
    setTimeout(() => entry.target.classList.remove('rv', 'in'), 1300);
  }), { threshold: 0.15 });
  document.querySelectorAll('.section > h2, .steps li, .type, .two-col > div, .verify-band, .faq details').forEach((el, i) => {
    el.classList.add('rv');
    el.style.setProperty('--d', `${(i % 4) * 80}ms`);
    seen.observe(el);
  });
}

$('#verify-form').addEventListener('submit', (e) => {
  e.preventDefault();
  location.href = `/verify.html?c=${encodeURIComponent($('#code').value.trim())}`;
});
