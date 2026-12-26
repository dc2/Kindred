import { weakPair } from './weak.js';
import { D, F, P, lifespan, parentFamily, spouseIn } from './relations.js';
import { bloodLabel, kin } from '../locales/kin.js';
import { clamp, esc } from '../ui/dom.js';
import { FF, fitText } from '../charts/fan.js';
import { pathSteps } from '../charts/proof.js';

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
const unsure = path => !!path && D.weak && path.some((id, i) => i && weakPair(path[i - 1], id));
export function bloodKin(xId, rId){ const k = sureKin(xId, rId); return k && unsure(k.path) ? {...k, label: kin().maybe(k.label), maybe: true} : k; }
function sureKin(xId, rId){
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
  return {label: bloodLabel(best.a, best.b, P(xId).sex, half), side, path: [...rUp, ...xDown.slice(1)], kind: 'blood', a: best.a, b: best.b, half, ca: best.id};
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
export function kinship(xId, rId){ const k = sureKinship(xId, rId); return k && unsure(k.path) ? {...k, label: kin().maybe(k.label), text: kin().maybe(k.text)} : k; }
function sureKinship(xId, rId){
  if (!xId || !rId) return null;
  const X = P(xId), R = P(rId), name = R.given || R.name, k = kin(), sx = X.sex;
  if (xId === rId) return {label: k.same, text: k.sameText, path: [rId], kind: 'self'};
  const bk = sureKin(xId, rId);
  if (bk) return {...bk, text: k.of(bk.label, name)};
  for (const fid of R.fams){ const f = F(fid); if (spouseIn(f, rId) === xId){ const l = k.partner(sx, f.divorced); return {label: l, text: k.of(l, name), path: [rId, xId], kind: 'marriage'}; } }
  for (const fid of R.fams){
    const sid = spouseIn(F(fid), rId); if (!sid) continue;
    const b = sureKin(xId, sid); if (!b) continue;
    const l = b.a === 1 && b.b === 0 ? k.parentInLaw(sx) : b.a === 1 && b.b === 1 ? k.siblingInLaw(sx) : b.a === 0 && b.b === 1 ? k.stepChild(sx) : k.partnersKin(P(sid).sex, b.label);
    return {label: l, text: k.of(l, name), path: [rId, ...b.path], kind: 'marriage'};
  }
  for (const fid of X.fams){
    const yid = spouseIn(F(fid), xId); if (!yid) continue;
    const b = sureKin(yid, rId); if (!b) continue;
    const l = b.a === 0 && b.b === 1 ? k.childInLaw(sx) : b.a === 1 && b.b === 1 ? k.siblingInLaw(sx) : b.a === 1 && b.b === 0 ? k.stepParent(sx) : b.b === 1 && b.a >= 2 ? k.byMarriage(bloodLabel(b.a, 1, sx, false)) : null;
    const y = P(yid).name;
    return {label: l || k.kinsPartner(sx, name, b.label, y), text: l ? k.of(l, name) : k.kinsPartnerText(sx, name, b.label, y), path: [...b.path, xId], kind: 'marriage', side: b.side};
  }
  const path = graphPath(rId, xId);
  if (path) return {label: k.distant, text: k.distantText(name, path.length - 2), path, kind: 'distant'};
  return {label: k.none, text: k.noneText(name), path: null, kind: 'none'};
}
export function stepWord(u, v){
  const pu = P(u), {sex} = P(v), f = parentFamily(pu);
  if (pu.famc.some(fc => { const ff = F(fc.id); return ff.husb === v || ff.wife === v; })) return {w: bloodLabel(1, 0, sex), dl: -1};
  if (pu.fams.some(fid => F(fid).children.includes(v))) return {w: bloodLabel(0, 1, sex), dl: 1};
  if (pu.fams.some(fid => spouseIn(F(fid), u) === v)) return {w: kin().partner(sex), dl: 0};
  if (f && f.children.includes(v)) return {w: bloodLabel(1, 1, sex), dl: 0};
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
  let edges = '', nodes = ''; const steps = pathSteps(path);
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
    edges += `<path class="kd-e g${steps[i].grade}" style="--i:${i}" d="${d}"/><text class="kd-w" style="--i:${i}" x="${lx}" y="${ly}" text-anchor="${anc}">${esc(words[i])}</text>`;
  }
  path.forEach((id, i) => {
    const p = P(id), {x, y} = pos[i], end = i === 0 || i === path.length - 1;
    nodes += `<g class="kd-n${end ? ' end' : ''} s-${p.sex}" style="--i:${i}" data-go="${esc(id)}" transform="translate(${x},${y})"><rect width="${NW}" height="${NH}" rx="12"/>` +
      `<text x="12" y="22" class="kd-nm">${esc(fitText(p.name, `600 13px ${FF}`, NW - 22))}</text><text x="12" y="39" class="kd-yr">${esc(fitText(lifespan(p), `500 12px ${FF}`, NW - 22))}</text></g>`;
  });
  return `<div class="scroll kd-wrap"><svg class="kd" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${nodes}${edges}</svg></div>`;
}
