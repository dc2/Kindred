import { D, P, lifespan } from '../data/relations.js';
import { $, clamp, esc, f1, pageEl, prefs, savePrefs, seeded, state } from '../ui/dom.js';
import { branchOf, slotTree } from '../charts/slots.js';
import { step } from '../ui/steps.js';
import { fmtBytes, toast } from '../ui/files.js';
import { byYear } from '../charts/lenses.js';
import { lifeRange } from '../charts/timeline.js';
import { plink } from '../data/story.js';
import { DPI, download, svgToPNG } from '../charts/export.js';
import { firstName, minMax, plural, refreshPage, yearsText } from './pages.js';
import { livingPeople } from './share.js';
import { pageFrame } from './book.js';
import { leafShape, leafletSVG, wood, woodSVG } from '../charts/shapes.js';

/* =====================================================================
   Poster studio — the ancestors as something to hang on a wall
   ===================================================================== */
export const POSTERS = {tree: 'Botanical', sky: 'Night sky', rings: 'Tree rings'}, POSTER_W = 1000, POSTER_H = 1414; // the shape of A4, A3, A2…
const PAPER = [['A4', 21, 29.7], ['A3', 29.7, 42], ['A2', 42, 59.4], ['A1', 59.4, 84.1]];
export const poster = {style: POSTERS[prefs.poster] ? prefs.poster : 'tree', gens: prefs.posterGens || 7, hide: true, title: null, job: null}, POSTER_GENS = 12;
export function posterSlots(id, G){ // every ancestor with an angle from 0 to 1; larger branches get more room
  const {top, gens} = slotTree(id, G), w = new Map(); for (const g of gens.slice().reverse()) for (const s of g) w.set(s, Math.max(1, (s.fa ? w.get(s.fa) : 0) + (s.mo ? w.get(s.mo) : 0)));
  top.a = 0; top.b = 1; for (const g of gens) for (const s of g){ s.w = w.get(s); const f = s.fa ? s.fa.w ?? w.get(s.fa) : 0, m = s.mo ? w.get(s.mo) : 0, F = f ** .7, M = m ** .7, cut = s.a + (s.b - s.a) * (F && M ? F / (F + M) : F ? 1 : 0); if (s.fa){ s.fa.a = s.a; s.fa.b = cut; } if (s.mo){ s.mo.a = cut; s.mo.b = s.b; } s.at = (s.a + s.b) / 2; }
  return gens;
}
let penMemo = null;
export function textW(t, font){ penMemo ??= document.createElement('canvas').getContext('2d'); penMemo.font = font; return penMemo.measureText(t).width; }
function posterSVG(id){
  const root = P(id), living = poster.hide ? livingPeople() : new Set(), all = posterSlots(id, Math.min(poster.gens, POSTER_GENS)), gens = all, G = gens.length - 1, slots = gens.slice(1).flat(), seen = new Set(slots.map(s => s.pid));
  const nameOf = s => living.has(s.pid) ? '' : P(s.pid).name, short = s => { const p = P(s.pid); return living.has(s.pid) ? '' : [firstName(p), p.surname].filter(Boolean).join(' '); }, lifeOf = s => living.has(s.pid) ? '' : lifespan(P(s.pid));
  const years = minMax(slots.filter(s => !living.has(s.pid)).map(s => byYear(P(s.pid)))), W = POSTER_W, H = POSTER_H, st = poster.style;
  const pal = {tree: {bg: '#f6f1e3', ink: '#33402f', soft: '#7b7f68', line: '#b9ad8c'}, sky: {bg: SKY.bg, ink: SKY.ink, soft: SKY.soft, line: SKY.ring}, rings: {bg: '#f4eadb', ink: '#4a2f1b', soft: '#8d6f55', line: '#c9ab88'}}[st];
  const draw = {tree: posterTree, sky: posterSky, rings: posterRings}[st]({gens, G, slots, nameOf, short, lifeOf, pal, years, root, living});
  const title = poster.title ?? `The family of ${root.name}`, sub = [`${plural(seen.size, 'ancestor')} in ${plural(G, 'generation')}`, years && yearsText(years)].filter(Boolean).join(' · '); let fs = 50; while (fs > 18 && textW(title, `600 ${fs}px Fraunces`) > W - 170) fs--;
  const text = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><style><![CDATA[${$('#fonts').textContent}]]></style><rect width="${W}" height="${H}" fill="${pal.bg}"/>${draw.body}
    <rect x="34" y="34" width="${W - 68}" height="${H - 68}" fill="none" stroke="${pal.line}" stroke-width="1.5"/><rect x="41" y="41" width="${W - 82}" height="${H - 82}" fill="none" stroke="${pal.line}" stroke-width=".6"/>
    <text x="${W / 2}" y="${H - 158}" text-anchor="middle" style="font:600 ${fs}px Fraunces,Georgia,serif;fill:${pal.ink}">${esc(title)}</text><text x="${W / 2}" y="${H - 122}" text-anchor="middle" style="font:500 17px Figtree,sans-serif;fill:${pal.soft}">${esc(sub)}</text><text x="${W / 2}" y="${H - 74}" text-anchor="middle" style="font:400 11.5px Figtree,sans-serif;fill:${pal.soft}">${esc(draw.legend)}</text></svg>`;
  return {text, w: W, h: H, named: draw.named, total: slots.length, left: draw.left || 0};
}
// branches grow upwards, a leaf for every ancestor
function posterTree({gens, G, slots, nameOf, short, lifeOf, pal, root, living}){
  const cx = 500, cy = 985, span = Math.PI * 1.12, shrink = .86, tot = (1 - shrink ** Math.max(1, G)) / (1 - shrink), rho = g => .1 + .9 * (1 - shrink ** g) / (1 - shrink) / tot, greens = ['#5f7f4a', '#7d9a55', '#47705a', '#93a35c', '#6c8f6b', '#a08d4a', '#587a3c', '#88a878'];
  const pt = (t, r) => { const a = (t - .5) * span; return [cx + (G > 8 ? 400 : 345) * r * Math.sin(a), cy - (G > 8 ? 830 : 790) * r * Math.cos(a) * (.9 + .1 * Math.cos(a))]; }, wd = s => .9 + 1.7 * Math.sqrt(s.w), out = [], leaves = [], names = []; let named = 0;
  const top = gens[0][0], rnd = seeded(5 + slots.length), tone = ['#7d6349', '#45321f', '#b59773']; top.p = [cx, cy - 70]; const tw = wd(top) * 1.5; top.wd = tw;
  for (const gen of gens.slice(1)) for (const s of gen){
    s.p = pt(s.at, rho(s.g)); s.wd = wd(s); const c = s.kid.p, up = s.g === 1 ? [cx, cy - 130] : pt(s.kid.at, (rho(s.g) + rho(s.g - 1)) / 2), dn = pt(s.at, rho(s.g) - (rho(s.g) - rho(s.g - 1)) * .55), w0 = Math.min(s.wd * 1.18, s.kid.wd * .94), x = up[0] - c[0], y = up[1] - c[1], l = Math.hypot(x, y) || 1, off = Math.sign(x * (s.p[1] - c[1]) - y * (s.p[0] - c[0])) * Math.max(0, s.kid.wd * .92 - w0) * .5, back = s.kid.wd * (s.g === 1 ? .9 : .5);
    out.push(woodSVG(wood([c[0] - y / l * off - x / l * back, c[1] + x / l * off - y / l * back], [up[0] - y / l * off, up[1] + x / l * off], dn, s.p, w0, s.wd * .84, rnd), 1, tone));
  }
  const foot = cy + 118, bole = []; for (const z of [-1, 1, -.55, .5]) bole.push(woodSVG(wood([cx + tw * .42 * z, foot - tw * .75], [cx + tw * .6 * z, foot - tw * .2], [cx + tw * 1.1 * z, foot - 2], [cx + tw * 1.75 * z, foot + 3], tw * .5, 1.2, rnd, .1, true), 1, tone));
  bole.push(woodSVG(wood([cx, foot + 2], [cx + tw * .05, foot - 70], [cx - tw * .06, foot - 130], top.p, tw * 1.25, tw * .74, rnd, .75, true), 1, tone), `<path d="M${cx - 190} ${foot}Q${cx} ${foot - 10} ${cx + 190} ${foot}Q${cx} ${foot + 12} ${cx - 190} ${foot}Z" fill="#93a35c" fill-opacity=".8"/>`); out.unshift(...bole);
  for (const s of slots){
    const [x, y] = s.p, k = pt(s.at, rho(s.g) - .02), an = Math.atan2(y - k[1], x - k[0]), room = (s.b - s.a) * span * 560 * rho(s.g), L = clamp(Math.min(34 - s.g * 1.9, 9 + room * .7), 5, 32), h = L * .3, col = greens[(branchOf(s) * 2 + (s.n & 1) + s.g) % 8], deg = f1(an * 180 / Math.PI);
    leaves.push(`<g fill-opacity="${living.has(s.pid) ? .45 : .95}">${leafletSVG(leafShape(x, y, an, L, (s.n & 1 ? 1 : -1) * .07), col, L < 12)}</g>`);
    const flip = Math.cos(an) < 0, end = s.fa || s.mo, space = s.g < G ? Math.hypot(...[0, 1].map(i => pt(s.at, rho(s.g + 1))[i] - s.p[i])) - L * .6 : 130, wall = ((Math.cos(an) < 0 ? x - 50 : 950 - x) / Math.max(.05, Math.abs(Math.cos(an)))) - L - 6, roof = (Math.sin(an) < 0 ? (y - 50) / Math.max(.05, -Math.sin(an)) : 999) - L - 6, most = Math.min(space, wall, roof); let t = nameOf(s); if (!t) continue; let fs = clamp(room * .62, 0, 15.5 - s.g * .75);
    if (textW(t, `600 ${fs}px Figtree`) > most) t = short(s); const tl = textW(t, `600 ${fs}px Figtree`); if (tl > most) fs *= Math.max(0, most) / tl; if (fs < 4.2) continue; named++;
    const yr = lifeOf(s), y2 = yr && fs > 7 && room > fs * 2.6; names.push(`<g transform="translate(${f1(x)} ${f1(y)}) rotate(${flip ? f1(+deg + 180) : deg})" text-anchor="${flip ? 'end' : 'start'}" style="paint-order:stroke;stroke:${pal.bg};stroke-width:${f1(fs * .28)}px;stroke-linejoin:round;fill:${pal.ink}"><text x="${flip ? f1(-L - 3) : f1(L + 3)}" y="${f1(y2 ? fs * .02 : fs * .35)}" style="font:600 ${f1(fs)}px Figtree,sans-serif">${esc(t)}</text>${y2 ? `<text x="${flip ? f1(-L - 3) : f1(L + 3)}" y="${f1(fs * .98)}" style="font:400 ${f1(fs * .74)}px Figtree,sans-serif;fill:${pal.soft}">${esc(yr)}</text>` : ''}</g>`);
  }
  const rn = root.name; return {body: out.join('') + leaves.join('') + names.join('') + `<text x="${cx}" y="${cy + 146}" text-anchor="middle" style="font:600 19px Fraunces,Georgia,serif;fill:${pal.ink}">${esc(rn)}</text>`, named, legend: 'Every leaf is an ancestor. A thicker branch leads to more of them.'};
}
// every ancestor a star; the longer the life, the brighter
// what the night sky and the tree rings look like, on the poster and as shapes of the tree
export const SKY = {bg: '#0e1a2f', ink: '#f4ecd8', soft: '#a9b4c9', ring: '#5a6d92', line: '#8fa3cb', sun: '#fff3cf', stars: ['#f7d9a0', '#a9cdf5', '#f3b9a8', '#c5e3c1']}, SKY_VARS = {'--bg': SKY.bg, '--ink': SKY.ink, '--muted': SKY.soft, '--card': '#18263f', '--cardline': '#33476c', '--line': SKY.ring};
export const starSize = (l, g) => clamp((1.3 + (l && !l.estE && !l.estS ? l.e - l.s : 45) / 32) * (1.35 - g * .06), 1, 5), starDrift = (n, g) => g > 2 ? Math.sin(n * 12.9898) * .22 : 0; // the longer the life, the larger; a little off the circle
export const RING_WOODS = [['#c98f58', '#d8a873'], ['#b97a45', '#c98f58'], ['#a9693b', '#bd8250'], ['#c4854f', '#dbb184']], RING = {bark: '#5b3a22', sap: '#ead3b4', heart: '#f4dfc0', ink: '#2f1c0f'};
// one piece of a ring between two angles, clockwise from the top
export function ringPiece(a, b, r1, r2, cx = 0, cy = 0){
  const pt = (a, r) => `${f1(cx + r * Math.sin(a))} ${f1(cy - r * Math.cos(a))}`, big = b - a > Math.PI ? 1 : 0;
  return b - a > 6.27 ? `M${pt(a, r2)}A${f1(r2)} ${f1(r2)} 0 1 1 ${pt(a + Math.PI, r2)}A${f1(r2)} ${f1(r2)} 0 1 1 ${pt(a, r2)}M${pt(a, r1)}A${f1(r1)} ${f1(r1)} 0 1 0 ${pt(a + Math.PI, r1)}A${f1(r1)} ${f1(r1)} 0 1 0 ${pt(a, r1)}Z` : `M${pt(a, r1)}L${pt(a, r2)}A${f1(r2)} ${f1(r2)} 0 ${big} 1 ${pt(b, r2)}L${pt(b, r1)}A${f1(r1)} ${f1(r1)} 0 ${big} 0 ${pt(a, r1)}Z`;
}
// the name on a piece th thick and arc long: bent along the ring if it is readable there, else across it
export function ringName(full, short, th, arc){
  for (const t of [full, short]){ const fs = Math.min(15, th * .62, .9 * arc / textW(t, '600 1px Figtree')); if (fs >= 6) return {t, fs, bent: true}; }
  const fs = Math.min(9, arc * .75, .92 * th / textW(short, '600 1px Figtree')); return fs >= 3.6 ? {t: short, fs, bent: false} : null;
}
// the lines a bent name and the years under it run along: upright, whichever side of the circle they are on
export function ringLines(a, b, rm, th, fs, yr){ const low = Math.cos((a + b) / 2) < 0, two = !!yr && th > fs * 2.3, r = low ? rm + fs * (two ? -.1 : .35) : rm - fs * (two ? -.1 : .35); return {low, two, r, ry: low ? r + fs * .95 : r - fs * .95}; }
export const ringArc = (a, b, r, low, cx = 0, cy = 0) => { const pt = a => `${f1(cx + r * Math.sin(a))} ${f1(cy - r * Math.cos(a))}`, big = b - a > Math.PI ? 1 : 0; return low ? `M${pt(b)}A${f1(r)} ${f1(r)} 0 ${big} 0 ${pt(a)}` : `M${pt(a)}A${f1(r)} ${f1(r)} 0 ${big} 1 ${pt(b)}`; };
function posterSky({gens, slots, G, nameOf, short, lifeOf, pal, root, living}){
  const cx = 500, cy = 600, R = g => g ? 62 + (418 - 62) * ((g - 1) / Math.max(1, G - 1)) ** .86 : 0, out = [], stars = [], names = [], rnd = seeded(7 + slots.length), boxes = []; let named = 0;
  const pt = (t, r) => { const a = (t - .25) * 2 * Math.PI; return [cx + r * Math.sin(a), cy - r * Math.cos(a)]; }; gens[0][0].p = [cx, cy];
  const dust = Array.from({length: 420}, () => `<circle cx="${f1(50 + rnd() * 900)}" cy="${f1(50 + rnd() * 1130)}" r="${f1(.3 + rnd() * .5)}" opacity="${f1(.12 + rnd() * .22)}"/>`).join('');
  for (const s of slots){ const j = starDrift(s.n, s.g); s.p = pt(s.at, R(s.g) + j * (R(Math.min(G, s.g + 1)) - R(s.g - 1)) / 2 * (s.g === G ? .6 : 1)); }
  for (const s of slots) out.push(`<path d="M${f1(s.kid.p[0])} ${f1(s.kid.p[1])}L${f1(s.p[0])} ${f1(s.p[1])}" stroke-opacity="${f1(clamp(.85 - s.g * .06, .25, .8))}"/>`);
  for (const s of slots){
    const r = starSize(living.has(s.pid) ? null : lifeRange(P(s.pid)), s.g), c = SKY.stars[branchOf(s) - 1]; s.r = r; boxes.push([s.p[0] - r, s.p[1] - r, s.p[0] + r, s.p[1] + r]);
    stars.push(`<circle cx="${f1(s.p[0])}" cy="${f1(s.p[1])}" r="${f1(r * 2.6)}" fill="${c}" opacity=".13"/><circle cx="${f1(s.p[0])}" cy="${f1(s.p[1])}" r="${f1(r)}" fill="${c}"/>`);
  }
  const free = b => b[0] > 50 && b[2] < 950 && !boxes.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]); boxes.push([cx - 70, cy - 8, cx + 70, cy + 32]);
  for (const s of slots){ const full = nameOf(s); if (!full) continue; const y = lifeOf(s); done: for (const [t, fs] of [[full, 14.5 - s.g * .75], [short(s), 12.5 - s.g * .75], [short(s), 6.2]]){ if (fs < 5.6) continue; const w = Math.max(textW(t, `500 ${fs}px Figtree`), y ? textW(y, `400 ${fs * .8}px Figtree`) : 0), h = y ? fs * 1.95 : fs * 1.1; for (const [dx, an] of s.p[0] >= cx ? [[1, 'start'], [-1, 'end']] : [[-1, 'end'], [1, 'start']]) for (const dy of [0, -h * .6, h * .6]){ const x = s.p[0] + dx * (s.r + 4), top = s.p[1] + dy - h / 2, b = [dx > 0 ? x : x - w, top, dx > 0 ? x + w : x, top + h]; if (!free(b)) continue; boxes.push(b); named++; names.push(`<text x="${f1(x)}" y="${f1(top + fs * .85)}" text-anchor="${an}" style="font:500 ${f1(fs)}px Figtree,sans-serif;fill:${pal.ink};paint-order:stroke;stroke:${pal.bg};stroke-width:${f1(fs * .3)}px;stroke-linejoin:round">${esc(t)}${y ? `<tspan x="${f1(x)}" dy="${f1(fs * .95)}" style="font:400 ${f1(fs * .8)}px Figtree,sans-serif;fill:${pal.soft}">${esc(y)}</tspan>` : ''}</text>`); break done; } } }
  const rings = Array.from({length: G}, (_, i) => `<circle cx="${cx}" cy="${cy}" r="${f1(R(i + 1))}"/>`).join('');
  return {body: `<g fill="#fff">${dust}</g><g fill="none" stroke="${pal.line}" stroke-width=".5" opacity=".35" stroke-dasharray="1 5">${rings}</g><g stroke="${SKY.line}" stroke-width=".9" fill="none">${out.join('')}</g>${stars.join('')}<circle cx="${cx}" cy="${cy}" r="17" fill="#fff3cf" opacity=".18"/><circle cx="${cx}" cy="${cy}" r="6.5" fill="#fff3cf"/><text x="${cx}" y="${cy + 26}" text-anchor="middle" style="font:600 15px Fraunces,Georgia,serif;fill:${pal.ink};paint-order:stroke;stroke:${pal.bg};stroke-width:4px">${esc(root.name)}</text>${names.join('')}`, named, legend: 'Every star is an ancestor, one circle for each generation. The larger the star, the longer the life.'};
}
// a slice through time: the centre is now, every ring reaches back to the year someone was born
function posterRings({gens, slots, G, nameOf, short, lifeOf, pal, root, living}){
  const cx = 500, cy = 600, born = new Map(), y0 = (living.has(root.id) ? byYear(root) && Math.ceil(byYear(root) / 10) * 10 : byYear(root)) || (byYear(P(gens[1]?.[0]?.pid)) || new Date().getFullYear() - 30) + 30; let est = 0; born.set(gens[0][0], y0);
  for (const s of slots){ let y = byYear(P(s.pid)); const k = born.get(s.kid); if (!y || y >= k || living.has(s.pid)){ y = k - 30; // a ring must not give away a living person's year
      s.guess = true; est++; } born.set(s, y); }
  const lo = Math.min(...born.values(), y0 - 1), R = y => 46 + (430 - 46) * (y0 - y) / (y0 - lo), T = t => (t - .25) * 2 * Math.PI, pt = (a, r) => `${f1(cx + r * Math.sin(a))} ${f1(cy - r * Math.cos(a))}`, out = [], names = [], defs = []; let named = 0;
  for (const s of slots){
    const r1 = R(born.get(s.kid)), r2 = R(born.get(s)), a = T(s.a), b = T(s.b), c = RING_WOODS[branchOf(s) - 1][s.g % 2];
    out.push(`<path d="${ringPiece(a, b, r1, r2, cx, cy)}" fill="${c}" fill-opacity="${s.guess ? .45 : 1}"/>`);
    const th = r2 - r1, rm = (r1 + r2) / 2, arc = (b - a) * rm; if (!nameOf(s) || th < 5) continue;
    const nm = ringName(nameOf(s), short(s), th, arc); if (!nm) continue; const {t, fs} = nm, yr = lifeOf(s), m = (a + b) / 2; named++;
    if (nm.bent){
      const id = `pr${s.g}-${s.n}`, l = ringLines(a, b, rm, th, fs, yr), line = (r, i, t, w, fs) => { defs.push(`<path id="${id}${i}" d="${ringArc(a, b, r, l.low, cx, cy)}"/>`); names.push(`<text text-anchor="middle" style="font:${w} ${f1(fs)}px Figtree,sans-serif"><textPath href="#${id}${i}" startOffset="50%">${esc(t)}</textPath></text>`); };
      line(l.r, '', t, 600, fs); if (l.two) line(l.ry, 'y', yr, 400, fs * .78);
    } else { const d = m * 180 / Math.PI - 90; names.push(`<text transform="translate(${pt(m, rm)}) rotate(${f1(Math.sin(m) < 0 ? d + 180 : d)})" text-anchor="middle" y="${f1(fs * .35)}" style="font:600 ${f1(fs)}px Figtree,sans-serif">${esc(t)}</text>`); }
  }
  const grain = [], step = y0 - lo > 260 ? 100 : 50; for (let y = Math.ceil(lo / 10) * 10; y < y0; y += 10) if (y % step) grain.push(`<circle cx="${cx}" cy="${cy}" r="${f1(R(y))}" stroke-width=".35" opacity=".35"/>`);
  const marks = []; for (let y = Math.ceil(lo / step) * step; y < y0 - 8; y += step) marks.push(`<circle cx="${cx}" cy="${cy}" r="${f1(R(y))}" fill="none" stroke="${pal.ink}" stroke-width=".8" opacity=".55" stroke-dasharray="3 3"/><g transform="translate(${cx} ${f1(cy - R(y))})"><rect x="-17" y="-7" width="34" height="14" rx="7" fill="${pal.bg}"/><text text-anchor="middle" y="3.8" style="font:600 10.5px Figtree,sans-serif;fill:${pal.ink}">${y}</text></g>`);
  const nm = firstName(root); return {body: `<defs>${defs.join('')}</defs><circle cx="${cx}" cy="${cy}" r="441" fill="#5b3a22"/><circle cx="${cx}" cy="${cy}" r="433" fill="#ead3b4"/><g stroke="${pal.bg}" stroke-width=".8">${out.join('')}</g><g fill="none" stroke="#5b3a22">${grain.join('')}</g><g fill="#2f1c0f">${names.join('')}</g>${marks.join('')}<circle cx="${cx}" cy="${cy}" r="46" fill="#f4dfc0" stroke="#5b3a22" stroke-width="1"/><text x="${cx}" y="${cy + 2}" text-anchor="middle" style="font:600 ${f1(Math.min(16, 78 / Math.max(1, textW(nm, '600 1px Fraunces'))))}px Fraunces,Georgia,serif;fill:${pal.ink}">${esc(nm)}</text>${living.has(root.id) || !byYear(root) ? '' : `<text x="${cx}" y="${cy + 17}" text-anchor="middle" style="font:400 10.5px Figtree,sans-serif;fill:${pal.soft}">${y0}</text>`}`, named, left: est, legend: `Like the rings of a tree, but the past lies outside: each piece ends in the year that ancestor was born.${est ? ' Pale pieces: year estimated or left out.' : ''}`};
}
export function openPoster(id = state.focus){ if (D) step(() => { state.page = {k: 'poster', id}; }); }
export function posterHTML(id){
  if (poster.id !== id || poster.D !== D){ poster.title = null; poster.hide = true; poster.id = id; poster.D = D; }
  const max = Math.min(POSTER_GENS, slotTree(id, POSTER_GENS).gens.length - 1), nm = P(id).name; if (max < 1) return pageFrame('Poster', `<div class="wrap body"><h1>No ancestors yet</h1><p class="lead">A poster needs at least the parents of ${esc(nm)}. Choose someone else first.</p></div>`);
  const use = clamp(poster.gens, Math.min(2, max), max), keep = poster.gens; poster.gens = use; const ex = posterSVG(id); poster.gens = keep; poster.ex = ex; if (poster.url) URL.revokeObjectURL(poster.url); poster.url = URL.createObjectURL(new Blob([ex.text], {type: 'image/svg+xml'}));
  return pageFrame('Poster', `<div class="wrap body pst"><div class="pst-o"><h1>Poster</h1><p class="lead">The ancestors of ${plink(P(id))}, ready to print.</p>
    <div class="seg pst-s" role="group" aria-label="Style">${Object.entries(POSTERS).map(([k, l]) => `<button data-poster="${k}" aria-selected="${k === poster.style}">${l}</button>`).join('')}</div>
    <label>Title<input type="text" id="psTitle" maxlength="70" value="${esc(poster.title ?? `The family of ${nm}`)}" autocomplete="off"></label>
    <label>Generations<select id="psGens">${Array.from({length: max - Math.min(2, max) + 1}, (_, i) => i + Math.min(2, max)).map(n => `<option${n === use ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="chk"><input type="checkbox" id="psHide"${poster.hide ? ' checked' : ''}><span><b>Leave out names and dates of living people</b><br>Only the title and ${esc(firstName(P(id)))}’s own name stay.</span></label>
    <p class="hint" id="psNote">${posterNote(ex)}</p>
    <label>Paper size<select id="psSize">${PAPER.map(([n, w, h]) => `<option value="${n}"${n === (prefs.posterSize || 'A3') ? ' selected' : ''}>${n}, ${w} × ${h} cm</option>`).join('')}</select></label>
    <div class="pa"><button class="btn primary" data-posterdo="png">Download PNG, ${DPI} dpi</button><button class="btn" data-posterdo="svg">Download SVG</button></div><p class="hint" id="psJob" role="status"></p></div>
    <div class="pst-v"><img id="psImg" src="${poster.url}" alt="Preview of the poster" width="${ex.w}" height="${ex.h}"></div></div>`);
}
const posterNote = ex => ex.named < ex.total ? `${ex.named.toLocaleString()} of ${ex.total.toLocaleString()} places in the pedigree carry a name. Fewer generations leave room for more.` : 'Every ancestor carries a name.';

let posterTimer = 0;

export function init() {
  pageEl.addEventListener('click', async e => {
    const s = e.target.closest('[data-poster]'), b = e.target.closest('[data-posterdo]');
    if (s){ poster.style = prefs.poster = s.dataset.poster; savePrefs(); refreshPage(); return; } if (!b || poster.job) return;
    const ex = poster.ex, name = (poster.title ?? `The family of ${P(state.page.id).name}`).replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'Poster';
    if (b.dataset.posterdo === 'svg'){ download(new Blob([ex.text], {type: 'image/svg+xml'}), name + '.svg'); return; }
    const say = t => { const o = $('#psJob'); if (o) o.textContent = t; }, w = PAPER.find(p => p[0] === $('#psSize').value)[1]; poster.job = true; say('Drawing…');
    try { const r = await svgToPNG(ex, Math.round(w / 2.54 * DPI) / ex.w, {progress: v => say(`Drawing… ${Math.round(v * 100)}%`)}); if (await download(r.blob, name + '.png')) toast(`Saved ${name}.png (${r.w.toLocaleString()} × ${r.h.toLocaleString()} px, ${fmtBytes(r.blob.size)})`); } catch (err){ toast('Could not make the poster: ' + err.message + '. Try a smaller size or the SVG.'); }
    poster.job = null; say('');
  });
  pageEl.addEventListener('input', e => { if (e.target.id !== 'psTitle') return; poster.title = e.target.value; clearTimeout(posterTimer); posterTimer = setTimeout(() => { if (state.page?.k !== 'poster') return; const keep = poster.gens; poster.gens = +$('#psGens').value; poster.ex = posterSVG(state.page.id); poster.gens = keep; URL.revokeObjectURL(poster.url); $('#psImg').src = poster.url = URL.createObjectURL(new Blob([poster.ex.text], {type: 'image/svg+xml'})); }, 250); });
  pageEl.addEventListener('change', e => { const t = e.target; if (t.id === 'psGens') poster.gens = prefs.posterGens = +t.value; else if (t.id === 'psHide') poster.hide = t.checked; else if (t.id === 'psSize'){ prefs.posterSize = t.value; savePrefs(); return; } else return; savePrefs(); refreshPage(); $('#' + t.id)?.focus(); });
}
