import { t } from '../i18n.js';
import { ageBetween } from '../data/gedcom.js';
import { D, P, hasParents } from '../data/relations.js';
import { $, esc, prefs, savePrefs, state } from '../ui/dom.js';
import { render } from '../ui/navigation.js';
import { applyHL, clearHL } from './highlights.js';
import { placeGroup, placeLegend, placesOn } from './places.js';
import { linkKey, linkLegend, proofOn } from './proof.js';
import { riverKey, riverLegend } from './shapes.js';

/* =====================================================================
   Colour lenses
   ===================================================================== */
export const HUES = [150, 222, 38, 322, 268, 95, 8, 188, 290, 62];
export const catColor = i => `oklch(0.64 0.13 ${HUES[i % HUES.length]})`;
const rampColor = (t, a = 'var(--b2)', b = 'var(--b3)') => `color-mix(in oklab, ${a} ${Math.round((1 - t) * 100)}%, ${b})`;
export const byYear = p => (p.birth?.date || p.birthAlt?.date)?.y || null;
export const countryOf = pl => pl ? pl.split(',').map(s => s.trim()).filter(Boolean).pop() || null : null;
function completeness(p){
  const c = [!!p.given, !!p.surname, p.sex !== 'U', !!(p.birth?.date || p.birthAlt?.date), !!p.birth?.place, hasParents(p), p.sources.length + p.events.reduce((s, e) => s + e.sources.length, 0) > 0];
  if (p.deceased) c.push(!!(p.death?.date || p.deathAlt?.date), !!p.death?.place);
  return c.filter(Boolean).length / c.length;
}
export let lensCache = null;
export function lens(){
  const id = prefs.lens || 'default';
  if (lensCache && lensCache.id === id && lensCache.D === D) return lensCache;
  const ppl = [...D.people.values()];
  let keyOf = null, legend = [];
  const tops = fn => { const m = new Map(); for (const p of ppl){ const k = fn(p); if (k) m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => x[0]); };
  if (id === 'country' || id === 'surname'){
    const fn = id === 'country' ? (p => countryOf(p.birth?.place)) : (p => p.surname || null);
    const top = tops(fn), idx = new Set(top);
    legend = top.map((k, i) => ({key: k, label: k, color: catColor(i)})).concat([{key: '_other', label: t('chart.other'), color: 'var(--u)'}, {key: '_none', label: t('chart.unknown'), color: null}]);
    keyOf = p => { const k = fn(p); return !k ? '_none' : idx.has(k) ? k : '_other'; };
  } else if (id === 'century'){
    const cs = [...new Set(ppl.map(byYear).filter(Boolean).map(y => Math.floor(y / 100) * 100))].sort((a, b) => a - b);
    legend = cs.map((c, i) => ({key: String(c), label: t('chart.years', {y: c, z: c + 99}), color: rampColor(cs.length > 1 ? i / (cs.length - 1) : 0)})).concat([{key: '_none', label: t('chart.unknown'), color: null}]);
    keyOf = p => { const y = byYear(p); return y ? String(Math.floor(y / 100) * 100) : '_none'; };
  } else if (id === 'lifespan'){
    legend = [0, 1, 2, 3, 4].map(i => ({key: String(i), label: t(`chart.ages.${i}`), color: rampColor(i / 4)})).concat([{key: '_none', label: t('chart.noAge'), color: null}]);
    keyOf = p => { const a = ageBetween(p.birth?.date || p.birthAlt?.date, p.death?.date || p.deathAlt?.date); return a ? String(Math.min(4, Math.floor(a.y / 20))) : '_none'; };
  } else if (id === 'complete'){
    legend = [0, 1, 2, 3].map(i => ({key: String(i), label: t(`chart.full.${i}`), color: rampColor(i / 3, 'var(--b3)', 'var(--b1)')}));
    keyOf = p => { const s = completeness(p); return String(s >= .999 ? 3 : s >= .7 ? 2 : s >= .4 ? 1 : 0); };
  }
  const byKey = new Map(legend.map(l => [l.key, l]));
  lensCache = {id, D, keyOf, legend, color: p => keyOf ? (byKey.get(keyOf(p))?.color ?? null) : null};
  return lensCache;
}
let legendPids = [];
export function renderLegend(pids){
  legendPids = pids;
  const L = lens(), box = $('#legend');
  const pb = $('#placesBtn'), on = placesOn(); pb.hidden = prefs.view !== 'tree' && prefs.view !== 'fan'; pb.setAttribute('aria-pressed', on);
  const fb = $('#proofBtn'), proof = proofOn(); fb.hidden = !['tree', 'fan', 'ped'].includes(prefs.view); fb.setAttribute('aria-pressed', proof);
  const river = prefs.view === 'river'; if (!L.keyOf && !on && !river && !proof){ box.hidden = true; return; }
  const list = (legend, keyOf) => { const counts = new Map();
  for (const id of pids){ const k = keyOf(P(id)); counts.set(k, (counts.get(k) || 0) + 1); }
  return legend.filter(l => counts.get(l.key)).map(l =>
    `<button class="lg${state.hl && state.hl.lk === l.key ? ' on' : ''}" data-lk="${esc(l.key)}" title="${esc(l.title ? t('chart.lightWhat', {what: l.title}) : t('chart.light'))}">${l.dash != null ? `<svg viewBox="0 0 26 12" aria-hidden="true"><path d="M2 6h22" stroke-dasharray="${l.dash}"/></svg>` : `<i${l.color ? ` style="background:${l.color}"` : ' class="none"'}></i>`}<span>${esc(l.label)}</span><b>${counts.get(l.key)}</b></button>`).join(''); };
  box.innerHTML = (L.keyOf ? list(L.legend, L.keyOf) : '') + (river ? `${L.keyOf ? '' : `<h4>${t('chart.from')}</h4>${list(riverLegend(), riverKey)}`}` : '') + (river || proof ? `<h4>${t('chart.sources')}</h4>${list(linkLegend(), linkKey)}` : '') + (on ? `<h4>${t('chart.places')}</h4>${list(placeLegend(), placeGroup)}<p>${t('chart.placesHint')}</p>` : '');
  box.hidden = false;
}

// other modules change these through here: imports are read-only
export const setLensCache = (v) => (lensCache = v);

export function init() {
  $('#legend').addEventListener('click', e => {
    const b = e.target.closest('.lg'); if (!b) return;
    const lk = b.dataset.lk, L = lens();
    if (state.hl && state.hl.lk === lk){ clearHL(); return; }
    const [name, legend, keyOf] = lk.startsWith('pl:') ? ['place', placeLegend(), placeGroup] : lk.startsWith('rv:') ? ['region', riverLegend(), riverKey] : lk.startsWith('ln:') ? ['parents', linkLegend(), linkKey] : [L.id, L.legend, L.keyOf], item = legend.find(l => l.key === lk);
    state.hl = {pids: new Set(legendPids.filter(id => keyOf(P(id)) === lk)), pairs: null, lk, label: t('chart.group', {what: t(`chart.lens.${name}`), name: item ? item.label : ''})};
    applyHL();
  });
  $('#lensSel').addEventListener('change', e => {
    prefs.lens = e.target.value; savePrefs(); lensCache = null;
    if (state.hl && state.hl.lk) state.hl = null;
    render({instant: true});
  });
}
