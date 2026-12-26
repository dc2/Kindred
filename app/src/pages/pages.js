import { createApp } from 'vue';
import BrowsePage from '../components/BrowsePage.vue';
import ComparePage from '../components/ComparePage.vue';
import GodNetPage from '../components/GodNetPage.vue';
import MapPage from '../components/MapPage.vue';
import MigrationPage from '../components/MigrationPage.vue';
import PosterPage from '../components/PosterPage.vue';
import MeetPage from '../components/MeetPage.vue';
import ProfilePage from '../components/ProfilePage.vue';
import StatsPage from '../components/StatsPage.vue';
import { withPlain } from '../data/weak.js';
import { i18n, t } from '../i18n.js';
import { D, F, P, childrenOf, spouseIn } from '../data/relations.js';
import { $, app, pageEl, prefs, savePrefs, state } from '../ui/dom.js';
import { branchOf, slotTree } from '../charts/slots.js';
import { descDist, hideTip, ringPath } from '../charts/fan.js';
import { goBack, step } from '../ui/steps.js';
import { goTo, markViews } from '../ui/navigation.js';
import { ancestorsDist } from '../data/kinship.js';
import { chainHTML } from './chain.js';
import { bookHTML } from './book.js';
import { mapPerson } from './map.js';
import { dayHTML } from './day.js';
import { cluesHTML } from './questions.js';
import { calHTML } from './calendar.js';
import { dnaHTML } from './dna.js';
import { notesHTML } from './notebook.js';

/* =====================================================================
   Pages — a profile for everyone, and lists to browse the file by
   A page lies over the chart and is part of the history like any other step.
   ===================================================================== */
export const samePage = (a, b) => a === b || !!(a && b && a.k === b.k && a.id === b.id && a.tab === b.tab && a.key === b.key && !a.wide === !b.wide && !a.film === !b.film);
/* Statistics and the map count from one person: the root of the chart they were opened from, kept in the page (id), so that links and Back know it.
   Everywhere else branches are those of the home person. kinScope(): who counts. The direct line, or with page.wide everyone connected by blood or marriage */
