import { D } from '../data/relations.js';
import { hitFilmLine } from '../charts/lights.js';
import { hitAt } from '../charts/surface.js';
import { hitTreeLine } from '../charts/tree.js';
import { mapHit, mp } from '../pages/map.js';
import { openBrowse, openProfile } from '../pages/pages.js';
import { dlg, prefs, stage, state } from './dom.js';
import { select } from './navigation.js';
import { setPanel } from './panel.js';

/* =====================================================================
   Double click: the same everywhere. It selects, and what was selected already opens: a person's profile, or the page of a place or surname
   ===================================================================== */
let first = null; // what the first of the two clicks met, before it changed anything
const person = (id, more) => D.people.has(id) ? {id, on: id === state.focus, ...more} : null;
function meets(e){
  if (!D) return null; const near = s => e.target.closest(s);
  const d = near('[data-go],[data-profile],[data-godnet],[data-godname],[data-place],[data-sur],[data-src],.res[data-i]')?.dataset;
  if (d) return d.godname ? {sur: d.godname, on: d.godname === state.page?.key} : person(d.go || d.profile || d.godnet, d.godnet && {on: d.godnet === state.page?.id}) || {}; // the others open with one click; the second must not meet what lies there then
  if (near('button:not(.pb-id),a,input,select,label,summary')) return null;
  if (near('.ph,.pb-id')) return person(state.focus);
  if (e.target.id === 'mapCv'){ const q = !state.page.film && mapHit(e), s = q && q.items.length === 1 && q.items[0].s; return s ? {place: s.key, on: mp.sel?.items.length === 1 && mp.sel.items[0].s === s} : null; }
  const own = near('[data-pid]'); if (own) return person(own.dataset.pid);
  if (!stage.contains(e.target) || near('.ctl,.welcome,.rail,.genhead,.hlpill')) return null;
  const hit = hitAt(e); if (hit) return person(hit.pid);
  const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, id = prefs.view === 'tree' ? hitTreeLine(x, y) : prefs.view === 'film' ? hitFilmLine(x, y) : null;
  return id ? person(id, {line: true}) : null; // a line is the step from someone to the parents
}

export function init(){
  document.addEventListener('mousedown', e => { if (e.detail < 2){ first = e.button ? null : meets(e); if (first) first.panel = prefs.panel; } }, true);
  document.addEventListener('click', e => { if (e.detail > 1 && first){ e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener('dblclick', e => {
    const f = first; if (!f) return; e.stopPropagation(); e.preventDefault();
    if (!f.on){ if (f.line) select(f.id); return; }
    if (f.id){ if (prefs.panel !== f.panel) setPanel(f.panel); if (dlg.open) dlg.close(); openProfile(f.id); } else openBrowse(f.sur ? 'surnames' : 'places', f.sur || f.place);
  }, true);
}
