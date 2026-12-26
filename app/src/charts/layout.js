import { D, F, P, hasParents, parentFamily, siblingsOf, spouseIn } from '../data/relations.js';
import { prefs } from '../ui/dom.js';

/* =====================================================================
   Tree layout — compact contour packing (hourglass)
   ===================================================================== */
export const LAY = {W: 236, H: 80, GX: 24, GY: 64, CG: 20};
const TREE_AUTO = 70; // people shown at first in a large file: whole generations, still readable
export const TREE_MAX = 12000; // most people a tree is opened to at once
// what each kind of card may expand, given how it is attached to the tree
const CAN = {root: {up: 1, down: 1, sib: 1}, parent: {up: 1, down: 1, sib: 1}, spouse: {up: 1, down: 1}, child: {down: 1}, sibling: {down: 1}};

// Ancestors and descendants, one whole generation at a time, until the wanted depth or the cap
export function expansionTo(root, upMax, downMax, cap){
  const up = new Set(), down = new Set(), sib = new Set([root]);
  let count = 1 + siblingsOf(P(root)).length;
  let ug = [root], dg = [root], ui = 0, di = 0, upOpen = upMax > 0, downOpen = downMax > 0;
  const useen = new Set([root]), dseen = new Set([root]);
  while ((upOpen && ug.length) || (downOpen && dg.length)){
    if (upOpen && ug.length){
      const next = [], adds = [];
      for (const pid of ug){
        const f = parentFamily(P(pid)); if (!f || (!f.husb && !f.wife)) continue;
        adds.push(pid);
        for (const x of [f.husb, f.wife]) if (x && !useen.has(x)){ useen.add(x); next.push(x); }
      }
      if (count + next.length > cap) upOpen = false;
      else { adds.forEach(a => up.add(a)); count += next.length; ug = next; if (++ui >= upMax) upOpen = false; }
    }
    if (downOpen && dg.length){
      const next = [], adds = []; let cost = 0;
      for (const pid of dg){
        const p = P(pid); if (!p.fams.length) continue;
        adds.push(pid);
        for (const fid of p.fams){
          const f = F(fid); if (spouseIn(f, pid)) cost++;
          for (const c of f.children) if (!dseen.has(c)){ dseen.add(c); next.push(c); cost++; }
        }
      }
      if (count + cost > cap) downOpen = false;
      else { adds.forEach(a => down.add(a)); count += cost; dg = next; if (++di >= downMax) downOpen = false; }
    }
  }
  return {up, down, sib};
}
// how far a tree opens by itself: as many generations as were last asked for, or as many as stay easy to read
export const autoExpansion = root => prefs.depth ? expansionTo(root, prefs.depth.up, prefs.depth.down, TREE_MAX) : expansionTo(root, Infinity, Infinity, D.people.size <= 200 ? 900 : TREE_AUTO);

// Who is shown, and through which relative each card hangs (a tree, even when the family graph is not)
function displayTree(root, exp){
  const seen = new Set();
  const mk = (pid, rel) => { const dup = seen.has(pid); seen.add(pid); return {pid, rel, dup, spouses: [], fams: [], parents: null, older: [], younger: [], dx: 0, dr: 0}; };
  const top = mk(root, 'root'), queue = [top];
  for (let qi = 0; qi < queue.length; qi++){
    const n = queue[qi];
    if (n.dup) continue;
    const p = P(n.pid), can = CAN[n.rel];
    if (can.down && exp.down.has(n.pid)){
      // a parent's or partner's "down" shows their other families (half-siblings, step-parents)
      let rn = 0, ln = 0;
      for (const fid of p.fams){
        if (fid === n.via) continue;
        const f = F(fid), sid = spouseIn(f, n.pid);
        const sn = sid ? mk(sid, 'spouse') : null;
        if (sn){
          const right = n.side ? n.side > 0 : rn <= ln;
          right ? rn++ : ln++;
          sn.side = right ? 1 : -1; sn.via = fid;
          n.spouses.push(sn); queue.push(sn);
        }
        const kids = f.children.map(c => mk(c, 'child'));
        queue.push(...kids);
        n.fams.push({f, sn, kids});
      }
    }
    if (can.up && exp.up.has(n.pid)){
      const f = parentFamily(p);
      if (f && (f.husb || f.wife)){
        const fn = f.husb ? mk(f.husb, 'parent') : null, mn = f.wife ? mk(f.wife, 'parent') : null;
        if (fn){ fn.side = -1; fn.via = f.id; queue.push(fn); }
        if (mn){ mn.side = 1; mn.via = f.id; queue.push(mn); }
        n.parents = {f, fn, mn};
      }
    }
    if (can.sib && exp.sib.has(n.pid)){
      const f = parentFamily(p);
      if (f){
        const i = f.children.indexOf(n.pid);
        f.children.forEach((c, j) => { if (c === n.pid) return; const sn = mk(c, 'sibling'); (j < i ? n.older : n.younger).push(sn); queue.push(sn); });
      }
    }
  }
  return top;
}

