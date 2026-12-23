// The "about you" fields used by both registration and the resubmit form, plus their checks.
import { esc, normalizePhone } from './format.js';
import { PUROK_COUNT } from '../config.js';

const today = () => new Date().toISOString().slice(0, 10);
const err = (name) => `<p class="error-text" data-for="${name}" hidden></p>`;

// The purok is saved inside the address text ("Purok 2, Mabini St."): certificates and purok texts read it there.
const PUROK = /\b(?:purok|prk)\b\.?\s*0*(\d+)\b,?\s*/i;

export function splitAddress(address) {
  const text = String(address ?? '');
  const street = text.replace(new RegExp(PUROK, 'gi'), '').replace(/^[\s,]+|[\s,]+$/g, '');
  return { purok: PUROK.exec(text)?.[1] || '', street };
}

export const joinAddress = (purok, street) => [`Purok ${purok}`, splitAddress(street).street].filter(Boolean).join(', ');

export function addressFields(address) {
  const { purok, street } = splitAddress(address);
  const options = Array.from({ length: PUROK_COUNT }, (_, i) => String(i + 1))
    .map((n) => `<option value="${n}"${n === purok ? ' selected' : ''}>Purok ${n}</option>`).join('');
  return `
    <div class="grid-2">
      <div class="field">
        <label for="purok">Purok</label>
        <select id="purok" name="purok" required><option value="">Choose a purok</option>${options}</select>${err('purok')}
      </div>
      <div class="field">
        <label for="street">House number and street <span class="optional">Optional</span></label>
        <input id="street" name="street" type="text" autocomplete="street-address" maxlength="120" value="${esc(street)}">
        <p class="hint">You do not need to write the barangay name.</p>
      </div>
    </div>`;
}

export function detailFields(v = {}) {
  return `
    <div class="field">
      <label for="full_name">Full name</label>
      <input id="full_name" name="full_name" type="text" autocomplete="name" value="${esc(v.full_name)}" required>
      <p class="hint">First name, middle initial, and surname, as written on your ID.</p>${err('full_name')}
    </div>
    <div class="grid-2">
      <div class="field">
        <label for="birthdate">Date of birth</label>
        <input id="birthdate" name="birthdate" type="date" min="1900-01-01" max="${today()}" value="${esc(v.birthdate)}" required>${err('birthdate')}
      </div>
      <div class="field">
        <label for="sex">Sex</label>
        <select id="sex" name="sex" required>
          <option value="">Choose</option>
          <option${v.sex === 'Male' ? ' selected' : ''}>Male</option>
          <option${v.sex === 'Female' ? ' selected' : ''}>Female</option>
        </select>${err('sex')}
      </div>
    </div>
    ${addressFields(v.address)}
    <div class="field">
      <label for="phone">Mobile number</label>
      <input id="phone" name="phone" type="tel" inputmode="numeric" autocomplete="tel" placeholder="09171234567" value="${esc(v.phone)}" required>
      <p class="hint">We send a text message to this number when your certificate is ready.</p>${err('phone')}
    </div>`;
}

export function readDetails(form) {
  const data = new FormData(form);
  const get = (k) => String(data.get(k) ?? '').trim();
  const values = {
    full_name: get('full_name').replace(/\s+/g, ' '),
    birthdate: get('birthdate'),
    sex: get('sex'),
    address: get('purok') ? joinAddress(get('purok'), get('street')) : '',
    phone: normalizePhone(get('phone')),
  };
  const errors = {};
  if (values.full_name.split(' ').length < 2) errors.full_name = 'Enter your first name and surname.';
  if (!values.birthdate || values.birthdate > today()) errors.birthdate = 'Enter your date of birth.';
  if (!values.sex) errors.sex = 'Choose one.';
  if (!values.address) errors.purok = 'Choose your purok.';
  if (!values.phone) errors.phone = 'Enter an 11-digit mobile number, for example 09171234567.';
  return { values, errors };
}

// Shows each message under its field and moves focus to the first problem. Returns true if any.
export function showErrors(form, errors) {
  form.querySelectorAll('.error-text').forEach((el) => {
    const message = errors[el.dataset.for];
    el.textContent = message || '';
    el.hidden = !message;
  });
  form.querySelectorAll('[name]').forEach((el) => el.setAttribute('aria-invalid', errors[el.name] ? 'true' : 'false'));
  form.querySelector('[aria-invalid="true"]')?.focus();
  return Object.keys(errors).length > 0;
}

// "Show" and "Hide" buttons on password fields (markup: <div class="pw"><input><button type="button">Show</button></div>).
export function wirePasswordToggles(root = document) {
  root.querySelectorAll('.pw button').forEach((button) => {
    button.addEventListener('click', () => {
      const input = button.parentElement.querySelector('input');
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.textContent = show ? 'Hide' : 'Show';
      button.setAttribute('aria-pressed', String(show));
    });
  });
}

// A four-bar strength meter under every "new password" box.
const LEVELS = ['Too short', 'Weak', 'Okay', 'Good', 'Strong'];
export function wirePasswordMeters(root = document) {
  root.querySelectorAll('.pw input[name="password"][autocomplete="new-password"]').forEach((input) => {
    const meter = document.createElement('div');
    meter.className = 'meter';
    meter.hidden = true;
    meter.innerHTML = '<i></i><i></i><i></i><i></i><span aria-live="polite"></span>';
    input.closest('.pw').after(meter);
    input.addEventListener('input', () => {
      const v = input.value;
      const level = v.length < 8 ? 0 : Math.min(4, 1 + (v.length >= 12) + (/[a-z]/.test(v) && /[A-Z]/.test(v) && /\d/.test(v)) + /[^A-Za-z0-9]/.test(v));
      meter.hidden = !v;
      meter.dataset.level = String(level);
      meter.lastElementChild.textContent = LEVELS[level];
    });
  });
}
