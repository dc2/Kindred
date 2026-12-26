import { num, t } from '../i18n.js';
import { D, F, P } from '../data/relations.js';
import { esc, pageEl, state } from '../ui/dom.js';
import { polar, ringPath } from '../charts/fan.js';
import { step } from '../ui/steps.js';
import { shows } from '../ui/navigation.js';
import { toast } from '../ui/files.js';
import { bloodKin } from '../data/kinship.js';
import { applyHL } from '../charts/highlights.js';
import { byYear } from '../charts/lenses.js';
import { cap } from '../data/story.js';
import { firstName, memo } from './pages.js';
import { livingPeople } from './share.js';

/* =====================================================================
   DNA — what relatives are expected to share, worked out from the tree alone
   ===================================================================== */
export const DNA_TABS = ['all', 'y', 'mt', 'x'];
const DNA_GENS = 7, DNA_CM = 6950, DNA_SIB = 2610;
function bioFam(p){ const f = p.famc.find(x => !x.pedi || x.pedi === 'birth'); return (f && F(f.id)) || null; } // adoption and fostering pass on no DNA
const bioOf = p => { const f = bioFam(p); return f ? [f.husb ? P(f.husb) : null, f.wife ? P(f.wife) : null] : [null, null]; };
export const bioKids = p => p.fams.flatMap(id => F(id).children.map(P)).filter(c => bioOf(c).includes(p));
// parents before children; anyone in a circle of ancestors is left out
const dnaOrder = () => memo('dnaOrder', () => {
  const left = new Map(), kids = new Map(), out = []; for (const p of D.people.values()){ const ps = [...new Set(bioOf(p).filter(Boolean))]; left.set(p.id, ps.length); for (const q of ps) (kids.get(q.id) || kids.set(q.id, []).get(q.id)).push(p.id); }
  for (const [id, n] of left) if (!n) out.push(id); for (let i = 0; i < out.length; i++) for (const c of kids.get(out[i]) || []){ const n = left.get(c) - 1; left.set(c, n); if (!n) out.push(c); }
  return out.map(id => ({id, ps: bioOf(P(id)).filter(Boolean).map(q => q.id)}));
});
// the expected share for everyone at once: up to all ancestors, then down again, so every connection counts
export function dnaShares(id){
  const o = dnaOrder(), up = new Map([[id, 1]]), a = new Map();
  for (let i = o.length - 1; i >= 0; i--){ const v = up.get(o[i].id); if (v) for (const q of o[i].ps) up.set(q, (up.get(q) || 0) + v / 2); }
  for (const {id: x, ps} of o){ let v = (up.get(x) || 0) * (1 - ps.length / 4); for (const q of ps) v += (a.get(q) || 0) / 2; if (v) a.set(x, v); }
  return a;
}
const fullSibs = (a, b) => { const x = bioOf(a), y = bioOf(b); return !!(x[0] && x[1] && x[0] === y[0] && x[1] === y[1]); };
export const dnaPct = v => v >= .001 ? t('dna.pct', {n: num(v >= .1 ? +(v * 100).toFixed(0) : +(v * 100).toPrecision(2))}) : t('dna.pctLow');
const dnaCM = n => n < 1 ? t('dna.cmLow') : t('dna.cm', {n: num(n >= 100 ? Math.round(n / 10) * 10 : Math.round(n))});
const dnaSee = v => t(`dna.see.${v >= .014 ? 'yes' : v >= .007 ? 'nine' : v >= .0035 ? 'usually' : v >= .0018 ? 'half' : v >= .0009 ? 'may' : 'rarely'}`);
function dnaLine(p, i){ const out = [], seen = new Set(); for (let q = p; q && !seen.has(q); q = bioOf(q)[i]){ if (q !== p && q.sex === (i ? 'M' : 'F')) break; seen.add(q); out.push(q); } return out; } // i: 0 father to father, 1 mother to mother
function dnaCarriers(top, i){ // everyone who got it from the person at the top
  const out = new Set([top]); for (const q of out) if (q === top || (i ? q.sex === 'F' : q.sex === 'M')) for (const c of bioKids(q)) if (i || c.sex === 'M') out.add(c); return [...out];
}
// how much of someone's X came from each place in the pedigree: a man has only his mother's, a woman half from each parent
function dnaSlots(p, gens = DNA_GENS){
  const out = [], walk = (q, n, g, x, y, m) => { if (!q || g > gens) return; out.push({p: q, n, g, x, y, m}); const [fa, mo] = bioOf(q); walk(fa, n * 2, g + 1, q.sex === 'F' ? x / 2 : 0, y && n === 2 ** g, false); walk(mo, n * 2 + 1, g + 1, q.sex === 'F' ? x / 2 : q.sex === 'M' ? x : 0, false, m); }; walk(p, 1, 0, 1, true, true); return out;
}
export function dnaFan(p, tab){
  const sl = dnaSlots(p), G = Math.max(...sl.map(s => s.g)), R0 = 46, W = [0, 50, 46, 42, 34, 30, 26, 24], rad = [R0]; for (let g = 1; g <= G; g++) rad[g] = rad[g - 1] + W[g]; const R = rad[G] + 4, A = Math.PI * 1.5, bits = [], text = [];
  for (const s of sl){
    const on = tab === 'all' ? 1 : tab === 'x' ? s.x : tab === 'y' ? (s.y && (s.g > 0 || p.sex === 'M') ? 1 : 0) : s.m ? 1 : 0, b = s.g < 1 ? 0 : s.g === 1 ? (s.n === 2 ? 1 : 3) : (s.n >> (s.g - 2)) - 3, col = tab === 'all' && b ? `var(--b${b})` : 'var(--brand)';
    const op = !on ? .07 : tab === 'all' ? Math.max(.35, 1 - s.g * .09) : tab === 'x' ? Math.max(.22, 1 + Math.log2(on) / 8) : 1, where = tab === 'all' || tab === 'x' ? !s.g ? 'start' : !on ? 'noX' : tab === 'x' ? 'x' : 'all' : on ? 'on' : 'off', tip = `${s.p.name}: ${t(`dna.tip.${where}`, {pct: dnaPct(tab === 'x' ? on : 2 ** -s.g)})}`;
    const t0 = -A / 2 + (s.n - 2 ** s.g) / 2 ** s.g * A, t1 = t0 + A / 2 ** s.g, d = s.g ? ringPath(rad[s.g - 1], rad[s.g], t0, t1) : `M${-R0},0A${R0},${R0} 0 1 1 ${R0},0A${R0},${R0} 0 1 1 ${-R0},0Z`;
    bits.push(`<path d="${d}" fill="${col}" fill-opacity="${op.toFixed(2)}" data-go="${esc(s.p.id)}" data-tip="${esc(tip)}"/>`);
    if (s.g < 4){ const [x, y] = s.g ? polar((rad[s.g - 1] + rad[s.g]) / 2, (t0 + t1) / 2) : [0, 0], nm = firstName(s.p), room = s.g ? 2 * W[s.g] * .75 : 80; if (nm.length * 6.4 < (s.g === 3 ? 46 : room)) text.push(`<text x="${x}" y="${y + 4}"${op > .5 ? ' class="on"' : ''}>${esc(nm)}</text>`); }
  }
  const low = Math.max(R0, Math.round(-R * Math.cos(A / 2))) + 6; return `<svg viewBox="${-R} ${-R} ${2 * R} ${R + low}" role="img" aria-label="${esc(t('dna.picture', {name: p.name, kind: t(`dna.tab.${tab}`)}))}">${bits.join('')}${text.join('')}</svg>`;
}
export function openDNA(id = state.focus, tab){ if (D) step(() => { state.page = {k: 'dna', id, tab: tab || 'all'}; }); }
const oldest = (a, b) => (byYear(a) || 9999) - (byYear(b) || 9999);
/* what a tab shows; set: whom it can highlight in the chart
   all: list of living relatives · x: ancestors who can pass it on, per generation · y, mt: the line, who else has it and who of them may be living */
