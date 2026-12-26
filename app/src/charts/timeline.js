import { num, t } from '../i18n.js';
import { shaky } from '../data/weak.js';
import { kin } from '../locales/kin.js';
import { F, P, lifespan } from '../data/relations.js';
import { LAY, layoutTree } from './layout.js';
import { $, clamp, esc, prefs, savePrefs, stage, state, tip, picked } from '../ui/dom.js';
import { MOVE, animateCam, cam, drag, dragDist, kxOf, viewSize } from './camera.js';
import { sexVar } from './surface.js';
import { genOf, genTag, setLastBounds } from './tree.js';
import { FF, hideTip, mctx } from './fan.js';
import { setPanel } from '../ui/panel.js';
import { render, select } from '../ui/navigation.js';
import { applyHL } from './highlights.js';
import { byYear, lens, renderLegend } from './lenses.js';
import { scheduleMinimap } from './minimap.js';

/* =====================================================================
   Timeline view
   ===================================================================== */
export const tlLayer = $('#tlLayer'), tlAxis = $('#tlAxis'), tlScrub = $('#tlScrub');
const TLC = {yr: 10, row: 30, top: 40};
export const ERAS = [[1914, 1918, 'ww1'], [1939, 1945, 'ww2']];
export let tlState = null;
function genLabel(g){
  const r = P(state.root);
  return g === 0 ? kin().generation(0, r.given || r.name) : g < 0 ? kin().ancestors(-g) : kin().descendants(g);
}
export function lifeRange(p){
  const NOW = new Date().getFullYear();
  const b = byYear(p), d = (p.death?.date || p.deathAlt?.date)?.y || null;
  if (b && d && d >= b) return {s: b, e: d};
  if (b && !d){ if (!p.deceased && b > NOW - 105) return {s: b, e: NOW, open: true}; return {s: b, e: b + 60, estE: true}; }
  if (!b && d) return {s: d - 60, e: d, estS: true};
  return null;
}
// Only the lives on screen exist as elements; from far away they lose their names and marks.
function barHTML(it, plain){
  const p = it.p, X = tlState.X, x1 = X(it.s), x2 = Math.max(X(it.e), x1 + 8), w = x2 - x1, bh = 20, by = it.y, L2 = lens();
  const col = L2.keyOf ? (L2.color(p) || 'var(--u)') : sexVar(p);
  const open = `<g class="tlbar${shaky(p.id) ? ' weak' : ''}${p.id === picked() ? ' sel' : ''}${state.hl && state.hl.pids.has(p.id) ? ' hl' : ''}" data-pid="${esc(p.id)}" style="--bc:${col}">`;
  if (plain) return `${open}<rect class="b far" x="${x1}" y="${by}" width="${w}" height="${bh}"/></g>`;
  const mask = it.open || it.estE ? ' mask="url(#tlFadeR)"' : it.estS ? ' mask="url(#tlFadeL)"' : '';
  const nm = p.name, fits = (mctx.font = `600 12.5px ${FF}`, mctx.measureText(nm).width + 16 < w);
  let marks = '';
  for (const fid of p.fams){
    const f = F(fid), m = f.marriage?.date?.y;
    for (const cid of f.children){ const cy = byYear(P(cid)); if (cy && cy > it.s && cy < it.e) marks += `<line class="tk" x1="${X(cy)}" y1="${by + 3}" x2="${X(cy)}" y2="${by + bh - 3}"/>`; }
    if (m && m >= it.s && m <= it.e) marks += `<circle class="mr" cx="${X(m)}" cy="${by + bh / 2}" r="4"/>`;
  }
  return `${open}<rect class="b${it.estS || it.estE ? ' est' : ''}" x="${x1}" y="${by}" width="${w}" height="${bh}" rx="${bh / 2}"${mask}/>${marks}` +
    (fits ? `<text class="in" x="${x1 + 10}" y="${by + 14.5}">${esc(nm)}</text>` : `<text class="out" x="${x2 + 8}" y="${by + 14.5}">${esc(nm)} <tspan class="yrs">${esc(lifespan(p))}</tspan></text>`) + '</g>';
}
export function syncBars(all){
  if (!tlState) return;
  const its = tlState.items, {h} = viewSize(), plain = !all && cam.k < .3, pad = all ? Infinity : 10 * TLC.row;
  const from = v => { let lo = 0, hi = its.length; while (lo < hi){ const m = (lo + hi) >> 1; if (its[m].y < v) lo = m + 1; else hi = m; } return lo; };
  const a = from(-cam.y / cam.k - TLC.row), b = from((h - cam.y) / cam.k + TLC.row), d = tlState.drawn;
  if (!all && d && d.plain === plain && d.a <= a && d.b >= b) return;
  const n = all ? {a: 0, b: its.length, plain} : {a: from(-cam.y / cam.k - pad), b: from((h - cam.y) / cam.k + pad), plain};
  tlState.drawn = n;
  tlLayer.querySelector('.tl-bars').innerHTML = its.slice(n.a, n.b).map(it => barHTML(it, plain)).join('');
}
export function showBar(pid){
  for (const g of tlLayer.querySelectorAll('.tlbar')) g.classList.toggle('sel', g.dataset.pid === pid);
  const it = tlState && tlState.items.find(i => i.p.id === pid); if (!it) return;
  const {w, h} = viewSize(), k = cam.k < .3 ? .9 : cam.k, x = cam.x + tlState.X(it.s) * kxOf(k), y = cam.y + it.y * k, to = {x: cam.x, y: cam.y, k};
  if (k !== cam.k || x < 20 || x > w - 200) to.x = w / 3 - tlState.X(it.s) * kxOf(k);
  if (k !== cam.k || y < 90 || y > h - 100) to.y = h / 2 - it.y * k;
  if (to.x !== cam.x || to.y !== cam.y || k !== cam.k) animateCam(to);
  scheduleMinimap();
}
export function renderTimeline(opts = {}){
  const L = layoutTree(state.root, state.exp), ROW = LAY.H + LAY.GY;
  const rowOf = new Map();
  for (const n of L.nodes) if (!rowOf.has(n.pid)) rowOf.set(n.pid, Math.round(n.y / ROW));
  const items = []; let skipped = 0;
  for (const [pid, g] of rowOf){ const r = lifeRange(P(pid)); if (r) items.push({p: P(pid), g, ...r}); else skipped++; }
  const grouped = prefs.tlGroup !== false;
  $('#tlGroup').setAttribute('aria-pressed', grouped);
  $('#tlOut').textContent = t('chart.lives', {n: num(items.length)}) + (skipped ? ` · ${t('chart.undated', {n: num(skipped)})}` : '');
  if (!items.length){ tlLayer.innerHTML = ''; tlState = null; updateAxis(); renderLegend([]); return; }
  items.sort((a, b) => (grouped ? a.g - b.g : 0) || a.s - b.s || a.e - b.e);
  const y0 = Math.floor(Math.min(...items.map(i => i.s)) / 10) * 10 - 10, y1 = Math.ceil(Math.max(...items.map(i => i.e)) / 10) * 10 + 10;
  const X = yr => (yr - y0) * TLC.yr, W = X(y1);
  const base = genOf(state.root);
  let y = TLC.top, lastG = null, heads = '';
  for (const it of items){
    if (grouped && it.g !== lastG){
      if (lastG !== null) y += 18;
      heads += `<text class="tlh" x="${X(it.s) - 4}" y="${y + 14}">${genTag(base - it.g)} · ${esc(genLabel(it.g))}</text>`;
      y += 26; lastG = it.g;
    }
    it.y = y; y += TLC.row;
  }
  const H = y + 24, NOW = new Date().getFullYear();
  // one path for all: as elements of their own the browser compares each with every bar, in every frame
  const lines = {mj: '', mn: ''}; for (let yr = y0; yr <= y1; yr += 10) lines[yr % 50 ? 'mn' : 'mj'] += `M${X(yr)} 0V${H}`;
  const grid = `<path class="tg" d="${lines.mn}"/><path class="tg mj" d="${lines.mj}"/>`;
  let eras = '';
  for (const [a, b, name] of ERAS) if (b >= y0 && a <= y1) eras += `<rect class="era" x="${X(a)}" y="0" width="${X(b + 1) - X(a)}" height="${H}"/><text class="era-t" transform="translate(${X(a) + 13},10) rotate(90)">${t(`chart.${name}`)}</text>`;
  eras += `<line class="now" x1="${X(NOW)}" y1="0" x2="${X(NOW)}" y2="${H}"/>`;
  const defs = `<defs><linearGradient id="tlgR" x1="0" x2="1"><stop offset=".72" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><linearGradient id="tlgL" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".28" stop-color="#fff"/></linearGradient>` +
    `<mask id="tlFadeR" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#tlgR)"/></mask><mask id="tlFadeL" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#tlgL)"/></mask></defs>`;
  tlLayer.innerHTML = `${defs}<g class="tl-bg">${eras}${grid}</g>${heads}<g class="tl-bars"></g><line class="scrub" id="tlLine" x1="0" y1="0" x2="0" y2="${H}" visibility="hidden"/>`;
  tlState = {X, y0, y1, items, W, H, toYear: x => y0 + x / TLC.yr};
  setLastBounds({x1: 0, y1: 0, x2: W + 200, y2: H});
  if (opts.initial || opts.refit){
    // readable rather than whole: start at the oldest generation, just below the floating controls
    const {w} = viewSize(), k = clamp((w - 60) / (W + 120), .9, 1.1);
    const lb = $('#lensBox'), top = lb.hidden ? 40 : lb.offsetTop + lb.offsetHeight + 12;
    animateCam({x: 20, y: top - (TLC.top - 14) * k, k}, opts.initial ? 0 : MOVE);
  }
  syncBars(); updateAxis(); scheduleMinimap();
  renderLegend(items.map(i => i.p.id));
  applyHL();
}
export function updateAxis(){
  if (prefs.view !== 'time' || !tlState){ tlAxis.hidden = true; return; }
  tlAxis.hidden = false;
  const w = stage.clientWidth, kx = kxOf(cam.k), step = [10, 20, 50, 100, 200].find(n => n * TLC.yr * kx >= 44) || 500;
  const a = Math.ceil(Math.max(tlState.y0, tlState.toYear(-cam.x / kx)) / step) * step, b = Math.min(tlState.y1, tlState.toYear((w - cam.x) / kx)); // no years where nobody lived
  let h = '';
  for (let yr = a; yr <= b; yr += step) h += `<span style="left:${(cam.x + tlState.X(yr) * kx).toFixed(1)}px"${yr % (step < 50 ? 50 : 100) === 0 ? ' class="mj"' : ''}>${yr}</span>`;
  tlAxis.innerHTML = h;
}
let scrubRaf = 0;

