import { num, t } from '../i18n.js';
import { shaky } from '../data/weak.js';
import { D, F, P, childrenOf, fatherOf, lifespan, motherOf, siblingsOf, spouseIn } from '../data/relations.js';
import { TREE_MAX, expansionTo, layoutTree } from './layout.js';
import { $, clamp, esc, prefs, reduced, savePrefs, state, picked } from '../ui/dom.js';
import { animateCam, applyCam, cam, camFor, flushCam, kxOf, stopCam, viewSize } from './camera.js';
import { ctx, onLine, paintFrame } from './surface.js';
import { setLastBounds } from './tree.js';
import { branchOf } from './slots.js';
import { FF, hideTip } from './fan.js';
import { relink, trailPath, viewMem } from '../ui/steps.js';
import { setView } from '../ui/navigation.js';
import { ancestorsDist } from '../data/kinship.js';
import { applyHL } from './highlights.js';
import { lens, renderLegend } from './lenses.js';
import { lifeRange } from './timeline.js';
import { applyTT } from './timetravel.js';
import { rc } from './minimap.js';
import { homeSlots } from '../pages/lines.js';
import { closePage, firstName, memo, placeParts } from '../pages/pages.js';
import { setHillYear, setHills } from '../ui/hills.js';

/* =====================================================================
   Lights — the whole family as a night sky, and the film of how it came to be
   ===================================================================== */
