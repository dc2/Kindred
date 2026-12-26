import { t } from '../i18n.js';
import { bloodLabel } from '../locales/kin.js';
import { shaky } from '../data/weak.js';
import { D, F, P, childrenOf, hasChildren, hasParents, lifespan, siblingsOf, spouseIn, surnameOf } from '../data/relations.js';
import { $, clamp, esc, f1, fanLayer, prefs, state, tip, picked } from '../ui/dom.js';
import { MOVE, animateCam, cam, drag, dragDist, fitBounds, shaped } from './camera.js';
import { personTip, showTip } from './surface.js';
import { genOf, genTag, reach, setLastBounds, worldView, yearSpan } from './tree.js';
import { branchOf, slotTree } from './slots.js';
import { setPanel } from '../ui/panel.js';
import { select } from '../ui/navigation.js';
import { ancestorsDist, bloodKin, kinship } from '../data/kinship.js';
import { applyHL } from './highlights.js';
import { lens, renderLegend } from './lenses.js';
import { placeCol, placesOn, townText } from './places.js';
import { cap, listJoin } from '../data/story.js';
import { applyTT } from './timetravel.js';
import { memo } from '../pages/pages.js';
import { fanMeets, meetTops, meetsOf } from '../pages/meet.js';
import { markLeaf, renderLeaf } from './shapes.js';
import { bare, linkGrade, proofOn } from './proof.js';

