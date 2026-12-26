import { norm } from '../data/gedcom.js';
import { D, P, lifespan, shortPlace } from '../data/relations.js';
import { esc, q, results } from './dom.js';
import { avatar } from './photos.js';
import { goTo } from './navigation.js';
import { closeMenu } from './menu.js';
import { showQuick } from './quick.js';
import { searchLists } from '../pages/discover.js';
import { searchText } from '../pages/explorer.js';

/* ---------- search ---------- */
export let hits = [], sel = 0;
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
  hits = [...people.slice(0, 5), ...extra, ...searchText(toks, people.map(p => p.id)), ...people.slice(5)]; sel = 0;
  results.innerHTML = hits.length ? hits.map((p, i) => { const at = `class="res${p.open ? ' lst' : ` s-${p.sex}`}" role="option" data-i="${i}" aria-selected="${i === 0}"`;
    return p.open ? `<button ${at}><span class="av sm">${p.icon}</span><span class="t"><span class="n">${hl(p.name, toks)}</span><span class="y">${esc(p.sub)}</span></span></button>`
      : `<button ${at}>${avatar(p, 'sm')}<span class="t"><span class="n">${hl(p.name, toks)}</span><span class="y">${esc([lifespan(p), shortPlace(p.birth?.place)].filter(Boolean).join(' · '))}</span></span></button>`; }).join('')
    : `<div class="empty">Nothing matches “${esc(q.value)}”.</div>`;
  results.hidden = false;
}
export function choose(i){
  const p = hits[i]; if (!p) return;
  results.hidden = true; q.value = ''; q.blur();
  if (p.open) p.open(); else goTo(p.id);
}

// other modules change these through here: imports are read-only
export const setHits = (v) => (hits = v);
export const setSel = (v) => (sel = v);

export function init() {
  q.addEventListener('input', showResults);
  q.addEventListener('focus', () => showResults());
  q.addEventListener('click', () => { if (results.hidden) showResults(); });
  q.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){
      e.preventDefault(); if (!hits.length) return;
      sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length;
      results.querySelectorAll('.res').forEach((r, i) => r.setAttribute('aria-selected', i === sel));
      results.querySelector(`[data-i="${sel}"]`)?.scrollIntoView({block: 'nearest'});
    } else if (e.key === 'Enter'){ e.preventDefault(); choose(sel); }
    else if (e.key === 'Escape'){ q.value = ''; results.hidden = true; q.blur(); }
  });
  results.addEventListener('mousedown', e => e.preventDefault());
  results.addEventListener('click', e => { const r = e.target.closest('.res'); if (r) choose(+r.dataset.i); });
  document.addEventListener('click', e => { if (!e.target.closest('#searchBox')) results.hidden = true; if (!e.target.closest('.menu-wrap')) closeMenu(); });
}
