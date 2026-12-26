import { num, t } from '../i18n.js';
import { isWeak, shaky } from '../data/weak.js';
import { kin } from '../locales/kin.js';
import { D, P, lifespan, shortPlace, surnameOf } from '../data/relations.js';
import { LAY, layoutTree } from './layout.js';
import { $, IC, cardsEl, clamp, esc, prefs, state } from '../ui/dom.js';
import { animateCam, cam, camFor, dragDist, fitBounds, flushCam, kxOf, stopCam, viewSize } from './camera.js';
import { ctx, nodeAlpha, onLine, paintFrame, sexVar, ttState } from './surface.js';
import { avatar } from '../ui/photos.js';
import { PED, pedState } from './pedigree.js';
import { FF, fitFs, fitText } from './fan.js';
import { setPanel } from '../ui/panel.js';
import { collapse, expand, select } from '../ui/navigation.js';
import { ancestorsDist, kinship, stepWord } from '../data/kinship.js';
import { applyHL } from './highlights.js';
import { byYear, lens, renderLegend } from './lenses.js';
import { paintGround, placesOn, townText } from './places.js';
import { lifeRange } from './timeline.js';
import { applyTT } from './timetravel.js';
import { rc } from './minimap.js';
import { STAR_IC, quick } from '../ui/quick.js';
import { LINK_DASH, bare, linkGrade, proofOn } from './proof.js';