/* ---------- fan view ---------- */
export const mctx = document.createElement('canvas').getContext('2d');
export function fitText(t, font, max){
  if (max <= 8 || !t) return '';
  mctx.font = font;
  if (mctx.measureText(t).width <= max) return t;
  let lo = 0, hi = t.length;
  while (lo < hi){ const mid = (lo + hi + 1) >> 1; if (mctx.measureText(t.slice(0, mid) + '…').width <= max) lo = mid; else hi = mid - 1; }
  return lo > 1 ? t.slice(0, lo).trimEnd() + '…' : '';
}
export function fitName(p, font, max){
  mctx.font = font;
  const cands = [p.name, [p.given.split(' ')[0], p.surname].filter(Boolean).join(' '), p.given ? p.given[0] + '. ' + p.surname : '', p.surname || p.given];
  for (const c of cands) if (c && mctx.measureText(c).width <= max) return c;
  return fitText(cands[1] || p.name, font, max);
}
export const polar = (r, t) => [+(r * Math.sin(t)).toFixed(2), +(-r * Math.cos(t)).toFixed(2)];
export function ringPath(r1, r2, t1, t2){
  const big = t2 - t1 > Math.PI ? 1 : 0;
  const [x1, y1] = polar(r2, t1), [x2, y2] = polar(r2, t2), [x3, y3] = polar(r1, t2), [x4, y4] = polar(r1, t1);
  return `M${x1},${y1}A${r2},${r2} 0 ${big} 1 ${x2},${y2}L${x3},${y3}A${r1},${r1} 0 ${big} 0 ${x4},${y4}Z`;
}
export const FAN_W = [0, 84, 84, 84, 140, 134, 120, 106, 94], FAN_MAX = 20;
const fanW = g => FAN_W[g] || 88;
export const FF = 'Figtree, system-ui, sans-serif';
export function fitFs(t, weight, max, min, w){
  if (!t) return max;
  mctx.font = `${weight} ${max}px ${FF}`;
  const m = mctx.measureText(t).width;
  return m <= w ? max : Math.max(min, Math.floor(max * w / m * 10) / 10);
}
function fitGiven(t, font, max){
  mctx.font = font;
  if (mctx.measureText(t).width <= max) return t;
  const parts = t.split(/\s+/);
  if (parts.length > 1){
    const short = parts[0] + ' ' + parts.slice(1).map(x => x[0] + '.').join(' ');
    if (mctx.measureText(short).width <= max) return short;
    if (mctx.measureText(parts[0]).width <= max) return parts[0];
  }
  return fitText(t, font, max);
}
export function relation(n){
  const g = Math.floor(Math.log2(n) + 1e-9), kin = cap(bloodLabel(g, 0, n % 2 ? 'F' : 'M'));
  return g < 2 ? kin : t(`chart.${Math.floor(n / 2 ** (g - 1)) & 1 ? 'maternal' : 'paternal'}`, {kin});
}
// Where every segment sits: {n, g, pid, t1, t2}, plus empty ones (pid null) beside a known person.
// Even: every position gets the same angle. Fitted: angle follows how much ancestry is known, which
// keeps generation 10 and beyond readable because unknown lines take no room.
export function fanSegs(focus, G, a0, span, fitted, deco){
  const segs = [];
  if (deco){
    for (let g = 1; g <= G; g++){ const da = span / 2 ** g; for (let i = 0; i < 2 ** g; i++){ const n = 2 ** g + i, on = deco(n, g); if (on || g === 1 || deco(n >> 1, g - 1)) segs.push({n, g, pid: on ? 1 : null, t1: a0 + i * da, t2: a0 + (i + 1) * da}); } }
    return segs;
  }
  const {top, gens} = slotTree(focus, G);
  for (let g = gens.length - 1; g >= 0; g--) for (const s of gens[g]){
    const a = s.fa ? s.fa.w : 0, b = s.mo ? s.mo.w : 0;
    s.lone = !s.fa !== !s.mo; s.w = Math.max(1, a + b + (s.lone ? .5 : 0));
  }
  top.t1 = a0; top.t2 = a0 + span;
  for (const gen of gens) for (const s of gen){
    if (s.g === G) continue;
    const known = s.fa || s.mo, mid = !fitted || !known ? (s.t1 + s.t2) / 2 : s.t1 + (s.t2 - s.t1) * (s.fa ? s.fa.w : .5) / ((s.fa ? s.fa.w : .5) + (s.mo ? s.mo.w : .5));
    if (fitted && !known) continue;
    [[s.fa, s.t1, mid, 2 * s.n], [s.mo, mid, s.t2, 2 * s.n + 1]].forEach(([c, t1, t2, n]) => {
      if (c){ c.t1 = t1; c.t2 = t2; segs.push(c); } else segs.push({n, g: s.g + 1, pid: null, t1, t2, kid: s});
    });
  }
  return segs;
}
/* The lower half: descendants, eldest on the left. Each gets as much room as the last generation below them needs.
   k: 'd1', 'd2'… (ancestors go by number), kid of: up; col: which branch, counted from where the family first divides */
export let fanUpOf = new Map(); // segment → the one it hangs from
export function descSegs(root, G){
  const top = {pid: root, g: 0, kids: [], col: 0}, all = []; let gen = [top];
  for (let g = 1; g <= G && gen.length && all.length < 20000; g++){
    const next = []; for (const s of gen){ const seen = new Set(); childrenOf(P(s.pid)).forEach(c => { if (seen.has(c.id)) return; seen.add(c.id); for (let u = s; u; u = u.up) if (u.pid === c.id) return; const o = {pid: c.id, g, kids: [], up: s, n: 'd' + (all.length + 1), down: true}; s.kids.push(o); all.push(o); next.push(o); }); }
    gen = next;
  }
  for (const s of all) s.col = s.up.col || (s.up.kids.length > 1 ? s.up.kids.indexOf(s) % 4 + 1 : 0);
  for (const s of [...all].reverse().concat(top)) s.w = Math.max(1, s.kids.reduce((a, c) => a + c.w, 0));
  return {top, all};
}
function placeDesc({top, all}, span){
  top.t1 = Math.PI - span / 2; top.t2 = Math.PI + span / 2;
  for (const s of [top, ...all]){ let t = s.t2; for (const c of s.kids){ c.t2 = t; t -= (s.t2 - s.t1) * c.w / s.w; c.t1 = t; } }
  return all;
}
// both halves share the circle by how much there is to show, with a gap on either side
export function fanShare(root, G, down){
  const up = G ? slotTree(root, G).gens.flat().filter(s => !s.fa && !s.mo).length : 0, w = down.top.w, none = !G || !hasParents(P(root));
  const d = G ? clamp(344 * w / (w + (none ? 0 : up)), 64, none ? 254 : 230) : 344; return {up: G ? 344 - d : 0, down: d};
}
/* Brothers and sisters of the ancestors, inside the room of the ancestor: father's side to the left of him, mother's to the right of her, so nothing else moves. Their parents above span them all.
   n: 's5_0', of: the ancestor's segment */
