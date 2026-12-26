import { t } from '../i18n.js';
import { isWeak, shaky } from '../data/weak.js';
import { D, P, fatherOf, hasChildren, hasParents, lifespan, parentFamily, surnameOf } from '../data/relations.js';
import { $, clamp, esc, f1, fanLayer, prefs, seeded, stage, state } from '../ui/dom.js';
import { MOVE, animateCam, applyCam, cam, camTo, fitBounds, pinch } from './camera.js';
import { ctx, hoverSlot, nodeAlpha, paintFrame, setHoverSlot, under } from './surface.js';
import { lastBounds, setLastBounds, worldView } from './tree.js';
import { branchOf, slotTree } from './slots.js';
import {
  FF, descDist, descSegs, fanDepth, fanDownDepth, fanPids, fanShare, fitText, genMark, setFanPids, setFanSpots, setFanUpOf, setMarksAt, sizeMarks,
} from './fan.js';
import { kmApart } from '../pages/stats.js';
import { ancestorsDist } from '../data/kinship.js';
import { applyHL } from './highlights.js';
import { byYear, lens, renderLegend } from './lenses.js';
import { bestPlace } from './places.js';
import { lifeRange } from './timeline.js';
import { applyTT } from './timetravel.js';
import { rc } from './minimap.js';
import { firstName, memo, placeParts } from '../pages/pages.js';
import { placeFix } from '../pages/map.js';
import { RING, RING_WOODS, SKY, posterSlots, ringArc, ringLines, ringName, ringPiece, starDrift, starSize, textW } from '../pages/poster.js';
import { dive } from './dive.js';

/* =====================================================================
   The tree in other shapes: the pictures of the poster to walk around in (SHAPES). Botanical tree, night sky and tree rings share everything here:
   a plan of every shape, one picture of it that is moved with the camera (drawLeaf), finding who is under the pointer, selection, generations and exports.
   Botanical tree: ancestors are leaves, descendants grow down as roots. leafPlan() works out every shape once, as path data in plain colours: the canvas draws it (leafPaint), exports write it as SVG (leafSVG).
   ===================================================================== */
