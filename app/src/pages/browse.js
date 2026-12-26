import { ageBetween, norm } from '../data/gedcom.js';
import { D, P, lifespan, parentFamily, shortPlace } from '../data/relations.js';
import { $, esc, pageEl, prefs, state } from '../ui/dom.js';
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
import { cap, plink } from '../data/story.js';
import { quick } from '../ui/quick.js';
import { homeSlots } from './lines.js';
import {
  PAGE_TABS, birthOf, countBy, deathOf, firstName, histogram, hub, placeIndex, placeKey, placeParts, plural, rowsHTML, sourceIndex, surnameIndex,
  watchMore, yearsText,
} from './pages.js';
import { PIN, TAG, closeBtn } from './profile.js';
import { startPage } from './discover.js';
import { fitFilm } from '../charts/lights.js';
import { patternsPage } from './patterns.js';
import { ASK0, ask, askD, askFilter, askHTML, asked, filePage, findPage, setAskD, setFound } from './explorer.js';
import { gmapsBtn, mapHTML, mapOn, mp, placeFix } from './map.js';

/* ---------- browse ---------- */
export const listQ = {people: '', surnames: '', places: '', sources: '', sort: {name: 1, given: 1, born: 1, young: 1, age: 1}[prefs.sort] ? prefs.sort : 'name', only: ''};
const FILTERS = {'': 'Everyone', anc: 'Ancestors of the home person', star: 'Starred', living: 'Possibly living', nodates: 'Without any dates'};
const SORTS = {name: 'Surname', given: 'Given name', born: 'Oldest first', young: 'Youngest first', age: 'Longest life'};
export const personRow = (p, extra) => `<button class="row s-${p.sex}" data-go="${esc(p.id)}">${avatar(p, 'sm')}<span class="a"><b>${esc(p.name)}</b><small>${esc(lifespan(p) || 'no dates')}</small></span><span class="b">${esc(extra ?? shortPlace(p.birth?.place))}</span></button>`;
const linkRow = (attr, key, icon, name, sub, right) => `<button class="row" data-${attr}="${esc(key)}"><span class="av sm">${icon}</span><span class="a"><b>${esc(name)}</b><small>${esc(sub)}</small></span><span class="b">${esc(right)}</span></button>`;
const listBox = (tab, hint, extra = '') => `<div class="lh"><input type="search" id="listQ" data-tab="${tab}" value="${esc(listQ[tab])}" placeholder="${hint}" aria-label="${hint}" autocomplete="off" spellcheck="false">${extra}</div><div class="rows" id="rows"></div>`;
export function browseHTML(g){
  if (askD !== D){ setAskD(D); Object.assign(ask, ASK0); listQ.people = listQ.surnames = listQ.places = listQ.sources = listQ.only = ''; } // another file, another question
  const n = {people: D.people.size, surnames: surnameIndex().size, places: placeIndex().size, sources: sourceIndex().size};
  const body = g.tab === 'map' ? mapHTML(g.key) : g.key != null ? (g.tab === 'find' ? findPage(g.key) : g.tab === 'surnames' ? surnamePage(g.key) : g.tab === 'places' ? placePage(g.key) : sourcePage(g.key)) : g.tab === 'start' ? startPage() : g.tab === 'patterns' ? patternsPage() : g.tab === 'file' ? filePage()
    : g.tab === 'people' ? listBox('people', 'Filter by name, place or year', `<select id="onlySel" aria-label="Show">${Object.entries(FILTERS).map(([v, l]) => `<option value="${v}"${v === listQ.only ? ' selected' : ''}>${l}</option>`).join('')}</select><select id="sortSel" aria-label="Sort by">${Object.entries(SORTS).map(([v, l]) => `<option value="${v}"${v === listQ.sort ? ' selected' : ''}>${l}</option>`).join('')}</select><span class="hint" id="listN"></span>`).replace('<div class="rows" id="rows">', () => askHTML() + '<div class="rows" id="rows">')
    : listBox(g.tab, `Filter ${g.tab}`).replace('<div class="rows" id="rows"></div>', () => `<div class="rows" id="rows">${listRows(g.tab)}</div>`);
  if (g.tab === 'map') return body; // the map is a view of its own and takes all the room
  return `<nav class="pnav top"><div class="wrap"><div class="chips tabs">${Object.entries(PAGE_TABS).map(([t, l]) => `<button data-tab="${t}" aria-current="${t === g.tab}">${l}${n[t] != null ? ` <i>${n[t].toLocaleString()}</i>` : ''}</button>`).join('')}</div>${closeBtn()}</div></nav><div class="wrap body">${body}</div>`;
}
export function drawPeople(){
  const anc = listQ.only === 'anc' ? ancestorsDist(state.home) : null, NOW = new Date().getFullYear(), toks = norm(listQ.people).split(/[\s,]+/).filter(Boolean);
  const keys = toks.length ? new Set(D.index.filter(e => toks.every(t => e.key.includes(t))).map(e => e.id)) : null;
  const ok = {'': () => true, anc: p => anc.has(p.id) && p.id !== state.home, star: p => quick.isStar(p.id), living: p => !p.deceased && (byYear(p) || 0) > NOW - 105, nodates: p => !birthOf(p) && !deathOf(p)}[listQ.only];
  const lenOf = p => ageBetween(p.birth?.date, p.death?.date)?.y ?? -1, cmp = new Intl.Collator().compare;
  const by = {name: (a, b) => cmp(a.surname || '~', b.surname || '~') || cmp(a.given, b.given), given: (a, b) => cmp(a.given || '~', b.given || '~') || cmp(a.surname, b.surname),
    born: (a, b) => (byYear(a) || 9e9) - (byYear(b) || 9e9), young: (a, b) => (byYear(b) || -9e9) - (byYear(a) || -9e9), age: (a, b) => lenOf(b) - lenOf(a)}[listQ.sort];
  const more = asked() ? askFilter() : () => true, list = setFound([...D.people.values()].filter(p => (!keys || keys.has(p.id)) && ok(p) && more(p)).sort(by));
  $('[data-found=clear]').hidden = !asked() && !listQ.people && !listQ.only;
  $('#rows').innerHTML = list.length ? rowsHTML(list, p => personRow(p, listQ.sort === 'age' && lenOf(p) >= 0 ? `${lenOf(p)} years` : undefined)) : '<p class="missing">No one matches.</p>';
  $('#listN').textContent = plural(list.length, 'person', 'people'); watchMore();
}
export function listRows(tab){
  const t = norm(listQ[tab]), hit = x => !t || norm(x).includes(t);
  if (tab === 'surnames'){
    const a = [...surnameIndex()].filter(x => hit(x[0])).sort((x, y) => y[1].length - x[1].length || x[0].localeCompare(y[0]));
    return a.length ? rowsHTML(a, ([s, ps]) => linkRow('sur', s, TAG, s, [yearsText(ps.map(byYear)), countBy(ps.map(p => countryOf(p.birth?.place))).slice(0, 2).map(x => x[0]).join(', ')].filter(Boolean).join(' · '), plural(ps.length, 'person', 'people'))) : '<p class="missing">No surname matches.</p>';
  }
  if (tab === 'places'){
    const idx = placeIndex(), a = [...idx.values()].filter(n => t ? hit(n.key) : !n.up).sort((x, y) => y.pids.size - x.pids.size);
    return (t ? '' : '<p class="hint">Countries first. Open one to see its regions and towns.</p>') + (a.length ? rowsHTML(a, placeRow) : '<p class="missing">No place matches.</p>');
  }
  const a = [...sourceIndex().values()].filter(s => hit(s.title + ' ' + (s.author || '') + ' ' + (s.publ || ''))).sort((x, y) => y.cites.length - x.cites.length);
  return a.length ? rowsHTML(a, s => linkRow('src', s.id, BOOK, s.title, [s.author, s.publ].filter(Boolean).join(' · '), plural(s.cites.length, 'citation'))) : '<p class="missing">No sources in this file.</p>';
}
export const BOOK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 4h12v16H7.500A1.5 1.5 0 0 1 6 18.500zM6 17h12"/></svg>';
const placeRow = n => linkRow('place', n.key, PIN, n.name, [n.up, yearsText(n.evs.map(x => x.e.date?.y))].filter(Boolean).join(' · '), plural(n.pids.size, 'person', 'people'));
const crumbTo = (tab, label, html = '') => `<p class="bc"><button class="link" data-tab="${tab}">${label}</button>${html}</p>`;
function surnamePage(s){
  const ps = (surnameIndex().get(s) || []).slice().sort((a, b) => (byYear(a) || 9e9) - (byYear(b) || 9e9)), first = ps.find(byYear);
  const places = countBy(ps.map(p => p.birth?.place && placeKey(p.birth.place))).slice(0, 8), given = countBy(ps.map(p => p.given && firstName(p))).slice(0, 8), anc = ancestorsDist(state.home), mine = ps.filter(p => anc.has(p.id) && p.id !== state.home);
  return `${crumbTo('surnames', 'Surnames')}<h1>${esc(s)}</h1><p class="lead">${plural(ps.length, 'person', 'people')}${first ? `, from ${plink(first)} (${esc(lifespan(first))}) onward` : ''}. ${mine.length ? `${plural(mine.length, 'is', 'are')} direct ancestor${mine.length > 1 ? 's' : ''} of ${esc(firstName(P(state.home)))}.` : ''}</p>${histogram(ps.map(byYear), 'birth')}
    <div class="two even"><div><h3>Birthplaces</h3><div class="tags">${places.map(([k, n]) => `<button data-place="${esc(k)}">${esc(shortPlace(k))} <i>${n}</i></button>`).join('') || '<span class="missing">None recorded.</span>'}</div></div><div><h3>Given names</h3><div class="tags">${given.map(([k, n]) => `<span>${esc(k)} <i>${n}</i></span>`).join('')}</div></div></div>
    <h3>Everyone, oldest first</h3><div class="rows">${rowsHTML(ps, p => personRow(p))}</div>`;
}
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
export const branchInfo = () => { const gens = homeSlots().gens; return [1, 2, 3, 4].map(i => { const s = gens[2]?.find(s => s.n === i + 3); return {i, id: s?.pid, name: s ? P(s.pid).name : cap(['father’s father', 'father’s mother', 'mother’s father', 'mother’s mother'][i - 1]), role: ['father’s father', 'father’s mother', 'mother’s father', 'mother’s mother'][i - 1]}; }); };
export const ofBranch = (ids, i) => [...ids].filter(id => i ? branchBits(id) & 1 << i - 1 : !branchBits(id));
export function branchesHTML(ids){ // ids: everyone from somewhere
  const all = [...ids], slots = homeSlots().by, rows = branchInfo().map(b => { const l = ofBranch(all, b.i); return {...b, n: l.length, anc: l.filter(id => slots.has(id) && id !== hub()).length}; }).filter(b => b.n).sort((a, b) => b.n - a.n), none = ofBranch(all, 0).length;
  return `<h3>Branches of ${esc(firstName(P(hub())))}’s tree</h3>${rows.length ? `<div class="brs">${rows.map(b => `<button data-branch="${b.i}" style="--c:var(--b${b.i});--w:${(b.n / all.length * 100).toFixed(1)}%" title="Show them in the tree"><i></i><b>${esc(b.name)}${b.id ? ` <small>${b.role}</small>` : ''}</b><span>${b.n.toLocaleString()}</span><u></u></button>`).join('')}</div>` : ''}<p class="hint">${rows.length ? `${plural(all.filter(id => slots.has(id) && id !== hub()).length, 'direct ancestor')}${none ? `, ${none.toLocaleString()} not related by blood` : ''}. <button class="link" data-branch="all">Show all in the tree</button>` : 'No one here is related by blood.'}</p>`;
}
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
    if (seen.length < ids.length) toast(`${seen.length.toLocaleString()} of ${ids.length.toLocaleString()} are in this chart. Lights shows everyone with dates.`);
  });
}

