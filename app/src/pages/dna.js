import { t } from '../i18n.js';
import { bloodLabel, greats } from '../locales/kin.js';
import { D, F, P, lifespan } from '../data/relations.js';
import { esc, pageEl, prefs, state } from '../ui/dom.js';
import { avatar } from '../ui/photos.js';
import { polar, ringPath } from '../charts/fan.js';
import { step } from '../ui/steps.js';
import { shows } from '../ui/navigation.js';
import { toast } from '../ui/files.js';
import { bloodKin } from '../data/kinship.js';
import { applyHL } from '../charts/highlights.js';
import { byYear } from '../charts/lenses.js';
import { cap, plink } from '../data/story.js';
import { firstName, memo, plural, rowsHTML } from './pages.js';
import { personRow } from './browse.js';
import { livingPeople } from './share.js';
import { pageFrame } from './book.js';

/* =====================================================================
   DNA — what relatives are expected to share, worked out from the tree alone
   ===================================================================== */
const DNA_TABS = {all: 'Shared DNA', y: 'Y-DNA', mt: 'Mitochondrial DNA', x: 'X-DNA'}, DNA_GENS = 7, DNA_CM = 6950, DNA_SIB = 2610;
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
const dnaPct = v => v >= .1 ? `${+(v * 100).toFixed(0)}%` : v >= .001 ? `${+(v * 100).toPrecision(2)}%` : 'under 0.1%';
const dnaCM = n => n < 1 ? 'under 1 cM' : `about ${(n >= 100 ? Math.round(n / 10) * 10 : Math.round(n)).toLocaleString()} cM`;
const dnaSee = v => v >= .014 ? 'a test should show it' : v >= .007 ? 'a test shows it about 9 times in 10' : v >= .0035 ? 'a test usually shows it' : v >= .0018 ? 'a test shows it about half the time' : v >= .0009 ? 'a test may show it' : 'a test rarely shows it';
function dnaLine(p, i){ const out = [], seen = new Set(); for (let q = p; q && !seen.has(q); q = bioOf(q)[i]){ if (q !== p && q.sex === (i ? 'M' : 'F')) break; seen.add(q); out.push(q); } return out; } // i: 0 father to father, 1 mother to mother
function dnaCarriers(top, i){ // everyone who got it from the person at the top
  const out = new Set([top]); for (const q of out) if (q === top || (i ? q.sex === 'F' : q.sex === 'M')) for (const c of bioKids(q)) if (i || c.sex === 'M') out.add(c); return [...out];
}
// how much of someone's X came from each place in the pedigree: a man has only his mother's, a woman half from each parent
function dnaSlots(p, gens = DNA_GENS){
  const out = [], walk = (q, n, g, x, y, m) => { if (!q || g > gens) return; out.push({p: q, n, g, x, y, m}); const [fa, mo] = bioOf(q); walk(fa, n * 2, g + 1, q.sex === 'F' ? x / 2 : 0, y && n === 2 ** g, false); walk(mo, n * 2 + 1, g + 1, q.sex === 'F' ? x / 2 : q.sex === 'M' ? x : 0, false, m); }; walk(p, 1, 0, 1, true, true); return out;
}
function dnaFan(p, tab){
  const sl = dnaSlots(p), G = Math.max(...sl.map(s => s.g)), R0 = 46, W = [0, 50, 46, 42, 34, 30, 26, 24], rad = [R0]; for (let g = 1; g <= G; g++) rad[g] = rad[g - 1] + W[g]; const R = rad[G] + 4, A = Math.PI * 1.5, bits = [], text = [];
  for (const s of sl){
    const on = tab === 'all' ? 1 : tab === 'x' ? s.x : tab === 'y' ? (s.y && (s.g > 0 || p.sex === 'M') ? 1 : 0) : s.m ? 1 : 0, b = s.g < 1 ? 0 : s.g === 1 ? (s.n === 2 ? 1 : 3) : (s.n >> (s.g - 2)) - 3, col = tab === 'all' && b ? `var(--b${b})` : 'var(--brand)';
    const op = !on ? .07 : tab === 'all' ? Math.max(.35, 1 - s.g * .09) : tab === 'x' ? Math.max(.22, 1 + Math.log2(on) / 8) : 1, tip = `${s.p.name}: ${tab === 'x' ? (s.g ? on ? `on average ${dnaPct(on)} of this X-DNA` : 'no X-DNA from here' : 'starts here') : tab === 'all' ? (s.g ? `on average ${dnaPct(2 ** -s.g)} of this DNA` : 'starts here') : on ? 'on this line' : 'not on this line'}`;
    const t0 = -A / 2 + (s.n - 2 ** s.g) / 2 ** s.g * A, t1 = t0 + A / 2 ** s.g, d = s.g ? ringPath(rad[s.g - 1], rad[s.g], t0, t1) : `M${-R0},0A${R0},${R0} 0 1 1 ${R0},0A${R0},${R0} 0 1 1 ${-R0},0Z`;
    bits.push(`<path d="${d}" fill="${col}" fill-opacity="${op.toFixed(2)}" data-go="${esc(s.p.id)}" data-tip="${esc(tip)}"/>`);
    if (s.g < 4){ const [x, y] = s.g ? polar((rad[s.g - 1] + rad[s.g]) / 2, (t0 + t1) / 2) : [0, 0], nm = firstName(s.p), room = s.g ? 2 * W[s.g] * .75 : 80; if (nm.length * 6.4 < (s.g === 3 ? 46 : room)) text.push(`<text x="${x}" y="${y + 4}"${op > .5 ? ' class="on"' : ''}>${esc(nm)}</text>`); }
  }
  const low = Math.max(R0, Math.round(-R * Math.cos(A / 2))) + 6; return `<svg viewBox="${-R} ${-R} ${2 * R} ${R + low}" role="img" aria-label="Ancestors of ${esc(p.name)}, ${esc(DNA_TABS[tab])}">${bits.join('')}${text.join('')}</svg>`;
}
export function openDNA(id = state.focus, tab){ if (D) step(() => { state.page = {k: 'dna', id, tab: tab || 'all'}; }); }
let dnaSet = [];
export function dnaHTML(id, tab){
  const p = P(id), nm = esc(firstName(p)), L = livingPeople(), rel = q => { const k = q === p ? null : bloodKin(q.id, p.id); return k ? cap(k.label) : ''; }; let main = '', cap2 = ''; dnaSet = [];
  const lineHTML = l => `<ol>${l.map((q, i) => `<li>${plink(q)} <small>${esc([lifespan(q), i ? bloodLabel(i, 0, q.sex) : ''].filter(Boolean).join(' · '))}</small></li>`).join('')}</ol>`;
  if (tab === 'all'){
    const sh = dnaShares(id), l = [...sh].filter(([x]) => x !== id && L.has(x)).map(([x, v]) => ({q: P(x), v})).sort((a, b) => b.v - a.v || (byYear(a.q) || 9999) - (byYear(b.q) || 9999));
    main = `<h2>Living relatives</h2><p class="lead">${l.length ? `${plural(l.length, 'relative')} in this file may be living and related to ${nm} by blood, closest first.` : `No one else in this file who may be living is related to ${nm} by blood.`}</p><div class="rows">${rowsHTML(l, ({q, v}) => { const sib = fullSibs(p, q); return `<button class="row s-${q.sex}" data-go="${esc(q.id)}">${avatar(q, 'sm')}<span class="a"><b>${esc(q.name)}</b><small>${esc(rel(q))} · ${dnaSee(v)}</small></span><span class="b">${dnaPct(v)}<br>${dnaCM(sib ? DNA_SIB : v * DNA_CM)}</span></button>`; })}</div>`;
    cap2 = `Each generation back passes on half as much. The rings show how much of ${nm}’s DNA comes from each ancestor on average; from grandparents on, real shares vary. Full brothers and sisters share half as well, but tests count the parts they have twice only once, so they show fewer cM.`;
  } else if (tab === 'x'){
    const sl = dnaSlots(p), per = []; for (const s of sl) if (s.g){ const g = per[s.g] ||= {on: [], n: 0}; if (s.x) g.on.push(s); } dnaSet = [...new Set(sl.filter(s => s.x).map(s => s.p.id))];
    main = p.sex === 'U' ? `<p class="lead">The file does not record ${nm}’s sex, and X-DNA is passed on differently to men and women.</p>` : `<h2>Who it can come from</h2><p class="lead">${p.sex === 'M' ? `${nm}’s X came only from his mother.` : `${nm} has one X from each parent.`} A father never passes an X to a son, so whole branches drop out.</p>${per.map((g, i) => g && g.on.length ? `<h3>${cap(i === 1 ? 'parents' : greats(i - 2) + 'grandparents')}</h3><p class="hint">${g.on.length} of ${2 ** i} places can carry it</p><ol>${g.on.sort((a, b) => b.x - a.x).slice(0, 12).map(s => `<li>${plink(s.p)} <small>on average ${dnaPct(s.x)} of it</small></li>`).join('')}${g.on.length > 12 ? `<li><small>and ${g.on.length - 12} more, shown in the picture</small></li>` : ''}</ol>` : '').join('')}`;
    cap2 = 'The stronger the colour, the more X-DNA comes from there on average. Pale places pass on none.';
  } else {
    const i = tab === 'y' ? 0 : 1, line = dnaLine(p, i), top = line.at(-1), has = tab === 'mt' || p.sex === 'M', none = tab === 'y' && (p.sex === 'F' ? line.length < 2 : p.sex !== 'M');
    if (none) main = `<p class="lead">${p.sex === 'F' ? `Women have no Y-DNA, and the file does not name ${nm}’s father.` : `The file does not record ${nm}’s sex, so this line cannot be followed.`}</p>`;
    else {
      const c = dnaCarriers(top, i), live = c.filter(q => L.has(q.id) && q !== p).sort((a, b) => (byYear(a) || 9999) - (byYear(b) || 9999)); dnaSet = c.map(q => q.id);
      main = `<h2>The line</h2><p class="lead">${tab === 'y' ? `${has ? `${nm} has` : `${nm} has no Y-DNA, but her father has`} the same Y-DNA as the men on this line, apart from rare small changes. It passes only from father to son.` : `${nm} has the same mitochondrial DNA as the women on this line, apart from rare small changes. Mothers pass it to all their children, but only daughters pass it on.`}</p>${lineHTML(line)}
        <h2>Who else carries it</h2><p>${c.length < 2 ? 'No one else in this file.' : `${plural(c.length, 'person', 'people')} in this file, from ${plink(top)} down.`} ${live.length ? `${plural(live.length, 'other person', 'other people')} may be living and could take a test in ${nm}’s place:` : 'No one else on it is known to be living.'}</p><div class="rows">${rowsHTML(live, q => personRow(q, rel(q)))}</div>`;
    }
    cap2 = tab === 'y' ? 'One line out of all: father to father.' : 'One line out of all: mother to mother.';
  }
  return pageFrame('DNA', `<div class="wrap body"><h1>DNA of ${esc(p.name)}</h1><div class="seg" role="group" aria-label="Kind of DNA">${Object.entries(DNA_TABS).map(([k, l]) => `<button data-dna="${k}" aria-selected="${k === tab}">${l}</button>`).join('')}</div>
    <div class="dna"><div>${main}${dnaSet.length > 1 ? `<div class="pa" style="margin-top:18px"><button class="btn" data-dnahl>Highlight ${plural(dnaSet.length, 'person', 'people')} ${t(`nav.in.${prefs.view}`)}</button></div>` : ''}</div><figure>${dnaFan(p, tab)}<figcaption>${cap2}</figcaption></figure></div>
    <p class="hint">Worked out from the family tree only: Kindred reads no DNA results. These are averages, and they hold only if the parents in the file are the biological ones. Parents marked as adoptive or foster are left out.</p></div>`);
}

export function init() {
  pageEl.addEventListener('click', e => {
    const o = e.target.closest('[data-dnaof]'); if (o){ openDNA(o.dataset.dnaof); return; }
    const t = e.target.closest('[data-dna]'); if (t){ openDNA(state.page.id, t.dataset.dna); return; }
    if (e.target.closest('[data-dnahl]')){ const ids = dnaSet, g = state.page; step(() => { state.page = null; state.hl = {pids: new Set(ids), pairs: null, label: `${DNA_TABS[g.tab]} of ${P(g.id).name}`}; applyHL(); }); const n = ids.filter(shows).length; if (n < ids.length) toast(`${n.toLocaleString()} of ${ids.length.toLocaleString()} are in this chart.`); }
  });
}