const LEAF_GREENS = ['#5f8a45', '#83a350', '#3f7a58', '#9aa84f', '#5c9468', '#b09a45', '#4d7d35', '#7fae6a'], ROOT_TONES = ['#b07d50', '#c4935a', '#98693f', '#c9a566'];
const smooth = pts => { let d = ''; for (let i = 1; i < pts.length - 1; i++) d += `Q${f1(pts[i][0])} ${f1(pts[i][1])} ${f1((pts[i][0] + pts[i + 1][0]) / 2)} ${f1((pts[i][1] + pts[i + 1][1]) / 2)}`; const e = pts.at(-1); return d + `L${f1(e[0])} ${f1(e[1])}`; };
const curve = pts => `M${f1(pts[0][0])} ${f1(pts[0][1])}` + smooth(pts), ribbon = (a, b) => curve(a) + `L${f1(b.at(-1)[0])} ${f1(b.at(-1)[1])}` + smooth([...b].reverse()) + 'Z';
/* A piece of wood along a cubic, w0 wide at the start and w1 at the end: outline, shadow away from the light (upper left), a lit edge, grain and knots */
export function wood(p, c1, c2, q, w0, w1, rnd, flare = .18, flat = false){ // flat: cut straight at the start
  const N = clamp(Math.round((Math.hypot(c1[0] - p[0], c1[1] - p[1]) + Math.hypot(c2[0] - c1[0], c2[1] - c1[1]) + Math.hypot(q[0] - c2[0], q[1] - c2[1])) / 13), 5, 22), rough = w0 > 4 ? .07 : 0, mid = [];
  for (let i = 0; i <= N; i++){
    const t = i / N, u = 1 - t, xy = [0, 1].map(j => u * u * u * p[j] + 3 * u * u * t * c1[j] + 3 * u * t * t * c2[j] + t * t * t * q[j]), d = [0, 1].map(j => u * u * (c1[j] - p[j]) + 2 * u * t * (c2[j] - c1[j]) + t * t * (q[j] - c2[j])), l = Math.hypot(...d) || 1;
    const h = (w0 + (w1 - w0) * t ** .8 + w0 * flare * u ** 5) / 2, e = i && i < N ? 1 : 0; mid.push({x: xy[0], y: xy[1], nx: -d[1] / l, ny: d[0] / l, a: h * (1 + e * rough * (rnd() * 2 - 1)), b: h * (1 + e * rough * (rnd() * 2 - 1)), h});
  }
  const at = (m, f) => [m.x + m.nx * (f > 0 ? m.a : m.b) * f, m.y + m.ny * (f > 0 ? m.a : m.b) * f], along = f => mid.map(m => at(m, f)), strip = (f, g) => ribbon(mid.map((m, i) => at(m, g + (f - g) * Math.min(1, i / 4))), along(g)), m = mid[N >> 1], dark = m.nx * .5 + m.ny * .85 > 0 ? 1 : -1, r = f1(mid[N].h);
  const L = along(1), R = along(-1), r0 = f1(mid[0].h), body = curve(L) + `A${r} ${r} 0 0 0 ${f1(R[N][0])} ${f1(R[N][1])}` + smooth([...R].reverse()) + (flat ? 'Z' : `A${r0} ${r0} 0 0 0 ${f1(L[0][0])} ${f1(L[0][1])}Z`), big = Math.max(w0, w1), out = {body, mid, w: big, line: curve(mid.map(m => [m.x, m.y]))};
  if (big > 2.4){ out.shade = strip(dark * .98, dark * .3); out.lit = strip(-dark * .82, -dark * .45); }
  if (big > 5){
    let g = '', k = ''; const n = clamp(Math.round(big / 2.6), 2, 26);
    for (let i = 0; i < n; i++){ const f = -.86 + 1.72 * (i + rnd() * .8) / n, a = Math.floor(rnd() * N * .5), b = Math.min(N, a + 3 + Math.floor(rnd() * N)); if (b - a > 1) g += curve(mid.slice(a, b + 1).map(m => at(m, clamp(f + (rnd() - .5) * .16, -.93, .93)))); }
    if (big > 15) for (let i = 0; i < Math.min(3, big / 18); i++){ const j = 1 + Math.floor(rnd() * (N - 2)), m = mid[j], f = (rnd() - .5) * .9, [x, y] = at(m, f), s = m.h * (.13 + rnd() * .1), an = f1(Math.atan2(m.nx, -m.ny) * 180 / Math.PI); for (const z of [1, .5]) k += `M${f1(x - m.ny * s * 1.9 * z)} ${f1(y + m.nx * s * 1.9 * z)}A${f1(s * 1.9 * z)} ${f1(s * z)} ${an} 1 0 ${f1(x + m.ny * s * 1.9 * z)} ${f1(y - m.nx * s * 1.9 * z)}A${f1(s * 1.9 * z)} ${f1(s * z)} ${an} 1 0 ${f1(x - m.ny * s * 1.9 * z)} ${f1(y + m.nx * s * 1.9 * z)}`; }
    out.grain = g + k;
  }
  return out;
}
/* A leaf with a slight bend, its darker half, and its veins */
export function leafShape(x, y, an, len, bend = .08){
  const c = Math.cos(an), s = Math.sin(an), M = (u, v) => { const X = u * len, Y = (v + bend * 4 * u * (1 - u)) * len; return `${f1(x + X * c - Y * s)} ${f1(y + X * s + Y * c)}`; }, up = `C${M(.16, -.3)} ${M(.62, -.34)} ${M(1, 0)}`, low = `C${M(.62, .34)} ${M(.16, .3)} ${M(0, 0)}`, rib = `C${M(.3, 0)} ${M(.7, 0)}`;
  return {body: `M${M(0, 0)}${up}${low}Z`, half: `M${M(0, 0)}${rib} ${M(1, 0)}${low}Z`, veins: `M${M(-.12, 0)}L${M(0, 0)}${rib} ${M(.94, 0)}` + [.22, .42, .62].map(u => `M${M(u, 0)}L${M(u + .17, -.15 + u * .06)}M${M(u, 0)}L${M(u + .17, .15 - u * .06)}`).join('')};
}
export let leafNow = null, leafSel = null, leafMemo = null;
function shapePlan(view, root, G, Gd){ const key = [view, root, G, Gd].join('/'); return leafMemo?.D === D && leafMemo.key === key ? leafMemo : leafMemo = Object.assign(SHAPES[view].plan(root, G, Gd), {D, key, root, view}); }
// everyone in both halves with their share of the width, a to b between 0 and 1: ancestors by what is known above them, descendants eldest on the left
function bothHalves(root, G, Gd){
  const all = G ? posterSlots(root, G) : [[{...slotTree(root, 0).top, w: 1, at: .5}]], up = all.slice(1).flat(), {top: dtop, all: down} = descSegs(root, Gd);
  dtop.a = 0; dtop.b = 1; for (const s of [dtop, ...down]){ let t = s.a; for (const c of s.kids){ c.a = t; t += (s.b - s.a) * c.w / s.w; c.b = t; } s.at = (s.a + s.b) / 2; }
  setFanUpOf(new Map(down.map(s => [s.n, s.up.n || '1']))); return {top: all[0][0], up, depth: all.length - 1, dtop, down, dd: Math.max(0, ...down.map(s => s.g))};
}
// each half is as large as its names need: room along the edge for the ends, and for every generation on the way out
const halfSize = (n, gens, span) => { const q = .95, tot = gens ? (1 - q ** gens) / (1 - q) : 1; return {span, rho: g => g ? .09 + .91 * (1 - q ** g) / (1 - q) / tot : 0, R: gens ? clamp(Math.max(gens * 116 + 90, n * 15 / span), 260, 14000) : 0}; };
const widen = (H, tips) => { if (tips.length) H.R = clamp(Math.max(H.R, ...tips.map(s => 10 / ((s.b - s.a) * H.span * H.rho(s.g)))), 260, Math.max(H.R * 1.8, 700)); };
// a name with as much of it, and as large, as fits: room across, space along
function nameFit(p, room, space){
  const short = [firstName(p), surnameOf(p)].filter(Boolean).join(' '), yr = lifespan(p);
  let fs = clamp(room * .6, 6.5, 14.5), t = p.name; if (textW(t, `600 ${fs}px Figtree`) > space) t = short; const wide = textW(t, `600 ${fs}px Figtree`); if (wide > space) fs *= Math.max(0, space) / wide; if (fs < 6){ fs = 6; t = fitText(short, `600 6px ${FF}`, Math.max(0, space)); } fs = Math.floor(fs * 4) / 4;
  const two = !!yr && !!t && room > fs * 2.3 && fs > 7; return {t, fs, yr: two ? yr : '', tw: t ? Math.max(textW(t, `600 ${fs}px Figtree`), two ? textW(yr, `400 ${fs * .78}px Figtree`) : 0) : 0};
}
function leafPlan(root, G, Gd){
  const {top, up, depth, dtop, down, dd} = bothHalves(root, G, Gd), rnd = seeded(11 + up.length);
  const tips = up.filter(s => !s.fa && !s.mo), U = halfSize(tips.length, depth, Math.PI * 1.1), W = halfSize(dtop.w, dd, Math.PI * .92); widen(U, tips);
  const size = clamp(U.R / 700, .6, 3), thick = w => (1.2 + 2.2 * w ** .6) * Math.min(size, 1.7), trunk = Math.max(up.length ? thick(top.w) * 1.5 : 0, thick(dtop.w) * 1.2, 18), hi = up.length ? Math.max(150 * Math.max(.75, Math.min(size, 1.6)), trunk * 2.4) : 80, ground = 52, base = [0, -hi];
  const pu = (t, g) => { const a = (t - .5) * U.span, r = U.R * U.rho(g); return [r * .98 * Math.sin(a), -hi - r * .92 * Math.cos(a) * (.9 + .1 * Math.cos(a))]; }, pd = (t, g) => { const a = (t - .5) * W.span, r = W.R * W.rho(g); return [r * 1.08 * Math.sin(a), ground + 12 + r * .8 * Math.cos(a)]; };
  const b = {x1: -220, x2: 220, y1: -hi - 60, y2: 110}, items = [], of = new Map();
  top.p = base; top.wd = trunk; dtop.p = [0, ground - 6]; dtop.wd = trunk * .9;
  const add = (s, at, H, G0) => {
    const p = P(s.pid), below = !!s.down, kid = below ? s.up : s.kid, g = s.g, q = at(s.at, g), dg = f => at(kid.at + (s.at - kid.at) * f[0], g - 1 + f[1]); s.p = q; s.wd = thick(s.w);
    const c1 = g === 1 ? below ? [0, ground + 50] : [0, -hi - H.R * H.rho(1) * .45] : dg([0, .5]), c2 = dg([1, .45]), an = Math.atan2(q[1] - c2[1], q[0] - c2[0]), room = (s.b - s.a) * H.span * H.R * H.rho(g), len = clamp(9 + room * .55, 11, 38);
    // a branch leaves its limb on the side it grows to
    const w0 = Math.min(s.wd * 1.18, kid.wd * .94), tx = c1[0] - kid.p[0], ty = c1[1] - kid.p[1], tl = Math.hypot(tx, ty) || 1, side = Math.sign(tx * (q[1] - kid.p[1]) - ty * (q[0] - kid.p[0])), off = side * Math.max(0, kid.wd * .92 - w0) * .5, back = kid.wd * (g === 1 ? .9 : .5), k = [kid.p[0] - ty / tl * off - tx / tl * back, kid.p[1] + tx / tl * off - ty / tl * back];
    const w = wood(k, [c1[0] - ty / tl * off, c1[1] + tx / tl * off], c2, q, w0, s.wd * .84, rnd), next = below ? s.kids.length : (s.fa ? 1 : 0) + (s.mo ? 1 : 0), more = below ? g === Gd && hasChildren(p) : g === G0 && hasParents(p);
    const lone = next === 1, turn = lone ? (s.n % 2 || q[0] < 0 ? 1 : -1) * .62 : 0, a2 = an + turn, start = next ? s.wd * .3 : 0, lx = q[0] + Math.cos(a2) * start, ly = q[1] + Math.sin(a2) * start, nx = next ? at(s.at, g + 1) : null, space = nx ? Math.hypot(nx[0] - q[0], nx[1] - q[1]) - len - start - 8 : 170;
    const flip = Math.cos(a2) < 0, {t, fs, yr, tw} = nameFit(p, room, space), far = len + 5 + tw, ex = lx + Math.cos(a2) * far, ey = ly + Math.sin(a2) * far;
    const leaves = below ? [] : [leafShape(lx, ly, a2, len, (s.n % 2 ? 1 : -1) * .07)]; if (!below && !next) for (const z of [1, -1]) leaves.push(leafShape(q[0] - Math.cos(an) * len * .3, q[1] - Math.sin(an) * len * .3, an + z * .95, len * .5, z * .1)); // whoever ends a line gets a small spray
    const bulb = below ? {x: q[0] + Math.cos(a2) * len * .32, y: q[1] + Math.sin(a2) * len * .32, rx: len * .36, ry: len * .25, an: a2} : null;
    const m = 16 + s.wd, xs = [k[0], q[0], ex, c1[0], c2[0]], ys = [k[1], q[1], ey, c1[1], c2[1]], it = {pid: s.pid, n: below ? s.n : s.n, g, s, below, up: below ? s.up.n : s.kid.n, p: q, w, leaves, bulb, more, lx, ly, a: a2, flip, len, t, fs, yr, tw, tip: !next, room, tone: below ? ROOT_TONES[s.col % 4] : LEAF_GREENS[(branchOf(s) * 2 + (s.n & 1) + g) % 8], x1: Math.min(...xs) - m, x2: Math.max(...xs) + m, y1: Math.min(...ys) - m, y2: Math.max(...ys) + m};
    b.x1 = Math.min(b.x1, q[0], ex); b.x2 = Math.max(b.x2, q[0], ex); b.y1 = Math.min(b.y1, q[1], ey); b.y2 = Math.max(b.y2, q[1], ey); items.push(it); of.set(String(it.n), it);
  };
  for (const s of up) add(s, pu, U, G); for (const s of down) add(s, pd, W, Gd);
  items.sort((x, y) => x.g - y.g); // every branch starts inside the thicker one it leaves and lies on top of it
  const bole = [wood([0, ground + 6], [trunk * .05, ground - hi * .4], [-trunk * .06, -hi * .5], base, trunk * 1.25, trunk * .74, rnd, .75, true)], feet = [-1, 1, -.55, .5].map(z => wood([trunk * .42 * z, ground - trunk * .75], [trunk * .6 * z, ground - trunk * .2], [trunk * 1.1 * z, ground - 2], [trunk * 1.75 * z, ground + 5 + 4 * Math.abs(z)], trunk * .5, 1.5, rnd, .1, true));
  const gw = Math.max(210, trunk * 5), gy = x => ground - 9 * (1 - (x / gw) ** 2); let blades = ''; for (let i = 0; i < 90; i++){ const x = (rnd() * 2 - 1) * gw * .96, y = gy(x) + rnd() * 9, h = 5 + rnd() * 9; blades += `M${f1(x)} ${f1(y)}Q${f1(x + rnd() * 2 - 1)} ${f1(y - h * .6)} ${f1(x + (rnd() - .5) * 9)} ${f1(y - h)}`; }
  const p = P(root), nm = fitText(p.name, '600 17px Fraunces, Georgia', 300), life = lifespan(p), pw = Math.max(110, textW(nm, '600 17px Fraunces'), textW(life, `500 12px Figtree`)) + 34;
  const blobs = up.filter(s => s.g > 1 || depth < 3).map(s => { const r = clamp((s.b - s.a) * U.span * U.R * U.rho(s.g) * 1.7, 80, 260); return [s.p[0], s.p[1], r]; });
  const plate = {nm, life, w: pw, h: life ? 48 : 34, sc: clamp(trunk / 55, 1, 3)};
  return {items, of, pu, pd, tag: -.03, onRoot: (x, y) => Math.abs(x) < plate.w / 2 * plate.sc && y < 34 && y > 34 - plate.h * plate.sc, depth, dd, bole: [...feet, ...bole], grass: `M${-gw} ${ground}Q0 ${ground - 18} ${gw} ${ground}Q0 ${ground + 20} ${-gw} ${ground}Z`, blades, ground, blobs, soil: {rx: Math.max(gw * 1.15, dd ? W.R * 1.25 : 0), ry: dd ? W.R * 1.05 : 60}, plate, pids: new Set([root, ...items.map(i => i.pid)]), bounds: {x1: b.x1 - 14, x2: b.x2 + 14, y1: b.y1 - 14, y2: b.y2 + 14}};
}
const leafFill = it => { const L = lens(); return L.keyOf ? L.color(P(it.pid)) || 'var(--u)' : it.tone; };
const leafLine = n => { const l = [], pl = leafNow; for (let it = pl?.of.get(String(n)); it; it = pl.of.get(String(it.up))) l.push(it); return l; };
// everything but selection and pointer; z: pixels per unit, box: the part to draw
function leafPaint(c, pl, z, [bx1, by1, bx2, by2]){
  const bark = rc('var(--bark)'), dark = rc('var(--bark-d)'), lit = rc('var(--bark-l)'), bg = rc('var(--bg)'), ink = rc('var(--ink)'), muted = rc('var(--muted)'), P2 = (o, k) => o['_' + k] ??= new Path2D(o[k]), quiet = state.hl ? .4 : 1;
  const glow = (col, x, y, rx, ry, a) => { c.globalAlpha = a; c.drawImage(leafGlow(col), x - rx, y - ry, 2 * rx, 2 * ry); };
  const paintWood = (w, a) => {
    c.globalAlpha = a; const px = w.w * z; if (px < 1.6){ c.strokeStyle = bark; c.lineWidth = Math.max(w.w * .8, .5 / z); c.stroke(P2(w, 'line')); return; }
    c.fillStyle = bark; c.fill(P2(w, 'body')); if (px < 3 || !w.shade) return; c.globalAlpha = a * .5; c.fillStyle = dark; c.fill(P2(w, 'shade')); c.globalAlpha = a * .55; c.fillStyle = lit; c.fill(P2(w, 'lit'));
    if (px > 9 && w.grain){ c.globalAlpha = a * .55; c.strokeStyle = dark; c.lineWidth = Math.max(.7, .6 / z); c.stroke(P2(w, 'grain')); }
  };
  c.lineCap = c.lineJoin = 'round';
  const inn = o => o.x2 > bx1 && o.x1 < bx2 && o.y2 > by1 && o.y1 < by2, seen = pl.items.filter(inn);
  for (const [x, y, r] of pl.blobs) if (x + r > bx1 && x - r < bx2 && y + r > by1 && y - r < by2) glow('var(--canopy)', x, y, r, r * .9, .2 * quiet);
  c.save(); c.beginPath(); c.rect(-1e5, pl.ground, 2e5, 1e5); c.clip(); glow('var(--soil)', 0, pl.ground, pl.soil.rx, pl.soil.ry, .5); c.restore();
  if (prefs.fanGrid){ c.globalAlpha = .22; c.strokeStyle = ink; c.lineWidth = 1.1 / z; const line = (at, g) => { c.beginPath(); for (let i = 0; i <= 60; i++) c.lineTo(...at(i / 60, g)); c.stroke(); }; for (let g = 1; g <= pl.depth; g++) line(pl.pu, g); for (let g = 1; g <= pl.dd; g++) line(pl.pd, g); }
  for (const it of seen) if (it.below) paintWood(it.w, nodeAlpha(it.pid));
  c.globalAlpha = .9 * quiet; c.fillStyle = rc('var(--grass)'); c.fill(new Path2D(pl.grass));
  for (const w of pl.bole) paintWood(w, state.hl && !state.hl.pids.has(pl.root) ? .4 : 1);
  for (const it of seen) if (!it.below) paintWood(it.w, nodeAlpha(it.pid));
  if (z > .25){ c.globalAlpha = quiet; c.strokeStyle = rc('var(--grass)'); c.lineWidth = 1.5; c.stroke(new Path2D(pl.blades)); }
  for (const it of seen){
    const a = nodeAlpha(it.pid), fill = rc(leafFill(it)), px = it.len * z; c.globalAlpha = a; c.fillStyle = fill;
    if (it.bulb){ const u = it.bulb; c.beginPath(); c.ellipse(u.x, u.y, u.rx, u.ry, u.an, 0, 7); c.fill(); if (px > 6){ c.globalAlpha = a * .35; c.fillStyle = '#fff'; c.beginPath(); c.ellipse(u.x - u.rx * .1, u.y - u.ry * .35, u.rx * .55, u.ry * .28, u.an, 0, 7); c.fill(); } }
    else for (const l of it.leaves){ c.globalAlpha = a; c.fillStyle = fill; c.fill(P2(l, 'body')); if (px < 5) continue; c.globalAlpha = a * .2; c.fillStyle = '#0c2410'; c.fill(P2(l, 'half')); if (px > 11){ c.globalAlpha = a * .5; c.strokeStyle = '#f2f7dc'; c.lineWidth = .7; c.stroke(P2(l, 'veins')); } }
    if (it.more){ c.globalAlpha = a * .7; c.fillStyle = muted; c.beginPath(); c.arc(it.p[0] - Math.cos(it.a) * 6, it.p[1] - Math.sin(it.a) * 6, 2.4, 0, 7); c.fill(); }
  }
  c.textBaseline = 'alphabetic'; for (const it of seen) if (it.t && it.fs * z >= 4) leafText(c, it, nodeAlpha(it.pid), ink, muted, bg, z);
  c.globalAlpha = 1;
}
function leafText(c, it, a, ink, muted, bg, z){
  const x = it.flip ? -it.len - 5 : it.len + 5, y = it.yr ? 0 : it.fs * .35; c.save(); c.translate(it.lx, it.ly); c.rotate(it.flip ? it.a + Math.PI : it.a); c.textAlign = it.flip ? 'right' : 'left'; c.globalAlpha = a;
  const put = (t, y, fs, w, col) => { c.font = `${w} ${fs}px ${FF}`; if (fs * z > 5){ c.strokeStyle = bg; c.lineWidth = fs * .3; c.strokeText(t, x, y); } c.fillStyle = col; c.fillText(t, x, y); };
  put(it.t, y, it.fs, 600, ink); if (it.yr) put(it.yr, it.fs * .95, it.fs * .78, 400, muted); c.restore();
}
const glows = new Map();
export function leafGlow(v){ const col = rc(v); let g = glows.get(col); if (g) return g; g = document.createElement('canvas'); g.width = g.height = 128; const c = g.getContext('2d'), r = c.createRadialGradient(64, 64, 0, 64, 64, 64), t = a => `color-mix(in srgb,${col} ${a}%,transparent)`; r.addColorStop(0, rc(t(100))); r.addColorStop(.35, rc(t(66))); r.addColorStop(.7, rc(t(18))); r.addColorStop(1, rc(t(0))); c.fillStyle = r; c.fillRect(0, 0, 128, 128); glows.set(col, g); return g; }
/* The tree is painted once, in tiles, and while the camera moves they are moved and stretched. At rest, tiles as sharp as the screen are painted in turn, a few
   milliseconds in each frame, those in sight first; until they are all there the old ones stay. A small picture of the whole tree fills what is missing. */
