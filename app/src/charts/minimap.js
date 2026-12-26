import { D, P } from '../data/relations.js';
import { LAY } from './layout.js';
import { $, clamp, prefs, savePrefs, state } from '../ui/dom.js';
import { applyCam, cam, camFor, kxOf, stopCam, viewSize } from './camera.js';
import { sexVar } from './surface.js';
import { cardEls, lastBounds } from './tree.js';
import { branchOf } from './slots.js';
import { PED, pedState } from './pedigree.js';
import { toast } from '../ui/files.js';
import { lens } from './lenses.js';
import { tlState } from './timeline.js';
import { FILM_Y, film, filmCol, filmData } from './lights.js';
import { mapOn, mapSoon } from '../pages/map.js';

/* =====================================================================
   Minimap — where am I in a big tree or timeline?
   ===================================================================== */
const mm = $('#minimap'), mmc = mm.querySelector('canvas'), mmx = mmc.getContext('2d');
let mmRaf = 0, mmGeo = null, mmDrag = false, mmDirty = true;
const mmBase = document.createElement('canvas'), mbx = mmBase.getContext('2d'); // the people; redrawn only when they change
const colCache = new Map(), colProbe = document.createElement('i');

export function rc(c){ // resolve any CSS colour (vars, color-mix) to something canvas understands
  let v = colCache.get(c); if (v) return v;
  colProbe.style.color = ''; colProbe.style.color = c;
  v = getComputedStyle(colProbe).color; colCache.set(c, v); return v;
}
const recolour = () => { colCache.clear(); if (mapOn()) mapSoon(); scheduleMinimap(); applyCam(); };