export function hideScrub(){ tlScrub.hidden = true; tlLayer.classList.remove('scrubbing'); $('#tlLine')?.setAttribute('visibility', 'hidden'); state.scrubYear = null; }

// other modules change these through here: imports are read-only
export const setTlState = (v) => (tlState = v);

export function init() {
  stage.addEventListener('pointermove', e => {
    if (prefs.view !== 'time' || !tlState || (drag && dragDist > 4) || e.target.closest('.ctl')){ return; }
    cancelAnimationFrame(scrubRaf);
    scrubRaf = requestAnimationFrame(() => {
      const r = stage.getBoundingClientRect(), wx = (e.clientX - r.left - cam.x) / kxOf(cam.k);
      const yr = Math.round(tlState.toYear(wx));
      if (yr < tlState.y0 || yr > tlState.y1){ hideScrub(); return; }
      const line = $('#tlLine'); if (!line) return;
      line.setAttribute('x1', tlState.X(yr)); line.setAttribute('x2', tlState.X(yr)); line.setAttribute('visibility', 'visible');
      let n = 0;
      const alive = new Set();
      for (const it of tlState.items) if (it.s <= yr && it.e >= yr){ n++; alive.add(it.p.id); }
      for (const g of tlLayer.querySelectorAll('.tlbar')) g.classList.toggle('alive', alive.has(g.dataset.pid));
      tlLayer.classList.add('scrubbing');
      tlScrub.hidden = false;
      tlScrub.style.left = (cam.x + tlState.X(yr) * kxOf(cam.k)) + 'px';
      tlScrub.textContent = t('chart.aliveIn', {y: yr, n: num(n)});
      state.scrubYear = yr;
    });
  });
  stage.addEventListener('pointerleave', () => { if (prefs.view === 'time') hideScrub(); });
  tlLayer.addEventListener('pointermove', e => {
    if (drag && dragDist > 4) return;
    const g = e.target.closest('.tlbar'); if (!g){ hideTip(); return; }
    const p = P(g.dataset.pid), yr = state.scrubYear, b = byYear(p);
    const age = yr && b && yr >= b ? yr - b : null;
    tip.innerHTML = `<b>${esc(p.name)}</b><span>${esc(lifespan(p))}</span>${age != null && lifeRange(p) && lifeRange(p).e >= yr ? `<span>${t('chart.ageIn', {y: yr, n: age})}</span>` : ''}${p.birth?.place ? `<span>${esc(p.birth.place)}</span>` : ''}`;
    tip.hidden = false;
    tip.style.left = Math.min(innerWidth - tip.offsetWidth - 8, e.clientX + 14) + 'px';
    tip.style.top = Math.min(innerHeight - tip.offsetHeight - 8, e.clientY + 16) + 'px';
  });
  tlLayer.addEventListener('pointerleave', () => hideTip());
  tlLayer.addEventListener('click', e => {
    if (dragDist > 5) return;
    const g = e.target.closest('.tlbar'); if (!g) return;
    if (g.dataset.pid === picked()){ setPanel(true); return; }
    select(g.dataset.pid);
  });
  $('#tlGroup').onclick = () => { prefs.tlGroup = prefs.tlGroup === false; savePrefs(); render({refit: false}); };
}
