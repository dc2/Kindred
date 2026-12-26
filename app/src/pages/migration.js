import { D, P } from '../data/relations.js';
import { $, clamp, esc, prefs, reduced, state } from '../ui/dom.js';
import { branchOf } from '../charts/slots.js';
import { code, step } from '../ui/steps.js';
import { kmApart } from '../ui/dialogs.js';
import { toast } from '../ui/files.js';
import { byYear } from '../charts/lenses.js';
import { homeSlots } from './lines.js';
import { BACK_IC, countFrom, hub, memo, plural } from './pages.js';
import { MAP_MIN, drawMap, inside, journeys, mapOn, mapSoon, mapZoomHTML, mp } from './map.js';
import { leafGlow } from '../charts/shapes.js';

/* ---------- migration film ---------- */
/* The map by night: every ancestor of the person the map counts from is a thread from their birthplace to their child's, on its way from their own birth to the child's.
   The lines run together until all of them arrive. Someone without a place is passed over, a missing year is guessed at 30 years before the child's. */
export const mig = {on: false, year: 0, tail: 0, follow: true, last: 0, at: null, raf: 0}, MIG_COL = ['#f6e7c8', '#f0c75e', '#e98a5e', '#76b7ee', '#98d189'];
export const migration = () => memo('migration:' + hub(), () => {
  const js = journeys(), at = id => { const l = js.get(id); return l && (l.find(x => ['BIRT', 'CHR', 'BAPM'].includes(x.e.tag)) || l[0]).s; }, edges = [], seen = new Set(), yr = new Map(), now = new Date().getFullYear();
  for (const s of homeSlots().gens.flat()){
    yr.set(s, byYear(P(s.pid)) || (s.kid ? yr.get(s.kid) - 30 : now - 30)); if (!s.kid) continue;
    const a = at(s.pid); let c = s.kid; while (c && !at(c.pid)) c = c.kid; if (!a || !c || seen.has(s.pid + '\n' + c.pid)) continue; seen.add(s.pid + '\n' + c.pid);
    const b = at(c.pid), y2 = yr.get(c); edges.push({pid: s.pid, a, b, y1: Math.min(yr.get(s), y2 - 12), y2, i: s.g > 1 ? branchOf(s) : 0, stay: inside(a, b), bend: .08 + parseInt(code(s.pid), 36) % 7 * .03});
  }
  edges.sort((p, q) => p.y1 - q.y1); const go = edges.filter(e => !e.stay), pts = l => l.flatMap(e => [e.a, e.b]);
  return {edges, go, y0: edges.length ? edges[0].y1 : 0, y1: edges.length ? Math.max(...edges.map(e => e.y2)) : 0, all: pts(go), km: go.reduce((n, e) => n + kmApart(e.a, e.b), 0)};
});
export function openMigration(){
  if (migration().go.length < 2){ toast('Too few birthplaces are known on the map for a film'); return; }
  mig.year = migration().y0; mig.tail = 0; mig.fresh = true; step(() => { state.page = {k: 'browse', tab: 'map', key: null, film: true, ...countFrom()}; });
}
export const leaveMigration = () => step(() => { const {film: _, ...g} = state.page; state.page = g; });
export const filmMapHTML = () => `<div class="mapbox night"><div class="mapfld"><canvas id="mapCv" tabindex="0" role="img" aria-label="Film of how the ancestors moved until their lines met"></canvas>
  <div class="ctl mapbar"><button data-navback aria-label="Back">${BACK_IC}</button><i></i><b>The way to ${esc(P(hub()).name)}</b></div><div class="migsay"><b id="migYear"></b><span id="migText"></span></div>
  <div class="ctl migbar"><button class="tog" id="migPlay" title="Space">Play</button><input type="range" id="migAt" min="${Math.floor(migration().y0)}" max="${Math.ceil(migration().y1)}" step="1" aria-label="Year"></div>${mapZoomHTML()}</div></div>`;