function withSiblings(segs){
  return segs.flatMap(s => {
    const l = s.pid ? siblingsOf(P(s.pid)) : []; if (!l.length) return [s];
    const da = s.t2 - s.t1, own = Math.max(.42, 1.6 / (1.6 + l.length)) * da, w = (da - own) / l.length, left = s.n % 2 === 0, from = left ? s.t1 : s.t1 + own; if (left) s.t1 = s.t2 - own; else s.t2 = s.t1 + own;
    return [s, ...l.map((p, i) => ({n: `s${s.n}_${i}`, g: s.g, pid: p.id, of: s, t1: from + i * w, t2: from + (i + 1) * w}))];
  });
}
export function fanSVG(focus, G, spanDeg, deco, fitted, Gd = 0){
  const desc = Gd ? descSegs(focus, Gd) : null, share = desc && desc.all.length ? fanShare(focus, G, desc) : null; if (share) spanDeg = share.up;
  const span = spanDeg * Math.PI / 180, a0 = -span / 2, dspan = share ? share.down * Math.PI / 180 : 0;
  const segs = fanSegs(focus, G, a0, span, fitted, deco), upper = !deco && prefs.fanSibs ? withSiblings(segs) : segs, lower = share ? placeDesc(desc, dspan) : []; if (!deco) fanUpOf = new Map(lower.map(s => [s.n, s.up.n || '1']));
  const R = [62]; for (let g = 1; g <= Math.max(G, Gd); g++) R[g] = R[g - 1] + fanW(g);
  const towns = !deco && placesOn(); let defs = '', out = ''; const spots = [], pids = new Set(focus ? [focus] : []), L = deco ? null : lens();
  // the line between someone and their parents lies along the ring between them
  const proof = !deco && proofOn(), slots = proof && new Map(upper.map(s => [s.n, s.pid])), step = s => { const kid = s.down ? s.pid : slots.get(s.n >> 1) || focus, r = R[s.g - 1] + 2, m = Math.min((s.t2 - s.t1) * .12, 4 / r); return `<path class="fln g${linkGrade(P(kid))}" d="M${polar(r, s.t1 + m)}A${r} ${r} 0 ${s.t2 - s.t1 - 2 * m > Math.PI ? 1 : 0} 1 ${polar(r, s.t2 - m)}"/>`; };
  for (const s of [...upper, ...lower]){
    const {n, g, pid, t1, t2} = s, r1 = R[g - 1], r2 = R[g], rm = (r1 + r2) / 2, da = t2 - t1;
    if (da * r2 < 1.6) continue; // too thin to see or click
    spots.push([rm * Math.sin((t1 + t2) / 2), -rm * Math.cos((t1 + t2) / 2), Math.max(r2 - r1, Math.min(da, Math.PI) * r2) / 2 + 12]);
    if (!pid){ out += `<path class="fempty" d="${ringPath(r1, r2, t1, t2)}"/>`; continue; }
    const branch = deco ? (g === 1 ? (n === 2 ? 1 : 3) : (n >> (g - 2)) - 3) : s.down ? s.col : branchOf(s.of || s);
    const pct = s.of ? 16 : Math.max(18, 100 - (g - 1) * 12), dark = pct >= 64;
    if (deco){ out += `<g class="fseg"><path class="f" d="${ringPath(r1, r2, t1, t2)}" style="fill:color-mix(in oklab,var(--b${branch}) ${pct}%,var(--fanbase))"/></g>`; continue; }
    const p = P(pid), lc = L.color(p);
    const fill = lc ? `fill:color-mix(in oklab,${lc} ${s.of ? 22 : Math.max(30, pct)}%,var(--fanbase))` : L.keyOf ? `fill:color-mix(in oklab,var(--u) 22%,var(--fanbase))` : `fill:color-mix(in oklab,var(--${branch ? 'b' + branch : 'line'}) ${pct}%,var(--fanbase))`;
    let label = ''; pids.add(pid);
    const tm = (t1 + t2) / 2, yrs = lifespan(p), sur = surnameOf(p), giv = p.given || (sur ? '' : p.name), town = towns ? townText(p) : '';
    if (g <= 3 && da * rm > 74){
      const flip = Math.abs(((tm + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) > Math.PI / 2;
      const fs = [0, 14.5, 13.5, 12.5][g], big = da > Math.PI ? 1 : 0;
      const lines = [[giv, 500, 1], [sur, 700, 1], [yrs, 500, .86], [town, 500, .86]].filter(l => l[0]);
      const ls = fs + 2.5, nl = lines.length;
      lines.forEach(([t, w, k], i) => {
        const off = ((nl - 1) / 2 - i) * ls, c = flip ? rm - off : rm + off;
        const r = +(flip ? c + fs * .35 : c - fs * .35).toFixed(2);
        const [ax, ay] = polar(r, flip ? t2 : t1), [bx, by] = polar(r, flip ? t1 : t2);
        defs += `<path id="fa${n}_${i}" d="M${ax},${ay}A${r},${r} 0 ${big} ${flip ? 0 : 1} ${bx},${by}"/>`;
        const maxW = da * r - 12;
        let f = fs * k;
        if (w === 700) f = fitFs(t, 700, f, f * .72, maxW);
        const txt = w === 500 && k === 1 ? fitGiven(t, `500 ${f}px ${FF}`, maxW) : fitText(t, `${w} ${f}px ${FF}`, maxW);
        if (txt) label += `<text style="font-size:${f.toFixed(1)}px;font-weight:${w}"${k < 1 ? ' class="y"' : ''}><textPath href="#fa${n}_${i}" startOffset="50%" text-anchor="middle">${esc(txt)}</textPath></text>`;
      });
    } else {
      const room = da * rm, len = fanW(g) - 14, deg = tm * 180 / Math.PI - 90, flip = Math.sin(tm) < 0;
      const rot = `rotate(${deg.toFixed(2)})` + (flip ? ` rotate(180 ${rm} 0)` : '');
      let lines = [], fs = 0;
      if (town && room >= 54){ fs = Math.min(12.5, room / 4.6); lines = [[giv, 500, 1], [sur, 700, 1], [yrs, 500, .86], [town, 500, .86]]; }
      else if (room >= 40){ fs = Math.min(12.5, room / 3.5); lines = [[giv, 500, 1], [sur, 700, 1], [town || yrs, 500, .86]]; }
      else if (room >= 25){ fs = Math.min(12, room / 2.3); lines = [[sur, 700, 1], [giv, 500, .9]]; }
      else if (room >= 8){ fs = Math.min(11.5, room * .78); lines = [[sur || giv, 700, 1]]; }
      lines = lines.filter(l => l[0]);
      const ls = fs * 1.15, nl = lines.length;
      label = lines.map(([t, w, k], i) => {
        let f = fs * k;
        if (w === 700) f = fitFs(t, 700, f, f * .72, len);
        const txt = w === 500 && k === 1 ? fitGiven(t, `500 ${f}px ${FF}`, len) : fitText(t, `${w} ${f}px ${FF}`, len);
        const y = (i - (nl - 1) / 2) * ls + fs * .35;
        return txt ? `<text transform="${rot}" text-anchor="middle" x="${rm}" y="${y.toFixed(1)}" style="font-size:${f.toFixed(1)}px;font-weight:${w}"${k < 1 ? ' class="y"' : ''}>${esc(txt)}</text>` : '';
      }).join('');
    }
    // a tick on the outer rim: this line goes further back than the chart shows
    const more = !s.of && (s.down ? g === Gd && hasChildren(p) : g === G && hasParents(p)) ? `<path class="fmore" d="${ringPath(r2 + 3, r2 + 7, t1 + Math.min(da * .2, 3 / r2), t2 - Math.min(da * .2, 3 / r2))}"/>` : '';
    out += `<g class="fseg${dark ? ' dk' : ''}${s.of ? ' sib' : shaky(pid) ? ' weak' : bare(pid) ? ' bare' : ''}" data-pid="${esc(pid)}" data-n="${n}"><path class="f" d="${ringPath(r1, r2, t1, t2)}" style="${fill}"/>${town ? `<path class="fpl${town[0] === '~' ? ' guess' : ''}" d="${ringPath(r2 - 8, r2 - 1, t1 + Math.min(da / 4, 1 / r2), t2 - Math.min(da / 4, 1 / r2))}" style="fill:${placeCol(p)}"/>` : ''}${proof && !s.of ? step(s) : ''}${label}${more}</g>`;
  }
  if (deco) out += `<g class="fcenter"><circle r="${R[0]}"/></g>`;
  else {
    const p = P(focus);
    const sur = surnameOf(p), giv = p.given || (sur ? '' : p.name);
    // surname: shrink first; if still too wide, break a double name over two lines
    let sl = sur ? [sur] : [], sfs = 17;
    if (sur){
      mctx.font = `600 17px Fraunces, Georgia`;
      sfs = Math.max(11, Math.min(17, 17 * 108 / mctx.measureText(sur).width));
      if (sfs < 13.5 && /[\s-]/.test(sur)){
        const cut = sur.search(/[\s-][^\s-]*$/);
        sl = [sur.slice(0, cut + (sur[cut] === '-' ? 1 : 0)).trim(), sur.slice(cut + 1).trim()];
        mctx.font = `600 15px Fraunces, Georgia`;
        sfs = Math.max(11, Math.min(15, 15 * 104 / Math.max(...sl.map(x => mctx.measureText(x).width))));
      }
      sl = sl.map(x => fitText(x, `600 ${sfs}px Fraunces, Georgia`, 110));
    }
    const gv = giv ? fitGiven(giv, `500 13px ${FF}`, 100) : '';
    const rows = [...(gv ? [[gv, `font:500 13px ${FF};opacity:.9`, 15]] : []), ...sl.map(x => [x, `font:600 ${sfs.toFixed(1)}px var(--serif)`, sfs + 2]), [fitText(lifespan(p), `500 12px ${FF}`, 100), 'font-size:12px;opacity:.8', 16]];
    const total = rows.reduce((a, r) => a + r[2], 0);
    let y = -total / 2;
    out += `<g class="fseg fcenter" data-pid="${esc(focus)}" data-n="1"><circle r="${R[0]}"/>` +
      rows.map(([t, st, h]) => { y += h; return `<text text-anchor="middle" x="0" y="${(y - 4).toFixed(1)}" style="${st}">${esc(t)}</text>`; }).join('') + '</g>';
    out = out.replace(/<g class="fseg fcenter"/, () => fanMeets(focus, upper, R) + '<g class="fseg fcenter"');
  }
  // how far a sector reaches to the side and past the middle
  const side = (h, r) => h >= Math.PI / 2 ? r : r * Math.sin(h), past = (h, r) => Math.max(R[0], h > Math.PI / 2 ? -r * Math.cos(h) : 0), hu = span / 2, hd = dspan / 2, ru = R[G], rd = dspan ? R[Math.max(...lower.map(s => s.g))] : R[0];
  const xr = Math.max(R[0], side(hu, ru), dspan ? side(hd, rd) : 0);
  const grid = !deco && prefs.fanGrid ? fanGrid(focus, R, G, dspan ? Math.max(...lower.map(s => s.g)) : 0, span, dspan) : {back: '', front: ''};
  return {html: `<g><defs>${defs}</defs>${grid.back}</g>${out}${grid.front}`, pids, spots, both: !!share, bounds: {x1: -xr, x2: xr, y1: -Math.max(ru, dspan ? past(hd, rd) : 0), y2: Math.max(past(hu, ru), dspan ? rd : 0)}};
}
// years of birth of everyone n generations up (n > 0) or down (n < 0)
function yearsAt(id, n){ const m = memo('yearsAt:' + id, () => { const o = new Map(), add = (g, pid) => (o.get(g) || o.set(g, []).get(g)).push(pid); for (const [pid, v] of ancestorsDist(id)) add(v.d, pid); for (const [pid, d] of descDist(id)) if (d) add(-d, pid); return new Map([...o].map(([g, l]) => [g, yearSpan(l)])); }); return m.get(n) || ''; }
export const genMark = (x, y, n, wide = true) => { const t = genTag(genOf(state.root) + n), yr = wide ? yearsAt(state.root, n) : ''; return `<g class="flab" data-n="${n}" data-at="${f1(x)} ${f1(y)}" transform="translate(${f1(x)} ${f1(y)})">${yr ? `<g class="full"><rect x="-38" y="-17" width="76" height="34" rx="8"/><text y="-2" text-anchor="middle">${t}</text><text class="y" y="11.5" text-anchor="middle">${yr}</text></g>` : ''}<g class="slim"${yr ? ' style="display:none"' : ''}><rect x="-17" y="-10" width="34" height="20" rx="8"/><text y="4.5" text-anchor="middle">${t}</text></g></g>`; };
// the labels stay readable when zoomed out: never smaller than on a button, without years below k .7, and only as many as fit side by side
export let marksAt = null;
export function sizeMarks(k = cam.k){
  if (marksAt === k) return; marksAt = k; const z = Math.max(1, 1 / k); let last = null, up = null;
  for (const el of [...fanLayer.querySelectorAll('.flab')].sort((a, b) => (b.dataset.n > 0) - (a.dataset.n > 0) || Math.abs(b.dataset.n) - Math.abs(a.dataset.n))){
    const [x, y] = el.dataset.at.split(' ').map(Number), full = el.querySelector('.full'), years = !!full && k >= .7, w = (years ? 80 : 38) * z, h = (years ? 38 : 24) * z; if (up !== el.dataset.n > 0){ up = el.dataset.n > 0; last = null; }
    const on = !last || Math.abs(x - last[0]) >= (w + last[2]) / 2 || Math.abs(y - last[1]) >= (h + last[3]) / 2; el.style.display = on ? '' : 'none'; if (!on) continue;
    last = [x, y, w, h]; el.setAttribute('transform', `translate(${x} ${y})${z > 1 ? ` scale(${z.toFixed(3)})` : ''}`); if (full){ full.style.display = years ? '' : 'none'; full.nextSibling.style.display = years ? 'none' : ''; }
  }
}
/* Generations as rings all the way round, also where nobody is known. They lie behind the people and change neither the chart nor its size */
function fanGrid(root, R, G, Gd, span, dspan){
  // an open fan ends on both sides in one straight line, EDGE below its own edge; where the two lines meet, the rings close
  const EDGE = 60, top = Math.max(G, Gd), open = !dspan && span < 2 * Math.PI - .01, h0 = span / 2, meet = open && h0 > Math.PI / 2 + .01 ? EDGE / Math.sin(Math.PI - h0) : 0, end = r => open && r > meet ? h0 + Math.asin(Math.min(1, EDGE / r)) : Math.PI, full = r => end(r) >= Math.PI - 1e-6;
  const ring = r => ringPath(0, r, -Math.PI, 0).replace(/L.*/, '') + `A${r},${r} 0 0 1 ${polar(r, Math.PI)}Z`, corner = polar(meet, Math.PI);
  const arc = r => full(r) ? ring(r) : `M${polar(r, -end(r))}A${r},${r} 0 ${end(r) > Math.PI / 2 ? 1 : 0} 1 ${polar(r, end(r))}`;
  let back = '', front = ''; const gap = (2 * Math.PI - span - dspan) / 4; // half of the gap on either side, when there are two halves
  for (let g = 1; g <= top; g++){
    const r1 = R[g - 1], r2 = R[g], d = full(r2) ? ring(r2) + ring(r1) : full(r1) ? `${arc(r2)}L${corner}Z${ring(r1)}` : `${arc(r2)}L${polar(r1, end(r1))}A${r1},${r1} 0 ${end(r1) > Math.PI / 2 ? 1 : 0} 0 ${polar(r1, -end(r1))}Z`;
    back += `<path class="fband${g % 2 ? ' odd' : ''}" fill-rule="evenodd" d="${d}"/><path class="fring" d="${arc(r2)}"/>`;
  }
  if (open && top) for (const z of [-1, 1]) back += `<path class="fring fend" d="M${full(R[0]) ? corner : polar(R[0], z * end(R[0]))}L${polar(R[top], z * end(R[top]))}"/>`;
  const put = (g, n, t, room) => { const [x, y] = polar((R[g - 1] + R[g]) / 2, t); front += genMark(x, y, n, room > 60); };
  for (let g = 1; g <= G; g++){ const rm = (R[g - 1] + R[g]) / 2, room = dspan ? 2 * gap * rm : (2 * Math.PI - span) * rm; put(g, g, dspan ? -span / 2 - gap : room < 90 ? -Math.PI : -span / 2 - Math.asin(EDGE / 2 / rm), room); }
  for (let g = 1; g <= Gd; g++) put(g, -g, span / 2 + gap, 2 * gap * (R[g - 1] + R[g]) / 2);
  return {back, front};
}
export let fanPids = new Set(), fanSpots = [];
// segments outside the window are switched off, so a big fan pans smoothly when zoomed in
export function cullFan(){
  sizeMarks();
  const [x1, y1, x2, y2] = worldView(60);
  for (const s of fanSpots){
    const on = s[0] + s[2] > x1 && s[0] - s[2] < x2 && s[1] + s[2] > y1 && s[1] - s[2] < y2;
    if (on !== s.on){ s.on = on; s.el.style.display = on ? '' : 'none'; }
  }
}
// names too small to read are not painted: they cost more than all the rest. Looked at when the camera rests, not while it moves
export function smallNames(all = false){ for (const s of fanSpots){ const small = !all && s.fs * cam.k < 3; if (small !== !!s.small){ s.small = small; s.el.classList.toggle('small', small); } } }
// generations down to every descendant
let descMemo = null;
export function descDist(root){
  if (descMemo?.D === D && descMemo.root === root) return descMemo.m;
  const m = new Map([[root, 0]]); let gen = [root]; for (let d = 1; gen.length; d++){ const next = []; for (const id of gen) for (const c of childrenOf(P(id))) if (!m.has(c.id)){ m.set(c.id, d); next.push(c.id); } gen = next; }
  descMemo = {D, root, m}; return m;
}
export const fanDownMax = () => Math.min(FAN_MAX, Math.max(...descDist(state.root).values()));
export const fanDownDepth = () => clamp(prefs.fanDown ?? 99, prefs.fanGens < 1 ? 1 : 0, fanDownMax()); // never both halves gone
export const fanDepth = () => Math.max(fanDownMax() ? 0 : 1, Math.min(prefs.fanGens, FAN_MAX, reach(state.root).g || 1));
export const fanFitted = () => prefs.fanFit ?? fanDepth() > 7;
export function renderFan(opts = {}){
  if (shaped()) return renderLeaf(opts);
  const {html, bounds, pids, spots, both} = fanSVG(state.root, fanDepth(), prefs.fanSpan, null, fanFitted(), fanDownDepth()); $('#spanSeg').hidden = both;
  fanLayer.innerHTML = html; fanPids = pids; marksAt = null;
  spots.forEach((s, i) => { s.el = fanLayer.children[i + 1]; s.on = true; s.small = false; s.fs = Math.max(0, ...[...s.el.querySelectorAll('text')].map(x => parseFloat(x.style.fontSize))); }); fanSpots = spots; // child 0 holds <defs> and whatever lies behind the people
  setLastBounds(bounds);
  if (opts.initial || opts.refit || opts.reroot || opts.fit) animateCam(fitBounds(bounds, 1.2), opts.initial ? 0 : MOVE);
  renderLegend([...pids]);
  smallNames(); markFan(); applyHL(); applyTT();
}
// outline the selected ancestor and everyone between them and the centre
export function markFan(n){
  if (shaped()) return markLeaf(n);
  const segs = new Map([...fanLayer.querySelectorAll('.fseg[data-pid]')].map(g => [g.dataset.n, g])), of = id => { for (const [k, g] of segs) if (g.dataset.pid === id) return k; }, next = k => k[0] === 'd' ? fanUpOf.get(k) : k[0] === 's' ? k.slice(1).split('_')[0] : k === '1' ? null : String(k >> 1);
  for (const g of segs.values()) g.classList.remove('sel', 'lin');
  n = n ? String(n) : of(picked()); let first = true;
  if (n === '1' && state.home !== state.root){ n = of(state.home); first = false; } // from an ancestor in the middle: the way down to the home person
  for (; n && n !== '1'; n = next(n), first = false) segs.get(n)?.classList.add(first ? 'sel' : 'lin');
}

export const descTip = id => { const p = P(id), mates = p.fams.map(f => spouseIn(F(f), id)).filter(Boolean).map(x => P(x).name); const kin = cap(bloodKin(id, state.root)?.label || t('chart.descendant')); return mates.length ? t('chart.withMates', {kin, names: listJoin(mates.slice(0, 3))}) : kin; };
export function hideTip(){ tip.hidden = true; }

// other modules change these through here: imports are read-only
export const setFanSpots = (v) => (fanSpots = v);
export const setFanUpOf = (v) => (fanUpOf = v);
export const setFanPids = (v) => (fanPids = v);
export const setMarksAt = (v) => (marksAt = v);

export function init() {
  fanLayer.addEventListener('click', e => {
    if (dragDist > 5) return;
    const g = e.target.closest('.fseg[data-pid]'); if (!g) return;
    hideTip();
    if (g.dataset.pid === picked()){ setPanel(true); return; }
    select(g.dataset.pid, {slot: g.dataset.n});
  });
  fanLayer.addEventListener('pointerleave', () => hideTip());
  fanLayer.addEventListener('pointermove', e => {
    if (drag && dragDist > 4) return;
    const g = e.target.closest('.fseg[data-pid]'), mt = e.target.closest('.mt'); if (mt){ const l = meetsOf(state.root).loops[mt.dataset.meetgo - 1]; showTip(e, `<b>${esc(meetTops(l))}</b><span>${esc(t(l.tops.length > 1 ? 'chart.meetCouple' : 'chart.meetPerson', {name: P(l.m.pid).name}))}</span>`); return; }
    if (!g){ hideTip(); return; }
    showTip(e, personTip(P(g.dataset.pid), g.dataset.n[0] === 'd' ? descTip(g.dataset.pid) : g.dataset.n[0] === 's' ? cap(kinship(g.dataset.pid, state.root)?.label || '') : +g.dataset.n > 1 ? relation(+g.dataset.n) : ''));
  });
}