const TILE = 512, spare = [];
export let leafPic = null, leafAll = null, leafNext = null, leafRest = 0, leafTop = null, leafBusy = false;
let leafSwap = 0;
const tileSize = o => TILE / (o.z * o.r), tilesIn = (o, [x1, y1, x2, y2]) => { const u = tileSize(o), l = []; for (let j = Math.floor(y1 / u); j * u < y2; j++) for (let i = Math.floor(x1 / u); i * u < x2; i++) l.push([i, j]); return l; };
const missing = (o, box) => tilesIn(o, box).filter(([i, j]) => !o.tiles.has(i + ',' + j));
function paintTile(o, i, j){
  const cv = spare.pop() || document.createElement('canvas'), u = tileSize(o), c = cv.getContext('2d', {willReadFrequently: true}), m = 40 / o.z; cv.width = cv.height = TILE;
  c.setTransform(o.z * o.r, 0, 0, o.z * o.r, -i * TILE, -j * TILE); SHAPES[o.pl.view].paint(c, o.pl, o.z, [i * u - m, j * u - m, (i + 1) * u + m, (j + 1) * u + m]);
  c.getImageData(0, 0, 1, 1); o.tiles.set(i + ',' + j, cv); // reading makes the browser paint now, within the time there is, and not when the tile is shown
}
const dropTiles = (o, keep = new Set()) => { for (const [k, cv] of o?.tiles || []) if (!keep.has(k)){ o.tiles.delete(k); if (spare.length < 60) spare.push(cv); } };
// paints what is missing in a part of the tree, from the middle outwards, until the time is up; true once nothing is
function paintTiles(o, box, until){
  const l = missing(o, box), u = tileSize(o), x = (box[0] + box[2]) / 2 / u - .5, y = (box[1] + box[3]) / 2 / u - .5; l.sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y));
  while (l.length && performance.now() < until) paintTile(o, ...l.shift()); return !l.length;
}
export function drawLeaf(){
  const {w, h, r} = paintFrame(), pl = leafNow, k = cam.k; if (!pl) return; sizeMarks();
  const view = worldView(0), now = performance.now(), look = [state.hl?.at, pl.key, prefs.lens, !!prefs.fanGrid, state.tt?.year, rc('var(--bg)'), r].join(), fits = o => o && o.pl === pl && o.hl === state.hl && o.look === look, at = (o, z) => Math.abs(z / o.z - 1) < 1e-6;
  if (leafPic && leafPic.pl !== pl){ dropTiles(leafPic); dropTiles(leafAll); leafPic = leafAll = null; } // another chart: nothing of the old one stays
  const same = fits(leafPic), moving = !!camTo || !!pinch || now - leafRest < 110; if (same && !at(leafPic, k) && !camTo && leafPic.goal !== k){ leafPic.goal = k; leafRest = now; setTimeout(applyCam, 120); }
  // how large to paint: as large as things are at rest, as they were while zooming, unless that is far off
  const wait = same && (moving || now - leafRest < 110) && leafPic.z / k < 4 && k / leafPic.z < 6, z = dive.play ? dive.k : wait ? leafPic.z : k;
  let to = same && at(leafPic, z) ? leafPic : fits(leafNext) && at(leafNext, z) ? leafNext : {pl, look, hl: state.hl, z, r, tiles: new Map()};
  if (to !== leafNext && leafNext){ if (leafNext !== leafPic) dropTiles(leafNext); leafNext = null; }
  if (to !== leafPic) if (leafPic) leafNext = to; else { leafPic = to; leafSwap = 0; }
  // in flight nothing is painted but the next stretch, which is ordered in advance
  const box = dive.play ? dive.box : view, late = to === leafNext && !same && now - leafSwap > 300; // a look that keeps changing is still shown now and then
  let done = !box || paintTiles(to, box, late ? Infinity : now + (leafSwap ? moving ? 4 : 7 : 40));
  if (done && dive.play) dive.box = null;
  if (done && to === leafNext){ if (!same){ dropTiles(leafAll); leafAll = null; } dropTiles(leafPic); leafPic = to; leafNext = null; }
  if (done && to === leafPic) leafSwap = now;
  if (done && !(dive.play && dive.fly)){ // everything in sight is there: now the small picture, then a margin
    const b = pl.bounds, all = [b.x1 - 100, b.y1 - 100, b.x2 + 100, b.y2 + 100], mx = w * .3 / k, my = h * .3 / k, rim = [view[0] - mx, view[1] - my, view[2] + mx, view[3] + my]; leafAll ??= {pl, z: Math.min(1, 1600 / Math.max(all[2] - all[0], all[3] - all[1])), r: 1, tiles: new Map()};
    done = paintTiles(leafAll, all, now + 7) && (dive.play || moving || paintTiles(leafPic, rim, now + 7));
    if (done && !dive.play && leafPic.tiles.size > 3 * tilesIn(leafPic, rim).length) dropTiles(leafPic, new Set(tilesIn(leafPic, rim).map(String)));
  }
  leafBusy = !done; if (!done) applyCam();
  // a sharp picture lies on whole pixels; what is drawn over it moves along (snap), or lines and names would jump by a part of a pixel when pointed at
  const snap = v => at(leafPic, k) ? Math.round(v * r) / r - v : 0, dx = snap(cam.x), dy = snap(cam.y);
  const put = (o, clear) => { // edges on whole pixels, so that tiles meet without a seam
    const f = k * r / (o.z * o.r), X = i => Math.round(cam.x * r + i * TILE * f), Y = j => Math.round(cam.y * r + j * TILE * f), sharp = Math.abs(f - 1) < 1e-6, ox = Math.round(cam.x * r), oy = Math.round(cam.y * r); ctx.imageSmoothingEnabled = !sharp;
    for (const [i, j] of tilesIn(o, view)){ const cv = o.tiles.get(i + ',' + j); if (!cv) continue; const [x, y, x2, y2] = sharp ? [ox + i * TILE, oy + j * TILE, ox + (i + 1) * TILE, oy + (j + 1) * TILE] : [X(i), Y(j), X(i + 1), Y(j + 1)]; if (clear) ctx.clearRect(x, y, x2 - x, y2 - y); ctx.drawImage(cv, x, y, x2 - x, y2 - y); }
  };
  const gaps = missing(leafPic, view).length > 0; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); if (gaps && leafAll) put(leafAll); put(leafPic, gaps); ctx.restore();
  /* What lies on top is drawn without the graphics card and laid over as a finished picture. Drawing lines straight onto the canvas makes some cards (seen on AMD with Chromium) move everything in the box around them by a pixel. */
  const cv = leafTop ??= document.createElement('canvas'), c = cv._c ??= cv.getContext('2d', {willReadFrequently: true}); if (cv.width !== under.width || cv.height !== under.height){ cv.width = under.width; cv.height = under.height; } else { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); }
  c.setTransform(r, 0, 0, r, 0, 0); c.save(); c.translate(cam.x + dx, cam.y + dy); c.scale(k, k); c.lineCap = c.lineJoin = 'round'; c.textBaseline = 'alphabetic'; SHAPES[pl.view].over(c, pl, k); c.restore();
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false; ctx.drawImage(cv, 0, 0); ctx.restore();
}
// the way to the selected person and to whoever the pointer is on, over the wood so that the bark still shows
function leafOver(ctx, pl, k){
  const brand = rc('var(--brand-ink)'), P2 = (o, x) => o['_' + x] ??= new Path2D(o[x]);
  const mark = (l, a) => { const all = new Path2D(); ctx.globalAlpha = a; ctx.fillStyle = ctx.strokeStyle = brand; for (const it of l) if (it.w.w * k < 2.6){ ctx.lineWidth = Math.max(it.w.w, 2.4 / k); ctx.stroke(P2(it.w, 'line')); } else all.addPath(P2(it.w, 'body')); ctx.fill(all); };
  if (hoverSlot?.it && hoverSlot.it !== leafSel) mark(leafLine(hoverSlot.it.n), .28); if (leafSel) mark(leafLine(leafSel.n), .6);
  for (const it of [hoverSlot?.it, leafSel]) if (it){ ctx.globalAlpha = 1; ctx.fillStyle = it === leafSel ? brand : rc(leafFill(it)); ctx.strokeStyle = rc('var(--bg)'); ctx.lineWidth = 2; if (it.bulb){ const u = it.bulb; ctx.beginPath(); ctx.ellipse(u.x, u.y, u.rx * 1.12, u.ry * 1.2, u.an, 0, 7); ctx.stroke(); ctx.fill(); } else for (const l of it.leaves){ ctx.stroke(P2(l, 'body')); ctx.fill(P2(l, 'body')); ctx.globalAlpha = .5; ctx.strokeStyle = '#f2f7dc'; ctx.lineWidth = .7; ctx.stroke(P2(l, 'veins')); ctx.globalAlpha = 1; ctx.strokeStyle = rc('var(--bg)'); ctx.lineWidth = 2; } if (it.t) leafText(ctx, it, 1, it === leafSel ? brand : rc('var(--ink)'), rc('var(--muted)'), rc('var(--bg)'), 9); }
  const t = pl.plate, a = state.hl && !state.hl.pids.has(pl.root) ? .4 : 1; ctx.globalAlpha = a; ctx.translate(0, 34 - (t.h - 14) * t.sc); ctx.scale(t.sc, t.sc); ctx.beginPath(); ctx.roundRect(-t.w / 2, -14, t.w, t.h, 12); ctx.fillStyle = rc('var(--brand)'); ctx.fill(); ctx.strokeStyle = rc('var(--bg)'); ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.font = '600 17px Fraunces, Georgia, serif'; ctx.fillText(t.nm, 0, 8); if (t.life){ ctx.globalAlpha = a * .85; ctx.font = `500 12px ${FF}`; ctx.fillText(t.life, 0, 25); }
}
export function hitLeaf(px, py){
  const pl = leafNow; if (!pl) return null; const k = cam.k, x = (px - cam.x) / k, y = (py - cam.y) / k, pad = 5 / k; if (pl.onRoot(x, y)) return {pid: pl.root, n: 1};
  if (pl.find){ const it = pl.find(x, y); return it && (it.hit ??= {pid: it.pid, n: it.n, it}); }
  let best = null, bd = Infinity;
  for (const it of pl.items){
    if (x < it.x1 || x > it.x2 || y < it.y1 || y > it.y2) continue;
    const dx = x - it.lx, dy = y - it.ly, u = dx * Math.cos(it.a) + dy * Math.sin(it.a), v = Math.abs(dy * Math.cos(it.a) - dx * Math.sin(it.a)); let d = Infinity;
    if (u > -pad && u < it.len + 5 + it.tw + pad && v < Math.max(it.fs * (it.yr ? 1.1 : .7), u < it.len ? it.len * .28 : 0) + pad / 2) d = v * .2 - 1;
    else { let m = Infinity; for (let i = 1; i < it.w.mid.length; i++){ const a = it.w.mid[i - 1], b = it.w.mid[i], lx = b.x - a.x, ly = b.y - a.y, f = clamp(((x - a.x) * lx + (y - a.y) * ly) / (lx * lx + ly * ly || 1), 0, 1); m = Math.min(m, Math.hypot(x - a.x - lx * f, y - a.y - ly * f) - a.h); } if (m < pad) d = Math.max(0, m); }
    if (d < bd){ bd = d; best = it; }
  }
  return best && (best.hit ??= {pid: best.pid, n: best.n, it: best});
}
export function renderLeaf(opts){
  const G = fanDepth(), Gd = fanDownDepth(); leafNow = shapePlan(prefs.view, state.root, G, Gd); setFanPids(leafNow.pids); setFanSpots([]); setMarksAt(null); setHoverSlot(null); $('#spanSeg').hidden = false;
  let marks = ''; if (prefs.fanGrid && leafNow.pu){ for (let g = 1; g <= leafNow.depth; g++) marks += genMark(...leafNow.pu(leafNow.tag, g), g); for (let g = 1; g <= leafNow.dd; g++) marks += genMark(...leafNow.pd(leafNow.tagD ?? leafNow.tag, g), -g); } fanLayer.innerHTML = marks;
  setLastBounds(leafNow.bounds); renderLegend([...fanPids]); if (opts.initial || opts.refit || opts.reroot || opts.fit) animateCam(fitBounds(lastBounds, 1.2), opts.initial ? 0 : MOVE);
  markLeaf(); applyHL(); applyTT();
}
export function markLeaf(n){ const pl = leafNow; if (!pl) return; const first = id => pl.items.find(i => i.pid === id); leafSel = n && pl.of.get(String(n)) || (state.focus === state.root ? state.home !== state.root && first(state.home) : first(state.focus)) || null; applyCam(); }
// the same as SVG, for exports
export const woodSVG = (w, a = 1, c = ['var(--bark)', 'var(--bark-d)', 'var(--bark-l)']) => `<g${a < 1 ? ` opacity="${a}"` : ''}><path d="${w.body}" style="fill:${c[0]}"/>${w.shade ? `<path d="${w.shade}" style="fill:${c[1]}" fill-opacity=".5"/><path d="${w.lit}" style="fill:${c[2]}" fill-opacity=".55"/>` : ''}${w.grain ? `<path d="${w.grain}" fill="none" style="stroke:${c[1]}" stroke-opacity=".55" stroke-width=".7" stroke-linecap="round"/>` : ''}</g>`;
export const leafletSVG = (l, fill, small) => `<path d="${l.body}" style="fill:${fill}"/><path d="${l.half}" fill="#0c2410" fill-opacity=".2"/>${small ? '' : `<path d="${l.veins}" fill="none" stroke="#f2f7dc" stroke-opacity=".5" stroke-width=".7" stroke-linecap="round"/>`}`;
function leafSVG(){
  const pl = leafNow, line = new Set(leafSel ? leafLine(leafSel.n) : []), glow = (id, v) => `<radialGradient id="${id}"><stop offset="0" style="stop-color:${v}"/><stop offset=".35" style="stop-color:${v}" stop-opacity=".66"/><stop offset=".7" style="stop-color:${v}" stop-opacity=".18"/><stop offset="1" style="stop-color:${v}" stop-opacity="0"/></radialGradient>`, brand = 'var(--brand-ink)';
  const ring = (at, g) => `<path class="fring" d="M${Array.from({length: 61}, (_, i) => at(i / 60, g).map(f1).join(' ')).join('L')}"/>`, rings = prefs.fanGrid ? Array.from({length: pl.depth}, (_, i) => ring(pl.pu, i + 1)).join('') + Array.from({length: pl.dd}, (_, i) => ring(pl.pd, i + 1)).join('') : '', woods = below => pl.items.filter(i => i.below === below).map(i => woodSVG(i.w, nodeAlpha(i.pid))).join('') + `<path d="${pl.items.filter(i => i.below === below && line.has(i)).map(i => i.w.body).join('')}" style="fill:${brand}" fill-opacity=".6"/>`;
  const heads = pl.items.map(i => { const fill = i === leafSel ? brand : leafFill(i), u = i.bulb, deg = f1(i.a * 180 / Math.PI), x = i.flip ? f1(-i.len - 5) : f1(i.len + 5), tx = (t, y, fs, st) => `<text x="${x}" y="${f1(y)}" style="font:${st};font-size:${f1(fs)}px;stroke-width:${f1(fs * .3)}px">${esc(t)}</text>`; return `<g opacity="${nodeAlpha(i.pid)}">${u ? `<ellipse transform="translate(${f1(u.x)} ${f1(u.y)}) rotate(${deg})" rx="${f1(u.rx)}" ry="${f1(u.ry)}" style="fill:${fill}"/>` : i.leaves.map(l => leafletSVG(l, fill)).join('')}${i.t ? `<g transform="translate(${f1(i.lx)} ${f1(i.ly)}) rotate(${i.flip ? f1(+deg + 180) : deg})" text-anchor="${i.flip ? 'end' : 'start'}" style="paint-order:stroke;stroke:var(--bg);stroke-linejoin:round;fill:${i === leafSel ? brand : 'var(--ink)'}">${tx(i.t, i.yr ? 0 : i.fs * .35, i.fs, '600 10px var(--sans)')}${i.yr ? `<g style="fill:var(--muted)">${tx(i.yr, i.fs * .95, i.fs * .78, '400 10px var(--sans)')}</g>` : ''}</g>` : ''}</g>`; }).join('');
  const t = pl.plate, s = pl.soil; return `<defs>${glow('lfCan', 'var(--canopy)')}${glow('lfSoil', 'var(--soil)')}<clipPath id="lfClip"><rect x="${f1(-s.rx)}" y="${pl.ground}" width="${f1(2 * s.rx)}" height="${f1(s.ry)}"/></clipPath></defs>${pl.blobs.map(([x, y, r]) => `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(r)}" ry="${f1(r * .9)}" fill="url(#lfCan)" opacity=".2"/>`).join('')}<ellipse cx="0" cy="${pl.ground}" rx="${f1(s.rx)}" ry="${f1(s.ry)}" fill="url(#lfSoil)" opacity=".5" clip-path="url(#lfClip)"/>${rings}${woods(true)}<path d="${pl.grass}" style="fill:var(--grass)" opacity=".9"/>${pl.bole.map(w => woodSVG(w)).join('')}${woods(false)}<path d="${pl.blades}" fill="none" style="stroke:var(--grass)" stroke-width="1.5" stroke-linecap="round"/>${heads}<g transform="translate(0 ${f1(34 - (t.h - 14) * t.sc)}) scale(${f1(t.sc)})"><rect x="${f1(-t.w / 2)}" y="-14" width="${f1(t.w)}" height="${t.h}" rx="12" style="fill:var(--brand);stroke:var(--bg);stroke-width:3"/><text x="0" y="8" text-anchor="middle" style="font:600 17px var(--serif);fill:#fff">${esc(t.nm)}</text><text x="0" y="25" text-anchor="middle" style="font:500 12px var(--sans);fill:#fff" opacity=".85">${esc(t.life)}</text></g>`;
}