/* ---------- tree view ---------- */
// cardEls holds everyone placed in the tree (key -> {n, pid, x, y, el}); el exists only while the
// card is on screen and large enough to read. Lines, and people seen from far away, are painted.
export const FAR = .42; // below this zoom cards are painted as labelled blocks
export let cardEls = new Map(), treeRows = new Map(), treeLinks = [], lastBounds = null, lastNodes = [];
export const live = new Map();
const WEAK_DASH = [9, 7];
const ROWH = LAY.H + LAY.GY;
export const CARD_TXT = LAY.W - 10 - 40 - 10 - 12; // padding, avatar, gap, padding
let reachMemo = new Map(), reachOf = null;
// how many ancestors someone has, and how many generations they go back
export function reach(pid){
  if (reachOf !== D){ reachMemo = new Map(); reachOf = D; }
  let r = reachMemo.get(pid);
  if (!r){ const A = ancestorsDist(pid); let g = 0; for (const v of A.values()) g = Math.max(g, v.d); reachMemo.set(pid, r = {n: A.size - 1, g}); }
  return r;
}
export const cardMeta = p => [lifespan(p), placesOn() ? townText(p) : shortPlace(p.birth?.place).split(',')[0]].filter(Boolean).join(' · ');
export function cardHTML(n, p){
  const sur = surnameOf(p), giv = p.given || (sur ? '' : p.name);
  const meta = cardMeta(p);
  const gfs = fitFs(giv, 500, 14, 12, CARD_TXT), sfs = fitFs(sur, 700, 16, 12.5, CARD_TXT);
  const nm = esc(p.name), a = n.up ? reach(p.id) : null;
  const say = (what, kind) => esc(t(`chart.${what}Of.${kind}`, {name: p.name}));
  const less = kind => `<button class="more less ${kind}" data-less="${kind}" title="${t(`chart.hide.${kind}`)}" aria-label="${say('hide', kind)}">${IC.less}</button>`;
  return (quick.isStar(p.id) ? `<span class="cstar" aria-label="${t('chart.starred')}">${STAR_IC}</span>` : '') + `${avatar(p)}<div class="meta" title="${nm}">` +
    (giv ? `<div class="gv" style="font-size:${gfs}px">${esc(giv)}</div>` : '') +
    (sur ? `<div class="nm" style="font-size:${sfs}px">${esc(sur)}</div>` : '') +
    `<div class="yr">${esc(meta) || '&nbsp;'}</div></div>` +
    (n.up ? `<button class="more up" data-exp="up" title="${t('chart.show.up', {n: num(a.n), g: a.g}, a.g)}" aria-label="${say('show', 'up')}">${IC.up}${a.n > 2 ? a.n : ''}</button>` : n.upOpen ? less('up') : '') +
    (n.down ? `<button class="more down" data-exp="down" title="${t('chart.show.down')}" aria-label="${say('show', 'down')}">${IC.down}</button>` : n.downOpen ? less('down') : '') +
    (n.sib ? `<button class="more sib" data-exp="sib" title="${t('chart.show.sib', {n: n.sib}, n.sib)}" aria-label="${say('show', 'sib')}">+${n.sib}</button>` : n.sibOpen ? less('sib') : '');
}
// everything about a card that changes without a new layout: selection, highlight, lens, year
function decorate(c){
  const p = P(c.pid), LZ = lens(), lc = LZ.keyOf ? LZ.color(p) : null, el = c.el;
  let cls = `card s-${p.sex}`;
  if (c.pid === state.focus) cls += ' sel';
  if (c.pid === state.root) cls += ' root';
  if (c.n.dup) cls += ' dup';
  if (shaky(c.pid)) cls += ' weak'; else if (bare(c.pid)) cls += ' bare';
  if (lc) cls += ' lensed';
  if (state.hl && state.hl.pids.has(c.pid)) cls += ' hl';
  if (state.hover && state.hover.pids.has(c.pid)) cls += ' lin';
  delete el.dataset.age;
  if (state.tt){ const st = ttState(c.pid), r = lifeRange(p); cls += ' tt-' + st; if (st === 'alive' && !r.estS) el.dataset.age = t('chart.age', {n: state.tt.year - r.s}); }
  if (c.fresh){ cls += ' fresh'; }
  el.className = cls;
  if (lc) el.style.setProperty('--lc', lc); else el.style.removeProperty('--lc');
}
export const decorateAll = () => { for (const c of live.values()) decorate(c); };
// first index in a row whose x is >= v
function rowFrom(row, v){ let lo = 0, hi = row.length; while (lo < hi){ const m = (lo + hi) >> 1; if (row[m].x < v) lo = m + 1; else hi = m; } return lo; }
function* cardsIn(x1, y1, x2, y2){
  const {W, H} = LAY;
  for (let r = Math.ceil((y1 - H / 2) / ROWH); r <= Math.floor((y2 + H / 2) / ROWH); r++){
    const row = treeRows.get(r); if (!row) continue;
    for (let i = rowFrom(row, x1 - W / 2); i < row.length && row[i].x <= x2 + W / 2; i++) yield row[i];
  }
}
export const worldView = pad => { const {w, h} = viewSize(), k = cam.k; return [(-cam.x - pad) / k, (-cam.y - pad) / k, (w - cam.x + pad) / k, (h - cam.y + pad) / k]; };
export function syncCards(){
  const want = new Set();
  if (cam.k >= FAR){
    const frag = document.createDocumentFragment();
    for (const c of cardsIn(...worldView(80))){
      want.add(c);
      if (c.el) continue;
      const el = c.el = document.createElement('div');
      el.dataset.key = c.n.key; el.dataset.pid = c.pid;
      el.style.transform = `translate(${c.x - LAY.W / 2}px,${c.y - LAY.H / 2}px)`;
      el.innerHTML = cardHTML(c.n, P(c.pid)); decorate(c); c.fresh = false;
      live.set(c.n.key, c); frag.appendChild(el);
    }
    if (frag.childNodes.length) cardsEl.appendChild(frag);
  }
  for (const [k, c] of live) if (!want.has(c)){ c.el.remove(); c.el = null; live.delete(k); }
}
export function dropCards(){ cardsEl.textContent = ''; for (const c of live.values()) c.el = null; live.clear(); }

