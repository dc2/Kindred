import { t } from '../i18n.js';
import { bloodLabel, kin } from '../locales/kin.js';
import { ageBetween, norm } from '../data/gedcom.js';
import { D, F, P, fatherOf, motherOf } from '../data/relations.js';
import { bloodKin } from '../data/kinship.js';
import { byYear } from '../charts/lenses.js';
import { cap } from '../data/story.js';
import { birthOf, deathOf, firstName, memo } from './pages.js';

/* =====================================================================
   Family patterns — what repeats, and what changed, across the whole file
   ===================================================================== */
export const median = a => { if (!a.length) return null; a = [...a].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2); };
const fullDate = d => d && d.y && d.m && d.d && !d.qual ? d : null;
export const patternsOf = () => memo('patterns', () => {
  const ps = [...D.people.values()], fs = [...D.families.values()], NOW = new Date().getFullYear();
  // longest run down the generations of people who share something with a parent (or, for names, a grandparent)
  const runs = (keysOf, elders, min) => {
    const best = new Map(), at = p => { // iterative: files can be deep, or go in circles
      const stack = [p], busy = new Set();
      while (stack.length){
        const q = stack[stack.length - 1]; if (best.has(q.id)){ stack.pop(); continue; }
        const up = elders(q).filter(e => !busy.has(e.id) || best.has(e.id)), todo = up.filter(e => !best.has(e.id));
        if (!busy.has(q.id) && todo.length){ busy.add(q.id); stack.push(...todo); continue; }
        busy.add(q.id); const m = new Map();
        for (const k of keysOf(q)){ let b = null; for (const e of up){ const r = best.get(e.id)?.get(k); if (r && (!b || r.n > b.n)) b = r; } m.set(k, {n: b ? b.n + 1 : 1, id: q.id, up: b}); }
        best.set(q.id, m); stack.pop();
      }
    };
    ps.forEach(at);
    const all = []; for (const m of best.values()) for (const [k, r] of m) if (r.n >= min) all.push({k, r});
    const used = new Set(), out = [];
    for (const x of all.sort((a, b) => b.r.n - a.r.n)){ const line = []; for (let r = x.r; r; r = r.up) line.unshift(r.id); if (line.some(id => used.has(x.k + id))) continue; line.forEach(id => used.add(x.k + id)); out.push({k: x.k, ids: line}); if (out.length === 6) break; }
    return out;
  };
  const par = p => [fatherOf(p), motherOf(p)].filter(Boolean), nameKey = p => p.given ? norm(firstName(p)) : '';
  const names = runs(p => nameKey(p) ? [nameKey(p)] : [], p => [...par(p), ...par(p).flatMap(par)], 3);
  const trades = runs(p => [...new Set(p.events.filter(e => e.tag === 'OCCU' && e.value).map(e => norm(e.value.trim())))], par, 2);
  const twins = [], again = [];
  for (const f of fs){
    const kids = f.children.map(P).filter(Boolean), dated = kids.filter(c => fullDate(birthOf(c))).sort((a, b) => birthOf(a).sort - birthOf(b).sort), day = c => { const d = birthOf(c); return Date.UTC(d.y, d.m - 1, d.d) / 864e5; };
    for (let i = 0; i < dated.length;){ let j = i + 1; while (j < dated.length && day(dated[j]) - day(dated[j - 1]) <= 1) j++; if (j - i > 1) twins.push(dated.slice(i, j)); i = j; }
    for (const c of kids) for (const e of kids) if (c !== e && nameKey(c) && nameKey(c) === nameKey(e) && deathOf(e)?.y && byYear(c) && byYear(e) < byYear(c) && deathOf(e).y <= byYear(c)){ again.push([e, c]); break; }
  }
  const lastDay = ps.filter(p => { const a = fullDate(p.birth?.date), b = fullDate(p.death?.date); return a && b && a.m === b.m && a.d === b.d && b.y > a.y; });
  const near = id => { const m = new Map([[id, 0]]); let g = [id]; for (let d = 1; d <= 6; d++){ g = g.flatMap(x => par(P(x)).map(y => y.id)).filter(x => !m.has(x)); g.forEach(x => m.set(x, d)); } return m; };
  const pairs = fs.filter(f => f.husb && f.wife).map(f => { const a = near(f.husb); let b = 99; for (const [id, d] of near(f.wife)) if (a.has(id)) b = Math.min(b, a.get(id) + d); return b < 99 ? {f, b, k: bloodKin(f.wife, f.husb)} : null; }).filter(x => x && x.k).sort((x, y) => x.b - y.b);
  const months = Array(13).fill(0); for (const p of ps){ const d = p.birth?.date; if (d && d.m && !d.qual) months[d.m]++; }
  // how life changed, by century of birth or marriage
  const eras = new Map(), era = y => { const c = Math.floor(y / 100) * 100; return eras.get(c) || eras.set(c, {c, n: 0, age: [], young: 0, wm: [], wf: [], kids: []}).get(c); };
  for (const p of ps){ const y = byYear(p); if (!y) continue; const e = era(y); e.n++; const a = p.death && ageBetween(birthOf(p), p.death.date); if (a && a.y >= 0 && y < NOW - 100){ e.age.push(a.y); if (a.y < 5) e.young++; }
    const m = p.fams.map(id => F(id).marriage?.date).filter(d => d?.y).sort((x, z) => x.sort - z.sort)[0], w = m && ageBetween(birthOf(p), m); if (w && w.y >= 12) (p.sex === 'M' ? e.wm : p.sex === 'F' ? e.wf : []).push(w.y); }
  for (const f of fs) if (f.children.length){ const y = f.marriage?.date?.y || Math.min(...f.children.map(c => byYear(P(c)) || 9999)); if (y < 9999 && y < NOW - 45) era(y).kids.push(f.children.length); }
  return {names, trades, twins, again, lastDay, kin: pairs, months, eras: [...eras.values()].filter(e => e.n >= 5).sort((a, b) => a.c - b.c)};
});
const COLS = ['age', 'wf', 'wm', 'kids'];
export function erasOf(){ // the table: a middle value per century where at least five are known, and how it compares with the highest of its column
  const {eras} = patternsOf(), cell = a => a.length >= 5 ? median(a) : null, max = Object.fromEntries(COLS.map(k => [k, Math.max(1, ...eras.map(e => cell(e[k]) || 0))]));
  return eras.map(e => ({c: e.c, n: e.n, cells: COLS.map(k => { const v = cell(e[k]); return {k, v, w: v == null ? 0 : (v / max[k] * 100).toFixed(0)}; }), young: e.age.length >= 5 ? Math.round(e.young / e.age.length * 100) : null}));
}
export function marriedKin({k, f}){ // how a couple is related: cousins, or what she was to him. a and b: generations up to the shared ancestor
  if (k.a > 1 && k.b > 1){ const w = kin().cousins(k.a, k.b, k.half); return cap(k.maybe ? kin().maybe(w) : w); }
  return t(k.maybe ? 'patterns.sheMay' : 'patterns.sheWas', {kin: bloodLabel(k.a, k.b, P(f.wife).sex, k.half)});
}
