import { norm } from '../data/gedcom.js';
import { D, P, fatherOf, motherOf, siblingsOf } from '../data/relations.js';
import { esc, f1, prefs, savePrefs, state } from '../ui/dom.js';
import { renderPanel } from '../ui/panel.js';
import { code, quietly } from '../ui/steps.js';
import { render } from '../ui/navigation.js';
import { openDialog } from '../ui/dialogs.js';
import { toast } from '../ui/files.js';
import { cap } from '../data/story.js';
import { download, svgToPNG } from '../charts/export.js';
import { birthOf, deathOf, firstName, memo, refreshPage } from './pages.js';

/* ---------- family crest ---------- */
/* Every surname has arms of its own, always the same (from the letters of the name). A shield is divided among the grandparents, father's side left; its border
   has one piece for each of the 16 great-great-grandparents, father's side left; the seal in the middle comes from the person's own name and birth.
   What the file does not know stays blank. All colours are literal, so a crest is a picture that stands alone. */
const CR_DARK = [['red', '#a23b3c'], ['blue', '#2c5a8a'], ['green', '#3c7050'], ['purple', '#6b4a80'], ['black', '#343a40'], ['teal', '#22747a'], ['copper', '#a25b2a'], ['wine', '#7c2b4c']], CR_LIGHT = [['gold', '#e5b95c'], ['cream', '#f5ecd6']], CR_NONE = '#d8d2c4';
const crStar = (n, r, q) => 'M' + Array.from({length: 2 * n}, (_, i) => { const a = i * Math.PI / n - Math.PI / 2, d = i % 2 ? q : r; return `${f1(d * Math.cos(a))} ${f1(d * Math.sin(a))}`; }).join('L') + 'Z';
const CR_CHARGE = [['a star', crStar(5, 16, 6.5)], ['a sun', crStar(12, 16, 9.5)], ['a cross', 'M-4-15H4V-4H15V4H4V15H-4V4H-15V-4H-4Z'], ['a diamond', 'M0-16L12 0 0 16-12 0Z'], ['a crescent', 'M7-14A15 15 0 1 0 7 14A12 12 0 1 1 7-14Z'],
  ['a tower', 'M-12 15V-14H-6V-9H-3V-14H3V-9H6V-14H12V15H4V7A4 4 0 0 0-4 7V15Z'], ['a tree', 'M-2.5 16V6A10.5 10.5 0 1 1 2.5 6V16Z'], ['a leaf', 'M0-16C13-7 11 8 1 13V16H-1V13C-11 8-13-7 0-16Z'], ['a heart', 'M0 15C-19 2-14-13-6-13-2-13 0-10 0-8 0-10 2-13 6-13 14-13 19 2 0 15Z'],
  ['a fish', 'M-16 0C-8-10 5-9 10-2L16-8V8L10 2C5 9-8 10-16 0Z'], ['a bell', 'M0-15C9-15 9-4 10 3L14 9H-14L-10 3C-9-4-9-15 0-15ZM-4 11H4A4 4 0 0 1-4 11Z'], ['an arrow', 'M0-16L10-4H3V16H-3V-4H-10Z'], ['a mountain', 'M-17 12L-5-11 1 0 5-6 17 12Z']];
const CR_FIELD = [['', () => ''], [' with stripes', (w, h) => Array.from({length: Math.ceil(w / 20)}, (_, i) => `M${i * 20 + 5} 0h10v${h}h-10Z`).join('')], [' with bars', (w, h) => Array.from({length: Math.ceil(h / 20)}, (_, i) => `M0 ${i * 20 + 5}h${w}v10H0Z`).join('')],
  [' with slanting stripes', (w, h) => Array.from({length: Math.ceil((w + h) / 24)}, (_, i) => `M${i * 24 - h} 0h12l${h} ${h}h-12Z`).join('')], [' with checks', (w, h) => { let d = ''; for (let y = 0; y * 12.5 < h; y++) for (let x = y % 2; x * 12.5 < w; x += 2) d += `M${x * 12.5} ${y * 12.5}h12.5v12.5h-12.5Z`; return d; }],
  [' with chevrons', (w, h) => Array.from({length: Math.ceil((h + w / 2) / 22)}, (_, i) => `M0 ${i * 22 + 6}L${w / 2} ${i * 22 + 6 - w / 2} ${w} ${i * 22 + 6}v10L${w / 2} ${i * 22 + 16 - w / 2} 0 ${i * 22 + 16}Z`).join('')]];
