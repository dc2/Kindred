import { reactive } from 'vue';
import { t } from '../i18n.js';
import { byYear } from '../charts/lenses.js';
import { lifeRange } from '../charts/timeline.js';
import { D, P, childrenOf, shortPlace } from '../data/relations.js';
import { state } from '../ui/dom.js';
import { branchInfo, ofBranch } from './browse.js';
import { countBy, memo, surnameIndex, yearsText } from './pages.js';

/* =====================================================================
   Branch list: one line per branch or surname, which opens to the names and people in it
   ===================================================================== */
export const brOpen = reactive(new Set()); // which lines are open, kept for Back
// the longest line of descent within a group
function generations(ids){
  const m = new Map(); const depth = id => { if (m.has(id)) return m.get(id); m.set(id, 1); const d = 1 + Math.max(0, ...childrenOf(P(id)).filter(c => ids.has(c.id)).map(c => depth(c.id))); m.set(id, d); return d; };
  let most = 0; for (const id of ids) most = Math.max(most, depth(id)); return most;
}
// where most of the oldest, the middle and the youngest third were born
function wayOf(ps){
  const l = ps.filter(p => byYear(p) && p.birth?.place).map(p => shortPlace(p.birth.place)), k = l.length < 6 ? Math.min(2, l.length) : 3, out = [];
  for (let i = 0; i < k; i++){ const top = countBy(l.slice(Math.round(i * l.length / k), Math.round((i + 1) * l.length / k)))[0]?.[0]; if (top && out.at(-1) !== top) out.push(top); }
  return out;
}
export function groupOf(key, name, people, more){
  const ps = [...people].sort((a, b) => (byYear(a) ?? 9e9) - (byYear(b) ?? 9e9)), rs = ps.map(lifeRange).filter(Boolean);
  return {key, name, ps, n: ps.length, gens: generations(new Set(ps.map(p => p.id))), years: yearsText(ps.map(byYear)), span: rs.length ? [Math.min(...rs.map(r => r.s)), Math.max(...rs.map(r => r.e))] : null, way: wayOf(ps), ...more};
}
export const nameGroups = (people, pre) => { const m = new Map(); for (const p of people){ const k = p.surname || ''; m.has(k) ? m.get(k).push(p) : m.set(k, [p]); } return [...m].map(([k, ps]) => groupOf(`${pre}/${k}`, k || t('branches.noName'), ps, {sur: k})).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)); };
export const branchList = by => memo(`branches:${by || ''}${state.home}`, () => {
  if (by) return nameGroups([...surnameIndex().values()].flat(), 'n');
  const info = branchInfo();
  return [1, 2, 3, 4, 0].flatMap(i => { const ps = ofBranch(D.people.keys(), i).map(P); return ps.length ? [groupOf(`b${i}`, i ? info[i - 1].name : t('branches.rest'), ps, {branch: i, role: i ? info[i - 1].role : t('branches.restHint')})] : []; });
});