/* Collision avoidance: every subtree carries a contour (row -> [left, right]).
   Each attached branch is placed as a rigid block at the offset nearest to where it
   would like to be that overlaps nothing already placed, on any row. */
function cAdd(c, r, L, R){ const e = c.get(r); if (e){ if (L < e[0]) e[0] = L; if (R > e[1]) e[1] = R; } else c.set(r, [L, R]); }
function cMerge(d, s, dx, dr){ for (const [r, [L, R]] of s) cAdd(d, r + dr, L + dx, R + dx); }
function placeNear(acc, c, dr, pref, dir, g0){
  const bad = [];
  for (const [r, [L, R]] of c){
    const a = acc.get(r + dr); if (!a) continue;
    const g = (r + dr === 0 && g0 != null) ? g0 : LAY.GX;
    bad.push([a[0] - R - g, a[1] - L + g]);
  }
  if (!bad.length) return pref;
  bad.sort((a, b) => a[0] - b[0]);
  const m = [bad[0].slice()];
  for (let i = 1; i < bad.length; i++){ const t = m[m.length - 1], b = bad[i]; if (b[0] <= t[1]) t[1] = Math.max(t[1], b[1]); else m.push(b.slice()); }
  if (!m.some(([lo, hi]) => pref > lo + 1e-6 && pref < hi - 1e-6)) return pref;
  let best = null;
  for (const [lo, hi] of m) for (const x of [lo, hi]){
    if ((dir < 0 && x > pref) || (dir > 0 && x < pref)) continue;
    if (m.some(([a, b]) => x > a + 1e-6 && x < b - 1e-6)) continue;
    if (best === null || Math.abs(x - pref) < Math.abs(best - pref)) best = x;
  }
  return best ?? pref;
}
function build(n){
  const {W, GX, CG} = LAY;
  const acc = new Map(); cAdd(acc, 0, -W / 2, W / 2);
  if (n.dup) return acc;
  // partners: first to the right, second to the left, …
  let rn = 0, ln = 0;
  for (const sn of n.spouses){
    const sc = build(sn), right = sn.side ? sn.side > 0 : rn <= ln, r0 = acc.get(0);
    const pref = right ? r0[1] + CG - sc.get(0)[0] : r0[0] - CG - sc.get(0)[1];
    sn.dx = placeNear(acc, sc, 0, pref, right ? 1 : -1, CG); sn.dr = 0;
    cMerge(acc, sc, sn.dx, 0);
    right ? rn++ : ln++;
  }
  // children of all partnerships, packed as one block and centred under their parents
  const fams = n.fams.filter(fx => fx.kids.length).sort((a, b) => (a.sn ? a.sn.dx : 0) - (b.sn ? b.sn.dx : 0));
  if (fams.length){
    const blk = new Map(), all = []; let lastF = null;
    for (const fx of fams) for (const k of fx.kids){
      const kc = build(k);
      if (!all.length) k.dx = 0;
      else { const r0 = blk.get(0); k.dx = placeNear(blk, kc, 0, r0[1] + (fx === lastF ? GX : GX * 2) - kc.get(0)[0], 1); }
      cMerge(blk, kc, k.dx, 0); all.push(k); lastF = fx;
    }
    const target = fams.reduce((s, fx) => s + (fx.sn ? fx.sn.dx / 2 : 0), 0) / fams.length;
    let pref = target - (all[0].dx + all[all.length - 1].dx) / 2;
    // a parent's other children stay on the outer side, clear of the child the tree came through
    if (n.rel === 'parent' && n.side < 0) pref = Math.min(pref, CG / 2 - GX * 1.5 - blk.get(0)[1]);
    if (n.rel === 'parent' && n.side > 0) pref = Math.max(pref, -CG / 2 + GX * 1.5 - blk.get(0)[0]);
    const off = placeNear(acc, blk, 1, pref, n.rel === 'parent' ? n.side : 0);
    for (const k of all){ k.dx += off; k.dr = 1; }
    cMerge(acc, blk, off, 1);
  }
  // parents as a couple block, centred above
  if (n.parents){
    const {fn, mn} = n.parents, pair = new Map();
    let mx = 0;
    if (fn) cMerge(pair, build(fn), 0, 0);
    if (mn){ const mc = build(mn); mx = fn ? placeNear(pair, mc, 0, W + CG, 1, CG) : 0; cMerge(pair, mc, mx, 0); }
    const mid = fn && mn ? mx / 2 : 0, pc = new Map();
    cMerge(pc, pair, -mid, 0);
    const off = placeNear(acc, pc, -1, 0, 0);
    if (fn){ fn.dx = off - mid; fn.dr = -1; }
    if (mn){ mn.dx = off - mid + mx; mn.dr = -1; }
    cMerge(acc, pc, off, -1);
  }
  // siblings beside; a father's siblings all go left, a mother's all go right
  let older = n.older, younger = n.younger;
  if (n.side === -1){ older = [...n.older, ...n.younger]; younger = []; }
  if (n.side === 1){ younger = [...n.older, ...n.younger]; older = []; }
  for (const sn of older.slice().reverse()){
    const sc = build(sn), r0 = acc.get(0);
    sn.dx = placeNear(acc, sc, 0, r0[0] - GX * 1.6 - sc.get(0)[1], -1); sn.dr = 0; cMerge(acc, sc, sn.dx, 0);
  }
  for (const sn of younger){
    const sc = build(sn), r0 = acc.get(0);
    sn.dx = placeNear(acc, sc, 0, r0[1] + GX * 1.6 - sc.get(0)[0], 1); sn.dr = 0; cMerge(acc, sc, sn.dx, 0);
  }
  return acc;
}
export function layoutTree(root, exp){
  const tree = displayTree(root, exp);
  build(tree);
  const ROW = LAY.H + LAY.GY, nodes = [], links = [], seen = new Map();
  const key = pid => { const n = seen.get(pid) || 0; seen.set(pid, n + 1); return n ? pid + '~' + n : pid; };
  (function emit(n, x, row, src){
    const k = n.key = key(n.pid), p = P(n.pid), can = n.dup ? {} : CAN[n.rel];
    nodes.push({key: k, pid: n.pid, x, y: row * ROW, rel: n.rel, dup: n.dup, src,
      up: !!(can.up && !exp.up.has(n.pid) && hasParents(p)),
      down: !!(can.down && !exp.down.has(n.pid) && p.fams.some(f => f !== n.via)),
      sib: can.sib && !exp.sib.has(n.pid) ? siblingsOf(p).length : 0,
      upOpen: !!n.parents, downOpen: n.fams.length > 0, sibOpen: n.older.length + n.younger.length > 0});
    for (const sn of n.spouses) emit(sn, x + sn.dx, row, k);
    const withKids = n.fams.filter(fx => fx.kids.length).sort((a, b) => (a.sn ? a.sn.dx : 0) - (b.sn ? b.sn.dx : 0));
    for (const fx of n.fams){
      if (fx.sn) links.push({kind: 'couple', a: k, b: fx.sn.key, div: fx.f.divorced});
      if (!fx.kids.length) continue;
      for (const c of fx.kids) emit(c, x + c.dx, row + 1, k);
      const lane = withKids.length > 1 ? (withKids.indexOf(fx) - (withKids.length - 1) / 2) * 14 : 0;
      links.push({kind: 'fam', a: k, b: fx.sn ? fx.sn.key : null, kids: fx.kids.map(c => c.key), lane});
    }
    const pr = n.parents;
    if (pr){ if (pr.fn) emit(pr.fn, x + pr.fn.dx, row - 1, k); if (pr.mn) emit(pr.mn, x + pr.mn.dx, row - 1, k); }
    const sibs = [...n.older, ...n.younger];
    for (const s of sibs) emit(s, x + s.dx, row, k);
    const row0 = [{k, x: 0}, ...sibs.map(s => ({k: s.key, x: s.dx}))].sort((a, b) => a.x - b.x).map(o => o.k);
    if (pr){
      links.push({kind: 'fam', a: pr.fn?.key || null, b: pr.mn?.key || null, kids: row0});
      if (pr.fn && pr.mn) links.push({kind: 'couple', a: pr.fn.key, b: pr.mn.key, div: pr.f.divorced});
    } else if (sibs.length) links.push({kind: 'sibs', kids: row0});
  })(tree, 0, 0, null);
  return {nodes, links};
}
