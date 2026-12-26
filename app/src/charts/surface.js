import { t } from '../i18n.js';
import { shaky } from '../data/weak.js';
import { D, P, hasParents, lifespan } from '../data/relations.js';
import { $, esc, prefs, stage, state, tip, picked } from '../ui/dom.js';
import { animateCam, applyCam, cam, drag, dragDist, shaped, viewSize, zoomedAt } from './camera.js';
import { FAR, hitFar, hitTreeLine } from './tree.js';
import { hitPed, pedState } from './pedigree.js';
import { descTip, hideTip, relation } from './fan.js';
import { setPanel } from '../ui/panel.js';
import { select, selectNone } from '../ui/navigation.js';
import { bestPlace } from './places.js';
import { lifeRange } from './timeline.js';
import { hitFilm, hitFilmLine } from './lights.js';
import { linkGrade, proofOn } from './proof.js';
import { hitLeaf, markLeaf } from './shapes.js';

/* ---------- drawing surface under the cards ---------- */
export const under = $('#under'), ctx = under.getContext('2d');
/* Puts a canvas that fills its parent on whole pixels of the screen, a part of one larger if need be, and says how many it has. With a display scale like 1.6 the parent begins and ends between two pixels;
   the browser would stretch the picture by that part, and whole blocks of it would jump by a pixel whenever something is drawn again. */
export function onPixels(cv, r){
  const p = cv.parentElement, b = p.getBoundingClientRect(), d = devicePixelRatio || 1, L = b.left + p.clientLeft, T = b.top + p.clientTop, x = Math.floor(L * d + .02), y = Math.floor(T * d + .02), W = Math.max(1, Math.ceil((L + p.clientWidth) * d - .02) - x), H = Math.max(1, Math.ceil((T + p.clientHeight) * d - .02) - y);
  const st = [x / d - L, y / d - T, W / d, H / d].map(v => v.toFixed(4) + 'px'), key = st.join(); if (cv._at !== key){ cv._at = key; [cv.style.left, cv.style.top, cv.style.width, cv.style.height] = st; }
  return [Math.round(W * r / d), Math.round(H * r / d)];
}
export function paintFrame(){
  const {w, h} = viewSize(), r = Math.min(devicePixelRatio || 1, 4, Math.max(1, Math.sqrt(24e6 / (w * h)))); // as sharp as the screen, within reason
  const [W, H] = onPixels(under, r); if (under.width !== W || under.height !== H){ under.width = W; under.height = H; }
  ctx.setTransform(r, 0, 0, r, 0, 0); ctx.globalAlpha = 1; ctx.clearRect(0, 0, w + 2, h + 2);
  return {w, h, r};
}
// how strongly to draw someone, given a highlight or the time-travel year
export function ttState(pid){ const r = lifeRange(P(pid)), y = state.tt.year; return !r ? 'unk' : y < r.s ? 'unborn' : y > r.e ? 'gone' : 'alive'; }
const TT_ALPHA = {unk: .22, unborn: .12, gone: .32, alive: 1};
const alphaOf = pid => state.hl && !state.hl.pids.has(pid) ? .26 : state.tt ? TT_ALPHA[ttState(pid)] : 1;
export const nodeAlpha = pid => alphaOf(pid) * (shaky(pid) ? .55 : 1);
export const sexVar = p => `var(--${p.sex === 'M' ? 'm' : p.sex === 'F' ? 'f' : 'u'})`;

// a click, double click or hover on something that is painted rather than an element
export function hitAt(e){
  if (!D || e.target.closest('.card,.ctl,.welcome,.hlpill,.rail,.genhead')) return null;
  const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  return prefs.view === 'ped' ? hitPed(x, y) : shaped() ? hitLeaf(x, y) : prefs.view === 'film' ? hitFilm(x, y) : prefs.view === 'tree' && cam.k < FAR ? hitFar(x, y) : null;
}
let probe = null;
export function onLine(path, x, y, pad){ probe ??= document.createElement('canvas').getContext('2d'); probe.lineWidth = 2 * pad; return probe.isPointInStroke(path, x, y); }

export let hoverSlot = null;

export const personTip = (p, rel) => `<b>${esc(p.name)}</b><span>${esc(lifespan(p))}</span>${rel ? `<span>${esc(rel)}</span>` : ''}${(b => b ? `<span>${esc(b.how)}</span>` : '')(bestPlace(p))}${shaky(p.id) ? `<span>${esc(t('weak.tip'))}</span>` : ''}${(proofOn() || prefs.view === 'river') && hasParents(p) ? `<span>${t(`chart.linkTip.${linkGrade(p)}`)}</span>` : ''}`;
export function showTip(e, html){
  tip.innerHTML = html; tip.hidden = false;
  tip.style.left = Math.min(innerWidth - tip.offsetWidth - 8, e.clientX + 14) + 'px';
  tip.style.top = Math.min(innerHeight - tip.offsetHeight - 8, e.clientY + 14) + 'px';
}

// other modules change these through here: imports are read-only
export const setHoverSlot = (v) => (hoverSlot = v);

// a line is the step from someone to the parents: it stands for the child
export function lineAt(e){
  if (e.target.closest('.card,.ctl,.welcome,.rail,.genhead,.hlpill')) return null;
  const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  return prefs.view === 'tree' ? hitTreeLine(x, y) : prefs.view === 'film' ? hitFilmLine(x, y) : null;
}

export function init() {
  stage.addEventListener('click', e => {
    if (dragDist > 5) return;
    const hit = hitAt(e); if (!hit){ const id = lineAt(e); if (id) select(id); else if (!e.target.closest('.card,.fseg,.tlbar,.mt,.ctl,.welcome,.rail,.genhead,.hlpill,button,a')) selectNone(); return; }
    hideTip();
    if (prefs.view === 'ped'){ if (hit.pid === picked()) setPanel(true); pedState.selFor = hit.pid; pedState.sel = hit.slot; applyCam(); }
    if (shaped() && hit.pid === picked()){ markLeaf(hit.n); setPanel(true); return; }
    select(hit.pid, {key: hit.key, slot: shaped() ? hit.n : undefined});
  });
  stage.addEventListener('dblclick', e => {
    if (e.target.closest('.card,.fseg,.ctl,.welcome,.rail,.genhead') || hitAt(e)) return;
    const r = stage.getBoundingClientRect();
    animateCam(zoomedAt(e.clientX - r.left, e.clientY - r.top, cam.k * 1.6));
  });
  stage.addEventListener('pointermove', e => {
    if ((prefs.view !== 'ped' && prefs.view !== 'film' && !shaped() && !(prefs.view === 'tree' && cam.k < FAR)) || (drag && dragDist > 4)) return;
    const hit = hitAt(e);
    stage.style.cursor = hit ? 'pointer' : '';
    if ((prefs.view === 'ped' || shaped()) && hoverSlot !== hit){ hoverSlot = hit; applyCam(); }
    if (!hit){ if (!e.target.closest('.rail,.genhead')) hideTip(); return; }
    showTip(e, personTip(P(hit.pid), String(hit.n)[0] === 'd' ? descTip(hit.pid) : hit.n > 1 ? relation(hit.n) : ''));
  });
  stage.addEventListener('pointerleave', () => { stage.style.cursor = ''; hideTip(); if (hoverSlot){ hoverSlot = null; applyCam(); } });
}
