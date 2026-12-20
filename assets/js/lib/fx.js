// Small motion helpers. All of them do nothing when the person asked their device for less motion.
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// Counts whole numbers inside root up from zero, once (the tiles on a dashboard).
export function countUp(root, selector = 'b') {
  if (calm.matches || !root) return;
  root.querySelectorAll(selector).forEach((el) => {
    const end = Number(el.textContent.trim().replace(/,/g, ''));
    if (!Number.isInteger(end) || end < 1) return; // "-" or "2d 4h" stay as they are
    const start = performance.now();
    const tick = (now) => {
      const k = Math.min(1, (now - start) / 800);
      el.textContent = Math.round(end * (1 - (1 - k) ** 3));
      if (k < 1) requestAnimationFrame(tick);
    };
    el.textContent = '0';
    requestAnimationFrame(tick);
  });
}

// Plays the entrance animation once for freshly drawn content (see .reveal in polish.css).
export function reveal(el) {
  if (calm.matches || !el) return;
  el.classList.add('reveal');
  setTimeout(() => el.classList.remove('reveal'), 1000);
}

// A soft glow that follows the pointer over cards marked in the selector.
let frame = 0;
document.addEventListener('pointermove', (e) => {
  if (calm.matches || frame || e.pointerType === 'touch') return;
  const card = e.target.closest?.('.desk-item, .type, .steps li, .figure');
  if (!card) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    const box = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${e.clientX - box.left}px`);
    card.style.setProperty('--my', `${e.clientY - box.top}px`);
  });
});
