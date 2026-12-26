import { num, t } from '../i18n.js';
import { D, P } from '../data/relations.js';
import { $, clamp, prefs, stage, state } from '../ui/dom.js';
import { applyCam, onFan } from './camera.js';
import { ttState } from './surface.js';
import { decorateAll, lastNodes } from './tree.js';
import { pedState } from './pedigree.js';
import { fanPids } from './fan.js';
import { relink, step } from '../ui/steps.js';
import { ERAS, lifeRange } from './timeline.js';

/* =====================================================================
   Time travel — who was alive in a given year
   ===================================================================== */
const ttBar = $('#ttBar'), ttRange = $('#ttRange'), ttPlay = $('#ttPlay');
let ttRaf = 0;
function ttBounds(){
  const NOW = new Date().getFullYear();
  let lo = Infinity;
  for (const p of D.people.values()){ const r = lifeRange(p); if (r && !r.estS) lo = Math.min(lo, r.s); }
  return {lo: lo === Infinity ? NOW - 300 : Math.floor(lo / 10) * 10, hi: NOW};
}
export function setTT(on){ step(() => {
  stopTT();
  if (on && D){
    const b = ttBounds(), r = lifeRange(P(state.focus));
    const y = state.tt?.year ?? (r ? Math.min(r.s + 25, r.e) : Math.round((b.lo + b.hi) / 2));
    state.tt = {year: clamp(y, b.lo, b.hi)};
    ttRange.min = b.lo; ttRange.max = b.hi; ttRange.value = state.tt.year;
  } else state.tt = null;
  applyTT();
}); }
export function applyTT(){
  const on = !!state.tt && prefs.view !== 'time' && prefs.view !== 'film';
  stage.classList.toggle('tt', on);
  ttBar.hidden = !on;
  for (const b of document.querySelectorAll('[data-tt]')) b.setAttribute('aria-pressed', on);
  const segs = document.querySelectorAll('#fanLayer .fseg[data-pid]');
  decorateAll(); applyCam();
  for (const el of segs){ el.classList.remove('tt-alive', 'tt-unborn', 'tt-gone', 'tt-unk'); if (on) el.classList.add('tt-' + ttState(el.dataset.pid)); }
  if (!on) return;
  const y = state.tt.year, pids = prefs.view === 'tree' ? new Set(lastNodes.map(n => n.pid)) : onFan() ? fanPids : pedState ? pedState.pids : [];
  let alive = 0;
  for (const pid of pids) if (ttState(pid) === 'alive') alive++;
  const era = ERAS.find(([a, b]) => y >= a && y <= b);
  $('#ttYear').textContent = y;
  $('#ttOut').textContent = t('chart.alive', {n: num(alive)}) + (era ? ` · ${t(`chart.${era[2]}`)}` : '');
  ttRange.value = y;
  ttRange.style.setProperty('--p', ((y - ttRange.min) / (ttRange.max - ttRange.min) * 100).toFixed(2) + '%');
}
function stopTT(){ cancelAnimationFrame(ttRaf); ttRaf = 0; ttPlay.classList.remove('on'); ttPlay.setAttribute('aria-label', t('chart.play')); }
function playTT(){
  if (ttRaf){ stopTT(); return; }
  if (+ttRange.value >= +ttRange.max) state.tt.year = +ttRange.min;
  ttPlay.classList.add('on'); ttPlay.setAttribute('aria-label', t('chart.pause'));
  let last = performance.now(), acc = 0;
  const step = now => {
    acc += (now - last) / 1000 * 9; last = now; // nine years a second
    if (acc >= 1){
      state.tt.year = Math.min(+ttRange.max, state.tt.year + Math.floor(acc)); acc %= 1;
      applyTT();
      if (state.tt.year >= +ttRange.max){ stopTT(); return; }
    }
    ttRaf = requestAnimationFrame(step);
  };
  ttRaf = requestAnimationFrame(step);
}

export function init() {
  ttRange.addEventListener('input', () => { stopTT(); state.tt.year = +ttRange.value; applyTT(); });
  ttRange.addEventListener('change', relink);
  ttPlay.onclick = () => playTT();
  $('#ttClose').onclick = () => setTT(false);
  for (const b of document.querySelectorAll('[data-tt]')) b.onclick = () => setTT(!state.tt);
}