const crBits = t => { let i = 0; return n => { let h = parseInt(code(t + '\n' + i++), 36); h = Math.imul(h ^ h >>> 16, 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35); return ((h ^ h >>> 16) >>> 0) % n; }; }; // the same choices for the same text, every time
const crName = p => (p?.surname || '').trim();
function armsOf(name){ // null for an unknown name
  if (!norm(name)) return null; return (armsOf.all ??= new Map()).get(norm(name)) || (() => { const r = crBits(norm(name)), dark = CR_DARK[r(8)], light = CR_LIGHT[r(2)], onDark = r(3) > 0, a = {f: onDark ? dark : light, c: onDark ? light : dark, charge: CR_CHARGE[r(CR_CHARGE.length)], field: CR_FIELD[r(CR_FIELD.length)]}; armsOf.all.set(norm(name), a); return a; })();
}
const armsText = a => a ? cap(`${a.charge[0]} in ${a.c[0]} on ${a.f[0]}${a.field[0]}`) : 'Left blank, no surname in the file';
function armsSVG(name, x, y, w, h, cx = w / 2, cy = h / 2, s = 1){ // the inner <svg> cuts off what reaches over the edge
  const a = armsOf(name); return `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" overflow="hidden"><rect width="${w}" height="${h}" fill="${a ? a.f[1] : CR_NONE}"/>${a ? `<path d="${a.field[1](w, h)}" fill="${a.c[1]}" opacity=".16"/><path d="${a.charge[1]}" transform="translate(${cx} ${cy}) scale(${s})" fill="${a.c[1]}"/>` : ''}</svg>`;
}
// who stands for which part of the shield: grandparents where known, else the parent, else the person
function crestParts(p){
  const f = fatherOf(p), m = motherOf(p); if (!f && !m) return [{p, x: 0, y: 0, w: 100, h: 118, cx: 50, cy: 27, s: 1.05}];
  const half = (q, x) => { const a = q && fatherOf(q), b = q && motherOf(q), cx = x ? 23 : 27; return a || b ? [{p: a, of: q, x, y: 0, w: 50, h: 56, cx, cy: 29, s: .85}, {p: b, of: q, x, y: 56, w: 50, h: 62, cx: x ? 19 : 31, cy: 21, s: .7}] : [{p: q, x, y: 0, w: 50, h: 118, cx, cy: 32, s: .95}]; };
  return [...half(f, 0), ...half(m, 50)];
}
function sealSVG(p, x, y, r){
  const b = crBits([norm(p.name), birthOf(p)?.text || '', deathOf(p)?.text || ''].join('|')), c = CR_DARK[b(8)][1], n = 5 + b(6), len = 8 + b(3) * 1.5, shape = [`M0-3C4-6 3-${len} 0-${len} -3-${len}-4-6 0-3Z`, `M0-3L2.6-7 0-${len}-2.6-7Z`, `M-1-3H1V-${len}H-1Z`, `M0-${len}a2 2 0 1 0 .01 0Z`][b(4)], mid = [2.6, 1.6, 3.4, 0][b(4)], dots = b(3), turn = b(2) * 180 / n;
  const ring = (d, k) => Array.from({length: n}, (_, i) => `<path d="${d}" transform="rotate(${f1(i * 360 / n + k)})"/>`).join('');
  return `<g transform="translate(${x} ${y}) scale(${r / 15})"><circle r="15" fill="#fbf5e6" stroke="${c}" stroke-width="1.6"/><g fill="${c}">${ring(shape, turn)}${mid ? `<circle r="${mid}"/>` : ''}${dots ? ring(dots === 1 ? 'M0-12.6a1 1 0 1 0 .01 0Z' : 'M-1.4-12.4H1.4L0-10Z', turn + 180 / n) : ''}</g></g>`;
}
const CR_SHIELD = 'M50 116C22 104 3 84 3 52V3H97V52C97 84 78 104 50 116Z'; // from the tip up the father's side, round to the mother's
function crest16(p){ let g = [p]; for (let i = 0; i < 4; i++) g = g.flatMap(x => x ? [fatherOf(x), motherOf(x)] : [null, null]); return g; }
let crestIds = 0;
function crestSVG(p, size = 0){
  const id = `cr${crestIds++}`, old = crest16(p);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 118"${size ? ` width="${size}" height="${size * 1.18}"` : ''} role="img" aria-label="Crest of ${esc(p.name)}"><defs><clipPath id="${id}"><path d="${CR_SHIELD}"/></clipPath></defs><g clip-path="url(#${id})">${crestParts(p).map(q => armsSVG(crName(q.p), q.x, q.y, q.w, q.h, q.cx, q.cy, q.s)).join('')}
    ${old.map((q, i) => `<path d="${CR_SHIELD}" pathLength="16" fill="none" stroke="${armsOf(crName(q))?.f[1] || CR_NONE}" stroke-width="11" stroke-dasharray="1 15" stroke-dashoffset="${-i}"/>`).join('')}<path d="${CR_SHIELD}" pathLength="16" fill="none" stroke="#2b2a26" stroke-width="11" stroke-dasharray=".04 .96" opacity=".5"/></g><path d="${CR_SHIELD}" fill="none" stroke="#2b2a26" stroke-width="1.8" stroke-linejoin="round"/>${sealSVG(p, 50, 56, 15)}</svg>`;
}
export const crestMini = p => { const all = memo('crests', () => new Map()); let s = all.get(p.id); if (!s) all.set(p.id, s = `<svg class="cr" viewBox="0 0 100 100" aria-hidden="true">${crestParts(p).map(q => armsSVG(crName(q.p), q.x, q.y ? 50 : 0, q.w, q.h > 100 ? 100 : 50, q.w > 50 ? 50 : q.x ? 21 : 29, q.h > 100 ? q.w > 50 ? 22 : 50 : q.y ? 21 : 29, q.w > 50 ? .9 : .8)).join('')}${sealSVG(p, 50, 50, 19)}</svg>`); return s; };
export function openCrest(pid){
  const p = P(pid); if (!p) return; const parts = crestParts(p), known = crest16(p).filter(q => armsOf(crName(q))).length, f = fatherOf(p), m = motherOf(p), kin = [[f, 'Father'], [m, 'Mother'], ...siblingsOf(p).map(x => [x, x.sex === 'M' ? 'Brother' : x.sex === 'F' ? 'Sister' : 'Sibling'])].filter(x => x[0]);
  const role = q => q.p === p ? 'Own name' : q.of ? `${q.of === f ? 'Father’s' : 'Mother’s'} ${q.y ? 'mother' : 'father'}` : q.x ? 'Mother' : 'Father';
  openDialog(`<h2>Crest of ${esc(p.name)}</h2><div class="crest"><div class="big">${crestSVG(p)}</div><div>
    <h3>The shield</h3><ul>${parts.map(q => `<li><button ${q.p ? `data-crest="${esc(q.p.id)}"` : 'disabled'}><svg viewBox="0 0 50 50" aria-hidden="true">${armsSVG(crName(q.p), 0, 0, 50, 50)}</svg><span><b>${esc(crName(q.p) || 'Unknown')}</b><small>${esc(role(q))} · ${esc(armsText(armsOf(crName(q.p))))}</small></span></button></li>`).join('')}</ul>
    <p class="hint"><b>Border:</b> one piece for each of the 16 great-great-grandparents, in the colour of their name. ${known ? `${known} of 16 are known.` : 'None are known yet.'}</p><p class="hint"><b>Seal:</b> from ${esc(firstName(p))}’s own name and dates. Brothers and sisters share the shield, not the seal.</p></div></div>
    ${kin.length ? `<h3>Close family</h3><div class="crkin">${kin.map(([x, r]) => `<button data-crest="${esc(x.id)}">${crestSVG(x)}${esc(firstName(x))}<small>${r}</small></button>`).join('')}</div>` : ''}
    <div class="acts2"><button class="btn primary" data-crsave="png" data-who="${esc(pid)}">Download PNG</button><button class="btn" data-crsave="svg" data-who="${esc(pid)}">Download SVG</button><button class="btn" data-crav aria-pressed="${!!prefs.crests}" title="Show crests instead of initials for people without a picture">Crests instead of initials</button></div>
    <p class="hint">Made up by Kindred from your file. These are not historical arms.</p>`, 'wide', `crest\n${pid}`);
}

export function init() {
  document.addEventListener('click', async e => {
    const b = e.target.closest?.('[data-crest],[data-crsave],[data-crav]'); if (!b || !D) return;
    if (b.dataset.crest) openCrest(b.dataset.crest);
    else if (b.dataset.crsave){
      const p = P(b.dataset.who), ex = {text: crestSVG(p, 1000), w: 1000, h: 1180}, name = `crest-${norm(p.name).replace(/[^\p{L}\p{N}]+/gu, '-')}`;
      if (b.dataset.crsave === 'svg') download(new Blob([ex.text], {type: 'image/svg+xml'}), name + '.svg'); else try { const r = await svgToPNG(ex, 2); await download(r.blob || r, name + '.png'); } catch (x) { toast('Could not make the image.'); }
    } else { prefs.crests = !prefs.crests; savePrefs(); b.setAttribute('aria-pressed', prefs.crests); quietly(() => { render({instant: true}); renderPanel(); if (state.page) refreshPage(); }); }
  });
}