export const counting = g => !!g && (g.k === 'stats' || g.k === 'browse' && g.tab === 'map' && !mapPerson(g.key)), hub = () => counting(state.page) && D.people.has(state.page.id) ? state.page.id : state.home;
export const countFrom = () => counting(state.page) ? {id: hub(), wide: !!state.page.wide} : {id: state.root, wide: !!prefs.kinWide};
export const connected = id => memo('connected:' + id, () => { const out = new Set([id]), g = [id]; while (g.length){ const p = P(g.pop()); for (const x of [...childrenOf(p).map(c => c.id), ...p.famc.flatMap(f => [F(f.id).husb, F(f.id).wife, ...F(f.id).children]), ...p.fams.map(f => spouseIn(F(f), p.id))]) if (x && D.people.has(x) && !out.has(x)){ out.add(x); g.push(x); } } return out; });
export const directLine = id => memo('direct:' + id, () => new Set([...ancestorsDist(id).keys(), ...descDist(id).keys()]));
export const kinScope = () => state.page?.wide ? connected(hub()) : directLine(hub());
export const stayPut = fn => { const y = pageEl.scrollTop; step(fn); pageEl.scrollTop = y; }; // the page changes, but nothing jumps
export const setWide = on => { prefs.kinWide = on; savePrefs(); stayPut(() => { state.page = {...state.page, wide: on}; }); };
export const setHub = id => stayPut(() => { state.page = {...state.page, id}; });
const BROWSE_TABS = ['start', 'patterns', 'people', 'surnames', 'places', 'sources', 'file'];
export const PAGE_TABS = Object.fromEntries(BROWSE_TABS.map(k => [k, `browse.tab.${k}`])); // the texts of the tabs
export const pageName = g => g.k !== 'browse' || g.tab === 'map' ? t(`browse.page.${g.tab === 'map' ? 'map' : g.k}`) : g.key == null ? t(`browse.page.${g.tab}`) : (g.tab === 'sources' ? sourceIndex().get(g.key)?.title : g.key) || t(PAGE_TABS[g.tab]);
let shownPage = null, shownData = null;
export function syncPage(scroll = 0){
  const g = state.page, changed = !samePage(g, shownPage) || shownData !== D;
  app.classList.toggle('paged', !!g); pageEl.hidden = !g;
  $('#browseBtn').setAttribute('aria-pressed', g?.k === 'browse' && g.tab !== 'map');
  $('#statsBtn').setAttribute('aria-pressed', g?.k === 'stats');
  app.classList.toggle('who', g?.k === 'person'); markViews();
  shownPage = g; shownData = D;
  if (!g){ if (changed) clearPage(); return; }
  if (changed){ hideTip(); drawPage(); pageEl.focus({preventScroll: true}); }
  // a long list first has to grow back to where it was
  while (scroll > pageEl.scrollHeight - pageEl.clientHeight && pageEl.querySelector('[data-more]')) moreRows();
  if (changed || scroll) pageEl.scrollTop = scroll;
}
export function refreshPage(){ if (!state.page || !D) return; const y = pageEl.scrollTop; drawPage(); syncPage(y); }
export const BACK_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>';
const PAGES = {meet: () => [MeetPage], stats: g => [StatsPage, {tab: g.tab, sec: g.key}], browse: g => [BrowsePage, {tab: g.tab, at: g.key}], person: g => [ProfilePage, {pid: g.id}], god: g => [GodNetPage, {pid: g.id, sur: g.key}], compare: g => [ComparePage, {tab: g.tab}], poster: g => [PosterPage, {pid: g.id}], map: g => g.film ? [MigrationPage] : [MapPage, {at: g.key}]}; // the pages that are Vue components; the others still are HTML
export const grown = new Map(); // how many rows a long list had, per page (LongList)
let pageApp = null;
function clearPage(){ pageApp?.unmount(); pageApp = null; pageEl.innerHTML = ''; }
function drawPage(){ const g = state.page; clearPage(); const page = PAGES[g.tab === 'map' ? 'map' : g.k]; if (page){ pageApp = createApp(...page(g)).use(i18n); pageApp.mount(pageEl); return; } pageEl.innerHTML = g.k === 'chain' ? chainHTML(g.id) : g.k === 'book' ? withPlain(() => bookHTML(g.id)) : g.k === 'day' ? dayHTML(g.id, g.key) : g.k === 'clues' ? cluesHTML(g.tab) : g.k === 'cal' ? calHTML(g.key) : g.k === 'dna' ? dnaHTML(g.id, g.tab) : notesHTML(); pageEl.querySelector('.pnav .wrap')?.insertAdjacentHTML('afterbegin', `<button class="tb" data-navback>${BACK_IC}Back</button>`); if (prefs.weak && D.weak && ['dna', 'chain', 'clues'].includes(g.k)) pageEl.querySelector('.wrap.body')?.insertAdjacentHTML('afterbegin', `<p class="hint weak-n">${t('weak.page')}</p>`); watchMore(); const on = pageEl.querySelector('.tabs [aria-current=true]'); if (on){ const box = on.parentElement; box.scrollLeft = on.offsetLeft - box.offsetLeft - (box.clientWidth - on.offsetWidth) / 2; } }
export function openProfile(pid){ if (D && D.people.has(pid)) step(() => { goTo(pid, {keepPanel: true}); state.page = {k: 'person', id: pid}; }); }
export function openBrowse(tab = 'start', key = null, from = countFrom()){ if (D) step(() => { state.page = {k: 'browse', tab, key, ...tab === 'map' && !mapPerson(key) ? from : {}}; }); }

export function closePage(){ if (!state.page) return false; step(() => { state.page = null; }); return true; }