export function dnaOf(id, tab){
  const p = P(id), L = livingPeople(), rel = q => { const k = q === p ? null : bloodKin(q.id, p.id); return k ? cap(k.label) : ''; };
  if (tab === 'all') return {set: [], list: [...dnaShares(id)].filter(([x]) => x !== id && L.has(x)).map(([x, v]) => ({q: P(x), v})).sort((a, b) => b.v - a.v || oldest(a.q, b.q)).map(({q, v}) => ({q, note: `${rel(q)} · ${dnaSee(v)}`, pct: dnaPct(v), cm: dnaCM(fullSibs(p, q) ? DNA_SIB : v * DNA_CM)}))};
  if (tab === 'x'){
    const from = dnaSlots(p).filter(s => s.x), gens = []; for (const s of from) if (s.g) (gens[s.g] ||= []).push(s);
    return {set: [...new Set(from.map(s => s.p.id))], gens: gens.map((l, g) => ({g, list: l.sort((a, b) => b.x - a.x)})).filter(Boolean)};
  }
  const i = tab === 'y' ? 0 : 1, line = dnaLine(p, i); if (!i && (p.sex === 'F' ? line.length < 2 : p.sex !== 'M')) return {set: [], line: null};
  const c = dnaCarriers(line.at(-1), i); return {set: c.map(q => q.id), line, others: c.filter(q => L.has(q.id) && q !== p).sort(oldest).map(q => ({q, rel: rel(q)}))};
}

export function init() {
  pageEl.addEventListener('click', e => {
    const o = e.target.closest('[data-dnaof]'); if (o){ openDNA(o.dataset.dnaof); return; }
    const b = e.target.closest('[data-dna]'); if (b){ openDNA(state.page.id, b.dataset.dna); return; }
    if (e.target.closest('[data-dnahl]')){ const g = state.page, ids = dnaOf(g.id, g.tab).set; step(() => { state.page = null; state.hl = {pids: new Set(ids), pairs: null, label: t('dna.label', {kind: t(`dna.tab.${g.tab}`), name: P(g.id).name})}; applyHL(); }); const n = ids.filter(shows).length; if (n < ids.length) toast(t('dna.inChart', {n: num(n), all: num(ids.length)})); }
  });
}