export function scheduleMinimap(){ mmDirty = true; if (!mmRaf) mmRaf = requestAnimationFrame(drawMinimap); }
function mmItems(){
  const L = lens();
  const col = p => p.id === state.focus ? 'var(--brand)' : L.keyOf ? (L.color(p) || 'var(--u)') : sexVar(p);
  const dim = pid => (state.hl && !state.hl.pids.has(pid)) ? .22 : 1;
  if (prefs.view === 'tree'){
    const {W, H} = LAY;
    return [...cardEls.values()].map(c => { const p = P(c.pid); return {x: c.x - W / 2, y: c.y - H / 2, w: W, h: H, c: col(p), a: dim(p.id)}; });
  }
  if (prefs.view === 'ped' && pedState)
    return pedState.gens.flat().map(s => ({x: s.g * PED.col, y: s.y * PED.row, w: PED.col, h: s.rows * PED.row, c: s.pid === state.focus ? 'var(--brand)' : L.keyOf ? L.color(P(s.pid)) || 'var(--u)' : s.g ? `var(--b${branchOf(s)})` : 'var(--brand)', a: dim(s.pid) * Math.max(.35, 1 - s.g * .05)}));
  if (prefs.view === 'film'){ const F0 = filmData(); return F0.ps.map(o => ({x: o.x * F0.W, y: (o.s - F0.y0) * FILM_Y, w: 1, h: 1, c: filmCol(o), a: dim(o.pid)})); }
  if (prefs.view === 'time' && tlState)
    return tlState.items.map(it => { const x = tlState.X(it.s); return {x, y: it.y, w: Math.max(8, tlState.X(it.e) - x), h: 20, c: col(it.p), a: dim(it.p.id)}; });
  return [];
}
export function drawMinimap(){
  cancelAnimationFrame(mmRaf); mmRaf = 0;
  const b = lastBounds, any = D && (prefs.view === 'tree' ? cardEls.size : prefs.view === 'time' ? tlState?.items.length : prefs.view === 'ped' ? pedState?.pids.size : prefs.view === 'film' ? filmData().ps.length : 0) > 1;
  const {w, h} = viewSize();
  const kx = kxOf(cam.k), v = {x1: -cam.x / kx, y1: -cam.y / cam.k, x2: (w - cam.x) / kx, y2: (h - cam.y) / cam.k};
  const fits = b && v.x1 <= b.x1 + 2 && v.y1 <= b.y1 + 2 && v.x2 >= b.x2 - 2 && v.y2 >= b.y2 - 2;
  const show = prefs.minimap !== false && any && b && !fits && prefs.view !== 'fan' && !(prefs.view === 'film' && film.follow) && innerWidth > 720;
  mm.hidden = !show;
  for (const btn of document.querySelectorAll('[data-mm]')) btn.setAttribute('aria-pressed', prefs.minimap !== false);
  if (!show) return;
  const PAD = 8, bw = b.x2 - b.x1, bh = b.y2 - b.y1;
  // people keep their proportions, except in the pedigree and in very long or tall views
  let s = Math.min((210 - 2 * PAD) / bw, (130 - 2 * PAD) / bh), t = s;
  if (prefs.view === 'ped'){ s = 150 / bw; t = 114 / bh; } else { s = Math.max(s, Math.min(60, bw) / bw); t = Math.max(t, 30 / bh); }
  const cw = Math.round(bw * s + 2 * PAD), ch = Math.round(bh * t + 2 * PAD), dpr = devicePixelRatio || 1;
  if (mmc.width !== Math.round(cw * dpr) || mmc.height !== Math.round(ch * dpr)){ mmc.width = mmBase.width = Math.round(cw * dpr); mmc.height = mmBase.height = Math.round(ch * dpr); mmc.style.width = cw + 'px'; mmc.style.height = ch + 'px'; mmDirty = true; }
  const ox = PAD - b.x1 * s, oy = PAD - b.y1 * t;
  mmGeo = {s, t, ox, oy};
  if (mmDirty){
    mmDirty = false;
    mbx.setTransform(dpr, 0, 0, dpr, 0, 0); mbx.clearRect(0, 0, cw, ch);
    for (const it of mmItems()){ mbx.globalAlpha = it.a; mbx.fillStyle = rc(it.c); mbx.fillRect(ox + it.x * s, oy + it.y * t, Math.max(1.5, it.w * s), Math.max(prefs.view === 'ped' ? .3 : 1.5, it.h * t)); }
  }
  mmx.setTransform(1, 0, 0, 1, 0, 0); mmx.clearRect(0, 0, mmc.width, mmc.height); mmx.drawImage(mmBase, 0, 0);
  mmx.setTransform(dpr, 0, 0, dpr, 0, 0);
  mmx.globalAlpha = 1;
  const x1 = clamp(ox + v.x1 * s, 1, cw - 1), y1 = clamp(oy + v.y1 * t, 1, ch - 1), x2 = clamp(ox + v.x2 * s, 1, cw - 1), y2 = clamp(oy + v.y2 * t, 1, ch - 1);
  mmx.fillStyle = rc('color-mix(in oklab, var(--brand) 12%, transparent)'); mmx.fillRect(x1, y1, x2 - x1, y2 - y1);
  mmx.strokeStyle = rc('var(--brand-ink)'); mmx.lineWidth = 1.5; mmx.strokeRect(x1, y1, x2 - x1, y2 - y1);
}
function mmMove(e){
  if (!mmGeo) return;
  const r = mmc.getBoundingClientRect();
  stopCam();
  Object.assign(cam, camFor((e.clientX - r.left - mmGeo.ox) / mmGeo.s, (e.clientY - r.top - mmGeo.oy) / mmGeo.t, cam.k)); applyCam();
}

export function toggleMinimap(){ prefs.minimap = prefs.minimap === false; savePrefs(); scheduleMinimap(); if (prefs.minimap && mm.hidden && D) toast('The minimap appears when the view does not fit on screen'); }

export function init() {
  colProbe.style.display = 'none';
  document.body.appendChild(colProbe);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', recolour);
  new MutationObserver(recolour).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme', 'class']});
  mmc.addEventListener('pointerdown', e => { e.stopPropagation(); mmc.setPointerCapture(e.pointerId); mmDrag = true; mm.classList.add('drag'); mmMove(e); });
  mmc.addEventListener('pointermove', e => { if (mmDrag) mmMove(e); });
  mmc.addEventListener('pointerup', () => { mmDrag = false; mm.classList.remove('drag'); });
  mmc.addEventListener('pointercancel', () => { mmDrag = false; mm.classList.remove('drag'); });
  for (const btn of document.querySelectorAll('[data-mm]')) btn.onclick = toggleMinimap;
  addEventListener('resize', scheduleMinimap);
}
