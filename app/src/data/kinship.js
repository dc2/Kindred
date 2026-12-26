import { F, P, lifespan, parentFamily, spouseIn, word } from './relations.js';
import { clamp, esc } from '../ui/dom.js';
import { FF, fitText } from '../charts/fan.js';

/* =====================================================================
   Kinship — how is X related to R?
   ===================================================================== */
export function ancestorsDist(pid, max = 60){
  const m = new Map([[pid, {d: 0, prev: null}]]);
  let gen = [pid];
  for (let d = 1; d <= max && gen.length; d++){
    const next = [];
    for (const id of gen){
      const f = parentFamily(P(id)); if (!f) continue;
      for (const x of [f.husb, f.wife]) if (x && !m.has(x)){ m.set(x, {d, prev: id}); next.push(x); }
    }
    gen = next;
  }
  return m;
}
export const ORD = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
export const greats = n => n <= 0 ? '' : n === 1 ? 'great-' : `${n}× great-`;
export function bloodLabel(a, b, sex, half){
  const g = (m, f, u) => sex === 'M' ? m : sex === 'F' ? f : u;
  if (b === 0) return a === 1 ? g('father', 'mother', 'parent') : greats(a - 2) + g('grandfather', 'grandmother', 'grandparent');
  if (a === 0) return b === 1 ? g('son', 'daughter', 'child') : greats(b - 2) + g('grandson', 'granddaughter', 'grandchild');
  const h = half ? 'half-' : '';
  if (a === 1 && b === 1) return h + g('brother', 'sister', 'sibling');
  const hw = half ? 'half ' : '';
  if (a === 1) return (b === 2 ? h : hw + greats(b - 3) + 'grand') + g('nephew', 'niece', 'niece or nephew');
  if (b === 1) return (a === 2 ? h : hw + greats(a - 2)) + g('uncle', 'aunt', 'aunt or uncle');
  const c = Math.min(a, b) - 1, r = Math.abs(a - b);
  return `${half ? 'half ' : ''}${ORD(c)} cousin${r ? ' ' + (r === 1 ? 'once' : r === 2 ? 'twice' : r + ' times') + ' removed' : ''}`;
}
export function bloodKin(xId, rId){
  if (xId === rId) return null;
  const A = ancestorsDist(rId), B = ancestorsDist(xId);
  let best = null;
  for (const [id, av] of A){ const bv = B.get(id); if (!bv) continue; const s = av.d + bv.d; if (!best || s < best.s) best = {id, a: av.d, b: bv.d, s}; }
  if (!best) return null;
  const chain = (M, from) => { const out = []; let cur = from; while (cur){ out.push(cur); cur = M.get(cur).prev; } return out; };
  const rUp = chain(A, best.id).reverse(), xDown = chain(B, best.id);
  let half = false;
  if (best.a >= 1 && best.b >= 1){
    const fr = parentFamily(P(rUp[rUp.length - 2])), fx = parentFamily(P(xDown[1]));
    half = !!(fr && fx && fr.id !== fx.id);
  }
  let side = null;
  if (best.a >= 2){ const f = parentFamily(P(rId)); side = f && rUp[1] === f.husb ? 'paternal' : 'maternal'; }
  return {label: bloodLabel(best.a, best.b, P(xId).sex, half), side, path: [...rUp, ...xDown.slice(1)], kind: 'blood', a: best.a, b: best.b, ca: best.id};
}
function graphPath(from, to, limit = 200000){
  const prev = new Map([[from, null]]), queue = [from];
  for (let i = 0; i < queue.length && queue.length < limit; i++){
    const id = queue[i];
    if (id === to){ const out = []; let c = to; while (c){ out.unshift(c); c = prev.get(c); } return out; }
    const p = P(id), nb = [];
    for (const fc of p.famc){ const f = F(fc.id); if (f.husb) nb.push(f.husb); if (f.wife) nb.push(f.wife); }
    for (const fid of p.fams){ const f = F(fid); const s = spouseIn(f, id); if (s) nb.push(s); nb.push(...f.children); }
    for (const n of nb) if (!prev.has(n)){ prev.set(n, id); queue.push(n); }
  }
  return null;
}
export function kinship(xId, rId){
  if (!xId || !rId) return null;
  const X = P(xId), R = P(rId), poss = `${R.given || R.name}’s`;
  const g = (m, f, u) => X.sex === 'M' ? m : X.sex === 'F' ? f : u;
  if (xId === rId) return {label: 'same person', text: 'the same person', path: [rId], kind: 'self'};
  const bk = bloodKin(xId, rId);
  if (bk) return {...bk, text: `${poss} ${bk.label}`};
  for (const fid of R.fams){ const f = F(fid); if (spouseIn(f, rId) === xId){ const l = (f.divorced ? 'former ' : '') + g('husband', 'wife', 'partner'); return {label: l, text: `${poss} ${l}`, path: [rId, xId], kind: 'marriage'}; } }
  for (const fid of R.fams){
    const sid = spouseIn(F(fid), rId); if (!sid) continue;
    const k = bloodKin(xId, sid); if (!k) continue;
    const sw = word(P(sid), 'husband', 'wife', 'partner');
    let l;
    if (k.a === 1 && k.b === 0) l = g('father', 'mother', 'parent') + '-in-law';
    else if (k.a === 1 && k.b === 1) l = g('brother', 'sister', 'sibling') + '-in-law';
    else if (k.a === 0 && k.b === 1) l = g('stepson', 'stepdaughter', 'stepchild');
    else l = `${sw}’s ${k.label}`;
    return {label: l, text: `${poss} ${l}`, path: [rId, ...k.path], kind: 'marriage'};
  }
  for (const fid of X.fams){
    const yid = spouseIn(F(fid), xId); if (!yid) continue;
    const k = bloodKin(yid, rId); if (!k) continue;
    let l, text;
    if (k.a === 0 && k.b === 1) l = g('son', 'daughter', 'child') + '-in-law';
    else if (k.a === 1 && k.b === 1) l = g('brother', 'sister', 'sibling') + '-in-law';
    else if (k.a === 1 && k.b === 0) l = g('stepfather', 'stepmother', 'step-parent');
    else if (k.b === 1 && k.a >= 2) l = bloodLabel(k.a, 1, X.sex, false) + ' by marriage';
    if (l) text = `${poss} ${l}`;
    else { l = `${g('husband', 'wife', 'partner')} of ${R.given || R.name}’s ${k.label}`; text = `the ${g('husband', 'wife', 'partner')} of ${poss} ${k.label}, ${P(yid).name}`; }
    return {label: l, text, path: [...k.path, xId], kind: 'marriage', side: k.side};
  }
  const path = graphPath(rId, xId);
  if (path) return {label: 'relative by marriage', text: `connected to ${poss} family by marriage, ${path.length - 2} steps away`, path, kind: 'distant'};
  return {label: 'not connected', text: `not connected to ${R.given || R.name} in this file`, path: null, kind: 'none'};
}
export function stepWord(u, v){
  const pu = P(u), pv = P(v), f = parentFamily(pu);
  if (pu.famc.some(fc => { const ff = F(fc.id); return ff.husb === v || ff.wife === v; })) return {w: word(pv, 'father', 'mother', 'parent'), dl: -1};
  if (pu.fams.some(fid => F(fid).children.includes(v))) return {w: word(pv, 'son', 'daughter', 'child'), dl: 1};
  if (pu.fams.some(fid => spouseIn(F(fid), u) === v)) return {w: word(pv, 'husband', 'wife', 'partner'), dl: 0};
  if (f && f.children.includes(v)) return {w: word(pv, 'brother', 'sister', 'sibling'), dl: 0};
  return {w: '', dl: 0};
}
export function pathDiagram(path, room = 660){ // room: the width there is
  // generations run top to bottom; partners and siblings sit side by side
  const NW = 156, NH = 52, SY = 86;
  const lv = [0], words = [], dls = [];
  for (let i = 0; i < path.length - 1; i++){ const s = stepWord(path[i], path[i + 1]); words.push(s.w); dls.push(s.dl); lv.push(lv[i] + s.dl); }
  // a long line climbs more steeply, so that it fits; where it turns, both sides stay clear of each other
  const FULL = Math.round(NW * .52), turn = i => dls[i] && (dls[i - 1] === -dls[i] || dls[i + 1] === -dls[i]), wide = dls.map((d, i) => d === 0 ? NW + 44 : turn(i) ? FULL : 0), free = wide.filter(w => !w).length;
  const lean = free ? clamp(Math.floor((room - NW - 8 - wide.reduce((a, b) => a + b, 0)) / free), 0, FULL) : 0, xs = [0];
  for (const w of wide) xs.push(xs.at(-1) + (w || lean));
  const minL = Math.min(...lv), maxL = Math.max(...lv);
  const W = xs[xs.length - 1] + NW + 8, H = (maxL - minL) * SY + NH + 8;
  const pos = path.map((id, i) => ({x: 4 + xs[i], y: 4 + (lv[i] - minL) * SY}));
  let edges = '', nodes = '';
  for (let i = 0; i < path.length - 1; i++){
    const a = pos[i], b = pos[i + 1];
    let d, lx, ly, anc = 'middle';
    if (dls[i] === 0){
      const x1 = a.x + NW, y1 = a.y + NH / 2, x2 = b.x, y2 = b.y + NH / 2;
      d = `M${x1},${y1}L${x2},${y2}`; lx = (x1 + x2) / 2; ly = y1 - 7;
    } else {
      const [t, u] = dls[i] > 0 ? [a, b] : [b, a];
      const x1 = t.x + NW / 2, y1 = t.y + NH, x2 = u.x + NW / 2, y2 = u.y, my = (y1 + y2) / 2;
      d = `M${x1},${y1}C${x1},${my} ${x2},${my} ${x2},${y2}`;
      // label on the open side of the curve: upper left when climbing, upper right when descending
      const up = dls[i] < 0;
      lx = (x1 + x2) / 2 + (up ? -10 : 10); ly = my - 2; anc = up ? 'end' : 'start';
    }
    edges += `<path class="kd-e" style="--i:${i}" d="${d}"/><text class="kd-w" style="--i:${i}" x="${lx}" y="${ly}" text-anchor="${anc}">${esc(words[i])}</text>`;
  }
  path.forEach((id, i) => {
    const p = P(id), {x, y} = pos[i], end = i === 0 || i === path.length - 1;
    nodes += `<g class="kd-n${end ? ' end' : ''} s-${p.sex}" style="--i:${i}" data-go="${esc(id)}" transform="translate(${x},${y})"><rect width="${NW}" height="${NH}" rx="12"/>` +
      `<text x="12" y="22" class="kd-nm">${esc(fitText(p.name, `600 13px ${FF}`, NW - 22))}</text><text x="12" y="39" class="kd-yr">${esc(fitText(lifespan(p), `500 12px ${FF}`, NW - 22))}</text></g>`;
  });
  return `<div class="scroll kd-wrap"><svg class="kd" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${nodes}${edges}</svg></div>`;
}