export function renderTree(opts = {}){
  const {W, H} = LAY;
  const L = layoutTree(state.root, state.exp), old = cardEls;
  lastNodes = L.nodes; treeLinks = L.links.flatMap(splitLinks); state.hover = null;
  dropCards();
  cardEls = new Map(); treeRows = new Map();
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  const entering = [];
  for (const n of L.nodes){
    const c = {n, pid: n.pid, x: n.x, y: n.y, el: null, fresh: !opts.initial && !opts.instant && old.size > 0 && !old.has(n.key)};
    if (c.fresh) entering.push(c);
    cardEls.set(n.key, c);
    const r = Math.round(n.y / ROWH), row = treeRows.get(r); row ? row.push(c) : treeRows.set(r, [c]);
    x1 = Math.min(x1, n.x - W / 2); x2 = Math.max(x2, n.x + W / 2); y1 = Math.min(y1, n.y - H / 2); y2 = Math.max(y2, n.y + H / 2);
  }
  for (const row of treeRows.values()) row.sort((a, b) => a.x - b.x);
  for (const l of treeLinks) boundLink(l);
  lastBounds = {x1, y1, x2, y2};
  // keep the anchor card still on screen while everything else re-flows around it
  const an = opts.anchor && cardEls.get(opts.anchor), ao = opts.anchor && old.get(opts.anchor);
  if (an && ao){ stopCam(); cam.x -= (an.x - ao.x) * cam.k; cam.y -= (an.y - ao.y) * cam.k; }
  renderLegend([...new Set(L.nodes.map(n => n.pid))]);
  buildRail();
  applyHL(); applyTT();
  if (opts.initial){
    const {w, h} = viewSize();
    const k = clamp(Math.min(1, (h - 130) / (y2 - y1), (w - 40) / (x2 - x1)), .46, 1);
    const fitsV = (y2 - y1) * k <= h - 130, f = cardEls.get(state.focus);
    animateCam(f && state.focus !== state.root ? camFor(f.x, f.y, Math.max(k, .7)) : camFor(0, fitsV ? (y1 + y2) / 2 + 20 / k : 0, k), 0);
  } else if (opts.fit) animateCam(fitBounds(lastBounds, 1));
  else if (opts.reroot) animateCam(camFor(0, 0, Math.max(cam.k, .6)));
  else if (opts.reveal && entering.length){
    const b = {x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity};
    for (const n of entering.concat(an ? [an] : [])){ b.x1 = Math.min(b.x1, n.x - W / 2); b.x2 = Math.max(b.x2, n.x + W / 2); b.y1 = Math.min(b.y1, n.y - H / 2); b.y2 = Math.max(b.y2, n.y + H / 2); }
    ensureVisible(b, an);
  }
  flushCam();
}
// pan just enough to show a region; if it cannot fit, keep the anchor in view instead
export function ensureVisible(b, anchor){
  const {w, h} = viewSize(), padL = w < 600 ? 50 : 96, pad = 36, top = 66, bottom = 86;
  const fit = (lo, hi, size, padLo, padHi) => {
    if (hi - lo > size - padLo - padHi) return null;
    if (lo < padLo) return padLo - lo;
    if (hi > size - padHi) return size - padHi - hi;
    return 0;
  };
  let dx = fit(cam.x + b.x1 * cam.k, cam.x + b.x2 * cam.k, w, padL, pad);
  let dy = fit(cam.y + b.y1 * cam.k, cam.y + b.y2 * cam.k, h, top, bottom);
  if ((dx === null || dy === null) && anchor){
    const ax = cam.x + anchor.x * cam.k, ay = cam.y + anchor.y * cam.k;
    if (dx === null) dx = ax < pad + 120 ? pad + 120 - ax : ax > w - pad - 120 ? w - pad - 120 - ax : 0;
    if (dy === null) dy = ay < pad + 60 ? pad + 60 - ay : ay > h - bottom - 60 ? h - bottom - 60 - ay : 0;
  }
  dx = dx || 0; dy = dy || 0;
  if (Math.abs(dx) > 1 || Math.abs(dy) > 1) animateCam({x: cam.x + dx, y: cam.y + dy, k: cam.k});
}

