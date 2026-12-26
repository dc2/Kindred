import { reactive, ref, watch } from 'vue';
import { num, t } from '../i18n.js';
import { ageBetween, norm } from '../data/gedcom.js';
import { D, P, lifespan, parentFamily, shortPlace } from '../data/relations.js';
import { esc, pageEl, prefs, savePrefs, state } from '../ui/dom.js';
import { animateCam } from '../charts/camera.js';
import { avatar } from '../ui/photos.js';
import { cardEls } from '../charts/tree.js';
import { branchOf } from '../charts/slots.js';
import { step } from '../ui/steps.js';
import { copyExp, render, shows } from '../ui/navigation.js';
import { showIn } from '../ui/dialogs.js';
import { toast } from '../ui/files.js';
import { ancestorsDist, kinship } from '../data/kinship.js';
import { applyHL, fitPids, openPath } from '../charts/highlights.js';
import { byYear, countryOf } from '../charts/lenses.js';
import { cap } from '../data/story.js';
import { quick } from '../ui/quick.js';
import { homeSlots } from './lines.js';
import { birthOf, countBy, deathOf, hub, placeIndex, sourceIndex, surnameIndex, yearsText, grown } from './pages.js';
import { PIN, TAG } from './profile.js';
import { fitFilm } from '../charts/lights.js';
import { ASK0, ask, askD, askFilter, asked, setAskD } from './explorer.js';
import { mapOn, mp } from './map.js';

/* ---------- browse ---------- */
const SORTS = ['name', 'given', 'born', 'young', 'age'];
export const listQ = reactive({people: '', surnames: '', places: '', sources: '', sort: SORTS.includes(prefs.sort) ? prefs.sort : 'name', only: ''}); // what the lists are filtered by
export const personRow = (p, extra) => `<button class="row s-${p.sex}" data-go="${esc(p.id)}">${avatar(p, 'sm')}<span class="a"><b>${esc(p.name)}</b><small>${esc(lifespan(p) || t('common.noDates'))}</small></span><span class="b">${esc(extra ?? shortPlace(p.birth?.place))}</span></button>`;
export function freshLists(){ // another file, another question
  if (askD !== D){ setAskD(D); Object.assign(ask, ASK0); listQ.people = listQ.surnames = listQ.places = listQ.sources = listQ.only = ''; }
}
export const setSort = v => { listQ.sort = prefs.sort = v; savePrefs(); };
export const sorts = () => SORTS.map(v => [v, t(`browse.sort.${v}`)]);
export const filters = () => ['', 'anc', 'star', 'living', 'nodates'].map(v => [v, t(`browse.only.${v || 'all'}`)]);
export const peopleText = n => t('browse.people', {n: num(n)}, n);
export const yearsOf = p => ageBetween(p.birth?.date, p.death?.date)?.y ?? -1;
export function peopleNow(){ // everyone the filters let through, sorted
  const anc = listQ.only === 'anc' ? ancestorsDist(state.home) : null, NOW = new Date().getFullYear(), toks = norm(listQ.people).split(/[\s,]+/).filter(Boolean);
  const keys = toks.length ? new Set(D.index.filter(e => toks.every(t => e.key.includes(t))).map(e => e.id)) : null;
  const ok = {'': () => true, anc: p => anc.has(p.id) && p.id !== state.home, star: p => quick.isStar(p.id), living: p => !p.deceased && (byYear(p) || 0) > NOW - 105, nodates: p => !birthOf(p) && !deathOf(p)}[listQ.only];
  const cmp = new Intl.Collator().compare;
  const by = {name: (a, b) => cmp(a.surname || '~', b.surname || '~') || cmp(a.given, b.given), given: (a, b) => cmp(a.given || '~', b.given || '~') || cmp(a.surname, b.surname),
    born: (a, b) => (byYear(a) || 9e9) - (byYear(b) || 9e9), young: (a, b) => (byYear(b) || -9e9) - (byYear(a) || -9e9), age: (a, b) => yearsOf(b) - yearsOf(a)}[listQ.sort];
  const more = asked() ? askFilter() : () => true;
  return [...D.people.values()].filter(p => (!keys || keys.has(p.id)) && ok(p) && more(p)).sort(by);
}
export function listNow(tab){ // the rows of the other lists: what they lead to (data-attribute and key), name, second line, number
  const q = norm(listQ[tab]), hit = x => !q || norm(x).includes(q);
  if (tab === 'surnames') return [...surnameIndex()].filter(x => hit(x[0])).sort((x, y) => y[1].length - x[1].length || x[0].localeCompare(y[0]))
    .map(([s, ps]) => ({to: {'data-sur': s}, icon: TAG, name: s, sub: [yearsText(ps.map(byYear)), countBy(ps.map(p => countryOf(p.birth?.place))).slice(0, 2).map(x => x[0]).join(', ')], n: peopleText(ps.length)}));
  if (tab === 'places') return [...placeIndex().values()].filter(n => q ? hit(n.key) : !n.up).sort((x, y) => y.pids.size - x.pids.size)
    .map(n => ({to: {'data-place': n.key}, icon: PIN, name: n.name, sub: [n.up, yearsText(n.evs.map(x => x.e.date?.y))], n: peopleText(n.pids.size)}));
  return [...sourceIndex().values()].filter(s => hit(s.title + ' ' + (s.author || '') + ' ' + (s.publ || ''))).sort((x, y) => y.cites.length - x.cites.length)
    .map(s => ({to: {'data-src': s.id}, icon: BOOK, name: s.title, sub: [s.author, s.publ], n: t('browse.citations', {n: num(s.cites.length)}, s.cites.length)}));
}
// a list that was filtered or sorted anew starts at its top length again; the number is the key for its rows
export function restart(list){
  const round = ref(0); watch(list, () => { grown.delete(JSON.stringify(state.page)); round.value++; }); return round;
}
export const BOOK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 4h12v16H7.500A1.5 1.5 0 0 1 6 18.500zM6 17h12"/></svg>';
/* Which of the four branches (one for each grandparent of the home person, or of whom the page counts from, in the colours of the charts) someone belongs to, as bits.
   An ancestor belongs where the line goes through; others inherit it from their parents, so an uncle has two. 0: not related by blood */
