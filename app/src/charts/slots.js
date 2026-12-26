import { P, parentFamily } from '../data/relations.js';

/* ---------- ancestor slots: shared by the fan chart and the pedigree ---------- */
const SLOT_CAP = 30000;
// Every known position in the pedigree, one generation at a time. Someone who is an ancestor
// twice has two slots. n is the Ahnentafel number: father 2n, mother 2n + 1.
export function slotTree(root, G){
  const top = {pid: root, n: 1, g: 0, kid: null, fa: null, mo: null}, gens = [[top]];
  let count = 1;
  for (let g = 1; g <= G; g++){
    const next = [];
    for (const s of gens[g - 1]){
      const f = parentFamily(P(s.pid)); if (!f) continue;
      if (f.husb) next.push(s.fa = {pid: f.husb, n: 2 * s.n, g, kid: s, fa: null, mo: null});
      if (f.wife) next.push(s.mo = {pid: f.wife, n: 2 * s.n + 1, g, kid: s, fa: null, mo: null});
    }
    count += next.length;
    if (!next.length) break;
    if (count > SLOT_CAP){ for (const s of gens[g - 1]) s.fa = s.mo = null; break; }
    gens.push(next);
  }
  return {top, gens};
}
export const branchOf = s => { if (s.g === 0) return 0; if (s.g === 1) return s.n === 2 ? 1 : 3; while (s.g > 2) s = s.kid; return s.n - 3; };
export const chainOf = s => { const out = []; for (; s; s = s.kid) out.push(s.pid); return out.reverse(); }; // root first
