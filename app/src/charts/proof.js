import { t } from '../i18n.js';
import { F, P, hasParents, parentFamily } from '../data/relations.js';
import { hangs, isWeak, reachedBy } from '../data/weak.js';
import { $, prefs, savePrefs, state } from '../ui/dom.js';
import { render } from '../ui/navigation.js';
import { memo } from '../pages/pages.js';
import { livingPeople } from '../pages/share.js';

/* =====================================================================
   How well the steps between people are sourced
   This says what the file cites, not what is true.
   ===================================================================== */
/* The step from a person to the parents. 2: a source or a scan for the birth or christening; 1: only for something else about the person or the parents' family, or a birth source the file itself calls doubtful; 0: nothing. */
export const LINK_DASH = [[1, 5], [8, 6], []];
export const cited = e => e.sources.length || e.docs.length;
export function linkGrade(p){
  const m = memo('linkGrade', () => new Map()); if (m.has(p.id)) return m.get(p.id); const f = parentFamily(p);
  if (f && (isWeak(p, f.husb) || isWeak(p, f.wife))){ m.set(p.id, 0); return 0; }
  const g = p.events.some(e => ['BIRT', 'CHR', 'BAPM'].includes(e.tag) && cited(e) && !e.weak) ? 2 : p.sources.length || p.docs.length || p.events.some(cited) || f && (f.sources.length || f.events.some(e => e.sources.length)) ? 1 : 0; m.set(p.id, g); return g;
}
export const linkKey = p => hasParents(p) ? 'ln:' + linkGrade(p) : '', linkLegend = () => [2, 1, 0].map(g => ({key: 'ln:' + g, label: t(`chart.link.${g}`), title: t(`chart.linkHint.${g}`), dash: LINK_DASH[g].join(' ')}));

/* Every step of a way from one person to another: how well it is sourced, and whom one would have to look up. For a couple the wedding counts, for siblings the weaker of their two births. */
export function pathSteps(path){
  return path.slice(1).map((b, i) => {
    const a = path[i], [p, q] = [P(a), P(b)], childOf = (x, id) => (f => f && (f.husb === id || f.wife === id))(parentFamily(x));
    if (childOf(p, b)) return {who: [a], grade: linkGrade(p)}; if (childOf(q, a)) return {who: [b], grade: linkGrade(q)};
    if (parentFamily(p) && parentFamily(p) === parentFamily(q)){ const w = linkGrade(p) <= linkGrade(q) ? p : q; return {who: [w.id], grade: linkGrade(w)}; }
    const f = p.fams.map(F).find(x => x.husb === b || x.wife === b); return {who: [a, b], couple: true, grade: f.events.some(e => e.tag === 'MARR' && cited(e) && !e.weak) ? 2 : f.sources.length || f.events.some(cited) ? 1 : 0};
  });
}

/* The Sources layer: lines in the tree, the fan and the pedigree are drawn as well as they are sourced. Whoever is reached from the person in the middle only by a step without a source has a dashed edge.
   Living people know who their parents are and are rarely sourced: a missing source there does not count against everyone behind them. */
export const proofOn = () => !!prefs.proof && ['tree', 'fan', 'ped'].includes(prefs.view);
export const bare = pid => proofOn() && hangs(memo('proven:' + state.root, () => (living => reachedBy(p => linkGrade(p) > 0 || living.has(p.id) && !p.maybe.length))(livingPeople())), pid);

export function init(){ $('#proofBtn').onclick = () => { prefs.proof = !prefs.proof; savePrefs(); if (state.hl?.lk?.startsWith('ln:')) state.hl = null; render({instant: true}); }; }