/* Night sky and tree rings go round: ancestors above, descendants below, each with the share of the circle that fits how many there are */
const TURN = Math.PI / 180, onRing = (a, r) => [r * Math.sin(a), -r * Math.cos(a)];
function roundHalves(root, G, Gd){
  const h = bothHalves(root, G, Gd), sh = h.up.length && h.down.length ? fanShare(root, G, {top: h.dtop, all: h.down}) : h.up.length ? {up: 344, down: 0} : {up: 0, down: h.down.length ? 344 : 0}, U = sh.up * TURN, W = sh.down * TURN, gap = (2 * Math.PI - U - W) / (U && W ? 4 : 2);
  return {...h, U, W, gap, tips: h.up.filter(s => !s.fa && !s.mo), ends: h.down.filter(s => !s.kids.length), au: t => (t - .5) * U, ad: t => Math.PI - (t - .5) * W};
}
/* Night sky: a star for everyone, joined to constellations. Stars and names are found like leaves (hitLeaf) */
function skyPlan(root, G, Gd){
  const h = roundHalves(root, G, Gd), {up, down, depth, dd, U, W, gap, au, ad} = h, A = halfSize(h.tips.length, depth, U || 1), B = halfSize(h.ends.length, dd, W || 1); widen(A, h.tips); widen(B, h.ends);
  const ru = g => A.R * A.rho(g), rd = g => B.R * B.rho(g), pu = (t, g) => onRing(au(t), ru(g)), pd = (t, g) => onRing(ad(t), rd(g)), items = [], of = new Map(), b = {x1: -150, x2: 150, y1: -90, y2: 90}; h.top.p = h.dtop.p = [0, 0];
  const add = (s, i) => {
    const below = !!s.down, H = below ? B : A, r = below ? rd : ru, last = below ? dd : depth, g = s.g, kid = below ? s.up : s.kid, p = P(s.pid), no = below ? i + 1 : s.n, a = below ? ad(s.at) : au(s.at), rr = r(g) + starDrift(no, g) * (r(Math.min(last, g + 1)) - r(g - 1)) / 2 * (g === last ? .6 : 1), q = s.p = onRing(a, rr);
    const room = (s.b - s.a) * H.span * r(g), size = Math.min(starSize(lifeRange(p), g) * 1.9, Math.max(1.6, room * .4)), next = below ? s.kids.length : (s.fa ? 1 : 0) + (s.mo ? 1 : 0), an = a - Math.PI / 2 + (next === 1 ? (no % 2 ? .6 : -.6) : 0), len = size + 1;
    const nm = nameFit(p, room, next ? r(g + 1) - r(g) - len - 14 : 170), far = len + 5 + nm.tw, ex = q[0] + Math.cos(an) * far, ey = q[1] + Math.sin(an) * far, xs = [kid.p[0], q[0], ex], ys = [kid.p[1], q[1], ey], m = 16 + size * 3;
    const it = {pid: s.pid, n: s.n, g, s, below, up: kid.n && kid.g ? kid.n : 1, p: q, lx: q[0], ly: q[1], a: an, flip: Math.cos(an) < 0, len, size, ...nm, room, more: below ? g === Gd && hasChildren(p) : g === G && hasParents(p), tone: SKY.stars[below ? s.col % 4 : branchOf(s) - 1], w: {mid: [kid.p, q].map(([x, y]) => ({x, y, h: 1}))}, x1: Math.min(...xs) - m, x2: Math.max(...xs) + m, y1: Math.min(...ys) - m, y2: Math.max(...ys) + m};
    b.x1 = Math.min(b.x1, q[0] - 12, ex); b.x2 = Math.max(b.x2, q[0] + 12, ex); b.y1 = Math.min(b.y1, q[1] - 12, ey); b.y2 = Math.max(b.y2, q[1] + 12, ey); items.push(it); of.set(String(it.n), it);
  };
  up.forEach(add); down.forEach(add);
  const p = P(root); return {items, of, pu, pd, tag: U ? -gap / U : 0, tagD: W ? 1 + gap / W : 0, depth, dd, circles: [...Array.from({length: depth}, (_, i) => [ru(i + 1), -U / 2, U / 2]), ...Array.from({length: dd}, (_, i) => [rd(i + 1), Math.PI - W / 2, Math.PI + W / 2])], nm: fitText(p.name, '600 17px Fraunces, Georgia', 260), life: lifespan(p), onRoot: (x, y) => Math.hypot(x, y) < 18 || (Math.abs(x) < 70 && y > 0 && y < 46), pids: new Set([root, ...items.map(i => i.pid)]), bounds: {x1: b.x1 - 14, x2: b.x2 + 14, y1: b.y1 - 14, y2: b.y2 + 14}};
}
// faint stars without end: the same ones in the same place, however far one goes. size: of a square with a dozen of them
function skyDust([x1, y1, x2, y2], size, put){ for (let i = Math.floor(x1 / size); i <= x2 / size; i++) for (let j = Math.floor(y1 / size); j <= y2 / size; j++){ const rnd = seeded(1 + Math.abs(i * 7919 + j * 104729 + 31) % 2147483000); rnd(); for (let n = 0; n < 12; n++) put((i + rnd()) * size, (j + rnd()) * size, .35 + rnd() * .75, .12 + rnd() * .35); } }
const starFill = it => { const L = lens(); return L.keyOf ? L.color(P(it.pid)) || '#7b879e' : it.tone; };
function skyPaint(c, pl, z, box){
  const seen = pl.items.filter(o => o.x2 > box[0] && o.x1 < box[2] && o.y2 > box[1] && o.y1 < box[3]), glow = (col, [x, y], r, a) => { c.globalAlpha = a; c.drawImage(leafGlow(col), x - r, y - r, 2 * r, 2 * r); };
  c.lineCap = 'round'; c.fillStyle = '#fff'; skyDust(box, 260 / 2 ** Math.round(Math.log2(z)), (x, y, r, a) => { c.globalAlpha = a; c.beginPath(); c.arc(x, y, r / z, 0, 7); c.fill(); });
  c.strokeStyle = SKY.ring; c.globalAlpha = prefs.fanGrid ? .75 : .35; c.lineWidth = 1 / z; c.setLineDash(prefs.fanGrid ? [] : [1.5 / z, 6 / z]); for (const [r, a, b] of pl.circles){ c.beginPath(); c.arc(0, 0, r, a - Math.PI / 2, b - Math.PI / 2); c.stroke(); } c.setLineDash([]);
  c.strokeStyle = SKY.line; for (const it of seen){ const [k, q] = it.w.mid; c.globalAlpha = nodeAlpha(it.pid) * clamp(.95 - it.g * .05, .4, .9); c.lineWidth = Math.max(1.3, .7 / z); c.setLineDash(shaky(it.pid) ? [5, 5] : []); c.beginPath(); c.moveTo(k.x, k.y); c.lineTo(q.x, q.y); c.stroke(); } c.setLineDash([]);
  for (const it of seen){ const a = nodeAlpha(it.pid), col = rc(starFill(it)), r = Math.max(it.size, 1 / z); if (it.size * z > 1.2) glow(col, it.p, r * 4, a * .5); c.globalAlpha = a; c.fillStyle = col; c.beginPath(); c.arc(...it.p, r, 0, 7); c.fill(); if (r * z > 4){ c.globalAlpha = a * .7; c.fillStyle = '#fff'; c.beginPath(); c.arc(...it.p, r * .45, 0, 7); c.fill(); }
    if (it.more){ c.globalAlpha = a * .8; c.strokeStyle = SKY.soft; c.lineWidth = .9; c.beginPath(); c.arc(...it.p, r + 3, 0, 7); c.stroke(); } }
  c.textBaseline = 'alphabetic'; for (const it of seen) if (it.t && it.fs * z >= 4) leafText(c, it, nodeAlpha(it.pid), SKY.ink, SKY.soft, SKY.bg, z);
  const a = state.hl && !state.hl.pids.has(pl.root) ? .4 : 1; glow(SKY.sun, [0, 0], 46, a * .7); c.globalAlpha = a; c.fillStyle = SKY.sun; c.beginPath(); c.arc(0, 0, 9, 0, 7); c.fill();
  c.textAlign = 'center'; c.lineJoin = 'round'; c.strokeStyle = SKY.bg; c.lineWidth = 5; for (const [t, y, f, col] of [[pl.nm, 30, '600 17px Fraunces, Georgia, serif', SKY.ink], [pl.life, 45, `500 12px ${FF}`, SKY.soft]]) if (t){ c.font = f; c.strokeText(t, 0, y); c.fillStyle = col; c.fillText(t, 0, y); }
  c.globalAlpha = 1;
}
const SKY_SEL = '#ffd978';
function skyOver(ctx, pl, k){
  const way = (l, a) => { ctx.globalAlpha = a; ctx.strokeStyle = SKY_SEL; ctx.lineWidth = Math.max(2.4, 2 / k); ctx.beginPath(); for (const it of l){ ctx.moveTo(it.w.mid[0].x, it.w.mid[0].y); ctx.lineTo(...it.p); } ctx.stroke(); };
  if (hoverSlot?.it && hoverSlot.it !== leafSel) way(leafLine(hoverSlot.it.n), .4); if (leafSel) way(leafLine(leafSel.n), .8);
  for (const it of [hoverSlot?.it, leafSel]) if (it){ const r = Math.max(it.size * 1.25, 4 / k); ctx.globalAlpha = 1; ctx.fillStyle = it === leafSel ? SKY_SEL : rc(starFill(it)); ctx.strokeStyle = SKY.bg; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(...it.p, r, 0, 7); ctx.stroke(); ctx.fill(); if (it.t) leafText(ctx, it, 1, it === leafSel ? SKY_SEL : '#fff', SKY.soft, SKY.bg, 9); }
}
const nameSVG = (i, ink, muted, bg) => { const x = i.flip ? f1(-i.len - 5) : f1(i.len + 5), tx = (t, y, fs, st) => `<text x="${x}" y="${f1(y)}" style="font:${st};font-size:${f1(fs)}px;stroke-width:${f1(fs * .3)}px">${esc(t)}</text>`; return i.t ? `<g transform="translate(${f1(i.lx)} ${f1(i.ly)}) rotate(${f1(i.a * 180 / Math.PI + (i.flip ? 180 : 0))})" text-anchor="${i.flip ? 'end' : 'start'}" style="paint-order:stroke;stroke:${bg};stroke-linejoin:round;fill:${ink}">${tx(i.t, i.yr ? 0 : i.fs * .35, i.fs, '600 10px var(--sans)')}${i.yr ? `<g style="fill:${muted}">${tx(i.yr, i.fs * .95, i.fs * .78, '400 10px var(--sans)')}</g>` : ''}</g>` : ''; };
function skySVG(){
  const pl = leafNow, line = new Set(leafSel ? leafLine(leafSel.n) : []), b = pl.bounds, dot = (x, y, r, f, o = 1) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" style="fill:${f}"${o < 1 ? ` opacity="${o.toFixed(2)}"` : ''}/>`; let dust = '';
  skyDust([b.x1, b.y1, b.x2, b.y2], Math.max(260, (b.x2 - b.x1) / 12, (b.y2 - b.y1) / 12), (x, y, r, a) => dust += dot(x, y, r, '#fff', a));
  return dust + `<g fill="none" style="stroke:${SKY.ring}" opacity="${prefs.fanGrid ? .75 : .35}"${prefs.fanGrid ? '' : ' stroke-dasharray="1.5 6"'}>${pl.circles.map(([r, a, z]) => `<path d="${ringArc(a, z, r)}"/>`).join('')}</g>` +
    pl.items.map(i => `<path d="M${f1(i.w.mid[0].x)} ${f1(i.w.mid[0].y)}L${i.p.map(f1).join(' ')}" style="stroke:${line.has(i) ? SKY_SEL : SKY.line};stroke-width:${line.has(i) ? 2.4 : 1.3}" opacity="${nodeAlpha(i.pid)}"/>`).join('') +
    pl.items.map(i => { const f = i === leafSel ? SKY_SEL : starFill(i); return `<g opacity="${nodeAlpha(i.pid)}">${dot(...i.p, i.size * 2.6, f, .16)}${dot(...i.p, i.size, f)}${nameSVG(i, i === leafSel ? SKY_SEL : SKY.ink, SKY.soft, SKY.bg)}</g>`; }).join('') +
    dot(0, 0, 24, SKY.sun, .18) + dot(0, 0, 9, SKY.sun) + `<g text-anchor="middle" style="paint-order:stroke;stroke:${SKY.bg};stroke-width:5px;stroke-linejoin:round"><text y="30" style="font:600 17px var(--serif);fill:${SKY.ink}">${esc(pl.nm)}</text><text y="45" style="font:500 12px var(--sans);fill:${SKY.soft}">${esc(pl.life)}</text></g>`;
}
/* Tree rings: outwards is away from the person in the middle, into the past above and towards today below. Every piece ends in the year someone was born */
function ringsPlan(root, G, Gd){
  const h = roundHalves(root, G, Gd), {up, down, U, W, gap, au, ad} = h, r0 = 58, me = P(root), y0 = byYear(me) || ((h.up.map(s => byYear(P(s.pid))).find(Boolean) ?? new Date().getFullYear() - 60) + 30), born = new Map([[h.top, y0], [h.dtop, y0]]);
  for (const s of up){ const k = born.get(s.kid); let y = byYear(P(s.pid)); s.guess = !y || y >= k; if (s.guess) y = k - 30; born.set(s, y); } for (const s of down){ const k = born.get(s.up); let y = byYear(P(s.pid)); s.guess = !y || y <= k; if (s.guess) y = k + 30; born.set(s, y); }
  // a generation is about as thick as in the fan chart, more where many share the edge
  const half = (l, tips, span, far) => { const years = Math.max(20, ...l.map(s => Math.abs(born.get(s) - y0))), need = Math.max(tips.length * 9 / (span || 1), ...tips.map(s => Math.min(7 / ((s.b - s.a) * (span || 1)), tips.length * 16 / (span || 1)))), per = clamp(Math.max(3, (need - r0) / years), .3, 14000 / years); return {years: l.length ? years : 0, per, R: l.length ? r0 + years * per : r0, r: y => r0 + Math.abs(y - y0) * per}; };
  const A = half(up, h.tips, U), B = half(down, h.ends, W), items = [], of = new Map(), rim = Math.max(A.R, B.R) + 6;
  const add = s => {
    const below = !!s.down, H = below ? B : A, kid = below ? s.up : s.kid, r1 = H.r(born.get(kid)), r2 = H.r(born.get(s)), a = below ? ad(s.b) : au(s.a), b = below ? ad(s.a) : au(s.b), rm = (r1 + r2) / 2, th = r2 - r1, m = (a + b) / 2, p = P(s.pid), yr = lifespan(p), nm = th >= 5 ? ringName(p.name, [firstName(p), surnameOf(p)].filter(Boolean).join(' '), th, (b - a) * rm) : null, more = below ? s.g === Gd && hasChildren(p) : s.g === G && hasParents(p);
    const wide = b - a > .5, pts = wide ? [[-r2, -r2], [r2, r2]] : [onRing(a, r1), onRing(a, r2), onRing(b, r1), onRing(b, r2), onRing(m, r2)], xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), pad = wide ? 0 : r2 * .035 + 8;
    const it = {pid: s.pid, n: s.n, g: s.g, s, below, up: kid.g ? kid.n : 1, p: onRing(m, rm), a, b, r1, r2, rm, m, body: ringPiece(a, b, r1, r2), guess: s.guess, more, tone: RING_WOODS[below ? s.col % 4 : branchOf(s) - 1][s.g % 2], name: nm && {...nm, yr, ...(nm.bent ? ringLines(a, b, rm, th, nm.fs, yr) : {})}, x1: Math.min(...xs) - pad, x2: Math.max(...xs) + pad, y1: Math.min(...ys) - pad, y2: Math.max(...ys) + pad}; items.push(it); of.set(String(it.n), it);
  };
  up.forEach(add); down.forEach(add);
  const years = [], grain = []; for (const [H, dir, at, from, to] of [[A, -1, -U / 2 - gap, -U / 2, U / 2], [B, 1, Math.PI - W / 2 - gap, Math.PI - W / 2, Math.PI + W / 2]]) if (H.years){ const step = H.years > 260 ? 100 : H.years > 60 ? 50 : 10; for (let y = dir < 0 ? Math.ceil(y0 / 10) * 10 - 10 : Math.floor(y0 / 10) * 10 + 10; Math.abs(y - y0) <= H.years; y += dir * 10) if ((y - y0) * dir > 0) y % step ? grain.push([H.r(y), from, to]) : years.push([y, H.r(y), at, from, to]); }
  const nm = firstName(me), find = (x, y) => { const r = Math.hypot(x, y), t = Math.atan2(x, -y), full = t < 0 ? t + 2 * Math.PI : t; return items.find(i => r >= i.r1 && r < i.r2 && (i.below ? full >= i.a && full < i.b : t >= i.a && t < i.b)) || null; };
  return {items, of, find, r0, rim, years, grain, nm, fs: Math.min(18, 96 / Math.max(1, textW(nm, '600 1px Fraunces'))), life: lifespan(me), depth: h.depth, dd: h.dd, onRoot: (x, y) => Math.hypot(x, y) < r0, pids: new Set([root, ...items.map(i => i.pid)]), bounds: {x1: -rim - 14, x2: rim + 14, y1: -rim - 14, y2: rim + 14}};
}
const ringFill = it => { const L = lens(); return L.keyOf ? L.color(P(it.pid)) || '#cdbda8' : it.tone; };
function ringText(c, it, col, z){
  const n = it.name; if (!n || n.fs * z < 4) return; c.fillStyle = col; c.textBaseline = 'alphabetic';
  if (!n.bent){ c.save(); c.translate(...it.p); c.rotate(it.m - Math.PI / 2 + (Math.sin(it.m) < 0 ? Math.PI : 0)); c.textAlign = 'center'; c.font = `600 ${n.fs}px ${FF}`; c.fillText(n.t, 0, n.fs * .35); c.restore(); return; }
  const put = (t, r, font) => { c.font = font; c.textAlign = 'center'; const dir = n.low ? -1 : 1, w = [...t].map(x => c.measureText(x).width); let at = it.m - dir * w.reduce((a, b) => a + b, 0) / r / 2; [...t].forEach((x, i) => { at += dir * w[i] / r / 2; c.save(); c.rotate(at + (n.low ? Math.PI : 0)); c.fillText(x, 0, n.low ? r : -r); c.restore(); at += dir * w[i] / r / 2; }); };
  put(n.t, n.r, `600 ${n.fs}px ${FF}`); if (n.two && n.fs * z > 6) put(n.yr, n.ry, `400 ${n.fs * .78}px ${FF}`);
}
function ringsPaint(c, pl, z, box){
  const P2 = o => o._body ??= new Path2D(o.body), bg = rc('var(--bg)'), quiet = state.hl ? .45 : 1, arc = (r, a, b) => { c.beginPath(); c.arc(0, 0, r, a - Math.PI / 2, b - Math.PI / 2); c.stroke(); }, disc = (r, col) => { c.fillStyle = col; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); }, seen = pl.items.filter(o => o.x2 > box[0] && o.x1 < box[2] && o.y2 > box[1] && o.y1 < box[3]);
  c.globalAlpha = 1; disc(pl.rim + Math.max(8, pl.rim * .012), RING.bark); disc(pl.rim, RING.sap); c.lineJoin = 'round';
  for (const it of seen){ c.globalAlpha = nodeAlpha(it.pid) * (it.guess ? .5 : 1); c.fillStyle = rc(ringFill(it)); c.fill(P2(it)); if ((it.b - it.a) * it.rm * z > 2){ c.globalAlpha = 1; c.strokeStyle = RING.heart; c.lineWidth = Math.min(1, .8 / z); c.stroke(P2(it)); } }
  c.strokeStyle = RING.bark; c.lineWidth = .5; c.globalAlpha = .32 * quiet; if (z > .15) for (const g of pl.grain) arc(...g);
  c.lineWidth = Math.max(.8, .8 / z); c.globalAlpha = .6 * quiet; c.setLineDash([4 / z, 4 / z]); for (const [, r, , a, b] of pl.years) arc(r, a, b); c.setLineDash([]);
  for (const it of seen){ c.globalAlpha = nodeAlpha(it.pid); ringText(c, it, RING.ink, z); if (it.more){ c.fillStyle = RING.ink; c.globalAlpha *= .7; c.beginPath(); c.arc(...onRing(it.m, it.r2 - 4), Math.min(1.8, (it.b - it.a) * it.r2 / 3), 0, 7); c.fill(); } }
  // the years stay readable at every zoom, as many as have room
  const f = Math.max(1, 1 / z); let last = {}; c.textAlign = 'center'; c.textBaseline = 'middle'; for (const [y, r, at] of pl.years){ if (r - (last[at] ?? pl.r0 - 8) < 20 * f) continue; last[at] = r; c.save(); c.translate(...onRing(at, r)); c.scale(f, f); c.globalAlpha = 1; c.fillStyle = RING.heart; c.strokeStyle = RING.bark; c.lineWidth = .7; c.beginPath(); c.roundRect(-18, -8, 36, 16, 8); c.fill(); c.stroke(); c.fillStyle = RING.ink; c.font = `600 11px ${FF}`; c.fillText(y, 0, .5); c.restore(); }
  c.globalAlpha = state.hl && !state.hl.pids.has(pl.root) ? .4 : 1; disc(pl.r0, RING.heart); c.strokeStyle = RING.bark; c.lineWidth = 1.2; arc(pl.r0, 0, 2 * Math.PI); c.fillStyle = RING.ink; c.textBaseline = 'alphabetic'; c.font = `600 ${pl.fs}px Fraunces, Georgia, serif`; c.fillText(pl.nm, 0, 2); c.font = `400 12px ${FF}`; c.fillText(pl.life, 0, 19); c.globalAlpha = 1;
}
function ringsOver(ctx, pl, k){
  const P2 = o => o._body ??= new Path2D(o.body), brand = rc('var(--brand)'), way = (l, a) => { ctx.globalAlpha = a; ctx.strokeStyle = brand; ctx.lineWidth = Math.max(3, 2 / k); for (const it of l) ctx.stroke(P2(it)); };
  if (hoverSlot?.it && hoverSlot.it !== leafSel){ const it = hoverSlot.it; way(leafLine(it.n), .45); ctx.globalAlpha = .3; ctx.fillStyle = '#fff'; ctx.fill(P2(it)); }
  if (leafSel){ way(leafLine(leafSel.n), 1); ctx.globalAlpha = 1; ctx.fillStyle = brand; ctx.fill(P2(leafSel)); ringText(ctx, leafSel, '#fff', k); }
}
function stemSVG(){
  const pl = leafNow, line = new Set(leafSel ? leafLine(leafSel.n) : []), id = i => `rg${i.n}`, defs = [], names = [], disc = (r, f, st = '') => `<circle r="${f1(r)}" style="fill:${f}${st}"/>`;
  for (const i of pl.items){ const n = i.name; if (!n) continue; const col = i === leafSel ? '#fff' : RING.ink, o = nodeAlpha(i.pid), put = (k, r, t, w, fs) => { defs.push(`<path id="${id(i)}${k}" d="${ringArc(i.a, i.b, r, n.low)}"/>`); names.push(`<text text-anchor="middle" opacity="${o}" style="font:${w} ${f1(fs)}px var(--sans);fill:${col}"><textPath href="#${id(i)}${k}" startOffset="50%">${esc(t)}</textPath></text>`); };
    if (n.bent){ put('', n.r, n.t, 600, n.fs); if (n.two) put('y', n.ry, n.yr, 400, n.fs * .78); } else names.push(`<text transform="translate(${i.p.map(f1).join(' ')}) rotate(${f1((i.m - Math.PI / 2 + (Math.sin(i.m) < 0 ? Math.PI : 0)) * 180 / Math.PI)})" text-anchor="middle" y="${f1(n.fs * .35)}" opacity="${o}" style="font:600 ${f1(n.fs)}px var(--sans);fill:${col}">${esc(n.t)}</text>`); }
  return `<defs>${defs.join('')}</defs>${disc(pl.rim + Math.max(8, pl.rim * .012), RING.bark)}${disc(pl.rim, RING.sap)}` + pl.items.map(i => `<path d="${i.body}" style="fill:${i === leafSel ? 'var(--brand)' : ringFill(i)};stroke:${RING.heart};stroke-width:.8" opacity="${nodeAlpha(i.pid) * (i.guess && i !== leafSel ? .5 : 1)}"/>`).join('') + [...line].map(i => `<path d="${i.body}" style="fill:none;stroke:var(--brand);stroke-width:3"/>`).join('') +
    `<g fill="none" style="stroke:${RING.bark}"><g stroke-width=".5" opacity=".32">${pl.grain.map(([r, a, b]) => `<path d="${ringArc(a, b, r)}"/>`).join('')}</g><g stroke-width=".8" opacity=".6" stroke-dasharray="4 4">${pl.years.map(([, r, , a, b]) => `<path d="${ringArc(a, b, r)}"/>`).join('')}</g></g>${names.join('')}` +
    pl.years.map(([y, r, at]) => `<g transform="translate(${onRing(at, r).map(f1).join(' ')})"><rect x="-18" y="-8" width="36" height="16" rx="8" style="fill:${RING.heart};stroke:${RING.bark};stroke-width:.7"/><text text-anchor="middle" y="4" style="font:600 11px var(--sans);fill:${RING.ink}">${y}</text></g>`).join('') + disc(pl.r0, RING.heart, `;stroke:${RING.bark};stroke-width:1.2`) + `<g text-anchor="middle" style="fill:${RING.ink}"><text y="2" style="font:600 ${f1(pl.fs)}px var(--serif)">${esc(pl.nm)}</text><text y="19" style="font:400 12px var(--sans)">${esc(pl.life)}</text></g>`;
}
/* River: everyone once, a row for every generation at the years it was born, the past above. Lines that share ancestors run together there.
   Colours are the regions people come from, the father's line is the bright thread, and a line is broken where sources for that parent are missing (linkGrade). Dark in both themes, like the sky. */
