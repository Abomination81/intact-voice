'use strict';

// Two streams of glyphs bend around the actual edit, like the wave on the mark.
const field = document.querySelector('#field');
const ctx = field.getContext('2d');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const glyphs = document.querySelector('.sample p').textContent.replaceAll(' ', '');
let pointer;
function drawField() {
  const w = field.clientWidth, h = field.clientHeight;
  const ratio = Math.min(devicePixelRatio, 2);
  field.width = w * ratio;
  field.height = h * ratio;
  ctx.scale(ratio, ratio);
  const styles = getComputedStyle(field);
  const colors = [1,2,3,4].map(i => styles.getPropertyValue('--color-glyph-' + i));
  colors.push(styles.getPropertyValue('--color-accent'));
  ctx.font = '12px monospace';
  const span = Math.max(0, (w - 640) / 2);
  if (span < 40) return;
  for (let x = 0; x < w; x += 8) {
    const u = Math.min(x, w-x) / span;
    if (u > 1) continue;
    const a = u * 5.2 + (x < w/2 ? .12 : -1.3);
    const center = h * (.46 + .21 * Math.sin(a));
    for (let y = 8; y < h; y += 16) {
      const t = (y - center) / (h * (.095 + .035 * Math.cos(a*2)));
      const density = Math.exp(-t*t*.6) * Math.pow(1-u, .64);
      const noise = Math.sin(x*341+y*427) * .5 + .5;
      const lens = pointer && Math.hypot(pointer.x-x, pointer.y-y) < 90;
      if (density < .03 || noise > .4+density) continue;
      const level = Math.min(4, Math.floor(density*4 + noise*.8 + (lens ? 1.4 : 0)));
      ctx.fillStyle = colors[level];
      ctx.fillText(level < 1 ? '·' : glyphs[(x/8+Math.floor(y/16)*3)%glyphs.length], x, y);
    }
  }
}
new ResizeObserver(drawField).observe(field);
let scheduled = false;
field.parentElement.addEventListener('pointermove', e => {
  if (reduced.matches || e.pointerType !== 'mouse') return;
  const rect = field.getBoundingClientRect();
  pointer = {x:e.clientX-rect.left,y:e.clientY-rect.top};
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => { drawField(); scheduled = false; });
});
field.parentElement.addEventListener('pointerleave', () => { pointer = null; drawField(); });

const view = document.querySelector('#view');
const edit = document.querySelector('.sample');
view.hidden = false;
view.addEventListener('click', () => {
  const clean = edit.classList.toggle('clean');
  view.textContent = clean ? 'Show changes' : 'Read revision';
  edit.querySelector('figcaption').textContent = clean ? 'Revised example' : 'Example edit';
});

const draft = document.querySelector('#draft');
const list = document.querySelector('#matches');
const count = document.querySelector('#count');
const restore = document.querySelector('#restore');
function inspectDraft() {
  const matches = phraseRules.flatMap(({label, pattern}) =>
    Array.from(draft.value.matchAll(new RegExp(pattern, 'gi')), m => ({label, phrase:m[0], at:m.index})));
  matches.sort((a,b) => a.at-b.at);
  count.textContent = !draft.value.trim() ? 'Enter a draft to check it.' :
    matches.length === 0 ? 'No matches for these phrase rules.' :
    matches.length === 1 ? 'One phrase to review' : matches.length + ' phrases to review';
  list.replaceChildren();
  for (const {phrase, label} of matches.slice(0, 12)) {
    const item = document.createElement('li');
    const word = document.createElement('strong');
    const reason = document.createElement('span');
    word.textContent = phrase;
    reason.textContent = label;
    item.append(word, reason);
    list.append(item);
  }
  if (matches.length > 12) count.textContent += ' (first 12 shown)';
}
draft.addEventListener('input', inspectDraft);
restore.hidden = false;
restore.addEventListener('click', () => {
  draft.value = draft.defaultValue;
  inspectDraft();
  draft.focus();
});
inspectDraft();

const copy = document.querySelector('#copy');
const commands = document.querySelector('#commands');
const notice = document.querySelector('#notice');
let reset;
copy.hidden = false;
copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(commands.textContent);
    copy.textContent = 'Copied';
    notice.textContent = 'Commands copied.';
  } catch {
    const selection = window.getSelection();
    selection.selectAllChildren(commands);
    copy.textContent = 'Selected';
    notice.textContent = 'Use your device’s Copy command to copy the selected text.';
  }
  clearTimeout(reset);
  reset = setTimeout(() => { copy.textContent = 'Copy commands'; notice.textContent = ''; }, 2400);
});
