import { t } from '../i18n.js';
import { ageBetween } from '../data/gedcom.js';
import { D, P, childrenOf, lifespan, shortPlace } from '../data/relations.js';
import { $, clamp, esc, prefs, reduced, stage, state } from '../ui/dom.js';
import { applyCam, cam, flushCam, stopCam, viewSize } from './camera.js';
import { fanDepth } from './fan.js';
import { renderPanel } from '../ui/panel.js';
import { step } from '../ui/steps.js';
import { fitView, render, setView } from '../ui/navigation.js';
import { toast } from '../ui/files.js';
import { ancestorsDist, kinship } from '../data/kinship.js';
import { applyHL } from './highlights.js';
import { byYear } from './lenses.js';
import { cap, numw, when } from '../data/story.js';
import { birthOf, deathOf, firstName } from '../pages/pages.js';
import { leafNow } from './shapes.js';

/* ---------- dive ---------- */
/* A flight up the river, from the person at its foot to one ancestor, resting at everybody on the way. While the camera rests, the picture for the next stretch is
   painted (dive.box, taken up by drawLeaf()), so that nothing has to be painted in flight. Moving by hand pauses it. */
export const dive = {on: false, play: false, stops: [], i: 0, fly: true, t: 0, k: 1, box: null, raf: 0, last: 0, at: null, from: null, key: ''};
export const diveFits = () => D && prefs.view === 'river' && !state.page && leafNow?.key === dive.key;
function divePath(pl, pid){ let o = pl.items.find(x => !x.below && x.pid === pid); const l = []; while (o && !l.includes(o)){ l.push(o); o = o.kids?.[0]; } return l.reverse(); }
export function openDive(pid = state.focus){
  let root = state.root, up = ancestorsDist(root); if (!up.has(pid) || pid === root) if (pid !== state.home && ancestorsDist(state.home).has(pid)){ root = state.home; up = ancestorsDist(root); }
  if (up.size < 2){ root = state.home; up = ancestorsDist(root); } if (up.size < 2){ toast(t('chart.dive.noParents', {name: P(root).name})); return; }
  if (pid === root || !up.has(pid)) pid = [...up].filter(([id]) => id !== root).sort((a, b) => b[1].d - a[1].d || (byYear(P(a[0])) || 9999) - (byYear(P(b[0])) || 9999))[0][0]; // as far as it goes
  if (dive.on) endDive(true);
  step(() => {
    state.page = null; state.hl = null; applyHL(); if (prefs.view !== 'river') setView('river'); state.root = root; if (fanDepth() < up.get(pid).d) prefs.fanGens = up.get(pid).d; state.focus = pid; render({refit: true}); renderPanel();
  });
  const stops = divePath(leafNow, pid); if (stops.length < 2) return; stopCam();
  const fs = stops.slice(1).map(o => o.fs).sort((a, b) => a - b); Object.assign(dive, {on: true, stops, key: leafNow.key, k: clamp(15 / fs[fs.length >> 1], 1.25, 2.4)});
  stage.classList.add('diving'); $('#diveCard')?.remove(); stage.insertAdjacentHTML('beforeend', `<div class="ctl divecard" id="diveCard" role="region" aria-label="${t('chart.dive.title')}"></div>`); $('#diveCard').addEventListener('click', e => { const b = e.target.closest('[data-dv]')?.dataset.dv; if (b === 'x') endDive(); else if (b === 'play') divePlay(!dive.play); else if (b) diveTo(dive.i + +b); });
  diveTo(0);
}
const divePoint = i => { const o = dive.stops[i], {h} = viewSize(); return [o.p[0], o.p[1] + h * .13 / dive.k]; }; // a little above the middle, clear of the card
const diveBox = (...is) => { const {w, h} = viewSize(), k = dive.k, l = is.map(divePoint), m = 20 / k, x1 = Math.min(...l.map(p => p[0])) - w / 2 / k - m, x2 = Math.max(...l.map(p => p[0])) + w / 2 / k + m, y1 = Math.min(...l.map(p => p[1])) - h / 2 / k - m, y2 = Math.max(...l.map(p => p[1])) + h / 2 / k + m; return [x1, y1, (x2 - x1) * k, (y2 - y1) * k]; };
function diveSpot(){ const {w, h} = viewSize(); return {x: (w / 2 - cam.x) / cam.k, y: (h / 2 - cam.y) / cam.k, k: cam.k}; }
function diveTo(i){ dive.i = clamp(i, 0, dive.stops.length - 1); dive.fly = true; dive.t = 0; dive.from = diveSpot(); dive.box = diveBox(dive.i); diveSay(); divePlay(true); }
function diveText(o, kid){
  const p = P(o.pid), bd = birthOf(p), pl = shortPlace(p.birth?.place || p.birthAlt?.place), n = childrenOf(p).length, age = ageBetween(bd, deathOf(p)), job = p.events.find(e => e.tag === 'OCCU' && e.value)?.value.trim(), next = kid && P(kid.pid), to = next && shortPlace(next.birth?.place), out = [];
  if (bd || pl) out.push(t(`chart.dive.${bd && pl ? 'bornBoth' : bd ? 'born' : 'bornIn'}`, {when: when(bd), place: pl})); if (job) out.push(`${cap(job)}.`); if (n > 1 || age) out.push(t(`chart.dive.${n > 1 ? !age ? 'kids' : age.approx ? 'kidsAbout' : 'kidsAge' : age.approx ? 'ageAbout' : 'age'}`, {n: numw(n), age: age?.y}));
  if (next && to && pl && to !== pl) out.push(t('chart.dive.line', {name: firstName(next), place: to})); return out.join(' ') || t('chart.dive.nothing');
}
function diveSay(){
  const c = $('#diveCard'); if (!c) return; const i = dive.i, o = dive.stops[i], p = P(o.pid), n = dive.stops.length - 1, k = i ? kinship(p.id, dive.stops[0].pid) : null;
  c.innerHTML = `<div class="dvt"><small>${esc([k ? cap(k.text) : t('chart.dive.begin'), lifespan(p)].filter(Boolean).join(' · '))}</small><h3>${esc(p.name)}</h3><p>${esc(diveText(o, dive.stops[i - 1]))}</p></div>
    <div class="dvb"><button class="tog" data-dv="-1" ${i ? '' : 'disabled'}>${t('chart.dive.back')}</button><button class="tog" data-dv="play" title="${t('chart.dive.space')}"></button><button class="tog" data-dv="1" ${i < n ? '' : 'disabled'}>${t('chart.dive.next')}</button><i style="--p:${i / n * 100}%"></i><button class="tog" data-profile="${esc(p.id)}">${t('chart.dive.profile')}</button><button class="tog" data-dv="x" title="Esc">${t('chart.dive.close')}</button></div>`; diveBtn();
}
const diveEnd = () => !dive.fly && dive.i === dive.stops.length - 1;
const diveBtn = () => { const b = $('#diveCard [data-dv=play]'); if (b) b.textContent = t(`chart.${dive.play ? 'pause' : diveEnd() ? 'again' : 'play'}`); };
function divePlay(on){
  cancelAnimationFrame(dive.raf); if (on && diveEnd()){ dive.play = false; diveTo(0); return; } if (on && !dive.play && dive.t){ dive.fly = true; dive.t = 0; dive.from = diveSpot(); dive.box = diveBox(dive.i); }
  dive.play = on; diveBtn(); if (!on){ applyCam(); return; } dive.last = performance.now(); dive.at = {...cam};
  const n = dive.stops.length, rest = clamp(46000 / n, 2300, 3800);
  const run = t => {
    if (!dive.play) return; if (!diveFits()){ endDive(true); return; } if (['x', 'y', 'k'].some(c => cam[c] !== dive.at[c])){ divePlay(false); return; }
    const dt = clamp(t - dive.last, 0, 50), {w, h} = viewSize(), K = dive.k; dive.last = t; dive.t += dt;
    if (dive.fly){
      const a = dive.from, [bx, by] = divePoint(dive.i), far = Math.hypot(bx - a.x, by - a.y) * K, u = reduced ? 1 : clamp(dive.t / clamp(900 + far * .7, 1300, 2600), 0, 1), e = u * u * (3 - 2 * u); let x, y, k;
      if (Math.abs(a.k / K - 1) > .01){ k = a.k * (K / a.k) ** e; const f = (1 / a.k - 1 / k) / (1 / a.k - 1 / K); x = a.x + (bx - a.x) * f; y = a.y + (by - a.y) * f; } // in or out: straight to the goal
      else { const v = 1 - e, m = (a.y + by) / 2; x = a.x * (v * v * v + 3 * v * v * e) + bx * (3 * v * e * e + e * e * e); y = a.y * v * v * v + 3 * m * v * v * e + 3 * m * v * e * e + by * e * e * e; k = K * (1 - .4 * clamp(far / w - .5, 0, 1) * Math.sin(Math.PI * u)); } // along the line
      if (u >= 1){ dive.fly = false; dive.t = 0; x = bx; y = by; k = K; const next = dive.i + 1 < n ? diveBox(dive.i, dive.i + 1) : null, r = devicePixelRatio || 1; dive.wide = next && next[2] * next[3] * r * r < 26e6 && Math.max(next[2], next[3]) * r < 8000; dive.box = dive.wide ? next : diveBox(dive.i); }
      Object.assign(cam, {x: w / 2 - x * k, y: h / 2 - y * k, k}); flushCam(); if (diveEnd()){ divePlay(false); return; }
    } else if (dive.t > rest){ dive.i++; dive.fly = true; dive.t = 0; dive.from = diveSpot(); if (!dive.wide) dive.box = diveBox(dive.i); diveSay(); }
    dive.at = {...cam}; dive.raf = requestAnimationFrame(run);
  };
  dive.raf = requestAnimationFrame(run);
}
export function endDive(quiet){ cancelAnimationFrame(dive.raf); dive.on = dive.play = false; dive.box = null; $('#diveCard')?.remove(); stage.classList.remove('diving'); if (!quiet) fitView(); else applyCam(); }
export function diveKey(e){
  if (e.key === ' ' && document.activeElement?.tagName !== 'BUTTON') divePlay(!dive.play); else if (e.key === 'ArrowUp' || e.key === 'ArrowRight') diveTo(dive.i + 1); else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') diveTo(dive.i - 1); else return false; e.preventDefault(); return true;
}