export const RIVER = {bg: '#0b1218', ink: '#f1ead9', soft: '#a6b3bd', line: '#5f6b66', other: '#97a3b3', pat: '#fff4d2', sel: '#7dffc4', tones: ['#efcb72', '#e5805a', '#74b6e6', '#9ac78c', '#c39ae4', '#ea9dbb']}, RIVER_VARS = {'--bg': RIVER.bg, '--ink': RIVER.ink, '--muted': RIVER.soft, '--card': '#16212a', '--cardline': '#33434f', '--line': RIVER.line};
/* How well the step from a person to the parents is sourced. 2: a source or a scan for the birth or christening; 1: only for something else about the person or the parents' family, or a birth source the file itself calls doubtful; 0: nothing.
   This says what the file cites, not what is true. */
const LINK_DASH = [[1, 5], [8, 6], []];
export function linkGrade(p){
  const m = memo('linkGrade', () => new Map()); if (m.has(p.id)) return m.get(p.id); const cited = e => e.sources.length || e.docs.length, f = parentFamily(p);
  if (f && (isWeak(p, f.husb) || isWeak(p, f.wife))){ m.set(p.id, 0); return 0; }
  const g = p.events.some(e => ['BIRT', 'CHR', 'BAPM'].includes(e.tag) && cited(e) && !e.weak) ? 2 : p.sources.length || p.docs.length || p.events.some(cited) || f && (f.sources.length || f.events.some(e => e.sources.length)) ? 1 : 0; m.set(p.id, g); return g;
}
export const linkKey = p => hasParents(p) ? 'ln:' + linkGrade(p) : '', linkLegend = () => [2, 1, 0].map(g => ({key: 'ln:' + g, label: t(`chart.link.${g}`), title: t(`chart.linkHint.${g}`), dash: LINK_DASH[g].join(' ')}));
/* At most six regions for everyone around one person, whatever is shown at the moment, so that colours stay. Countries first; where one holds nearly the whole family, its own regions or towns instead */
/* Regions by nearness, for families from many villages: up to six centres, with the smallest circle that takes in nearly everyone whose place is on the map. Whoever lives far from all of them stays outside.
   Named after the place with the most people. A place known only by its area joins a group if nearly all known places of that area do. */