function placePage(key){
  const n = placeIndex().get(key); if (!n) return `${crumbTo('places', 'Places')}<h1>${esc(key)}</h1><p class="missing">Nothing recorded here.</p>`;
  const up = []; for (let u = n.up; u; u = placeIndex().get(u).up) up.unshift(u);
  const kids = [...n.kids].map(k => placeIndex().get(k)).sort((a, b) => b.pids.size - a.pids.size), sur = countBy([...n.pids].map(id => P(id).surname)).slice(0, 10);
  const evs = n.evs.slice().sort((a, b) => (a.e.date?.sort ?? 9e9) - (b.e.date?.sort ?? 9e9));
  return `${crumbTo('places', 'Places', up.map(u => ` › <button class="link" data-place="${esc(u)}">${esc(placeIndex().get(u).name)}</button>`).join(''))}<h1>${esc(n.name)}</h1><p class="lead">${plural(n.pids.size, 'person', 'people')} and ${plural(n.evs.length, 'event')}${yearsText(n.evs.map(x => x.e.date?.y)) ? `, ${yearsText(n.evs.map(x => x.e.date?.y))}` : ''}.</p>${n.evs.some(x => placeFix().fix.has(placeKey(x.e.place))) ? `<div class="pa"><button class="btn sm" data-map="l:${esc(key)}">Show on the map</button>${gmapsBtn(key)}</div>` : ''}${histogram(n.evs.map(x => x.e.date?.y), 'event')}
    ${branchesHTML(n.pids)}
    ${kids.length ? `<h3>Within ${esc(n.name)}</h3><div class="tags">${kids.slice(0, 40).map(k => `<button data-place="${esc(k.key)}">${esc(k.name)} <i>${k.pids.size}</i></button>`).join('')}</div>` : ''}
    <h3>Families here</h3><div class="tags">${sur.map(([s, c]) => `<button data-sur="${esc(s)}">${esc(s)} <i>${c}</i></button>`).join('')}</div>
    <h3>What happened here</h3><div class="rows">${rowsHTML(evs, x => { const p = P(x.pid), q2 = x.pid2 && P(x.pid2); return `<button class="row ev-row s-${p.sex}" data-go="${esc(p.id)}"><span class="w">${esc(x.e.date?.text || 'undated')}</span><span class="a"><b>${esc(p.name)}${q2 ? ` and ${esc(q2.name)}` : ''}</b><small>${esc(x.e.label)}${x.e.value ? `: ${esc(x.e.value)}` : ''}</small></span><span class="b">${kids.length ? esc(placeParts(x.e.place)[0]) : ''}</span></button>`; })}</div>`;
}
function sourcePage(id){
  const s = sourceIndex().get(id); if (!s) return `${crumbTo('sources', 'Sources')}<p class="missing">This source is not in the file.</p>`;
  const cites = s.cites.slice().sort((a, b) => (byYear(P(a.pid)) || 9e9) - (byYear(P(b.pid)) || 9e9));
  return `${crumbTo('sources', 'Sources')}<h1>${esc(s.title)}</h1><p class="lead">${esc([s.author, s.publ].filter(Boolean).join('. '))}</p><p class="hint">Cited ${plural(cites.length, 'time')} for ${plural(new Set(cites.map(c => c.pid)).size, 'person', 'people')}.</p>
    <div class="rows">${rowsHTML(cites, c => personRow(P(c.pid), [c.what, c.page].filter(Boolean).join(' · ')))}</div>`;
}

export function init() {
  pageEl.addEventListener('click', e => { // a branch of a place, or of what is chosen on the map
    const b = e.target.closest('[data-branch]'); if (!b) return;
    const its = mapOn() ? mp.sel?.items : null, all = [...its ? new Set(its.flatMap(i => [...i.pids.keys()])) : placeIndex().get(state.page.key)?.pids || []], i = +b.dataset.branch, ids = i ? ofBranch(all, i) : all.filter(branchBits);
    const where = its ? its.length > 1 ? `${its[0].s.name} and ${plural(its.length - 1, 'place')} nearby` : its[0].s.name : placeIndex().get(state.page.key).name; if (!ids.length) return;
    showIn(ids, `${i ? branchInfo()[i - 1].name + ', ' : ''}${where}: ${plural(ids.length, 'person', 'people')}`);
  });
}
