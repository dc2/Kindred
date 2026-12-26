import { createApp, shallowReactive } from 'vue';
import SearchResults from '../components/SearchResults.vue';
import { i18n, t } from '../i18n.js';
import { norm } from '../data/gedcom.js';
import { D, P, lifespan, shortPlace } from '../data/relations.js';
import { esc, q, results } from './dom.js';
import { goTo } from './navigation.js';
import { closeMenu } from './menu.js';
import { showQuick } from './quick.js';
import { searchLists } from '../pages/discover.js';
import { searchText } from '../pages/explorer.js';

/* ---------- search ---------- */
export const hits = shallowReactive([]); // people, and other things that open something
export const look = shallowReactive({sel: 0, toks: [], heads: {}, empty: '', subs: []}); // heads: titles by the number of the hit they stand above; subs: the second line of every hit
export function search(text){
  const toks = norm(text).split(/[\s,]+/).filter(Boolean);
  if (!toks.length) return [];
  const out = [];
  for (const e of D.index){
    let score = 0, ok = true;
    for (const t of toks){
      const i = e.key.indexOf(t);
      if (i < 0){ ok = false; break; }
      score += (i === 0 || /[\s\-(]/.test(e.key[i - 1])) ? 3 : 1;
      if (e.name.startsWith(t)) score += 1;
    }
    if (ok) out.push({score, id: e.id});
  }
  out.sort((a, b) => b.score - a.score || P(a.id).name.localeCompare(P(b.id).name));
  return out.slice(0, 60).map(x => P(x.id));
}
export function hl(text, toks){
  let h = esc(text);
  for (const t of toks){
    if (t.length < 2) continue;
    const n = norm(text), i = n.indexOf(t);
    if (i >= 0 && n.length === text.length) return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + t.length)) + '</mark>' + esc(text.slice(i + t.length));
  }
  return h;
}
export function showResults(){
  const toks = norm(q.value).split(/[\s,]+/).filter(Boolean);
  if (!q.value.trim()){ if (D) showQuick(); else results.hidden = true; return; }
  const people = search(q.value), extra = searchLists(toks);
  show([...people.slice(0, 5), ...extra, ...searchText(toks, people.map(p => p.id)), ...people.slice(5)], {toks, empty: t('search.nothing', {text: q.value}), note: p => [lifespan(p), shortPlace(p.birth?.place)].filter(Boolean).join(' · ')});
}
export function show(list, {note, empty, toks = [], heads = {}}){ // note: the second line for a person
  hits.splice(0, Infinity, ...list); Object.assign(look, {sel: 0, toks, heads, empty, subs: list.map(x => x.open ? x.sub : note(x))}); results.hidden = false; results.scrollTop = 0;
}
export function choose(i){
  const p = hits[i]; if (!p) return;
  results.hidden = true; q.value = ''; q.blur();
  if (p.open) p.open(); else goTo(p.id);
}

export function init() {
  createApp(SearchResults).use(i18n).mount(results);
  q.addEventListener('input', showResults);
  q.addEventListener('focus', () => showResults());
  q.addEventListener('click', () => { if (results.hidden) showResults(); });
  q.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){
      e.preventDefault(); if (!hits.length) return;
      look.sel = (look.sel + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length;
      results.querySelector(`[data-i="${look.sel}"]`)?.scrollIntoView({block: 'nearest'});
    } else if (e.key === 'Enter'){ e.preventDefault(); choose(look.sel); }
    else if (e.key === 'Escape'){ q.value = ''; results.hidden = true; q.blur(); }
  });
  results.addEventListener('mousedown', e => e.preventDefault());
  results.addEventListener('click', e => { const r = e.target.closest('.res'); if (r) choose(+r.dataset.i); });
  document.addEventListener('click', e => { if (!e.target.closest('#searchBox')) results.hidden = true; if (!e.target.closest('.menu-wrap')) closeMenu(); });
}
