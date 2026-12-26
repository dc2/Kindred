import { D } from '../data/relations.js';
import { hitAt, lineAt } from '../charts/surface.js';
import { mapHit } from '../pages/map.js';
import { openBrowse, openProfile } from '../pages/pages.js';
import { dlg, prefs, stage, state } from './dom.js';
import { setPanel } from './panel.js';

/* =====================================================================
   One click selects, a double click opens, the same everywhere: a person's profile, or the page of a place or surname
   ===================================================================== */
let first = null; // what the first of the two clicks met, before it changed anything
const person = id => D.people.has(id) ? {id} : null;
function meets(e){
  if (!D) return null; const near = s => e.target.closest(s);
  const d = near('[data-go],[data-profile],[data-godnet],[data-godname],[data-place],[data-sur],[data-src],.res[data-i]')?.dataset;
  if (d) return d.godname ? {sur: d.godname} : person(d.go || d.profile || d.godnet) || {}; // the others open with one click; the second must not meet what lies there then
  if (near('button:not(.pb-id),a,input,select,label,summary')) return null;
  if (near('.ph,.pb-id')) return person(state.focus);
  if (e.target.id === 'mapCv'){ const q = !state.page.film && mapHit(e), s = q && q.items.length === 1 && q.items[0].s; return s ? {place: s.key} : null; }
  const own = near('[data-pid]'); if (own) return person(own.dataset.pid);
  if (!stage.contains(e.target) || near('.ctl,.welcome,.rail,.genhead,.hlpill')) return null;
  const hit = hitAt(e); if (hit) return person(hit.pid);
  const id = lineAt(e); return id ? person(id) : null;
}

export function init(){
  document.addEventListener('mousedown', e => { if (e.detail < 2){ first = e.button ? null : meets(e); if (first) first.panel = prefs.panel; } }, true);
  document.addEventListener('click', e => { if (e.detail > 1 && first){ e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener('dblclick', e => {
    const f = first; if (!f) return; e.stopPropagation(); e.preventDefault();
    if (f.id){ if (prefs.panel !== f.panel) setPanel(f.panel); if (dlg.open) dlg.close(); openProfile(f.id); } else if (f.sur || f.place) openBrowse(f.sur ? 'surnames' : 'places', f.sur || f.place);
  }, true);
}