export const film = {year: null, on: false, raf: 0, last: 0, rate: 1, D: null, follow: false, at: null}; // year null: everyone at once
export const FILM_COL = ['#f4e7c1', '#7fd6a2', '#6fcfe0', '#ffa877', '#d79be0'], FILM_SPAN = 150, FILM_Y = 4.6; // years visible while the film plays, height of a year
export function filmData(){
  return memo('film:' + state.root, () => {
    const ex = expansionTo(state.root, Infinity, Infinity, TREE_MAX), anc = ancestorsDist(state.root); for (const id of ex.up) ex.sib.add(id);
    const seen = new Map(), slots = homeSlots().by, NOW = new Date().getFullYear();
    let x1 = Infinity, x2 = -Infinity;
    for (const n of layoutTree(state.root, ex).nodes){
      if (n.dup || seen.has(n.pid)) continue;
      const r = lifeRange(P(n.pid)); if (!r) continue;
      seen.set(n.pid, {pid: n.pid, x: n.x, s: r.s, e: r.open ? Infinity : r.e, anc: anc.has(n.pid) || n.pid === state.root, col: slots.has(n.pid) ? branchOf(slots.get(n.pid).slots[0]) : -1});
      x1 = Math.min(x1, n.x); x2 = Math.max(x2, n.x);
    }
    // relatives the tree leaves out (cousins, their families) go next to their closest placed relative
    const gap = (x2 - x1) / Math.max(400, seen.size) || 1;
    for (let q = [...seen.keys()], i = 0; i < q.length; i++){
      const p = P(q[i]), at = seen.get(q[i]).x; let n = 0;
      const place = o => { if (!o || seen.has(o.id)) return; const r = lifeRange(o); if (!r) return; n++; const x = at + gap * (n % 2 ? 1 : -1) * Math.ceil(n / 2); seen.set(o.id, {pid: o.id, x, s: r.s, e: r.open ? Infinity : r.e, anc: false, col: -1}); q.push(o.id); x1 = Math.min(x1, x); x2 = Math.max(x2, x); };
      childrenOf(p).forEach(place); p.fams.forEach(f => { const s = spouseIn(F(f), p.id); if (s) place(P(s)); }); siblingsOf(p).forEach(place); place(fatherOf(p)); place(motherOf(p));
    }
    const ps = [...seen.values()].sort((a, b) => a.s - b.s);
    // relatives take the colour of the ancestor they belong to
    for (let i = 0, again = true; again && i < 40; i++){ again = false; for (const o of ps) if (o.col < 0){ const p = P(o.pid), k = [fatherOf(p), motherOf(p), ...siblingsOf(p), ...p.fams.map(f => spouseIn(F(f), p.id)).filter(Boolean).map(P), ...childrenOf(p)].filter(Boolean).map(x => seen.get(x.id)).find(x => x && x.col >= 0); if (k){ o.col = k.col; again = true; } } }
    const w = Math.max(1, x2 - x1); for (const o of ps){ o.x = (o.x - x1) / w; if (o.col < 0) o.col = 0; }
    const kids = [], weds = [], evs = [];
    for (const f of D.families.values()){
      const a = seen.get(f.husb), b = seen.get(f.wife);
      for (const c of f.children){ const k = seen.get(c); if (k && (a || b)) kids.push({k, a: a || b, b: b || a}); }
      if (a && b){ const y = f.marriage?.date?.y ?? null; weds.push({a, b, y: y ?? Math.min(Infinity, ...f.children.map(c => seen.get(c)?.s ?? Infinity))}); if (y && (a.anc || b.anc)) evs.push({y, t: t('chart.film.marry', {a: P(f.husb).name, b: P(f.wife).name})}); }
    }
    for (const o of ps) if (o.anc && !lifeRange(P(o.pid)).estS){ const p = P(o.pid), pl = placeParts(p.birth?.place || '')[0]; evs.push({y: o.s, t: t(pl ? 'chart.film.bornIn' : 'chart.film.born', {name: p.name, place: pl})}); const em = p.events.find(e => e.tag === 'EMIG' && e.date?.y); const from = placeParts(em?.place || '')[0]; if (em) evs.push({y: em.date.y, t: t(from ? 'chart.film.leaves' : 'chart.film.leavesHome', {name: p.name, place: from}), big: true}); }
    evs.sort((a, b) => a.y - b.y || !!b.big - !!a.big);
    return {ps, kids, weds, evs, by: seen, W: clamp(1400 * Math.sqrt(ps.length / 900), 420, 6000), H: ((ps.length ? NOW - ps[0].s : 100) + 10) * FILM_Y, y0: ps.length ? ps[0].s - 5 : NOW - 100, y1: NOW};
  });
}
export const FILM_VARS = {'--bg': '#0b171a', '--ink': '#eef4ee', '--muted': '#b8c9c0'};
export function filmCol(o){
  const L = lens(); if (!L.keyOf) return FILM_COL[o.col];
  if (o.lk !== L.id){ o.lk = L.id; o.lc = `color-mix(in oklab,${L.color(P(o.pid)) || 'var(--u)'} 85%,white)`; }
  return rc(o.lc);
}
export function renderFilm(opts = {}){
  if (film.D !== D){ film.D = D; film.year = viewMem.year ?? null; }
  film.rate = [.5, 1, 2, 4].includes(prefs.filmRate) ? prefs.filmRate : 1;
  const F0 = filmData(); setLastBounds({x1: 0, y1: 0, x2: F0.W, y2: F0.H});
  $('#fmRange').min = F0.y0; $('#fmRange').max = F0.y1; setHills($('#fmRange'), F0.by.keys()); $('#fmRate').textContent = (film.rate === .5 ? '½' : film.rate) + '×';
  renderLegend([...F0.by.keys()]); applyHL(); applyTT(); filmState();
  if (opts.fit) animateCam(fitFilm()); else if (opts.initial || opts.reroot || opts.refit) animateCam(film.year == null ? fitFilm() : filmFollow(), 0);
  flushCam();
}
// the whole family fills the screen; while playing, the full width and the latest generations
export function fitFilm(){ const {w, h} = viewSize(), F0 = filmData(), k = Math.max(.02, (h - 200) / F0.H), ax = (w - 90) / F0.W / k; return {x: 45, y: 110, k, ax}; }
function filmFollow(){ const {w, h} = viewSize(), F0 = filmData(), k = (h - 210) / (FILM_SPAN * FILM_Y), px = Math.min(45, w * .06); return {x: px, y: h - 160 - (film.year - F0.y0) * FILM_Y * k, k, ax: (w - 2 * px) / F0.W / k}; }
function filmState(){
  const F0 = filmData(), y = film.year;
  $('#fmPlay').textContent = t(`chart.${film.on ? 'pause' : y == null || y >= F0.y1 ? 'play' : 'resume'}`); $('#fmAll').setAttribute('aria-pressed', y == null);
}
export function filmYear(y){ stopCam(); film.year = y; film.follow = true; Object.assign(cam, filmFollow()); filmState(); applyCam(); }
export function startFilm(){ if (prefs.view !== 'film' || state.page) prefs.view === 'film' ? closePage() : setView('film'); film.year = null; playFilm(true); }
export function playFilm(on){
  if (!on && !film.on) return;
  cancelAnimationFrame(film.raf); film.on = on;
  if (!on){ filmState(); return; }
  const F0 = filmData(); if (film.year == null || film.year >= F0.y1) film.year = F0.y0;
  stopCam(); hideTip(); film.follow = true; film.at = {...cam}; film.last = performance.now(); filmState();
  const run = t => {
    if (!film.on) return;
    if (prefs.view !== 'film' || state.page || !D){ playFilm(false); return; }
    const F1 = filmData(), dt = clamp(t - film.last, 0, 100), speed = clamp((F1.y1 - F1.y0) / 75, 2, 12) * film.rate; // about a minute and a quarter
    film.year = Math.min(F1.y1, film.year + dt / 1000 * speed); film.last = t;
    if (['x', 'y', 'k'].some(c => cam[c] !== film.at[c])) film.follow = false; // moved by hand: leave the camera alone
    if (film.follow){ const to = filmFollow(), e = reduced ? 1 : 1 - Math.exp(-dt / 60); for (const c in to) cam[c] += (to[c] - cam[c]) * e; film.at = {...cam}; }
    flushCam();
    if (film.year >= F1.y1) playFilm(false); else film.raf = requestAnimationFrame(run);
  };
  film.raf = requestAnimationFrame(run);
}

