import { num, t } from '../i18n.js';
import { D, F, P, childrenOf, fatherOf, motherOf, siblingsOf, spouseIn } from '../data/relations.js';
import { state } from '../ui/dom.js';
import { step } from '../ui/steps.js';
import { ancestorsDist, kinship } from '../data/kinship.js';
import { lifeRange } from '../charts/timeline.js';
import { cap } from '../data/story.js';
import { firstName, memo } from './pages.js';

/* =====================================================================
   Chain of hands — from the home person back through people who could have known each other
   ===================================================================== */
export const KNOWN_AGE = 5; // old enough to remember someone
// close relatives: these can be expected to have met if they lived at the same time
function closeKin(p){
  const out = new Set(), add = x => { if (x && x.id !== p.id) out.add(x.id); }, par = x => [fatherOf(x), motherOf(x)].filter(Boolean);
  let up = [p]; for (let i = 0; i < 3; i++){ up = up.flatMap(par); up.forEach(add); if (i < 2) up.forEach(x => siblingsOf(x).forEach(add)); }
  let down = [p]; for (let i = 0; i < 3; i++){ down = down.flatMap(childrenOf); down.forEach(add); }
  const sib = siblingsOf(p); sib.forEach(add); const nib = sib.flatMap(childrenOf); nib.forEach(add); nib.flatMap(childrenOf).forEach(add);
  for (const fid of p.fams){ const s = spouseIn(F(fid), p.id); if (s){ add(P(s)); par(P(s)).forEach(add); } }
  for (const c of childrenOf(p)) for (const fid of c.fams){ const s = spouseIn(F(fid), c.id); if (s) add(P(s)); }
  return out;
}
const sureLife = p => { const r = lifeRange(p); return r && !r.estS && !r.estE ? r : null; };
// the chain starts with the home person, or without dates (often left out for the living) with the closest ancestor who has them
export const chainStart = () => memo('chain0:' + state.home, () => sureLife(P(state.home)) ? state.home : [...ancestorsDist(state.home)].filter(([id]) => sureLife(P(id))).sort((a, b) => a[1].d - b[1].d || sureLife(P(b[0])).s - sureLife(P(a[0])).s)[0]?.[0] || state.home);
// fewest hands from there to everyone else; among equals the chain whose shortest acquaintance is longest
export const handsFromHome = () => memo('hands:' + state.home, () => {
  const from = chainStart(), m = new Map([[from, {d: 0, prev: null, low: Infinity}]]); let gen = sureLife(P(from)) ? [from] : [];
  for (let d = 1; gen.length; d++){
    const next = new Set();
    for (const id of gen){
      const a = sureLife(P(id)), low = m.get(id).low;
      for (const o of closeKin(P(id))){
        const b = sureLife(P(o)); if (!b) continue;
        const both = Math.min(a.e, b.e) - Math.max(a.s, b.s); if (both < KNOWN_AGE) continue;
        const v = Math.min(low, both), old = m.get(o);
        if (!old || (old.d === d && v > old.low)){ m.set(o, {d, prev: id, low: v}); next.add(o); }
      }
    }
    gen = [...next];
  }
  return m;
});
// the earliest-born person each number of hands can reach
export const handSteps = () => memo('steps:' + state.home, () => {
  const best = []; for (const [id, v] of handsFromHome()){ const y = sureLife(P(id))?.s; if (v.d && (!best[v.d] || y < best[v.d].y)) best[v.d] = {d: v.d, id, y}; }
  let low = Infinity; return best.filter(b => b && b.y < low && (low = b.y));
});
export function openChain(pid){ if (D) step(() => { state.page = {k: 'chain', id: pid || handSteps().at(-1)?.id || chainStart()}; }); }
// the chain from there to someone, on one time scale; path is empty when the dates do not lead there
export function chainOf(id){
  const m = handsFromHome(), path = []; for (let x = m.has(id) ? id : null; x; x = m.get(x).prev) path.unshift(P(x));
  if (path.length < 2) return {path, links: [], ticks: []};
  const rs = path.map(sureLife), a = Math.min(...rs.map(r => r.s)), b = Math.max(...rs.map(r => r.e)), w = Math.max(1, b - a), X = y => `${((y - a) / w * 100).toFixed(2)}%`;
  const st = b - a > 260 ? 100 : b - a > 110 ? 50 : 20, ticks = []; for (let y = Math.ceil(a / st) * st; y <= b; y += st) ticks.push({y, left: X(y)});
  const links = path.map((p, i) => {
    const r = rs[i], life = {left: X(r.s), width: `${Math.max(.6, (r.e - r.s) / w * 100).toFixed(2)}%`}, q = path[i + 1], o = rs[i + 1]; if (!q) return {p, life};
    const s = Math.max(r.s, o.s), e = Math.min(r.e, o.e), [young, old] = r.s > o.s ? [[p, r], [q, o]] : [[q, o], [p, r]], both = old[1].open && young[1].open;
    const note = both || old[1].e > young[1].e ? t(both ? 'chain.sharedSoFar' : 'chain.shared', {n: num(e - s)}, e - s) : t('chain.when', {young: firstName(young[0]), n: old[1].e - young[1].s, old: firstName(old[0]), year: old[1].e}, old[1].e - young[1].s);
    return {p, life, band: {left: X(s), width: X(a + e - s)}, rel: cap(kinship(q.id, p.id).label), note};
  });
  return {path, links, ticks, from: a};
}
