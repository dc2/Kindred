import { num, t } from '../i18n.js';
import { D, P } from '../data/relations.js';
import { $, clamp, esc, prefs, reduced, state } from '../ui/dom.js';
import { descDist, fanDepth } from './fan.js';
import { renderPanel } from '../ui/panel.js';
import { step } from '../ui/steps.js';
import { render, setView } from '../ui/navigation.js';
import { toast } from '../ui/files.js';
import { ancestorsDist } from '../data/kinship.js';
import { applyHL } from './highlights.js';
import { firstName } from '../pages/pages.js';
import { livingPeople } from '../pages/share.js';
import { bioKids } from '../pages/dna.js';

/* ---------- butterfly effect ---------- */
/* The family without one person: everyone descended from them by blood, with the generation they are away. Shown in the river, where it goes dark from them downwards.
   It is a highlight like any other (Back, Esc, exports), with `gone` instead of a list of people to stress; `at` is the generation the dark has reached. */
function without(pid){ const gone = new Map([[pid, 0]]); for (const [id, g] of gone) for (const c of bioKids(P(id))) if (!gone.has(c.id)) gone.set(c.id, g + 1); return gone; }
export const goneAlpha = (h, pid) => { const d = h.at - h.gone.get(pid); return d < 0 ? 1 : d < 1 ? .5 : .1; };
export function withoutHTML(h){
  const n = h.gone.size - 1; let now = 0; if (h.at === Infinity) now = n; else for (const g of h.gone.values()) if (g && g <= h.at) now++;
  const more = [t('chart.generations', {n: h.gens}, h.gens), h.live ? t('chart.without.living', {n: num(h.live)}) : '', h.gone.has(state.home) && h.who !== state.home ? esc(t('chart.without.among', {name: firstName(P(state.home))})) : ''].filter(Boolean).join(' · ');
  return `<b>${esc(t('chart.without.head', {name: P(h.who).name}))}</b> <span class="cnt" style="min-width:${num(n).length}ch">${num(now)}</span> ${t('chart.without.never', n)}<small title="${t('chart.without.counted')}">${more}</small>`;
}
let goneTimer = 0;
function goneWave(h){
  clearTimeout(goneTimer); if (reduced){ h.at = Infinity; applyHL(); return; }
  const gap = clamp(2600 / (h.gens + 1), 140, 420), next = () => { if (state.hl !== h){ h.at = Infinity; return; } h.at = h.at > h.gens ? Infinity : h.at + 1; applyHL(); if (h.at !== Infinity) goneTimer = setTimeout(next, gap); };
  h.at = -1; applyHL(); goneTimer = setTimeout(next, 600);
}
export function showWithout(pid){
  const gone = without(pid); if (gone.size < 2){ toast(t('chart.without.childless', {name: P(pid).name})); return; }
  const living = livingPeople(), h = {who: pid, gone, gens: Math.max(...gone.values()), live: [...gone.keys()].filter(id => id !== pid && living.has(id)).length, at: -1, pids: new Set([...D.people.keys()].filter(id => !gone.has(id))), pairs: null, label: t('chart.without.label', {name: P(pid).name, n: num(gone.size - 1)}, gone.size - 1)};
  step(() => {
    state.page = null; state.hl = h; if (prefs.view !== 'river') setView('river');
    const up = ancestorsDist(state.root).get(pid)?.d; if (up == null && !descDist(state.root).has(pid)) state.root = pid; else if (up > fanDepth()) prefs.fanGens = up;
    state.focus = pid; applyHL(); render({refit: true}); renderPanel();
  });
  goneWave(h);
}

export function init() {
  $('#hlAgain').onclick = () => { if (state.hl?.gone) goneWave(state.hl); };
}
