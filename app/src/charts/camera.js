import { D } from '../data/relations.js';
import { $, clamp, ease, prefs, reduced, stage, state, world } from '../ui/dom.js';
import { paintFrame } from './surface.js';
import { drawTree, lastBounds, placeRail, syncCards } from './tree.js';
import { PED, drawPed } from './pedigree.js';
import { cullFan, hideTip } from './fan.js';
import { rememberSoon } from '../ui/steps.js';
import { syncBars, updateAxis } from './timeline.js';
import { drawMinimap } from './minimap.js';
import { drawFilm, fitFilm } from './lights.js';
import { drawLeaf } from './shapes.js';

/* ---------- camera ---------- */
export const cam = {x: 0, y: 0, k: 1, ax: 1}; // ax: how much wider than high the Lights view is drawn
export let camRaf = 0, camDirty = 0, camTo = null;
export const MOVE = 240; // no camera move takes longer than this
// the pedigree keeps its columns readable while the rows shrink, so x and y scale differently there
export const shaped = (v = prefs.view) => v === 'leaf' || v === 'sky' || v === 'rings' || v === 'river'; // the tree in another shape, see SHAPES
export const onFan = (v = prefs.view) => v === 'fan' || shaped(v); // all draw on fanLayer, with the same steppers
export const kxOf = k => prefs.view === 'ped' ? clamp(k, .5, 1.3) : prefs.view === 'film' ? k * cam.ax : k;
const kMin = () => prefs.view === 'ped' && lastBounds ? Math.min(.03, 500 / lastBounds.y2) : prefs.view === 'tree' && lastBounds ? Math.min(.03, 500 / (lastBounds.x2 - lastBounds.x1)) : .03;
export const clampK = k => clamp(k, kMin(), prefs.view === 'film' ? 12 : 2.5);
export function applyCam(){ if (!camDirty) camDirty = requestAnimationFrame(flushCam); }
// one place draws everything that depends on the camera, at most once a frame
export function flushCam(){
  cancelAnimationFrame(camDirty); camDirty = 0;
  world.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.k})`;
  let g = 24 * cam.k;
  while (g < 14) g *= 2; // keep the dot grid airy when zoomed far out
  stage.style.backgroundSize = `${g}px ${g}px`;
  stage.style.backgroundPosition = `${cam.x}px ${cam.y}px`;
  if (!D || (prefs.view !== 'tree' && prefs.view !== 'ped' && prefs.view !== 'film' && !shaped())) paintFrame();
  if (!D) return;
  if (prefs.view === 'tree'){ syncCards(); drawTree(); }
  else if (prefs.view === 'ped') drawPed();
  else if (prefs.view === 'film') drawFilm();
  else if (prefs.view === 'time'){ syncBars(); updateAxis(); }
  else if (shaped()) drawLeaf();
  else cullFan();
  placeRail(); drawMinimap(); rememberSoon();
}
export const viewSize = () => ({w: stage.clientWidth, h: stage.clientHeight});
export function camFor(x, y, k){ const {w, h} = viewSize(); return {x: w / 2 - x * kxOf(k), y: h / 2 - y * k, k}; }
export const camGoal = () => camTo || {...cam};
export function animateCam(to, ms = MOVE){
  cancelAnimationFrame(camRaf);
  if (to.ax && to.ax !== cam.ax){ const c = viewSize().w / 2; cam.x = c - (c - cam.x) * to.ax / cam.ax; cam.ax = to.ax; }
  if (reduced || !ms){ camTo = null; Object.assign(cam, to); applyCam(); return; }
  ms = Math.min(ms, MOVE); camTo = {ax: cam.ax, ...to};
  const from = {...cam}, t0 = performance.now();
  const step = now => {
    const t = clamp((now - t0) / ms, 0, 1), e = ease(t);
    cam.x = from.x + (to.x - from.x) * e; cam.y = from.y + (to.y - from.y) * e; cam.k = from.k + (to.k - from.k) * e;
    if (t < 1) camRaf = requestAnimationFrame(step); else camTo = null;
    flushCam();
  };
  camRaf = requestAnimationFrame(step);
}
export const stopCam = () => { cancelAnimationFrame(camRaf); camTo = null; };
// the camera after zooming to k while the point (px, py) stays where it is
export function zoomedAt(px, py, k, c = cam){ k = clampK(k); return {x: px - (px - c.x) * kxOf(k) / kxOf(c.k), y: py - (py - c.y) * k / c.k, k}; }
function zoomAt(px, py, f){ Object.assign(cam, zoomedAt(px, py, cam.k * f)); applyCam(); }
export function zoomBy(f){ const {w, h} = viewSize(), c = camGoal(); animateCam(zoomedAt(w / 2, h / 2, c.k * f, c)); }
export function fitBounds(b, maxK = 1.1){
  const {w, h} = viewSize();
  const bw = b.x2 - b.x1, bh = b.y2 - b.y1;
  if (prefs.view === 'ped'){
    const k = clamp((h - PED.head - 80) / bh, kMin(), 1), full = bw * kxOf(k);
    return {x: full < w - 40 ? (w - full) / 2 : 20, y: PED.head + 8 + Math.max(0, (h - PED.head - 80 - bh * k) / 2), k};
  }
  if (prefs.view === 'film') return fitFilm();
  if (prefs.view === 'river'){ // its legend is always there: the chart lies beside it, on a narrow screen between it and the bar
    const box = $('#legend').parentElement, side = w > 720, l = side ? box.offsetLeft + box.offsetWidth : 0, t = Math.max(side ? 0 : box.offsetTop + box.offsetHeight, state.hl?.gone ? $('#hlPill').offsetTop + $('#hlPill').offsetHeight : 0), end = side ? h - 100 : $('#genFan').offsetTop, k = clamp(Math.min((w - l - 30) / bw, (end - t - 20) / bh, maxK), kMin(), 2.5), c = camFor((b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2, k);
    return {...c, x: c.x + l / 2, y: c.y + (t + end - h) / 2};
  }
  const k = clamp(Math.min((w - 70) / bw, (h - 140) / bh, maxK), kMin(), 2.5);
  return camFor((b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2 + 20 / k, k);
}

// pan, pinch, wheel
const pts = new Map();
export let drag = null, dragDist = 0, pinch = null;

const endPtr = e => {
  if (!pts.delete(e.pointerId)) return;
  if (pts.size < 2) pinch = null;
  if (pts.size === 1){ const [p] = [...pts.values()]; drag = {x: p.x, y: p.y, cx: cam.x, cy: cam.y}; }
  if (!pts.size){ drag = null; stage.classList.remove('dragging'); }
};

export function init() {
  stage.addEventListener('pointerdown', e => {
    if (e.target.closest('.ctl,.welcome') || (e.pointerType === 'mouse' && e.button !== 0)) return;
    pts.set(e.pointerId, {x: e.clientX, y: e.clientY});
    stopCam();
    if (pts.size === 1){ drag = {x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y}; dragDist = 0; }
    if (pts.size === 2){
      const [a, b] = [...pts.values()];
      pinch = {d: Math.hypot(a.x - b.x, a.y - b.y), cam: {...cam}, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2};
      drag = null;
    }
  });
  addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if (pinch && pts.size >= 2){
      const [a, b] = [...pts.values()], r = stage.getBoundingClientRect();
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const c = zoomedAt(pinch.mx - r.left, pinch.my - r.top, pinch.cam.k * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, pinch.cam);
      cam.k = c.k; cam.x = c.x + mx - pinch.mx; cam.y = c.y + my - pinch.my;
      dragDist = 99; applyCam();
    } else if (drag){
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      dragDist = Math.max(dragDist, Math.hypot(dx, dy));
      if (dragDist > 4){ stage.classList.add('dragging'); hideTip(); }
      cam.x = drag.cx + dx; cam.y = drag.cy + dy; applyCam();
    }
  });
  addEventListener('pointerup', endPtr);
  addEventListener('pointercancel', endPtr);
  stage.addEventListener('wheel', e => {
    if (e.target.closest('.welcome,.legend')) return;
    e.preventDefault(); stopCam();
    const r = stage.getBoundingClientRect();
    const u = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    if (e.shiftKey && !e.ctrlKey){ cam.x -= (e.deltaX || e.deltaY) * u; applyCam(); return; }
    zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-clamp(e.deltaY * u, -120, 120) * (e.ctrlKey ? .01 : .0018)));
  }, {passive: false});
}