// lists are worked out once per file
export let bookD = null, bookMemo = {};
export function memo(name, make){ if (bookD !== D){ bookD = D; bookMemo = {}; } return bookMemo[name] ??= make(); }
export const placeParts = pl => pl.split(',').map(s => s.trim()).filter(Boolean);
export const placeKey = pl => placeParts(pl).join(', ');
// every event with the people it belongs to
export const allEvents = () => memo('events', () => {
  const out = [];
  for (const p of D.people.values()) for (const e of p.events) out.push({e, pid: p.id});
  for (const f of D.families.values()) for (const e of f.events){ const a = f.husb || f.wife; if (a) out.push({e, pid: a, pid2: f.husb && f.wife ? f.wife : null}); }
  return out;
});
export const placeIndex = () => memo('places', () => {
  const m = new Map();
  for (const x of allEvents()){
    if (!x.e.place) continue;
    const parts = placeParts(x.e.place);
    for (let i = parts.length - 1, up = null; i >= 0; i--){
      const key = parts.slice(i).join(', ');
      let n = m.get(key); if (!n){ m.set(key, n = {key, name: parts[i], up, kids: new Set(), evs: [], pids: new Set()}); if (up) m.get(up).kids.add(key); }
      n.evs.push(x); n.pids.add(x.pid); if (x.pid2) n.pids.add(x.pid2);
      up = key;
    }
  }
  return m;
});
export const surnameIndex = () => memo('surnames', () => { const m = new Map(); for (const p of D.people.values()) if (p.surname){ const a = m.get(p.surname); a ? a.push(p) : m.set(p.surname, [p]); } return m; });
export const sourceIndex = () => memo('sources', () => {
  const m = new Map();
  for (const [id, s] of D.sources) m.set(id, {id, ...s, cites: []});
  const add = (t, pid, what) => { const c = D.cites.get(t), id = c?.id || t; let s = m.get(id); if (!s) m.set(id, s = {id, title: c?.title || t, cites: []}); s.cites.push({pid, what, page: c?.page || ''}); };
  for (const p of D.people.values()) { for (const c of p.sources) add(c, p.id, t('browse.cite.person')); for (const g of p.gods) for (const c of g.sources) add(c, p.id, t('browse.cite.god')); }
  for (const x of allEvents()) for (const t of x.e.sources) add(t, x.pid, x.e.label + (x.e.date ? ` ${x.e.date.short}` : ''));
  return m;
});
export const plural = (n, one, many) => `${n.toLocaleString()} ${n === 1 ? one : many || one + 's'}`;
export const firstName = p => (p.given || p.name).split(' ')[0];
export const birthOf = p => p.birth?.date || p.birthAlt?.date, deathOf = p => p.death?.date || p.deathAlt?.date;
export const minMax = ys => { let a = Infinity, b = -Infinity; for (const y of ys) if (y){ a = Math.min(a, y); b = Math.max(b, y); } return a === Infinity ? null : [a, b]; };
export const yearsText = ys => { const r = minMax(ys); return r ? r[0] === r[1] ? String(r[0]) : `${r[0]}–${r[1]}` : ''; };
export const countBy = arr => { const m = new Map(); for (const v of arr) if (v) m.set(v, (m.get(v) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };

/* ---------- lists that grow while scrolling ---------- */
let moreFn = null;
const PAGE_ROWS = 120;
export function rowsHTML(items, row, from = 0){
  const rest = items.length - from - PAGE_ROWS;
  moreFn = rest > 0 ? () => rowsHTML(items, row, from + PAGE_ROWS) : null;
  return items.slice(from, from + PAGE_ROWS).map(row).join('') + (rest > 0 ? `<button class="btn more-btn" data-more>Show more (${rest.toLocaleString()} left)</button>` : '');
}
export function moreRows(){ const b = pageEl.querySelector('[data-more]'); if (b && moreFn){ b.outerHTML = moreFn(); watchMore(); } else b?.remove(); }
const moreSeen = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) moreRows(); }, {root: pageEl, rootMargin: '600px'});
export function watchMore(){ moreSeen.disconnect(); const b = pageEl.querySelector('[data-more]'); if (b) moreSeen.observe(b); }

/* ---------- small pictures ---------- */
// how many per decade (or per quarter-century when the span is long); null when there is too little to draw
export function perDecade(ys){
  ys = ys.filter(Boolean); const r = minMax(ys); if (!r || ys.length < 3) return null;
  const step = r[1] - r[0] > 320 ? 25 : 10, from = Math.floor(r[0] / step) * step, n = Math.floor((r[1] - from) / step) + 1, bars = Array(n).fill(0);
  if (n < 3) return null;
  for (const y of ys) bars[Math.floor((y - from) / step)]++;
  return {step, from, to: from + n * step, bars, max: Math.max(...bars), n: ys.length};
}
// someone's ancestors as rings, coloured by grandparent line
export function ringsSVG(pid){
  const G = 6, R = g => 30 + (g - 1) * 25, span = Math.PI * 1.5, {gens} = slotTree(pid, G);
  if (gens.length < 2) return '';
  let out = '';
  for (let g = 1; g <= G; g++) for (let i = 0; i < (g < 5 ? 2 ** g : 0); i++) out += g < 4 ? `<path class="e" d="${ringPath(R(g), R(g + 1) - 2, -span / 2 + span * i / 2 ** g, -span / 2 + span * (i + 1) / 2 ** g)}"/>` : '';
  for (const s of gens.slice(1).flat()){ const w = span / 2 ** s.g, t = -span / 2 + (s.n - 2 ** s.g) * w; out += `<path d="${ringPath(R(s.g), R(s.g + 1) - 2, t, t + w)}" style="fill:color-mix(in oklab,var(--b${branchOf(s)}) ${100 - s.g * 9}%,var(--card))"/>`; }
  return `<svg viewBox="-184 -184 368 316" aria-hidden="true">${out}<circle r="25" style="fill:var(--brand)"/></svg>`;
}

// other modules change these through here: imports are read-only
export const setBookD = (v) => (bookD = v);
export const setBookMemo = (v) => (bookMemo = v);

export function init() {
  pageEl.addEventListener('click', e => { if (e.target.closest('[data-navback]')) goBack(); });
}
