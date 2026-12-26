import { buildData, parseTree } from './gedcom.js';
import { D, P, childrenOf, parentFamily, setD, siblingsOf, spouseIn, F } from './relations.js';
import { $, prefs, savePrefs, state } from '../ui/dom.js';
import { goTo, render, shows } from '../ui/navigation.js';
import { renderPanel } from '../ui/panel.js';
import { connected, memo, refreshPage } from '../pages/pages.js';
import { setLensCache } from '../charts/lenses.js';
import { cardEls } from '../charts/tree.js';
import { dive, endDive } from '../charts/dive.js';
import { withData } from '../pages/compare.js';

/* =====================================================================
   Uncertain parents: named in the file, but not proven (p.maybe)
   Switched on (prefs.weak), the file is built again with them as parents, so every view shows them by itself;
   here is what the views need to draw them apart from the rest.
   ===================================================================== */
export const isWeak = (p, parentId) => p.maybe.some(m => m.id === parentId);
export const weakPair = (a, b) => isWeak(P(a), b) || isWeak(P(b), a);
const parentIds = p => { const f = parentFamily(p); return f ? [f.husb, f.wife].filter(Boolean) : []; };
// who is reached from the root when only steps count for which ok(child, parentId) is true: the direct line, and everyone related at all
export const reachedBy = ok => {
  const walk = next => { const seen = new Set([state.root]); for (const id of seen) for (const x of next(P(id))) seen.add(x); return seen; };
  const up = p => parentIds(p).filter(id => ok(p, id)), tied = p => up(p).length || !parentIds(p).length, down = p => childrenOf(p).filter(c => ok(c, p.id)).map(c => c.id), all = [walk(parentIds), walk(p => childrenOf(p).map(c => c.id))];
  return { line: new Set([...walk(up), ...walk(down)]), any: walk(p => [...up(p), ...down(p), ...p.fams.map(f => spouseIn(F(f), p.id)).filter(Boolean), ...tied(p) ? siblingsOf(p).filter(tied).map(s => s.id) : []]), direct: new Set([...all[0], ...all[1]]) };
};
export const hangs = (f, pid) => f.direct.has(pid) ? !f.line.has(pid) : !f.any.has(pid) && connected(state.root).has(pid); // not reached, though related
export const shaky = pid => !!D.weak && hangs(memo('firm:' + state.root, () => reachedBy((p, id) => !isWeak(p, id))), pid);

let plain = null;
export const plainData = () => { if (!prefs.weak || !D.weak) return D; if (plain?.of !== D) plain = { of: D, data: buildData(parseTree(state.text)) }; return plain.data; };
export const withPlain = fn => withData(plainData(), fn); // for what is handed on: book and poster never show anyone uncertain

export function setWeak(on){
  prefs.weak = on; savePrefs(); if (!D) return;
  setD(buildData(parseTree(state.text), on));
  // whoever had no parents until now shows them at once
  if (on) state.exp = { ...state.exp, up: new Set([...state.exp.up, ...[...cardEls.values()].filter(c => ['root', 'parent'].includes(c.n.rel) && P(c.pid).maybe.length).map(c => c.pid)]) };
  redraw(); syncWeak();
}
export function rebuild(){ if (!D) return; setD(buildData(parseTree(state.text), prefs.weak)); redraw(); }
function redraw(){ if (dive.on) endDive(true); state.hl = null; state.hover = null; setLensCache(null); render({ anchor: state.root }); if (!shows(state.focus)) goTo(state.focus); renderPanel(); refreshPage(); }
export function syncWeak(){ const b = $('#weakBtn'); b.hidden = !D?.weak; b.setAttribute('aria-pressed', !!prefs.weak); }

export function init(){ $('#weakBtn').onclick = () => setWeak(!prefs.weak); }