// Lines are described once and traced either onto the canvas or into an SVG path string.
export const svgPen = () => ({d: '', moveTo(x, y){ this.d += `M${x},${y}`; }, lineTo(x, y){ this.d += `L${x},${y}`; }, quadraticCurveTo(a, b, x, y){ this.d += `Q${a},${b} ${x},${y}`; }, bezierCurveTo(a, b, c, d, x, y){ this.d += `C${a},${b} ${c},${d} ${x},${y}`; }});
// children who are uncertain hang on a line of their own, with the Sources layer everyone on one as good as it is sourced
function splitLinks(l){
  if (l.kind !== 'fam') return [l];
  if (proofOn()){ const of = [[], [], []]; for (const k of l.kids) of[linkGrade(P(lastNodes.find(n => n.key === k).pid))].push(k); return of.map((kids, grade) => ({...l, kids, grade})).filter(x => x.kids.length); }
  if (!D.weak) return [l];
  const pid = k => lastNodes.find(n => n.key === k)?.pid, up = [l.a, l.b].filter(Boolean).map(pid), soft = l.kids.filter(k => { const c = P(pid(k)); return up.some(id => isWeak(c, id)); });
  return !soft.length ? [l] : soft.length === l.kids.length ? [{...l, weak: true}] : [{...l, kids: l.kids.filter(k => !soft.includes(k))}, {...l, kids: soft, weak: true}];
}
function boundLink(l){
  let x1 = Infinity, x2 = -Infinity, y1 = Infinity, y2 = -Infinity;
  for (const k of [l.a, l.b, ...(l.kids || [])]){ const c = k && cardEls.get(k); if (!c) continue; x1 = Math.min(x1, c.x); x2 = Math.max(x2, c.x); y1 = Math.min(y1, c.y); y2 = Math.max(y2, c.y); }
  l.box = [x1, y1 - ROWH / 2, x2, y2];
}
function elbow(pen, ox, oy, cx, top, by){
  const dx = cx - ox;
  pen.moveTo(ox, oy);
  if (Math.abs(dx) < 1){ pen.lineTo(ox, top); return; }
  const s = Math.sign(dx), r = Math.max(0, Math.min(12, Math.abs(dx) / 2, Math.abs(by - oy), Math.abs(top - by)));
  pen.lineTo(ox, by - r); pen.quadraticCurveTo(ox, by, ox + s * r, by); pen.lineTo(cx - s * r, by); pen.quadraticCurveTo(cx, by, cx, by + r); pen.lineTo(cx, top);
}
export function traceLink(l, pen){
  const {W, H, GY} = LAY, W2 = W / 2, H2 = H / 2, at = k => k && cardEls.get(k);
  const a = at(l.a), b = at(l.b);
  if (l.kind === 'couple'){
    if (a && b){ const [p, q2] = a.x < b.x ? [a, b] : [b, a]; pen.moveTo(p.x + W2, p.y); pen.lineTo(q2.x - W2, q2.y); }
  } else if (l.kind === 'sibs'){
    const ks = l.kids.map(at).filter(Boolean);
    if (ks.length < 2) return;
    const by = ks[0].y - H2 - GY / 3, xs = ks.map(c => c.x);
    pen.moveTo(Math.min(...xs), by); pen.lineTo(Math.max(...xs), by);
    for (const c of ks){ pen.moveTo(c.x, by); pen.lineTo(c.x, c.y - H2); }
  } else {
    const s = a || b; if (!s) return;
    const ox = a && b ? (a.x + b.x) / 2 : s.x, oy = a && b ? (a.y + b.y) / 2 : s.y + H2;
    for (const k of l.kids){ const c = at(k); if (c) elbow(pen, ox, oy, c.x, c.y - H2, c.y - H2 - GY / 2 + (l.lane || 0)); }
  }
}
// whose line lies at a point of the screen: the child it leads to, or the nearer one of a couple
export function hitTreeLine(px, py){
  const x = (px - cam.x) / cam.k, y = (py - cam.y) / cam.k, pad = 6 / cam.k; let best = null, bd = Infinity;
  for (const l of treeLinks){
    if (x < l.box[0] - pad || x > l.box[2] + pad || y < l.box[1] - pad || y > l.box[3] + pad) continue;
    for (const k of l.kids || [l.a, l.b]){
      const c = k && cardEls.get(k), d = c && Math.abs(c.x - x); if (!c || d >= bd) continue;
      const path = new Path2D(); traceLink(l.kind === 'fam' ? {...l, kids: [k]} : l, path); if (onLine(path, x, y, pad)){ bd = d; best = c.pid; }
    }
  }
  return best;
}
export function tracePair([u, v], pen){
  const {W, H, GY, CG} = LAY, W2 = W / 2, H2 = H / 2, a = cardEls.get(u), b = cardEls.get(v);
  if (!a || !b) return;
  if (Math.abs(a.y - b.y) < 1){
    const [l, r] = a.x < b.x ? [a, b] : [b, a];
    if (r.x - l.x <= W + CG + 2){ pen.moveTo(l.x + W2, l.y); pen.lineTo(r.x - W2, r.y); }
    else { const y = l.y - H2; pen.moveTo(l.x, y); pen.bezierCurveTo(l.x, y - 46, r.x, y - 46, r.x, y); }
  } else { const [p, c] = a.y < b.y ? [a, b] : [b, a]; elbow(pen, p.x, p.y + H2, c.x, c.y - H2, c.y - H2 - GY / 2); }
}
export function drawTree(){
  const {w, h} = paintFrame(), k = cam.k, [vx1, vy1, vx2, vy2] = worldView(20);
  ctx.save(); ctx.translate(cam.x, cam.y); ctx.scale(k, k);
  ctx.lineCap = ctx.lineJoin = 'round';
  const seen = treeLinks.filter(l => l.box[0] <= vx2 && l.box[2] >= vx1 && l.box[1] <= vy2 && l.box[3] >= vy1);
  if (placesOn()) paintGround(cardsIn(...worldView(20)), seen);
  ctx.strokeStyle = rc(proofOn() ? 'var(--muted)' : 'var(--line)'); ctx.globalAlpha = state.hl ? .3 : 1; const far = Math.max(1, .6 / k);
  for (const [is, wd, dash] of [[l => !l.div && !l.weak && !(l.grade < 2), 2, []], [l => l.div, 2.5, [2, 6]], [l => l.weak, 2.5, WEAK_DASH], [l => l.grade === 1, 2, LINK_DASH[1]], [l => l.grade === 0, 2.5, LINK_DASH[0]]]){
    ctx.lineWidth = Math.max(wd, .9 / k); ctx.setLineDash(dash.map(v => v * far));
    ctx.beginPath(); for (const l of seen) if (is(l)) traceLink(l, ctx); ctx.stroke();
  }
  ctx.setLineDash([]);
  const strong = (pairs, wd) => { ctx.strokeStyle = rc('var(--brand-ink)'); ctx.lineWidth = Math.max(wd, wd * .6 / k); ctx.beginPath(); for (const p of pairs) tracePair(p, ctx); ctx.stroke(); };
  ctx.globalAlpha = 1;
  if (state.hover) strong(state.hover.pairs, 3.5);
  if (state.hl && state.hl.pairs) strong(state.hl.pairs, 4);
  ctx.restore();
  if (k < FAR) drawFar(w, h);
}
// far away: every person a block in their colour, with a name at a constant, readable size while one fits
function drawFar(w, h){
  const {W, H} = LAY, k = cam.k, bw = Math.max(2, W * k), bh = Math.max(3, H * k), LZ = lens();
  const paper = rc('var(--card)'), ink = rc('var(--ink)'), named = bw >= 44, rad = Math.min(5, bh / 4);
  let lastX = -9, lastY = null;
  const tags = [];
  ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  for (const c of cardsIn(...worldView(10))){
    const x = cam.x + c.x * k - bw / 2, y = cam.y + c.y * k - bh / 2;
    if (c.pid === state.focus || c.pid === state.root){ if (tags.length < 4) tags.push([c, x, y]); if (c.pid === state.focus) continue; }
    if (y === lastY && x - lastX < 1) continue; // thinner than a pixel: already covered
    lastX = x; lastY = y;
    const p = P(c.pid), a = nodeAlpha(c.pid), col = rc((LZ.keyOf ? LZ.color(p) || 'var(--u)' : sexVar(p)));
    if (!named){ ctx.globalAlpha = a * .85; ctx.fillStyle = col; ctx.fillRect(x, y, bw, bh); continue; }
    ctx.globalAlpha = a; ctx.fillStyle = paper; ctx.beginPath(); ctx.roundRect(x, y, bw, bh, rad); ctx.fill();
    ctx.globalAlpha = a * .28; ctx.fillStyle = col; ctx.fill();
    ctx.globalAlpha = a; ctx.fillStyle = ink;
    const wk = Math.round(bw), two = bh >= 25;
    if (c.fw !== wk){ c.fw = wk; c.ft = [fitText(p.surname || p.given || p.name, `700 10.5px ${FF}`, bw - 6), two ? fitText((p.given || '').split(' ')[0], `500 10.5px ${FF}`, bw - 6) : '']; }
    ctx.font = `700 10.5px ${FF}`; ctx.fillText(c.ft[0], x + bw / 2, y + bh / 2 + (c.ft[1] ? 6 : .5));
    if (c.ft[1]){ ctx.font = `500 10.5px ${FF}`; ctx.fillText(c.ft[1], x + bw / 2, y + bh / 2 - 6); }
  }
  // the selected person and the starting person always keep a readable name tag
  ctx.globalAlpha = 1; ctx.font = `600 12.5px ${FF}`;
  for (const [c, x, y] of tags.sort((a, b) => (a[0].pid === state.focus) - (b[0].pid === state.focus))){
    const sel = c.pid === state.focus, t = P(c.pid).name, tw = ctx.measureText(t).width + 18, cx = clamp(x + bw / 2, tw / 2 + 4, w - tw / 2 - 4), cy = y + bh / 2;
    ctx.fillStyle = rc(sel ? 'var(--brand)' : 'var(--card)'); ctx.strokeStyle = rc('var(--brand-ink)'); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(cx - tw / 2, cy - 12, tw, 24, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = sel ? '#fff' : ink; ctx.fillText(t, cx, cy + .5);
  }
}
export function hitFar(px, py){
  const x = (px - cam.x) / cam.k, y = (py - cam.y) / cam.k, r = Math.round(y / ROWH), row = treeRows.get(r);
  if (!row || Math.abs(y - r * ROWH) > Math.max(LAY.H / 2, 5 / cam.k)) return null;
  const i = rowFrom(row, x), near = [row[i - 1], row[i]].filter(Boolean).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
  return near && Math.abs(near.x - x) <= Math.max(LAY.W / 2, 4 / cam.k) ? {pid: near.pid, key: near.n.key} : null;
}

/* ---------- generation rail: which generation is this row or column? ---------- */
export const rail = $('#rail'), genHead = $('#genHead');
export let railRows = [];
export const genTag = g => g >= 1 ? 'G' + g : '+' + (1 - g);
export function genText(g){ // relative to the home person, who is generation 1
  const hp = P(state.home); return kin().generation(g - 1, hp.given || hp.name);
}
// generation of anyone, counted from the home person
export function genOf(pid){
  const k = kinship(pid, state.home); if (!k || !k.path) return 1;
  if (k.kind === 'blood') return 1 + k.a - k.b;
  let g = 1; for (let i = 0; i < k.path.length - 1; i++) g -= stepWord(k.path[i], k.path[i + 1]).dl;
  return g;
}
export const yearSpan = pids => { let a = Infinity, b = -Infinity; for (const id of pids){ const y = byYear(P(id)); if (y){ a = Math.min(a, y); b = Math.max(b, y); } } return a === Infinity ? '' : a === b ? String(a) : `${a}–${b}`; };
export function buildRail(){
  const base = genOf(state.root);
  railRows = [...treeRows].sort((a, b) => a[0] - b[0]).map(([r, cs]) => ({r, g: base - r, n: cs.length, yrs: yearSpan(cs.map(c => c.pid))}));
  rail.innerHTML = railRows.map(o => `<button data-row="${o.r}" title="${esc([genText(o.g), t('chart.shown', {n: num(o.n)}), o.yrs && t('chart.born', {years: o.yrs})].filter(Boolean).join(' · '))}"><b>${genTag(o.g)}</b><span>${o.yrs}</span></button>`).join('');
  railRows.forEach((o, i) => { o.el = rail.children[i]; });
}
export function placeRail(){
  const v = prefs.view;
  rail.hidden = v !== 'tree' || railRows.length < 2; genHead.hidden = v !== 'ped';
  if (v === 'tree' && !rail.hidden){
    const {h} = viewSize(), gap = ROWH * cam.k, every = Math.max(1, Math.ceil(24 / gap));
    rail.classList.toggle('slim', gap < 46);
    for (const o of railRows){ const y = cam.y + o.r * gap, on = o.r % every === 0 && y > 70 && y < h - 76; o.el.style.display = on ? '' : 'none'; if (on) o.el.style.transform = `translateY(${y.toFixed(1)}px) translateY(-50%)`; }
  } else if (v === 'ped' && pedState){
    const cw = PED.col * kxOf(cam.k);
    genHead.classList.toggle('slim', cw < 130);
    [...genHead.children].forEach((el, g) => { el.style.width = cw + 'px'; el.style.transform = `translateX(${cam.x + g * cw}px)`; });
  }
}

// other modules change these through here: imports are read-only
export const setLastBounds = (v) => (lastBounds = v);
export const setCardEls = (v) => (cardEls = v);
export const setTreeRows = (v) => (treeRows = v);
export const setTreeLinks = (v) => (treeLinks = v);
export const setRailRows = (v) => (railRows = v);

export function init() {
  cardsEl.addEventListener('click', e => {
    if (dragDist > 5) return;
    const el = e.target.closest('.card'); if (!el) return;
    const b = e.target.closest('[data-exp]'), l = e.target.closest('[data-less]');
    if (b){ expand(el.dataset.pid, b.dataset.exp, el.dataset.key, e.shiftKey); return; }
    if (l){ collapse(el.dataset.pid, l.dataset.less, el.dataset.key); return; }
    if (el.dataset.pid === state.focus){ setPanel(true); return; }
    select(el.dataset.pid, {key: el.dataset.key});
  });
  rail.addEventListener('click', e => {
    const b = e.target.closest('[data-row]'); if (!b || dragDist > 5) return;
    const row = treeRows.get(+b.dataset.row), {w} = viewSize(), x = (w / 2 - cam.x) / cam.k;
    const c = row.reduce((m, c) => Math.abs(c.x - x) < Math.abs(m.x - x) ? c : m);
    animateCam(camFor(c.x, c.y, Math.max(cam.k, .7)));
  });
  genHead.addEventListener('click', e => {
    const b = e.target.closest('[data-g]'); if (!b || dragDist > 5) return;
    animateCam({x: 20 - b.dataset.g * PED.col * kxOf(cam.k), y: cam.y, k: cam.k});
  });
}
