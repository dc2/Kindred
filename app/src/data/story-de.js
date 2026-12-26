import { ageBetween } from './gedcom.js';
import { F, P, fatherOf, motherOf, parentFamily, spouseIn } from './relations.js';
import { cap, listJoin, numw, plink, when } from './story.js';
import { esc } from '../ui/dom.js';
import { lifeRange } from '../charts/timeline.js';

// The same life story as storyEn(), told in German: sentences of its own, because word order and cases differ.
const ORDW = ['', '', 'zweite', 'dritte', 'vierte', 'fünfte', 'sechste', 'siebte', 'achte', 'neunte', 'zehnte', 'elfte', 'zwölfte'];
const at = pl => pl ? ` in ${esc(pl)}` : '';
export function storyDe(p, hide){
  const NOW = new Date().getFullYear(), sex = p.sex, first = (p.given || '').split(' ')[0] || p.name;
  const er = sex === 'M' ? 'er' : sex === 'F' ? 'sie' : first, Er = cap(er), sein = sex === 'M' ? 'sein' : sex === 'F' ? 'ihr' : null, of = sein ? '' : ` von ${first}`;
  const bd = p.birth?.date || p.birthAlt?.date, dd = p.death?.date || p.deathAlt?.date;
  const ageAt = d => { const a = ageBetween(bd, d); return a && a.y >= 0 ? a.y : null; };
  const atAge = d => { const a = ageAt(d); return a == null ? '' : a === 0 ? 'Als Säugling' : `Mit ${a} Jahren`; };
  const out = [], f = parentFamily(p), fa = fatherOf(p), mo = motherOf(p);
  let s = `${esc(p.name)} wurde${bd ? ' ' + when(bd) : ''}${at(p.birth?.place || p.birthAlt?.place)} geboren`;
  if (fa || mo){
    const kids = f ? f.children.length : 1, idx = f ? f.children.indexOf(p.id) : 0, par = listJoin([fa, mo].filter(Boolean).map(plink));
    s += kids <= 1 ? `, als einziges Kind von ${par}` : `, als ${idx === 0 ? 'ältestes' : idx === kids - 1 ? 'jüngstes' : ORDW[idx + 1] ? ORDW[idx + 1] + 's' : `${idx + 1}.`} von ${numw(kids)} Kindern von ${par}`;
  }
  out.push(s + '.');
  const chr = p.events.find(e => e.tag === 'CHR' || e.tag === 'BAPM');
  if (chr && (chr.date || chr.place)) out.push(`${Er} wurde${chr.date ? ' ' + when(chr.date) : ''}${at(chr.place)} getauft.`);
  for (const [par, m] of [[fa, true], [mo, false]]){
    if (!par || par.death?.tag !== 'DEAT') continue;
    const a = ageAt(par.death.date); if (a == null || a >= 18) continue;
    const who = sein ? `${cap(sein)}${m ? '' : 'e'} ${m ? 'Vater' : 'Mutter'}` : `${m ? 'Der Vater' : 'Die Mutter'}${of}`;
    out.push(`${who} ${plink(par)} starb, als ${er} ${a === 0 ? 'noch ein Säugling' : a === 1 ? 'ein Jahr alt' : `${a} Jahre alt`} war.`);
  }
  out.push(null);
  const occ = [...new Set(p.events.filter(e => e.tag === 'OCCU' && e.value).map(e => e.value.trim()))];
  if (occ.length) out.push(`${Er} arbeitete als ${occ.map(esc).join(' und später als ')}.`);
  const grad = p.events.find(e => (e.tag === 'GRAD' || e.tag === 'EDUC') && (e.value || e.place));
  if (grad) out.push(`${Er} ${grad.tag === 'GRAD' ? 'schloss' : 'besuchte'}${grad.date ? ' ' + when(grad.date) : ''}${at(grad.place)} die Ausbildung${grad.tag === 'GRAD' ? ' ab' : ''}${grad.value ? ` (${esc(grad.value)})` : ''}.`);
  const adult = [], em = p.events.find(e => e.tag === 'EMIG'), im = p.events.find(e => e.tag === 'IMMI');
  if (em || im){
    const d = (em || im).date, a = atAge(d), lead = a ? `${a} wanderte ${er}` : `${Er} wanderte`;
    let m = em ? `${lead}${d && !(im && im.date) ? ' ' + when(d) : ''}${em.place ? ` aus ${esc(em.place)}` : ''} aus` : `${lead}${d ? ' ' + when(d) : ''}${im.place ? ` nach ${esc(im.place)}` : ''} ein`;
    if (em && im && (im.place || im.date)) m += ` und kam${im.date ? ' ' + when(im.date) : ''}${at(im.place)} an`;
    adult.push({k: d?.sort ?? 0, t: m + '.'});
  }
  const fams = p.fams.map(F).sort((a, b) => (a.marriage?.date?.sort ?? 9e9) - (b.marriage?.date?.sort ?? 9e9));
  fams.forEach((fm, i) => {
    const sid = spouseIn(fm, p.id), sp = sid ? P(sid) : null, md = fm.marriage?.date, priv = sp && hide && hide.has(sp.id); let t = '';
    if (priv) t = `${Er} war ${i ? 'noch einmal ' : ''}verheiratet.`;
    else if (sp){ const a = atAge(md); t = `${i ? `Später${a ? `, ${a.toLowerCase().replace('jahren', 'Jahren').replace('säugling', 'Säugling')},` : ''} heiratete ${er}` : a ? `${a} heiratete ${er}` : `${Er} heiratete`}${md ? ' ' + when(md) : ''}${at(fm.marriage?.place)} ${plink(sp)}.`; }
    const kids = fm.children.map(P);
    if (kids.length) t += ` ${sp ? 'Sie hatten' : `${Er} hatte`} ${kids.length === 1 ? 'ein Kind' : `${numw(kids.length)} Kinder`}${kids.length <= 6 ? (kids.length === 1 ? ', ' : ': ') + listJoin(kids.map(plink)) : ''}.`;
    if (fm.divorced && !priv){ const dv = fm.events.find(e => e.tag === 'DIV' || e.tag === 'ANUL'); t += ` Die Ehe wurde${dv?.date ? ' ' + when(dv.date) : ''} ${dv?.tag === 'ANUL' ? 'annulliert' : 'geschieden'}.`; }
    else if (sp && sp.death?.date && (!dd || sp.death.date.sort < dd.sort)){ const a = ageAt(sp.death.date); t += ` ${esc((sp.given || sp.name).split(' ')[0])} starb ${when(sp.death.date)}${a != null ? `, als ${er} ${a} Jahre alt war` : ''}.`; }
    if (t) adult.push({k: md?.sort ?? (adult.length ? adult[adult.length - 1].k : 0), t: t.trim()});
  });
  out.push(...adult.sort((a, b) => a.k - b.k).map(x => x.t));
  if (dd){
    const kids = fams.flatMap(fm => fm.children.map(P)), lost = kids.filter(c => c.death?.date && c.death.date.sort != null && c.death.date.sort < dd.sort);
    if (lost.length) out.push(`${Er} überlebte ${lost.length === kids.length ? kids.length === 1 ? 'dieses Kind' : `alle ${numw(kids.length)} Kinder` : `${lost.length === 1 ? 'eines' : numw(lost.length)} der ${numw(kids.length)} Kinder`}.`);
  }
  const r = lifeRange(p);
  if (r && !r.estS && !r.estE && r.s < 1914 && r.e > 1945) out.push(`${Er} erlebte beide Weltkriege.`);
  out.push(null);
  if (p.death){
    const a = ageAt(dd), bur = p.events.find(e => e.tag === 'BURI' || e.tag === 'CREM');
    let t = `${Er} starb${dd ? ' ' + when(dd) : ''}${at(p.death.place)}${a == null ? '' : a === 0 ? ' im ersten Lebensjahr' : ` im Alter von ${a} ${a === 1 ? 'Jahr' : 'Jahren'}`}`;
    if (bur?.place && bur.place !== p.death.place) t += ` und wurde in ${esc(bur.place)} ${bur.tag === 'CREM' ? 'eingeäschert' : 'begraben'}`;
    out.push(t + '.');
  } else if (bd?.y && bd.y > NOW - 105 && NOW >= bd.y) out.push(`${Er} wäre heute etwa ${NOW - bd.y} Jahre alt.`);
  return out;
}