export function filmVisible(pid, close){ // bring someone's light into view
  const o = filmData().by.get(pid); if (!o) return;
  const F0 = filmData(), {w, h} = viewSize(), y = (o.s - F0.y0) * FILM_Y, px = cam.x + o.x * F0.W * kxOf(cam.k), py = cam.y + y * cam.k;
  if (close || px < 30 || px > w - 70 || py < 50 || py > h - 90) animateCam(camFor(o.x * F0.W, y, close ? Math.max(cam.k, 2) : cam.k));
}
export function hitFilm(mx, my){
  const F0 = filmData(), kx = F0.W * kxOf(cam.k), yr = film.year ?? Infinity; let best = null, bd = 14;
  for (const o of F0.ps){ if (o.s > yr) break; const dy = cam.y + (o.s - F0.y0) * FILM_Y * cam.k - my; if (Math.abs(dy) > 14) continue; const d = Math.hypot(cam.x + o.x * kx - mx, dy); if (d < bd){ bd = d; best = o; } }
  return best && {pid: best.pid};
}
export function hitFilmLine(mx, my){ // the child a thread leads to, or the nearer one of a couple
  const F0 = filmData(), kx = F0.W * kxOf(cam.k), yr = film.year ?? Infinity, X = o => cam.x + o.x * kx, Y = o => cam.y + (o.s - F0.y0) * FILM_Y * cam.k, at = (p, q, draw) => { const [x1, y1, x2, y2] = [X(p), Y(p), X(q), Y(q)]; if (mx < Math.min(x1, x2) - 6 || mx > Math.max(x1, x2) + 6 || my < Math.min(y1, y2) - 6 || my > Math.max(y1, y2) + 6) return false; const c = new Path2D(), m = (y1 + y2) / 2; c.moveTo(x1, y1); draw ? c.lineTo(x2, y2) : c.bezierCurveTo(x1, m, x2, m, x2, y2); return onLine(c, mx, my, 5); };
  for (const {k, a, b} of F0.kids) if (k.s <= yr && (at(a, k) || b !== a && at(b, k))) return k.pid;
  for (const {a, b, y} of F0.weds) if (y <= yr && a.s <= yr && b.s <= yr && at(a, b, true)) return Math.abs(X(a) - mx) < Math.abs(X(b) - mx) ? a.pid : b.pid;
  return null;
}
const filmGlow = new Map();
function glowOf(col){ // one soft light per colour, drawn once
  let c = filmGlow.get(col); if (c) return c;
  c = document.createElement('canvas'); const x = c.getContext('2d'); c.width = c.height = 64; x.fillStyle = col; x.fillRect(0, 0, 64, 64);
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, '#000'); g.addColorStop(.25, '#0006'); g.addColorStop(1, '#0000'); x.globalCompositeOperation = 'destination-in'; x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  filmGlow.set(col, c); return c;
}
let trailMemo = {};
function filmTrail(){ // from the selected person back to the home person, or the highlighted path
  if (state.hl) return state.hl.pairs || [];
  if (trailMemo.f !== picked() || trailMemo.h !== state.home || trailMemo.D !== D){ const t = state.none ? [] : trailPath(); trailMemo = {f: picked(), h: state.home, D, pairs: t.slice(1).map((v, i) => [t[i], v])}; }
  return trailMemo.pairs;
}
export function drawFilm(){
  const {w, h} = paintFrame(), g = ctx, F0 = filmData(), all = film.year == null, yr = film.year ?? Infinity, kx = F0.W * kxOf(cam.k), ky = FILM_Y * cam.k;
  const X = o => cam.x + o.x * kx, Y = y => cam.y + (y - F0.y0) * ky, off = (x, y) => x < -40 || x > w + 40 || y < -40 || y > h + 40;
  const old = yr - FILM_SPAN * 1.15, faint = film.follow ? 0 : .5, dim = y => all ? 1 : clamp((y - old) / 50, faint, 1), grow = y => all ? 1 : clamp((yr - y) / 2.5, 0, 1);
  const lit = o => all || yr <= o.e, hl = state.hl && state.hl.pids, hi = o => (hl && !hl.has(o.pid) ? .18 : 1) * (shaky(o.pid) ? .5 : 1);
  const vis = []; let alive = 0, near = 0;
  for (const o of F0.ps){ if (o.s > yr) break; const l = lit(o); if (l) alive++; if (off(X(o), Y(o.s)) || !dim(o.s)) continue; vis.push(o); if (l) near++; }
  const step = [10, 25, 50, 100, 200].find(q => q * ky > 44) || 500, last = Math.min(yr, F0.y1);
  g.font = `500 12px ${FF}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff';
  for (let y = Math.ceil(F0.y0 / step) * step; y <= last; y += step){ const py = Y(y); if (py < 0 || py > h) continue; g.globalAlpha = .1; g.fillRect(0, py, w, 1); if (py > 130){ g.globalAlpha = .5; g.fillText(y, 10, py - 5); } }
  const crowd = near > 500, paths = new Map(), pathFor = (col, al) => { const q = Math.ceil(al * 12), key = col + q; let e = paths.get(key); if (!e) paths.set(key, e = {col, al: q / 12, p: new Path2D()}); return e.p; };
  g.lineWidth = crowd ? 1 / g.getTransform().a : 1.2; g.lineCap = crowd ? 'butt' : 'round'; // hairlines are far cheaper to draw
  const apart = (x1, y1, x2, y2) => Math.max(x1, x2) < 0 || Math.min(x1, x2) > w || Math.max(y1, y2) < 0 || Math.min(y1, y2) > h;
  for (const {k, a, b} of F0.kids){
    if (k.s > yr || (crowd && !k.anc && !lit(k))) continue;
    const x1 = (X(a) + X(b)) / 2, y1 = Y(Math.max(a.s, b.s)), x2 = X(k), y2 = Y(k.s), al = dim(k.s) * grow(k.s) * (lit(k) ? .55 : .2) * (k.anc ? 1 : .6) * hi(k); if (!al || apart(x1, y1, x2, y2)) continue;
    const q = pathFor(filmCol(k), al), my = (y1 + y2) / 2; q.moveTo(x1, y1); crowd ? q.lineTo(x2, y2) : q.bezierCurveTo(x1, my, x2, my, x2, y2);
  }
  for (const {a, b, y} of F0.weds){
    if (y > yr || a.s > yr || b.s > yr) continue;
    const t = grow(y), ax = X(a), ay = Y(a.s), bx = X(b), by = Y(b.s), mx = (ax + bx) / 2, my = (ay + by) / 2, al = dim(Math.max(a.s, b.s)) * (lit(a) && lit(b) ? .7 : .25) * Math.min(hi(a), hi(b)); if (!al || apart(ax, ay, bx, by)) continue;
    const q = pathFor('#ffe9b0', al); q.moveTo(ax, ay); q.lineTo(ax + (mx - ax) * t, ay + (my - ay) * t); q.moveTo(bx, by); q.lineTo(bx + (mx - bx) * t, by + (my - by) * t);
  }
  for (const e of paths.values()){ g.globalAlpha = e.al; g.strokeStyle = e.col; g.stroke(e.p); }
  g.lineWidth = 2.4; g.strokeStyle = '#fff3cf'; g.globalAlpha = .9; g.beginPath();
  for (const [u, v] of filmTrail()){ const a = F0.by.get(u), b = F0.by.get(v); if (!a || !b || a.s > yr || b.s > yr || apart(X(a), Y(a.s), X(b), Y(b.s))) continue; const my = (Y(a.s) + Y(b.s)) / 2; g.moveTo(X(a), Y(a.s)); g.bezierCurveTo(X(a), my, X(b), my, X(b), Y(b.s)); }
  g.stroke();
  const size = clamp(.55 + cam.k * .75, .75, 2), halo = size * (near > 500 ? Math.max(.35, Math.sqrt(500 / near)) : 1), R = o => (o.pid === state.root ? 6 : o.anc ? 3.6 : 2.4) * size * (crowd ? .8 : 1); // smaller lights in a crowd
  for (const o of vis){
    const x = X(o), y = Y(o.s), out = lit(o) ? 1 : clamp(1 - (yr - o.e) / 4, 0, 1), born = all ? 0 : clamp(1 - (yr - o.s) / 3, 0, 1), a = dim(o.s) * hi(o), rr = R(o);
    if (out > 0){ const q = rr / size * (5.5 + born * 6) * halo; g.globalAlpha = a * out * .85; g.drawImage(glowOf(filmCol(o)), x - q, y - q, 2 * q, 2 * q); }
    g.globalAlpha = a * (.32 + .68 * out); g.fillStyle = out > .5 ? '#fffdf5' : filmCol(o);
    if (rr < 1.6) g.fillRect(x - rr, y - rr, 2 * rr, 2 * rr); else { g.beginPath(); g.arc(x, y, rr * (.6 + .4 * out), 0, 7); g.fill(); }
  }
  // names: the selected person always, everybody once there is room
  const F = F0.by.get(picked()), named = film.on ? [] : vis.length < 160 ? [...vis].sort((a, b) => b.anc - a.anc || a.s - b.s) : [], taken = [];
  g.textAlign = 'center';
  if (F && F.s <= yr){ named.unshift(F); g.globalAlpha = 1; g.lineWidth = 2; g.strokeStyle = '#fff3cf'; g.beginPath(); g.arc(X(F), Y(F.s), R(F) + 5, 0, 7); g.stroke(); }
  for (const o of named){
    if (o === F && taken.length) continue;
    const p = P(o.pid), big = o === F, t = big || cam.k > 2.5 ? p.name : firstName(p), x = X(o), y = Y(o.s) + R(o) + 17; g.font = `${big || o.anc ? 600 : 500} ${big ? 14 : 12.5}px ${FF}`;
    const tw = g.measureText(t).width / 2 + 5, bx = [x - tw, y - 13, x + tw, y + (cam.k > 2.5 ? 19 : 5)]; if (taken.some(q => q[0] < bx[2] && q[2] > bx[0] && q[1] < bx[3] && q[3] > bx[1])) continue;
    taken.push(bx); g.globalAlpha = big ? 1 : (lit(o) ? .92 : .5) * hi(o); g.lineWidth = 3.5; g.lineJoin = 'round'; g.strokeStyle = '#0b171a'; g.strokeText(t, x, y); g.fillStyle = '#eef4ee'; g.fillText(t, x, y);
    if (cam.k > 2.5){ g.font = `400 11.5px ${FF}`; g.fillStyle = '#b8c9c0'; g.fillText(lifespan(p), x, y + 14); }
  }
  g.globalAlpha = 1; g.textAlign = 'left';
  const Yr = all ? F0.y1 : Math.floor(yr), said = []; if (!all) for (let i = F0.evs.length - 1; i >= 0 && said.length < 3; i--){ const e = F0.evs[i]; if (e.y <= Yr && e.y > Yr - 12) said.push(e); }
  const left = D.people.size - F0.ps.length;
  const set = (id, t) => { const el = $(id); if (el._t !== t){ el._t = t; el.innerHTML = t; } };
  set('#fmYear', all ? t('chart.film.lives', {n: num(F0.ps.length)}, F0.ps.length) : String(Yr));
  set('#fmAlive', all ? (F0.ps.length ? t('chart.film.since', {y: F0.ps[0].s}) : '') + (left ? ` · ${t('chart.film.left', {n: num(left)})}` : '') : t('chart.film.living', {n: num(alive)}, alive));
  set('#fmSay', said.reverse().map(e => `<p><i>${e.y}</i> ${esc(e.t)}</p>`).join(''));
  $('#fmRange').value = Yr; setHillYear($('#fmRange'));
}
export function filmSVG(){ // what the view shows, at any size
  const F0 = filmData(), yr = film.year ?? Infinity, all = film.year == null, H = F0.H, W = Math.max(F0.W, H * 1.4), n = v => +v.toFixed(1), X = o => o.x * W, Y = y => (y - F0.y0) * FILM_Y, ids = new Map();
  const hl = state.hl && state.hl.pids, hi = o => hl && !hl.has(o.pid) ? .18 : 1, lit = o => all || yr <= o.e, glow = c => { if (!ids.has(c)) ids.set(c, 'gl' + ids.size); return ids.get(c); };
  let grid = '', lines = '', dots = '';
  for (let y = Math.ceil(F0.y0 / 50) * 50; y <= Math.min(yr, F0.y1); y += 50) grid += `<path d="M0 ${n(Y(y))}H${n(W)}" stroke="#fff" stroke-opacity=".12"/><text x="0" y="${n(Y(y) - 5)}" style="font:500 12px var(--sans);fill:#b8c9c0">${y}</text>`;
  for (const {k, a, b} of F0.kids) if (k.s <= yr){ const x1 = n((X(a) + X(b)) / 2), y1 = n(Y(Math.max(a.s, b.s))), x2 = n(X(k)), y2 = n(Y(k.s)), my = n((y1 + y2) / 2); lines += `<path d="M${x1} ${y1}C${x1} ${my} ${x2} ${my} ${x2} ${y2}" stroke="${filmCol(k)}" stroke-opacity="${n((lit(k) ? .6 : .3) * hi(k))}"/>`; }
  for (const {a, b, y} of F0.weds) if (y <= yr && a.s <= yr && b.s <= yr) lines += `<path d="M${n(X(a))} ${n(Y(a.s))}L${n(X(b))} ${n(Y(b.s))}" stroke="#ffe9b0" stroke-opacity="${n((lit(a) && lit(b) ? .7 : .3) * Math.min(hi(a), hi(b)))}"/>`;
  for (const o of F0.ps) if (o.s <= yr){ const r = o.pid === state.root ? 6 : o.anc ? 3.6 : 2.4, c = filmCol(o), x = n(X(o)), y = n(Y(o.s)); dots += `<g opacity="${hi(o)}">${lit(o) ? `<circle cx="${x}" cy="${y}" r="${n(r * 5.5)}" fill="url(#${glow(c)})"/>` : ''}<circle cx="${x}" cy="${y}" r="${r}" fill="${lit(o) ? '#fffdf5' : c}"${lit(o) ? '' : ' opacity=".4"'}/></g>`; }
  const defs = [...ids].map(([c, id]) => `<radialGradient id="${id}"><stop offset=".06" stop-color="${c}" stop-opacity=".85"/><stop offset=".25" stop-color="${c}" stop-opacity=".34"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join('');
  return {b: {x1: 0, y1: 0, x2: W, y2: H}, body: `<defs>${defs}</defs>${grid}<g fill="none" stroke-width="1.2">${lines}</g>${dots}`};
}

export function init() {
  $('#fmPlay').onclick = () => playFilm(!film.on);
  $('#fmRate').onclick = () => { prefs.filmRate = film.rate = {1: 2, 2: 4, 4: .5, .5: 1}[film.rate]; savePrefs(); $('#fmRate').textContent = (film.rate === .5 ? '½' : film.rate) + '×'; };
  $('#fmRange').addEventListener('change', relink);
  $('#fmRange').oninput = e => { playFilm(false); filmYear(+e.target.value); };
  $('#fmAll').onclick = () => { playFilm(false); film.year = null; film.follow = false; filmState(); animateCam(fitFilm()); };
}