export function mountMigration(){
  const cv = $('#mapCv'), M = migration(); mp.ro?.disconnect(); mp.ro = new ResizeObserver(() => { if (!$('#mapCv') || !state.page?.film) return; if (mig.follow) mp.cam = migView(); mapSoon(); }); mp.D = D; mp.key = undefined; mp.sel = mp.hover = null; mp.cl = []; mp.ck = null;
  mig.follow = true; if (!(mig.year >= M.y0 && mig.year <= M.y1) || (!mig.fresh && !mig.year)) mig.year = M.y0; const go = mig.fresh; mig.fresh = false; mp.cam = migView(); mp.ro.observe(cv); $('#migPlay').onclick = () => playMigration(!mig.on); migSay(); drawMap();
  if (go) playMigration(true); else { mig.on = false; mig.year = M.y1; mig.tail = 1; mp.cam = migView(); migSay(); drawMap(); } // by link or Back: the finished picture
}
const migNow = () => migration().edges.filter(e => e.y1 <= mig.year && e.y2 > mig.year);
export function migView(){ // everything under way, and at the end all of it
  const M = migration(), cv = $('#mapCv'), w = cv.clientWidth, h = cv.clientHeight, now = reduced || mig.tail ? [] : M.edges.filter(e => e.y1 <= mig.year + 6 && e.y2 > mig.year), l = now.length ? now.flatMap(e => [e.a, e.b]) : M.all, xs = l.map(s => s.x), ys = l.map(s => s.y);
  const [x1, x2, y1, y2] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], k = clamp(Math.min((w - Math.min(240, w * .25)) / (x2 - x1 || 1e-6), (h - 270) / (y2 - y1 || 1e-6)), MAP_MIN, 7); return {x: (x1 + x2) / 2, y: (y1 + y2) / 2 + 45 / k, k};
}
export function migSay(){
  const M = migration(), n = new Set(migNow().map(e => e.a.key)).size, end = mig.year >= M.y1; $('#migYear').textContent = Math.floor(mig.year); $('#migAt').value = mig.year; $('#migPlay').textContent = mig.on ? 'Pause' : end ? 'Again' : 'Play';
  $('#migText').textContent = end ? `${plural(new Set(M.edges.map(e => e.pid)).size, 'ancestor')} from ${plural(new Set(M.edges.map(e => e.a.key)).size, 'place')}, about ${(+M.km.toPrecision(2)).toLocaleString()} km in all. Every line leads here.` : n === 1 ? 'All in one place' : `The ancestors of the time were born in ${n.toLocaleString()} places`;
}
export function playMigration(on){
  cancelAnimationFrame(mig.raf); mig.on = on; const M = migration(); if (!on){ if ($('#migPlay')) migSay(); return; }
  if (mig.year >= M.y1){ mig.year = M.y0; mig.tail = 0; mig.follow = true; } cancelAnimationFrame(mp.fly); mig.last = performance.now(); mig.at = {...mp.cam}; const speed = Math.max(3, (M.y1 - M.y0) / 45);
  const run = t => {
    if (!mig.on) return; if (!mapOn() || !state.page.film || !$('#mapCv') || migration() !== M){ mig.on = false; return; }
    const dt = clamp(t - mig.last, 0, 100); mig.last = t; if (mig.year < M.y1) mig.year = Math.min(M.y1, mig.year + dt / 1000 * speed); else mig.tail = Math.min(1, mig.tail + dt / 3500);
    if (['x', 'y', 'k'].some(c => mp.cam[c] !== mig.at[c])) mig.follow = false; // moved by hand: leave the camera alone
    if (mig.follow){ const to = migView(), f = reduced ? 1 : 1 - Math.exp(-dt / 900), c = mp.cam; c.x += (to.x - c.x) * f; c.y += (to.y - c.y) * f; c.k *= (to.k / c.k) ** f; }
    if (mig.tail >= 1) mig.on = false; migSay(); drawMap(); mig.at = {...mp.cam}; if (mig.on) mig.raf = requestAnimationFrame(run);
  };
  migSay(); mig.raf = requestAnimationFrame(run);
}
export function paintMigration(g, X, Y, w, h, k){
  const M = migration(), y = mig.year, at = new Map(), mid = (a, b, t) => a + (b - a) * t; g.lineCap = 'round'; g.globalCompositeOperation = 'lighter';
  for (const e of M.edges){
    if (e.y1 > y) break; const live = e.y2 > y, col = MIG_COL[e.i]; if (live){ const o = at.get(e.a) || {n: 0, col}; o.n++; at.set(e.a, o); } if (e.stay) continue;
    const u = clamp((y - e.y1) / (e.y2 - e.y1), 0, 1), t = u * u * (3 - 2 * u), ax = X(e.a.x), ay = Y(e.a.y), bx = X(e.b.x), by = Y(e.b.y), cx = (ax + bx) / 2 + (by - ay) * e.bend, cy = (ay + by) / 2 - (bx - ax) * e.bend, px = mid(ax, cx, t), py = mid(ay, cy, t), ex = mid(px, mid(cx, bx, t), t), ey = mid(py, mid(cy, by, t), t);
    if (Math.max(ax, bx, cx) < -30 || Math.min(ax, bx, cx) > w + 30 || Math.max(ay, by, cy) < -30 || Math.min(ay, by, cy) > h + 30) continue;
    const al = Math.max(live ? .95 : clamp(.75 - (y - e.y2) / 90, .2, .75), mig.tail * .7); g.strokeStyle = col; g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(px, py, ex, ey);
    const len = Math.hypot(bx - ax, by - ay), thin = clamp(len / 60, .12, 1); if (len > 25){ g.globalAlpha = al * .16; g.lineWidth = 6; g.stroke(); } g.globalAlpha = live ? al : al * thin; // many short ones on one spot would add up to a white blot
    g.lineWidth = live ? 1.8 : 1.2; g.stroke();
    if (live && u > 0){ g.globalAlpha = 1; g.drawImage(leafGlow(col), ex - 13, ey - 13, 26, 26); g.fillStyle = '#fff'; g.beginPath(); g.arc(ex, ey, 1.8, 0, 7); g.fill(); }
  }
  const goal = M.edges.find(e => e.y2 === M.y1)?.b; if (goal && mig.year >= M.y1){ const r = 26 + 26 * mig.tail; g.globalAlpha = 1; g.drawImage(leafGlow(MIG_COL[0]), X(goal.x) - r, Y(goal.y) - r, 2 * r, 2 * r); at.set(goal, {n: 9, col: MIG_COL[0]}); }
  g.globalCompositeOperation = 'source-over'; const taken = [], places = [...at].sort((a, b) => b[1].n - a[1].n);
  for (const [s, o] of places){ g.globalAlpha = .95; g.fillStyle = o.col; g.beginPath(); g.arc(X(s.x), Y(s.y), 2 + Math.log2(o.n + 1) * .9, 0, 7); g.fill(); }
  if (prefs.mapNames !== false){ g.font = '600 13px Figtree,sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 3.5; g.strokeStyle = '#0a1119'; g.fillStyle = '#e9eef0'; g.globalAlpha = .92;
    for (const [s] of places.slice(0, 40)){ const x = X(s.x) + 9, yy = Y(s.y), b = [x - 12, yy - 11, x + g.measureText(s.name).width + 8, yy + 11]; if (b[0] < 0 || b[2] > w - 60 || b[1] < 60 || b[3] > h - 60 || (b[0] < 340 && b[3] > h - 230) || taken.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue; taken.push(b); g.strokeText(s.name, x, yy); g.fillText(s.name, x, yy); if (taken.length > 13) break; } }
  g.globalAlpha = 1;
}