let bitsMemo = null;
export function branchBits(id){
  const from = hub(); if (bitsMemo?.D !== D || bitsMemo.from !== from){
    bitsMemo = {D, from, m: new Map()};
    for (const [pid, o] of homeSlots().by) bitsMemo.m.set(pid, o.slots.reduce((b, s) => b | (s.g === 0 ? 15 : s.g === 1 ? (s.n === 2 ? 3 : 12) : 1 << branchOf(s) - 1), 0));
  }
  const m = bitsMemo.m; if (m.has(id)) return m.get(id); m.set(id, 0); // meanwhile, should someone be their own ancestor
  const f = parentFamily(P(id)), b = f ? [f.husb, f.wife].reduce((b, x) => b | (x && D.people.has(x) ? branchBits(x) : 0), 0) : 0; m.set(id, b); return b;
}
export const branchInfo = () => { const gens = homeSlots().gens; return [1, 2, 3, 4].map(i => { const s = gens[2]?.find(s => s.n === i + 3), role = t(`browse.role.${i}`); return {i, id: s?.pid, name: s ? P(s.pid).name : cap(role), role}; }); };
export const ofBranch = (ids, i) => [...ids].filter(id => i ? branchBits(id) & 1 << i - 1 : !branchBits(id));
// light people up in a chart, opening the branches that lead to them
export function lightUp(ids, label, most = 60){
  step(() => {
    state.page = null;
    if (prefs.view === 'tree' && ids.length <= most){
      let ex = copyExp(), n = 0; for (const id of ids) if (!cardEls.has(id)){ const k = kinship(id, state.root); if (k?.path && k.path.length <= 60){ ex = openPath(k.path, ex); n++; } }
      if (n){ state.exp = ex; render({anchor: state.root}); }
    }
    state.hl = {pids: new Set(ids), pairs: null, label}; applyHL();
    const seen = ids.filter(shows), to = prefs.view === 'tree' && seen.length && fitPids(seen); if (to) animateCam(to); else if (prefs.view === 'film') animateCam(fitFilm());
    if (seen.length < ids.length) toast(t('browse.seen', {n: num(seen.length), all: num(ids.length)}));
  });
}

export function init() {
  pageEl.addEventListener('click', e => { // a branch of a place, or of what is chosen on the map
    const b = e.target.closest('[data-branch]'); if (!b) return;
    const its = mapOn() ? mp.sel?.items : null, all = [...its ? new Set(its.flatMap(i => [...i.pids.keys()])) : placeIndex().get(state.page.key)?.pids || []], i = +b.dataset.branch, ids = i ? ofBranch(all, i) : all.filter(branchBits);
    const where = its ? its.length > 1 ? t('browse.nearby', {name: its[0].s.name, n: its.length - 1}, its.length - 1) : its[0].s.name : placeIndex().get(state.page.key).name; if (!ids.length) return;
    showIn(ids, t(i ? 'browse.litBranch' : 'browse.lit', {branch: i && branchInfo()[i - 1].name, where, people: peopleText(ids.length)}));
  });
}
