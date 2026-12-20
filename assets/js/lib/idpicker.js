// "Choose your ID, then add the front and back" picker used on registration and on the resubmit form.
import { ID_TYPES, esc } from './format.js';
import { checkIdPhoto } from './data.js';

const FRONT_ART = '<svg viewBox="0 0 120 76" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><rect x="2" y="2" width="116" height="72" rx="9"/><rect x="12" y="16" width="30" height="36" rx="3"/><path d="M52 20h54M52 32h54M52 44h36M12 62h40" stroke-linecap="round"/></svg>';
const BACK_ART = '<svg viewBox="0 0 120 76" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><rect x="2" y="2" width="116" height="72" rx="9"/><path d="M3 14h114v14H3z" fill="currentColor" stroke="none"/><path d="M12 44h96M12 56h62" stroke-linecap="round"/></svg>';

const SIDES = {
  front: { label: 'Front of ID', art: FRONT_ART, hint: 'The side with your photo and name.' },
  back: { label: 'Back of ID', art: BACK_ART, hint: 'The other side, with the address or barcode.' },
};

// existing: { id_type, frontUrl, backUrl } when the person already uploaded photos before.
export function mountIdPicker(root, existing = {}) {
  const state = {
    front: { file: null, url: existing.frontUrl || null, kept: !!existing.frontUrl },
    back: { file: null, url: existing.backUrl || null, kept: !!existing.backUrl },
  };

  root.innerHTML = `
    <div class="stack">
      <div class="field">
        <span class="label" id="idt-label">What type of ID will you use?</span>
        <div class="id-types" role="radiogroup" aria-labelledby="idt-label">
          ${Object.entries(ID_TYPES).map(([key, name]) => `
            <label class="id-type"><input type="radio" name="id_type" value="${key}"${existing.id_type === key ? ' checked' : ''}><span><i class="id-glyph"></i>${esc(name)}</span></label>`).join('')}
        </div>
        <p class="error-text" data-for="id_type" hidden></p>
      </div>

      <div class="id-sides">
        ${Object.entries(SIDES).map(([side, d]) => `
          <div class="dz" data-side="${side}">
            <span class="dz-label">${d.label}</span>
            <input class="sr-only" type="file" id="id-${side}" name="id_${side}" accept="image/jpeg,image/png,image/webp">
            <label class="dz-area" for="id-${side}">
              <span class="dz-empty">${d.art}<b>Add photo</b><small>${d.hint} Tap to take a photo or choose a file, or drop it here.</small></span>
              <img class="dz-preview" alt="" data-zoom hidden>
            </label>
            <div class="dz-bar" hidden>
              <span class="dz-name"></span>
              <span class="dz-actions"><button class="link-btn" type="button" data-act="replace">Replace</button><button class="link-btn" type="button" data-act="remove">Remove</button></span>
            </div>
            <p class="error-text" data-for="id_${side}" hidden></p>
          </div>`).join('')}
      </div>
      <p class="hint" id="id-tip">Put the ID flat in good light. All four corners and every word must be readable. Staff cannot approve a blurry photo.</p>
    </div>`;

  const zone = (side) => root.querySelector(`.dz[data-side="${side}"]`);
  const chosenType = () => root.querySelector('input[name="id_type"]:checked')?.value || '';

  function setProblem(side, message) {
    const el = zone(side).querySelector('.error-text');
    el.textContent = message || '';
    el.hidden = !message;
  }

  function paint(side) {
    const z = zone(side);
    const { file, url, kept } = state[side];
    const has = !!file || kept;
    z.classList.toggle('has', has);
    const img = z.querySelector('.dz-preview');
    img.hidden = !has;
    if (has) {
      img.src = url;
      img.alt = `${SIDES[side].label}, preview`;
    }
    z.querySelector('.dz-bar').hidden = !has;
    z.querySelector('.dz-name').textContent = file ? `${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)` : kept ? 'Photo you sent before' : '';
    z.querySelector('.dz-area .dz-empty b').textContent = 'Add photo';
  }

  function accept(side, file) {
    if (!file) return;
    const problem = checkIdPhoto(file);
    if (problem) return setProblem(side, problem);
    setProblem(side, '');
    if (state[side].file && state[side].url) URL.revokeObjectURL(state[side].url);
    state[side] = { file, url: URL.createObjectURL(file), kept: false };
    paint(side);
  }

  for (const side of Object.keys(SIDES)) {
    const z = zone(side);
    const input = z.querySelector('input[type="file"]');
    const area = z.querySelector('.dz-area');
    input.addEventListener('change', () => accept(side, input.files[0]));
    ['dragenter', 'dragover'].forEach((type) => area.addEventListener(type, (e) => { e.preventDefault(); z.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((type) => area.addEventListener(type, () => z.classList.remove('over')));
    area.addEventListener('drop', (e) => { e.preventDefault(); accept(side, e.dataTransfer?.files?.[0]); });
    z.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'replace') input.click();
      if (act === 'remove') {
        if (state[side].file && state[side].url) URL.revokeObjectURL(state[side].url);
        state[side] = { file: null, url: null, kept: false };
        input.value = '';
        paint(side);
      }
    });
    paint(side);
  }

  // A passport is a single page, so the back is not needed.
  function syncType() {
    const passport = chosenType() === 'passport';
    zone('back').hidden = passport;
    root.querySelector('#id-tip').textContent = passport
      ? 'Passport: add the photo page only. Make sure every word and the photo are readable.'
      : 'Put the ID flat in good light. All four corners and every word must be readable. Staff cannot approve a blurry photo.';
  }
  root.addEventListener('change', (e) => { if (e.target.name === 'id_type') syncType(); });
  syncType();

  return {
    read: () => ({ type: chosenType(), front: state.front.file, back: state.back.file }),
    // Returns { id_type, id_front, id_back } messages for anything missing.
    check() {
      const errors = {};
      const type = chosenType();
      if (!type) errors.id_type = 'Choose the type of ID.';
      if (!state.front.file && !state.front.kept) errors.id_front = 'Add a photo of the front of your ID.';
      if (type !== 'passport' && !state.back.file && !state.back.kept) errors.id_back = 'Add a photo of the back of your ID.';
      return errors;
    },
  };
}