function nearRegions(ids){
  const {fix} = placeFix(), spots = new Map(), areas = new Map(); let n = 0;
  for (const id of ids){ const b = bestPlace(P(id)), s = b && fix.get(b.key); if (!s) continue; const to = s.how === 'area' ? areas : spots; if (to === spots) n++; let o = to.get(s.key); if (!o) to.set(s.key, o = {key: s.key, lat: s.lat, lon: s.lon, ids: [], town: b.town}); o.ids.push(id); }
  const all = [...spots.values()].sort((a, b) => b.ids.length - a.ids.length), heads = all.slice(0, 150), far = new Map(heads.map(h => [h, all.map(o => kmApart(h, o))])), most = RIVER.tones.length; let cs = [], R = 0; if (!n) return null;
  for (R of [8, 12, 18, 27, 40, 60, 90, 135, 200, 300, 450]){
    const left = all.map(o => o.ids.length); let got = 0; cs = [];
    while (cs.length < most){ let best = null, bs = Math.max(1, n * .02); for (const h of heads){ const d = far.get(h); let s = 0; for (let i = 0; i < all.length; i++) if (d[i] <= R) s += left[i]; if (s > bs){ bs = s; best = h; } } if (!best) break; cs.push(best); got += bs; const d = far.get(best); for (let i = 0; i < all.length; i++) if (d[i] <= R) left[i] = 0; }
    if (got >= n * .88) break;
  }
  const gs = cs.map(c => ({c, spots: []})); all.forEach((o, i) => { let g = null, bd = R * 1.6; for (const x of gs){ const d = far.get(x.c)[i]; if (d < bd){ bd = d; g = x; } } if (g){ g.spots.push(o); o.g = g; } });
  for (const g of gs) g.l = g.spots.flatMap(o => o.ids);
  for (const a of areas.values()){ const c = new Map(); let t = 0; for (const o of all) if (o.key.endsWith(', ' + a.key)){ t += o.ids.length; if (o.g) c.set(o.g, (c.get(o.g) || 0) + o.ids.length); } for (const [g, k] of c) if (k >= t * .8) g.l.push(...a.ids); }
  return gs.filter(g => g.l.length > 1).map(g => { const towns = new Map(); for (const o of g.spots) towns.set(o.town, (towns.get(o.town) || 0) + o.ids.length); const l = [...towns].sort((a, b) => b[1] - a[1]), all = l.reduce((a, x) => a + x[1], 0), list = l.slice(0, 5).map(([k, c]) => `${k} (${c})`).join(', '); return {name: l[0][1] < all * .85 ? t('chart.around', {place: l[0][0]}) : l[0][0], l: g.l, title: l.length > 5 ? t('chart.andMore', {list, n: l.length - 5}) : list}; });
}
const riverRegions = root => memo('regions:' + root, () => {
  const ids = [...new Set([root, ...ancestorsDist(root).keys(), ...descDist(root).keys()])], at = new Map(ids.map(id => { const b = bestPlace(P(id)); return [id, b ? placeParts(b.key).reverse() : []]; })), known = ids.filter(id => at.get(id).length), least = Math.max(2, known.length * .06);
  const by = (l, d) => { const m = new Map(); for (const id of l){ const k = at.get(id)[d] || ''; (m.get(k) || m.set(k, []).get(k)).push(id); } return m; };
  let gs = [...by(known, 0)].map(([name, l]) => ({name, l, d: 1}));
  const split = g => { const rest = []; let l = g.l; for (let d = g.d; d < 6; d++){ const m = by(l, d), big = [...m].filter(([k, x]) => k && x.length >= least); if (!big.length) return null; for (const [k, x] of m) if (!k || x.length < least) rest.push(...x); if (big.length > 1) return [...big.map(([name, x]) => ({name, l: x, d: d + 1})), ...rest.length ? [{name: g.name, l: rest, d: 9}] : []]; l = big[0][1]; } return null; };
  for (;;){ const size = l => l.filter(g => g.l.length >= least).length, g = gs.filter(g => g.d < 6 && !g.whole && g.l.length > known.length * .7).sort((a, b) => b.l.length - a.l.length)[0]; if (!g) break; const parts = split(g), next = parts && [...gs.filter(x => x !== g), ...parts]; if (next && size(next) <= RIVER.tones.length) gs = next; else g.whole = true; }
  // countries and districts leave many out, or put nearly everyone in one: by nearness then, if enough places are on the map and it does better
  gs.sort((a, b) => b.l.length - a.l.length); const share = l => l.slice(0, RIVER.tones.length).filter(g => g.l.length > 1).reduce((a, g) => a + g.l.length, 0) / (known.length || 1);
  if (share(gs) < .85 || gs[0]?.l.length > known.length * .7){ const near = nearRegions(known); if (near?.length > 1 && share(near) >= Math.min(.85, share(gs) + .05)) gs = near.sort((a, b) => b.l.length - a.l.length); }
  const of = new Map(), list = gs.slice(0, RIVER.tones.length).filter(g => g.l.length > 1).map((g, i) => ({key: 'rv:' + i, label: g.name, color: RIVER.tones[i], ids: g.l, title: g.title})); for (const r of list) for (const id of r.ids) of.set(id, r);
  const pat = new Set(); for (let p = P(root); p && !pat.has(p.id); p = fatherOf(p)) pat.add(p.id); if (pat.size < 2) pat.clear();
  return {list, of, pat};
});
export const riverKey = p => { const r = riverRegions(state.root); return r.pat.has(p.id) ? 'rv:pat' : r.of.get(p.id)?.key || 'rv:other'; };
export const riverLegend = () => [{key: 'rv:pat', label: t('chart.fatherLine'), color: RIVER.pat}, ...riverRegions(state.root).list, {key: 'rv:other', label: t('chart.elsewhere'), color: RIVER.other}];
// places in a row, each as near as possible to where it wants to be, never closer than gap
function spread(want, gap){ const b = []; want.forEach((w, i) => { let c = {s: w - i * gap, n: 1}; while (b.length && b.at(-1).s / b.at(-1).n > c.s / c.n){ const p = b.pop(); c = {s: c.s + p.s, n: c.n + p.n}; } b.push(c); }); const out = []; for (const c of b) for (let i = 0; i < c.n; i++) out.push(c.s / c.n + out.length * gap); return out; }
function riverPlan(root, G, Gd){
  const h = bothHalves(root, G, Gd), me = P(root), reg = riverRegions(root), top = {pid: root, p: [0, 0], x: 0, r: 8}, items = [], of = new Map(), avg = l => l.reduce((a, b) => a + b, 0) / l.length, now = new Date().getFullYear();
  const half = (slots, below) => {
    const by = new Map(), rows = [];
    for (const s of slots){ if (s.pid === root) continue; const k = below ? s.up : s.kid; let o = by.get(s.pid); if (!o){ by.set(s.pid, o = {pid: s.pid, n: s.n, g: s.g, at: s.at, s, below, up: k.g ? k.n : 1, kids: [], next: [], x: 0}); items.push(o); } of.set(String(s.n), o); o.g = Math.max(o.g, s.g); const c = k.pid === root ? top : by.get(k.pid); if (c && c !== o && !o.kids.includes(c)){ o.kids.push(c); if (c !== top) c.next.push(o); } }
    // always a row beyond everyone they lead to, also where the chart ends in the middle of lines that meet; the limit is for files in which somebody is their own ancestor
    const most = (below ? Gd : G) + 8; for (let i = 0, on = true; on && i < 40; i++){ on = false; for (const o of by.values()) for (const k of o.kids) if (k !== top && k.g >= o.g && k.g < most){ o.g = k.g + 1; on = true; } }
    for (const o of by.values()) (rows[o.g] ??= []).push(o);
    for (let g = 1; g < rows.length; g++){ const r = rows[g] ??= []; r.sort((a, b) => a.at - b.at || a.n - b.n); r.gap = clamp(1500 / Math.max(1, r.length), 36, 112); r.set = f => { const at = spread(r.map(f), r.gap); r.forEach((o, i) => { o.x = at[i]; o.room = r.gap; }); }; }
    const first = o => o.kids[0]?.x ?? 0, side = o => below ? 0 : (P(o.pid).sex === 'F' ? 1 : -1) * o.room / 2;
    for (let i = 0; i < 9; i++){ for (let g = 1; g < rows.length; g++) rows[g].set(o => i && o.next.length ? (first(o) + avg(o.next.map(x => x.x))) / 2 : first(o) + (o.room ? side(o) : 0)); for (let g = rows.length - 2; g > 0; g--) rows[g].set(o => o.next.length ? (avg(o.next.map(x => x.x)) * 2 + first(o)) / 3 : first(o)); }
    if (rows[1]?.length){ const c = avg(rows[1].map(o => o.x)); for (const o of by.values()) o.x -= c; } return rows;
  };
  const up = half(h.up, false), down = half(h.down, true), depth = Math.max(0, up.length - 1), dd = Math.max(0, down.length - 1), xs = [0, ...items.map(o => o.x)], X1 = Math.min(...xs) - 60, X2 = Math.max(...xs) + 60, W = X2 - X1;
  // a row lies at the middle year of its people; the distance between rows follows the years between them
  const mid = r => { const l = r.map(o => byYear(P(o.pid))).filter(Boolean).sort((a, b) => a - b); return l[l.length >> 1]; }, y0 = byYear(me) || (up[1] && mid(up[1]) ? mid(up[1]) + 30 : now - 40), step = clamp(W * .5 / Math.max(3, depth + dd), 125, 400), line = [[0, y0]];
  const heights = (rows, dir) => { const ys = [0]; let y = 0, yr = y0; for (let g = 1; g < rows.length; g++){ let m = mid(rows[g]); if (!m || (m - yr) * dir < 8) m = yr + 28 * dir; y += dir * step * clamp(Math.abs(m - yr) / 30, .8, 1.5); yr = m; ys.push(y); line.push([y, yr]); for (const o of rows[g]) o.y = y; } return ys; };
  const yu = heights(up, -1), yd = heights(down, 1); line.sort((a, b) => a[0] - b[0]);
  const Y = yr => { for (let i = 1; i < line.length; i++) if (yr <= line[i][1]){ const [a, ya] = line[i - 1], [b, yb] = line[i]; return a + (b - a) * (yr - ya) / (yb - ya || 1); } }, a = line[0][1], z = line.at(-1)[1], by = z - a > 260 ? 100 : z - a > 60 ? 50 : 10, years = []; for (let yr = Math.ceil(a / by) * by; yr <= z && line.length > 1; yr += by) years.push([yr, Y(yr)]);
  for (const o of items){
    const p = P(o.pid), end = !o.next.length, dir = end === !o.below ? -1 : 1, nm = [firstName(p), surnameOf(p)].filter(Boolean), yr = lifespan(p); o.p = [o.x, o.y]; o.r = clamp(6 - o.g * .22, 3.4, 6); o.wd = clamp(3 - o.g * .13, 1.3, 2.9); o.pat = !o.below && reg.pat.has(o.pid); if (o.pat) o.wd *= 1.7;
    const l = nm.length ? nm : [p.name], wide = Math.max(1, ...l.map(t => textW(t, '600 10px Figtree') / 10), textW(yr, '400 10px Figtree') * .082); o.fs = clamp((o.room - 3) / wide, 4.5, 12); o.t = [...l.map(t => [fitText(t, `600 ${o.fs}px ${FF}`, o.room), o.fs, 600]), ...yr ? [[yr, o.fs * .82, 400]] : []];
    o.ty = dir < 0 ? -o.r - 5 - (o.t.length - 1) * o.fs * 1.12 : o.r + 3 + o.fs; o.tb = [o.ty - o.fs, o.ty + (o.t.length - 1) * o.fs * 1.12 + 2];
    o.more = end && (o.below ? hasChildren(p) : hasParents(p)); o.tone = o.pat ? RIVER.pat : reg.of.get(o.pid)?.color || RIVER.other;
  }
  for (const o of items){
    o.w = o.kids.map(k => { const [x1, y1] = k.p, [x2, y2] = o.p, m = (y1 + y2) / 2, mid = Array.from({length: 13}, (_, i) => { const t = i / 12, u = 1 - t; return [u * u * u * x1 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x2, u * u * u * y1 + 3 * u * u * t * m + 3 * u * t * t * m + t * t * t * y2]; }); return {k, d: `M${f1(x1)} ${f1(y1)}C${f1(x1)} ${f1(m)} ${f1(x2)} ${f1(m)} ${f1(x2)} ${f1(y2)}`, mid, grade: linkGrade(P(o.below ? o.pid : k.pid)), pat: o.pat && reg.pat.has(k.pid)}; });
    const ax = [o.x - o.room / 2, o.x + o.room / 2, ...o.kids.map(k => k.p[0])], ay = [o.y + Math.min(-14, o.tb[0]), o.y + Math.max(14, o.tb[1]), ...o.kids.map(k => k.p[1])]; o.x1 = Math.min(...ax) - 6; o.x2 = Math.max(...ax) + 6; o.y1 = Math.min(...ay) - 6; o.y2 = Math.max(...ay) + 6;
  }
  const Y1 = Math.min(-60, yu.at(-1) - 70), Y2 = Math.max(70, yd.at(-1) + 70), big = clamp(W / 62, 17, 84), names = riverNames(reg.list, items, [X1, Y1, X2, Y2], big);
  const find = (x, y) => { const pad = 5 / cam.k; let best = null, bd = Infinity; for (const o of items){ if (x < o.x1 - pad || x > o.x2 + pad || y < o.y1 - pad || y > o.y2 + pad) continue; const dx = x - o.x, dy = y - o.y, r = Math.hypot(dx, dy); let d = r < o.r + pad ? r : Math.abs(dx) < o.room / 2 && dy > o.tb[0] && dy < o.tb[1] ? 100 + r : Infinity; if (d === Infinity) for (const {mid} of o.w) for (let i = 1; i < mid.length; i++){ const [ax, ay] = mid[i - 1], lx = mid[i][0] - ax, ly = mid[i][1] - ay, f = clamp(((x - ax) * lx + (y - ay) * ly) / (lx * lx + ly * ly || 1), 0, 1), q = Math.hypot(x - ax - lx * f, y - ay - ly * f); if (q < pad) d = Math.min(d, 1000 + q); } if (d < bd){ bd = d; best = o; } } return best; };
  const blobs = reg.list.map(r => { const l = items.filter(o => reg.of.get(o.pid) === r); if (l.length < 3) return null; const x = avg(l.map(o => o.x)), y = avg(l.map(o => o.y)), sd = (f, m) => Math.sqrt(avg(l.map(o => (f(o) - m) ** 2))); return [x, y, sd(o => o.x, x) * 2.2 + 160, sd(o => o.y, y) * 2.2 + 160, r.color]; }).filter(Boolean);
  const nm = fitText(me.name, '600 17px Fraunces, Georgia', 300), life = lifespan(me);
  return {items, of, find, depth, dd, years, rows: [...yu.slice(1), ...yd.slice(1)], names, big, blobs, X1, X2, nm, life, tone: reg.pat.size ? RIVER.pat : reg.of.get(root)?.color || RIVER.other, pu: (t, g) => [X1 - 45, yu[g]], pd: (t, g) => [X1 - 45, yd[g]], tag: 0, onRoot: (x, y) => Math.hypot(x, y) < 16 || (Math.abs(x) < 70 && y > 0 && y < 46), pids: new Set([root, ...items.map(o => o.pid)]), bounds: {x1: X1 - 95, x2: X2 + 95, y1: Y1, y2: Y2}};
}
// the names of the regions stand in free water: the nearest place to their people that no line or name crosses. Without one the legend has to do
function riverNames(list, items, [X1, Y1, X2, Y2], fs){
  const c = Math.max(10, (X2 - X1) / 260), nx = Math.ceil((X2 - X1) / c), ny = Math.ceil((Y2 - Y1) / c), full = new Uint8Array(nx * ny), out = [], fill = (x1, y1, x2, y2) => { for (let j = Math.max(0, Math.floor((y1 - Y1) / c)); j <= Math.min(ny - 1, Math.floor((y2 - Y1) / c)); j++) for (let i = Math.max(0, Math.floor((x1 - X1) / c)); i <= Math.min(nx - 1, Math.floor((x2 - X1) / c)); i++) full[j * nx + i] = 1; };
  fill(-90, -20, 90, 55); for (const o of items){ fill(o.x - o.room / 2, o.y + Math.min(-8, o.tb[0]), o.x + o.room / 2, o.y + Math.max(8, o.tb[1])); for (const {mid} of o.w) for (let i = 1; i < mid.length; i++){ const [ax, ay] = mid[i - 1], [bx, by] = mid[i], n = Math.ceil(Math.hypot(bx - ax, by - ay) / c * 1.5) + 1; for (let t = 0; t <= n; t++){ const x = ax + (bx - ax) * t / n, y = ay + (by - ay) * t / n; fill(x, y, x, y); } } }
  const reg = riverRegions(state.root), here = new Map(list.map(r => [r, []])); for (const o of items) here.get(reg.of.get(o.pid))?.push(o);
  const thin = l => { const s = Math.ceil(l.length / 50); return l.filter((_, i) => i % s === 0); }, near = (l, x, y, w, h) => { let d = Infinity; for (const o of l) d = Math.min(d, Math.hypot(Math.max(0, Math.abs(o.x - x) - w / 2), Math.max(0, Math.abs(o.y - y) - h / 2))); return d; }, need = Math.max(3, items.length * .02);
  for (const r of list){
    const mine = here.get(r); if (mine.length < need) continue; const own = thin(mine), others = thin(items.filter(o => reg.of.get(o.pid) !== r)), w = textW(r.label, `600 ${fs}px Fraunces`) + fs, hh = fs * 1.5, sum = new Uint32Array((nx + 1) * (ny + 1)); let best = null, bs = fs * 9; const cx = mine.reduce((a, o) => a + o.x, 0) / mine.length, cy = mine.reduce((a, o) => a + o.y, 0) / mine.length;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) sum[(j + 1) * (nx + 1) + i + 1] = full[j * nx + i] + sum[j * (nx + 1) + i + 1] + sum[(j + 1) * (nx + 1) + i] - sum[j * (nx + 1) + i];
    const cw = Math.ceil(w / c), ch = Math.ceil(hh / c), S = (i, j) => sum[j * (nx + 1) + i];
    for (let j = 0; j + ch <= ny; j += 2) for (let i = 0; i + cw <= nx; i += 3){ if (S(i + cw, j + ch) - S(i, j + ch) - S(i + cw, j) + S(i, j)) continue; const x = X1 + (i + cw / 2) * c, y = Y1 + (j + ch / 2) * c, d = near(own, x, y, w, hh), s = d + Math.hypot(x - cx, y - cy) * .12; if (s >= bs || near(others, x, y, w, hh) < d) continue; bs = s; best = [x, y]; }
    if (best){ out.push({t: r.label, x: best[0], y: best[1], color: r.color, r}); fill(best[0] - w / 2, best[1] - hh / 2, best[0] + w / 2, best[1] + hh / 2); }
  }
  return out;
}
// without somebody a line goes with whoever is missing at either end of it, not only with the parent
const riverLine = (o, w) => state.hl?.gone ? Math.min(nodeAlpha(o.pid), nodeAlpha(w.k.pid)) : nodeAlpha(o.pid);
const riverFill = it => { const L = lens(); return L.keyOf ? L.color(P(it.pid)) || '#7b879e' : it.tone; };
// everybody on the way down to the person in the middle: every way there, not only the shortest
const riverWays = it => { const all = new Set(it ? [it] : []); for (const o of all) for (const k of o.kids || []) if (k.kids) all.add(k); return all; };
const riverText = (c, o, a, ink, z) => { if (o.fs * z < 4) return; c.textAlign = 'center'; c.lineJoin = 'round'; c.globalAlpha = a; o.t.forEach(([t, fs, w], i) => { const y = o.y + o.ty + i * o.fs * 1.12; c.font = `${w} ${fs}px ${FF}`; c.strokeStyle = RIVER.bg; c.lineWidth = fs * .35; c.strokeText(t, o.x, y); c.fillStyle = w === 600 ? ink : RIVER.soft; c.fillText(t, o.x, y); }); };
const riverMe = (c, pl) => { c.textAlign = 'center'; c.lineJoin = 'round'; c.strokeStyle = RIVER.bg; c.lineWidth = 5; for (const [t, y, f, col] of [[pl.nm, 30, '600 17px Fraunces, Georgia, serif', RIVER.ink], [pl.life, 45, `500 12px ${FF}`, RIVER.soft]]) if (t){ c.font = f; c.strokeText(t, 0, y); c.fillStyle = col; c.fillText(t, 0, y); } };
function riverPaint(c, pl, z, box){
  const seen = pl.items.filter(o => o.x2 > box[0] && o.x1 < box[2] && o.y2 > box[1] && o.y1 < box[3]), plain = !lens().keyOf, quiet = state.hl && !state.hl.gone ? .4 : 1, dash = Math.max(1, .6 / z), across = y => { c.beginPath(); c.moveTo(pl.X1, y); c.lineTo(pl.X2, y); c.stroke(); };
  if (plain) for (const [x, y, rx, ry, col] of pl.blobs){ c.globalAlpha = .1 * quiet; c.drawImage(leafGlow(col), x - rx, y - ry, 2 * rx, 2 * ry); }
  c.strokeStyle = RIVER.line; c.lineWidth = 1 / z; c.globalAlpha = .5; for (const [, y] of pl.years) across(y); if (prefs.fanGrid){ c.strokeStyle = RIVER.soft; c.globalAlpha = .22; c.lineWidth = Math.max(16, 1 / z); for (const y of pl.rows) across(y); }
  c.lineCap = 'round'; for (const o of seen) for (const w of o.w){ c.globalAlpha = riverLine(o, w) * (w.pat ? 1 : .72); c.strokeStyle = rc(riverFill(o)); c.lineWidth = Math.max(w.pat ? o.wd : o.pat ? o.wd / 1.7 : o.wd, (w.pat ? 1.6 : .8) / z); c.setLineDash(LINK_DASH[w.grade].map(v => v * dash)); c.stroke(w.path ??= new Path2D(w.d)); } c.setLineDash([]);
  for (const o of seen){ const a = nodeAlpha(o.pid), col = rc(riverFill(o)), r = Math.max(o.r, 1.4 / z); if (o.r * z > 1.2){ c.globalAlpha = a * .45; c.drawImage(leafGlow(col), o.x - r * 3, o.y - r * 3, r * 6, r * 6); } c.globalAlpha = a; c.fillStyle = col; c.beginPath(); c.arc(o.x, o.y, r, 0, 7); c.fill(); if (o.more){ c.globalAlpha = a * .8; c.strokeStyle = RIVER.soft; c.lineWidth = .9; c.beginPath(); c.arc(o.x, o.y, r + 3, 0, 7); c.stroke(); } }
  c.textBaseline = 'alphabetic'; for (const o of seen) riverText(c, o, nodeAlpha(o.pid), RIVER.ink, z);
  if (plain){ c.textAlign = 'center'; c.font = `600 ${pl.big}px Fraunces, Georgia, serif`; for (const n of pl.names){ c.globalAlpha = .95 * quiet; c.fillStyle = n.color; c.fillText(n.t, n.x, n.y + pl.big * .33); } }
  const a = state.hl?.gone ? nodeAlpha(pl.root) : state.hl && !state.hl.pids.has(pl.root) ? .4 : 1, tone = plain ? pl.tone : rc(riverFill({pid: pl.root})); c.globalAlpha = a * .7; c.drawImage(leafGlow(tone), -34, -34, 68, 68); c.globalAlpha = a; c.fillStyle = tone; c.beginPath(); c.arc(0, 0, Math.max(8, 2.5 / z), 0, 7); c.fill(); c.globalAlpha = Math.max(a, .3); riverMe(c, pl); c.globalAlpha = 1;
}
function riverOver(ctx, pl, k){
  const way = (all, a) => { ctx.globalAlpha = a; ctx.strokeStyle = RIVER.sel; for (const o of all) for (const w of o.w){ ctx.lineWidth = Math.max(o.wd * 1.3, 2.2 / k); ctx.setLineDash(LINK_DASH[w.grade].map(v => v * Math.max(1.4, .8 / k))); ctx.stroke(w.path ??= new Path2D(w.d)); } ctx.setLineDash([]); };
  if (hoverSlot?.it && hoverSlot.it !== leafSel) way(riverWays(hoverSlot.it), .5); if (leafSel && !state.hl?.gone) way(riverWays(leafSel), .95);
  for (const it of new Set([hoverSlot?.it, state.hl?.gone ? null : leafSel])) for (const o of riverWays(it)) riverText(ctx, o, nodeAlpha(o.pid), RIVER.ink, k); if (!state.hl?.gone){ ctx.globalAlpha = 1; riverMe(ctx, pl); }
  for (const o of new Set([hoverSlot?.it, leafSel])) if (o){ ctx.globalAlpha = 1; const lost = state.hl?.gone && o.pid === state.hl.who; ctx.fillStyle = lost ? RIVER.bg : o === leafSel ? RIVER.sel : rc(riverFill(o)); ctx.strokeStyle = lost ? RIVER.sel : RIVER.bg; ctx.lineWidth = lost ? 4 / k : 2; ctx.beginPath(); ctx.arc(o.x, o.y, Math.max(o.r * 1.35, 4.5 / k), 0, 7); ctx.stroke(); ctx.fill(); riverText(ctx, o, 1, o === leafSel ? RIVER.sel : '#fff', k); }
  // the years stay at the right edge, also when that is out of sight
  const x = Math.min(pl.X2 + 88, (stage.clientWidth - 14 - cam.x) / k); let last = -Infinity; ctx.globalAlpha = 1; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.font = `500 ${13 / k}px ${FF}`; for (const [yr, y] of pl.years){ if ((y - last) * k < 20) continue; last = y; ctx.strokeStyle = RIVER.bg; ctx.lineWidth = 5 / k; ctx.strokeText(t('chart.about', {y: yr}), x, y); ctx.fillStyle = '#cdbf9c'; ctx.fillText(t('chart.about', {y: yr}), x, y); }
}
function streamSVG(){
  const pl = leafNow, on = state.hl?.gone ? new Set() : riverWays(leafSel), plain = !lens().keyOf, dot = (x, y, r, f, o = 1) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" style="fill:${f}"${o < 1 ? ` opacity="${o}"` : ''}/>`, halo = `paint-order:stroke;stroke:${RIVER.bg};stroke-linejoin:round`, fy = clamp(pl.big * .5, 13, 34), across = ys => ys.map(y => `M${f1(pl.X1)} ${f1(y)}H${f1(pl.X2)}`).join('');
  const path = (o, w) => `<path d="${w.d}" fill="none" style="stroke:${on.has(o) ? RIVER.sel : riverFill(o)};stroke-width:${f1(on.has(o) ? o.wd * 1.3 : w.pat || !o.pat ? o.wd : o.wd / 1.7)}" stroke-linecap="round"${w.grade < 2 ? ` stroke-dasharray="${LINK_DASH[w.grade].join(' ')}"` : ''} opacity="${(riverLine(o, w) * (w.pat || on.has(o) ? 1 : .72)).toFixed(2)}"/>`;
  return (plain ? `<defs>${pl.blobs.map(([,,,, col], i) => `<radialGradient id="rv${i}"><stop offset="0" stop-color="${col}" stop-opacity=".1"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>`).join('')}</defs>${pl.blobs.map(([x, y, rx, ry], i) => `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="url(#rv${i})"/>`).join('')}` : '') +
    `<path d="${across(pl.years.map(y => y[1]))}" fill="none" style="stroke:${RIVER.line}" opacity=".5"/>${prefs.fanGrid ? `<path d="${across(pl.rows)}" fill="none" style="stroke:${RIVER.soft};stroke-width:16" opacity=".22"/>` : ''}` +
    pl.items.map(o => o.w.map(w => path(o, w)).join('')).join('') + pl.items.map(o => { const f = o === leafSel ? RIVER.sel : riverFill(o); return `<g opacity="${nodeAlpha(o.pid)}">${dot(o.x, o.y, o.r * 2, f, .2)}${dot(o.x, o.y, o.r, f)}<g text-anchor="middle" style="${halo};stroke-width:${f1(o.fs * .35)}px">${o.t.map(([t, fs, w], i) => `<text x="${f1(o.x)}" y="${f1(o.y + o.ty + i * o.fs * 1.12)}" style="font:${w} 10px var(--sans);font-size:${f1(fs)}px;fill:${w === 600 ? o === leafSel ? RIVER.sel : RIVER.ink : RIVER.soft}">${esc(t)}</text>`).join('')}</g></g>`; }).join('') +
    (plain ? pl.names.map(n => `<text x="${f1(n.x)}" y="${f1(n.y + pl.big * .33)}" text-anchor="middle" style="font:600 10px var(--serif);font-size:${f1(pl.big)}px;fill:${n.color}">${esc(n.t)}</text>`).join('') : '') + pl.years.map(([yr, y]) => `<text x="${f1(pl.X2 + 88)}" y="${f1(y + fy * .35)}" text-anchor="end" style="font:500 10px var(--sans);font-size:${f1(fy)}px;fill:#cdbf9c;${halo};stroke-width:5px">${t('chart.about', {y: yr})}</text>`).join('') +
    `<g opacity="${state.hl?.gone ? Math.max(.3, nodeAlpha(pl.root)) : 1}">` + dot(0, 0, 18, plain ? pl.tone : riverFill({pid: pl.root}), .25) + dot(0, 0, 8, plain ? pl.tone : riverFill({pid: pl.root})) + `<g text-anchor="middle" style="${halo};stroke-width:5px"><text y="30" style="font:600 17px var(--serif);fill:${RIVER.ink}">${esc(pl.nm)}</text><text y="45" style="font:500 12px var(--sans);fill:${RIVER.soft}">${esc(pl.life)}</text></g></g>`;
}
// plan: where everything is; paint: all of it but selection and pointer; over: those; svg: the same for exports
export const SHAPES = {leaf: {plan: leafPlan, paint: leafPaint, over: leafOver, svg: leafSVG}, sky: {plan: skyPlan, paint: skyPaint, over: skyOver, svg: skySVG}, rings: {plan: ringsPlan, paint: ringsPaint, over: ringsOver, svg: stemSVG}, river: {plan: riverPlan, paint: riverPaint, over: riverOver, svg: streamSVG}};

// other modules change these through here: imports are read-only
export const setLeafNow = (v) => (leafNow = v);
export const setLeafSel = (v) => (leafSel = v);
export const setLeafPic = (v) => (leafNext = leafPic = v);
export const setLeafAll = (v) => (leafAll = v);
