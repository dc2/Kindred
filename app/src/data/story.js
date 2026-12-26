import { lang } from '../i18n.js';
import { words } from '../locales/words.js';
import { storyDe } from './story-de.js';
import { ORD } from '../locales/kin.js';
import { ageBetween } from './gedcom.js';
import { F, P, fatherOf, motherOf, parentFamily, spouseIn } from './relations.js';
import { esc } from '../ui/dom.js';
import { lifeRange } from '../charts/timeline.js';

/* =====================================================================
   Life story — a short written biography from the records
   ===================================================================== */
const NUMW = {en: ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], de: ['kein', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf']};
export const numw = n => NUMW[lang()][n] || String(n);
const ORDW = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
export const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
export const lower = s => lang() === 'de' ? s : s.toLowerCase(); // inside a sentence; German nouns keep their capital
export const listJoin = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + (lang() === 'de' ? ' und ' : ' and ') + a[a.length - 1];
const article = w => /^[aeiou]/i.test(w) ? 'an' : 'a';
export function when(d){
  if (!d || d.y == null) return '';
  const w = words(), M = w.monthsFull, y = d.y < 0 ? w.bc(-d.y) : d.y;
  if (lang() === 'de') return !d.qual ? d.d ? `am ${d.d}. ${M[d.m]} ${y}` : d.m ? `im ${M[d.m]} ${y}` : `${y}` : d.qual === 'range' ? `zwischen ${d.text.replace(' – ', ' und ')}` : `${{before: 'vor', after: 'nach', from: 'ab', until: 'bis'}[d.qual] || 'um'} ${y}`;
  switch (d.qual){
    case null: case undefined: case '': return d.d ? `on ${d.d} ${M[d.m]} ${y}` : d.m ? `in ${M[d.m]} ${y}` : `in ${y}`;
    case 'before': return `before ${y}`;
    case 'after': return `after ${y}`;
    case 'range': return `between ${d.text.replace(' – ', ' and ')}`;
    case 'from': return `from ${y}`;
    case 'until': return `until ${y}`;
    default: return `around ${y}`;
  }
}
const at = pl => pl ? ` in ${esc(pl)}` : '';
export const plink = p => `<button class="link" data-go="${esc(p.id)}">${esc(p.name)}</button>`;
function storyEn(p, hide){
  const NOW = new Date().getFullYear();
  const first = (p.given || '').split(' ')[0] || p.name;
  const he = p.sex === 'M' ? 'he' : p.sex === 'F' ? 'she' : first;
  const his = p.sex === 'M' ? 'his' : p.sex === 'F' ? 'her' : `${first}’s`;
  const bd = p.birth?.date || p.birthAlt?.date, dd = p.death?.date || p.deathAlt?.date;
  const ageAt = d => { const a = ageBetween(bd, d); return a && a.y >= 0 ? a.y : null; };
  const atAge = d => { const a = ageAt(d); return a != null ? (a === 0 ? 'as a baby' : `at ${a}`) : ''; };
  const out = [];
  // birth and parents
  const f = parentFamily(p), fa = fatherOf(p), mo = motherOf(p);
  let s = `${esc(p.name)} was born${bd ? ' ' + when(bd) : ''}${at(p.birth?.place || p.birthAlt?.place)}`;
  if (fa || mo){
    const kids = f ? f.children.length : 1, idx = f ? f.children.indexOf(p.id) : 0;
    const par = [fa, mo].filter(Boolean).map(plink);
    s += kids <= 1 ? `, the only child of ${listJoin(par)}` : `, the ${idx === 0 ? 'eldest' : idx === kids - 1 ? 'youngest' : ORDW[idx + 1] || ORD(idx + 1)} of ${numw(kids)} children of ${listJoin(par)}`;
  }
  out.push(s + '.');
  const chr = p.events.find(e => e.tag === 'CHR' || e.tag === 'BAPM');
  if (chr && (chr.date || chr.place)) out.push(`${cap(he)} was ${chr.tag === 'CHR' ? 'christened' : 'baptised'}${chr.date ? ' ' + when(chr.date) : ''}${at(chr.place)}.`);
  // childhood losses
  for (const [par, w] of [[fa, 'father'], [mo, 'mother']]){
    if (!par || par.death?.tag !== 'DEAT') continue;
    const a = ageAt(par.death.date);
    if (a != null && a < 18) out.push(`${cap(his)} ${w} ${plink(par)} died when ${he} was ${a === 0 ? 'still a baby' : a}.`);
  }
  out.push(null); // paragraph break: adult life
  // work, education
  const occ = [...new Set(p.events.filter(e => e.tag === 'OCCU' && e.value).map(e => e.value.trim().toLowerCase()))];
  if (occ.length) out.push(`${cap(he)} worked as ${occ.map(o => `${article(o)} ${esc(o)}`).join(' and later as ')}.`);
  const grad = p.events.find(e => (e.tag === 'GRAD' || e.tag === 'EDUC') && (e.value || e.place));
  if (grad) out.push(`${cap(he)} ${grad.tag === 'GRAD' ? 'graduated' : 'studied'}${grad.value ? ` (${esc(grad.value.toLowerCase())})` : ''}${grad.date ? ' ' + when(grad.date) : ''}${at(grad.place)}.`);
  // moves and marriages are told in the order they happened
  const adult = [];
  const em = p.events.find(e => e.tag === 'EMIG'), im = p.events.find(e => e.tag === 'IMMI');
  if (em || im){
    const d = (em || im).date, a = atAge(d);
    let m = `${a ? cap(a) + ', ' + he : cap(he)} ${em ? 'emigrated' : 'immigrated'}`;
    if (em) m += em.place ? ` from ${esc(em.place)}` : '';
    if (em && im) m += `${im.place ? `, arriving in ${esc(im.place)}` : ''}${im.date ? ' ' + when(im.date) : ''}`;
    else if (im) m += `${im.place ? ` to ${esc(im.place)}` : ''}${d ? ' ' + when(d) : ''}`;
    else if (d) m += ' ' + when(d);
    adult.push({k: d?.sort ?? 0, t: m + '.'});
  }
  // partners and children
  const fams = p.fams.map(F).sort((a, b) => (a.marriage?.date?.sort ?? 9e9) - (b.marriage?.date?.sort ?? 9e9));
  fams.forEach((fm, i) => {
    const sp = spouseIn(fm, p.id) ? P(spouseIn(fm, p.id)) : null, md = fm.marriage?.date;
    let t = '';
    const priv = sp && hide && hide.has(sp.id);
    if (priv) t = `${cap(he)} was married${i ? ' again' : ''}.`;
    else if (sp){
      const a = atAge(md);
      t = `${i ? 'Later, ' + (a ? a + ', ' : '') + he : (a ? cap(a) + ', ' + he : cap(he))} married ${plink(sp)}${md ? ' ' + when(md) : ''}${at(fm.marriage?.place)}.`;
    }
    const kids = fm.children.map(P);
    if (kids.length){
      const who = sp ? 'They' : cap(he);
      t += ` ${who} had ${numw(kids.length)} ${kids.length === 1 ? 'child' : 'children'}${kids.length <= 6 ? (kids.length === 1 ? ', ' : ': ') + listJoin(kids.map(plink)) : ''}.`;
    }
    if (fm.divorced && !priv){ const dv = fm.events.find(e => e.tag === 'DIV' || e.tag === 'ANUL'); t += ` The marriage ended in ${dv?.tag === 'ANUL' ? 'annulment' : 'divorce'}${dv?.date ? ' ' + when(dv.date) : ''}.`; }
    else if (sp && sp.death?.date && (!dd || sp.death.date.sort < dd.sort)){
      const a = ageAt(sp.death.date);
      t += ` ${esc((sp.given || sp.name).split(' ')[0])} died ${when(sp.death.date)}${a != null ? `, when ${he} was ${a}` : ''}.`;
    }
    if (t) adult.push({k: md?.sort ?? (adult.length ? adult[adult.length - 1].k : 0), t: t.trim()});
  });
  out.push(...adult.sort((a, b) => a.k - b.k).map(x => x.t));
  // children who died first
  if (dd){
    const kids = fams.flatMap(fm => fm.children.map(P));
    const lost = kids.filter(c => c.death?.date && c.death.date.sort != null && c.death.date.sort < dd.sort);
    if (lost.length) out.push(`${cap(he)} outlived ${lost.length === kids.length ? (kids.length === 1 ? 'that child' : `all ${numw(kids.length)} of ${his} children`) : `${numw(lost.length)} of ${his} ${numw(kids.length)} children`}.`);
  }
  const r = lifeRange(p);
  if (r && !r.estS && !r.estE && r.s < 1914 && r.e > 1945) out.push(`${cap(he)} lived through both World Wars.`);
  out.push(null); // paragraph break: the end
  // death
  if (p.death){
    const a = ageAt(dd), bur = p.events.find(e => e.tag === 'BURI' || e.tag === 'CREM');
    let t = `${cap(he)} died${dd ? ' ' + when(dd) : ''}${at(p.death.place)}${a != null ? `${p.death.place ? ',' : ''} at the age of ${a}` : ''}`;
    if (bur?.place && bur.place !== p.death.place) t += `, and was ${bur.tag === 'CREM' ? 'cremated' : 'buried'} in ${esc(bur.place)}`;
    out.push(t + '.');
  } else if (bd?.y && bd.y > NOW - 105){
    const a = NOW - bd.y;
    if (a >= 0) out.push(`${cap(he)} would be about ${a} today.`);
  }
  return out;
}
export function storyOf(p, hide){ // hide: living people whose weddings are not told
  const out = (lang() === 'de' ? storyDe : storyEn)(p, hide), paras = out.map(x => x ?? '\u0001').join(' ').split('\u0001').map(x => x.trim()).filter(Boolean);
  return out.filter(Boolean).length > 1 || fatherOf(p) || motherOf(p) || p.birth?.date || p.birthAlt?.date ? paras.map(x => `<p>${x}</p>`).join('') : '';
}
