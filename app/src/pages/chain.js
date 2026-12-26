import { D, F, P, childrenOf, fatherOf, lifespan, motherOf, siblingsOf, spouseIn } from '../data/relations.js';
import { esc, state } from '../ui/dom.js';
import { step } from '../ui/steps.js';
import { ancestorsDist, kinship } from '../data/kinship.js';
import { lifeRange } from '../charts/timeline.js';
import { cap, numw, plink } from '../data/story.js';
import { firstName, memo, plural } from './pages.js';
import { closeBtn, fcard } from './profile.js';

/* =====================================================================
   Chain of hands — from the home person back through people who could have known each other
   ===================================================================== */
const KNOWN_AGE = 5; // old enough to remember someone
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
const CHAIN_WHAT = 'How few people stand between you and the distant past? Someone you knew had once met someone much older, who had met someone older still. This page finds the shortest such line in your family.';
export function chainHTML(id){
  const m = handsFromHome(), hp = P(chainStart()), me = P(state.home), hn = esc(firstName(hp)), steps = handSteps(), t = P(id);
  const top = body => `<nav class="pnav top"><div class="wrap"><div class="chips"><b class="pt">Chain of hands</b></div>${closeBtn()}</div></nav><div class="wrap body">${body}</div>`;
  if (!steps.length) return top(`<h1>No chain yet</h1><p class="lead">${CHAIN_WHAT} For that the file must say when they lived: here the years are missing for ${plink(me)} and for close relatives. Choose another home person, or add the years to the file.</p>`);
  const path = []; for (let x = m.has(id) ? id : null; x; x = m.get(x).prev) path.unshift(x);
  const ladder = `<h3>How far back can hands reach?</h3><div class="steps">${steps.map(s => `<button data-chain="${esc(s.id)}" aria-current="${s.id === id}"><b>${s.y}</b><span>${plural(s.d, 'handshake')}</span><small>${esc(P(s.id).name)}</small></button>`).join('')}</div>`;
  if (path.length < 2) return top(`<h1>${id === hp.id ? `It starts with ${hn}` : `No chain to ${esc(t.name)}`}</h1><p class="lead">${id === hp.id ? 'Pick a year below.' : `The dates in the file do not link ${hn} to ${esc(firstName(t))} through relatives who lived at the same time.`}</p>${ladder}`);
  const ps = path.map(P), rs = ps.map(sureLife), a = Math.min(...rs.map(r => r.s)), b = Math.max(...rs.map(r => r.e)), X = y => ((y - a) / Math.max(1, b - a) * 100).toFixed(2), n = path.length - 1;
  const st = b - a > 260 ? 100 : b - a > 110 ? 50 : 20, ticks = []; for (let y = Math.ceil(a / st) * st; y <= b; y += st) ticks.push(y);
  const say = `${esc(firstName(ps[0]))} could have met ${plink(ps[1])}${n > 1 ? `, who could have met ${plink(ps[2])}` : ''}${n > 3 ? `, then ${ps.slice(3, -1).map(plink).join(', then ')}` : ''}${n > 2 ? ` and finally ${plink(ps[n])}` : ''}.`;
  const rows = ps.map((p, i) => {
    const r = rs[i], q = ps[i + 1], o = rs[i + 1]; let note = '', band = '';
    if (q){
      const s = Math.max(r.s, o.s), e = Math.min(r.e, o.e), young = r.s > o.s ? [p, r] : [q, o], old = r.s > o.s ? [q, o] : [p, r], rel = kinship(q.id, p.id).label;
      band = `<s style="left:${X(s)}%;width:${X(a + e - s)}%"></s>`;
      note = `<p class="ch-n"><b>${esc(cap(rel))}.</b> ${old[1].open && young[1].open ? `${plural(e - s, 'year')} of life in common so far.` : old[1].e <= young[1].e ? `${esc(firstName(young[0]))} was about ${old[1].e - young[1].s} when ${esc(firstName(old[0]))} died in ${old[1].e}.` : `${plural(e - s, 'year')} of life in common.`}</p>`;
    }
    return `<li class="s-${p.sex}">${fcard(p, i ? '' : hp === me ? 'Home person' : cap(kinship(hp.id, me.id).label), i ? '' : 'self')}<div class="ch-t">${band}<u style="left:${X(r.s)}%;width:${Math.max(.6, (r.e - r.s) / Math.max(1, b - a) * 100).toFixed(2)}%"></u></div>${note}</li>`;
  }).join('');
  return top(`<h1>${plural(n, 'handshake')} to ${Math.min(rs[n].s, a)}</h1><p class="lead">${CHAIN_WHAT}</p><p class="lead">From ${plink(hp)} to ${plink(t)}, ${esc(lifespan(t))}. ${hp === me ? '' : `The chain starts with ${esc(kinship(hp.id, me.id).text)}, because the file has no dates for ${esc(firstName(me))}. `}Each pair are close relatives whose lives overlapped by at least ${numw(KNOWN_AGE)} years, so they could have met; the file cannot say whether they did.</p>
    <div class="prose"><p>${say}</p></div>
    <div class="ch-ax"><div class="ch-t">${ticks.map(y => `<i style="left:${X(y)}%">${y}</i>`).join('')}</div></div><ol class="ch">${rows}</ol>${ladder}<p class="hint">Any profile has a button to show the chain to that person.</p>`);
}
