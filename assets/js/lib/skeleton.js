// Loading placeholders that copy the real layout (same sizes, same lines), so nothing jumps
// when the data arrives. Styles are in polish.css.
const lines = '<span class="sk-cell"><span class="sk sk-l1"></span><span class="sk sk-l2"></span></span>';
const CELL = {
  one: '<span class="sk sk-l1"></span>',
  two: lines,
  person: `<span class="sk-person"><span class="sk sk-avatar"></span>${lines}</span>`,
  badge: '<span class="sk sk-badge"></span>',
  btn: '<span class="sk sk-btn"></span>',
};
const repeat = (n, html) => Array.from({ length: n }, (_, i) => html(i)).join('');

// Table rows. spec lists the cell kinds in column order: 'one' | 'two' | 'person' | 'badge' | 'btn'.
export const skeleton = (spec, rows = 5) =>
  repeat(rows, () => `<tr class="skeleton" aria-hidden="true">${spec.map((kind) => `<td>${CELL[kind]}</td>`).join('')}</tr>`);

// The count tiles above a list.
export const skeletonDesk = (n = 4) =>
  repeat(n, () => '<div class="desk-item is-skel" aria-hidden="true"><span class="sk sk-num"></span><span class="sk sk-label"></span></div>');

// Tab pills. widths are in pixels, close to the real labels.
export const skeletonTabs = (widths) =>
  widths.map((w) => `<span class="sk sk-tab" style="width:${w}px" aria-hidden="true"></span>`).join('');

// The resident's request cards.
export const skeletonStubs = (n = 2) =>
  repeat(n, () => `
    <article class="stub is-skel" aria-hidden="true">
      <div class="stub-no"><span class="sk sk-l2" style="width:48px"></span><span class="sk sk-serial"></span></div>
      <div class="stub-main">
        <div class="stub-top">${lines.replace('sk-l1', 'sk-l1 sk-title')}<span class="sk sk-badge"></span></div>
        <ol class="track">${repeat(4, () => '<li><span class="sk sk-l2" style="width:44px;margin:0 auto"></span></li>')}</ol>
        <div class="stub-foot"><span class="sk sk-l1" style="width:58%"></span><span class="sk sk-btn"></span></div>
      </div>
    </article>`);

export const skeletonNext = () =>
  '<div class="next-step is-skel" aria-hidden="true"><div class="sk-cell"><span class="sk sk-l1" style="width:220px;height:20px"></span><span class="sk sk-l2" style="width:340px"></span></div><span class="sk sk-btn" style="width:120px"></span></div>';

export const skeletonChecklist = (n = 4) =>
  repeat(n, () => '<li class="is-skel" aria-hidden="true"><span class="sk sk-mark"></span><span class="sk-cell"><span class="sk sk-l1" style="width:36%"></span><span class="sk sk-l2" style="width:84%"></span></span></li>');

export const skeletonFacts = (n = 6) =>
  repeat(n, (i) => `<dt aria-hidden="true"><span class="sk sk-l2" style="width:${52 + (i % 3) * 12}px"></span></dt><dd aria-hidden="true"><span class="sk sk-l1" style="width:${40 + ((i * 17) % 45)}%"></span></dd>`);

export const skeletonPhotos = () =>
  `<div class="id-pair" aria-hidden="true">${repeat(2, () => '<figure><span class="sk sk-photo"></span><span class="sk sk-l2" style="width:42%"></span></figure>')}</div>`;

export const skeletonReport = () => {
  const heights = [34, 52, 41, 66, 48, 72, 58, 80, 63, 45, 69, 88, 54, 76, 60, 42, 70, 57, 83, 49, 64, 38, 74, 55];
  return `
    <div class="figures" aria-hidden="true">${repeat(5, () => '<div class="figure is-skel"><span class="sk sk-num"></span><span class="sk sk-label"></span></div>')}</div>
    <div class="panel" aria-hidden="true">
      <span class="sk sk-title" style="width:210px;height:22px"></span>
      <div class="bars" style="margin-top:var(--space-4)">${heights.map((h) => `<span class="sk sk-col" style="height:${h}%"></span>`).join('')}</div>
      <div class="bar-axis"><span class="sk sk-l2" style="width:70px"></span><span class="sk sk-l2" style="width:120px"></span><span class="sk sk-l2" style="width:70px"></span></div>
    </div>
    <div class="panel flush" aria-hidden="true"><table class="table"><tbody>${skeleton(['one', 'one', 'one', 'one', 'one', 'one', 'one', 'one'], 3)}</tbody></table></div>`;
};
