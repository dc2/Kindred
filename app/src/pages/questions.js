import { num, t } from '../i18n.js';
import { bloodLabel, kin } from '../locales/kin.js';
import { norm } from '../data/gedcom.js';
import { D, F, P, childrenOf, fatherOf, hasParents, lifespan, motherOf, parentFamily, shortPlace, siblingsOf, spouseIn } from '../data/relations.js';
import { esc, pageEl, state } from '../ui/dom.js';
import { lifeItems, placeBtn } from '../ui/panel.js';
import { step } from '../ui/steps.js';
import { toast } from '../ui/files.js';
import { ancestorsDist } from '../data/kinship.js';
import { byYear } from '../charts/lenses.js';
import { listJoin, lower, numw, plink } from '../data/story.js';
import { download } from '../charts/export.js';
import { allEvents, birthOf, countBy, deathOf, firstName, memo, placeKey, placeParts, sourceIndex, yearsText } from './pages.js';
import { livingPeople } from './share.js';
import { csvBlob } from './explorer.js';
import { dayCmp, loose } from './day.js';

/* =====================================================================
   Open questions — who is missing, what the file already hints at, and where to look
   ===================================================================== */
const parentAges = () => memo('parentages', () => { // how old parents were in this file; usual figures when there is too little to go by
  const m = [], w = []; for (const p of D.people.values()){ const b = byYear(p); if (!b) continue; for (const [x, l] of [[fatherOf(p), m], [motherOf(p), w]]){ const y = x && byYear(x); if (y && b - y > 13 && b - y < 75) l.push(b - y); } }
  const q = (l, d) => { if (l.length < 40) return d; l.sort((a, b) => a - b); return [l[Math.floor(l.length * .05)], l[Math.floor(l.length * .95)]]; }; return {M: q(m, [20, 55]), F: q(w, [17, 45])}; });
const patronym = p => { const m = /^(.{2,}?)s?(son|sson|dotter|sdotter|sen|datter|sdatter|dóttir)$/i.exec(p.surname || ''); return m ? m[1].replace(/s$/i, '') : null; };
const famByPlace = () => memo('famplaces', () => { const m = new Map(); for (const f of D.families.values()){ const ks = new Set(); for (const e of f.events) if (e.place) ks.add(placeKey(e.place)); for (const id of [f.husb, f.wife, ...f.children]) if (id) for (const e of P(id).events) if (e.place && !loose(e.date)) ks.add(placeKey(e.place)); const h = f.husb && P(f.husb); if (!h) continue; const n = norm(firstName(h)), tags = ['s ' + norm(h.surname || ''), ...[2, 3, 4].map(l => 'g ' + n.slice(0, l))]; for (const k of ks) for (const tag of new Set(tags)) (m.get(k + '\n' + tag) || m.set(k + '\n' + tag, []).get(k + '\n' + tag)).push(f); } return m; }); // by place, with the husband's surname or the start of his first name
// couples of the file who were in the right place at the right time; suggestions, never findings
function couldBeParents(p){
  const by = byYear(p), pl = p.birth?.place || p.events.find(e => e.place)?.place; if (!by || !pl) return []; const ages = parentAges(), out = [], pf = parentFamily(p), sur = norm(p.surname || ''), pat = patronym(p), key = placeKey(pl), down = memo('down:' + p.id, () => { const s = new Set([p.id]); let g = [p.id]; while (g.length){ const n = []; for (const x of g) for (const c of childrenOf(P(x))) if (!s.has(c.id)){ s.add(c.id); n.push(c.id); } g = n; } return s; });
  const idx = famByPlace(), fams = new Set([...(sur && idx.get(`${key}\ns ${sur}`) || []), ...(pat && idx.get(`${key}\ng ${norm(pat).slice(0, 4)}`) || [])]);
  for (const f of fams){
    if (f === pf || f.children.includes(p.id) || [f.husb, f.wife].some(x => x && down.has(x)) || p.fams.includes(f.id)) continue; const h = f.husb && P(f.husb), w = f.wife && P(f.wife); if (!h && !w) continue; if (pf && ((pf.husb && f.husb && pf.husb !== f.husb) || (pf.wife && f.wife && pf.wife !== f.wife))) continue;
    const why = []; let s = 0, no = false, byFather = false;
    for (const [x, k] of [[h, 'M'], [w, 'F']]){ if (!x) continue; const y = byYear(x), d = deathOf(x); if (y){ const a = by - y; if (a < Math.min(16, ages[k][0]) || a > (k === 'F' ? 50 : 70)) no = true; else if (a >= ages[k][0] && a <= ages[k][1]) s++; } if (d && !loose(d) && d.y < by - (k === 'M' ? 1 : 0)) no = true; }
    if (no) continue; const last = h && sur && norm(h.surname || '') === sur; if (last){ s += 3; why.push(t('questions.why.surname')); }
    if (pat && h && norm(firstName(h)).startsWith(norm(pat).slice(0, 4))){ s += 3; byFather = true; why.push(t('questions.why.patronym', {name: pat})); }
    const sib = f.children.map(P).filter(c => byYear(c)), here = sib.filter(c => c.birth?.place && placeKey(c.birth.place) === key), near = here.filter(c => Math.abs(byYear(c) - by) <= 12);
    if (sib.some(c => !loose(birthOf(c)) && !birthOf(c).qual && !loose(birthOf(p)) && !birthOf(p).qual && birthOf(c).m && birthOf(p).m && Math.abs((birthOf(c).y - by) * 12 + birthOf(c).m - birthOf(p).m) < 9 && !(birthOf(c).sort === birthOf(p).sort))) continue; // no room for another birth
    if (near.length){ s += 2; why.push(t('questions.why.near', {n: numw(near.length), place: placeParts(key)[0]}, near.length)); }
    if (sib.some(c => norm(firstName(c)) === norm(firstName(p)) && !(deathOf(c) && dayCmp(deathOf(c), birthOf(p)) === -1))){ s -= 3; why.push(t('questions.why.taken', {name: firstName(p)})); }
    const kn = new Set(childrenOf(p).map(c => norm(firstName(c)))), nm = [h, w].filter(x => x && kn.has(norm(firstName(x)))); if (nm.length){ s += 1; why.push(t('questions.why.named', {name: firstName(p), names: listJoin(nm.map(firstName))})); }
    if (s >= 4 && (last || byFather)) out.push({f, ps: [h, w].filter(Boolean), s, why});
  }
  return out.sort((a, b) => b.s - a.s).slice(0, 3);
}
const placeSources = () => memo('placesrc', () => { const m = new Map(); for (const x of allEvents()) if (x.e.place && x.e.sources.length && x.e.date?.y) for (const s of x.e.sources){ const k = placeKey(x.e.place); (m.get(k) || m.set(k, []).get(k)).push({s: D.cites.get(s)?.id || s, y: x.e.date.y}); } return m; });
function whereToLook(place, y1, y2, skip = []){ // sources of this file that cover the place and time
  const l = place && placeSources().get(placeKey(place)); if (!l) return []; return countBy(l.filter(x => x.y >= y1 - 15 && x.y <= y2 + 15 && !skip.includes(x.s)).map(x => x.s)).slice(0, 2).map(x => x[0]);
}
const srcTitle = id => D.sources.get(id)?.title || sourceIndex().get(id)?.title || id;
export const CASES = ['parents', 'death', 'birth'];
/* The open questions about one person. Clues, where to look and why a couple fits are sentences ready to show:
   clues and next with links to people, places and sources in them, why as plain text */
export function casesOf(p){
  const out = [], living = memo('living', livingPeople).has(p.id), b = byYear(p), pl = p.birth?.place, f = parentFamily(p), ages = parentAges(), name = esc(firstName(p));
  const at = place => place ? ` in ${esc(shortPlace(place))}` : '', around = place => place ? t('questions.around', {place: esc(shortPlace(place))}) : '';
  const look = (ids, k) => ids.map(s => t(`questions.look.${k}`, {source: `<button class="link" data-src="${esc(s)}">${esc(srcTitle(s))}</button>`}));
  if (!hasParents(p) || !f.husb || !f.wife){
    const noF = !hasParents(p) || !f.husb, noM = !hasParents(p) || !f.wife, k = noF && noM ? 'parents' : noF ? 'father' : 'mother', clues = [], next = [], cand = couldBeParents(p), pat = noF && patronym(p), then = a => `${b - a[1]}–${b - a[0]}`;
    if (b) clues.push(t(`questions.ages.${k}`, {father: then(ages.M), mother: then(ages.F)})); if (pl) clues.push(t(b ? 'questions.clue.bornIn' : 'questions.clue.bornThen', {name, place: placeBtn(pl), year: b}));
    if (pat) clues.push(t('questions.clue.patronym', {surname: esc(p.surname), name: esc(pat)}));
    const ks = childrenOf(p).filter(c => c.given), son = ks.find(c => c.sex === 'M'), daughter = ks.find(c => c.sex === 'F'); if (son || daughter) clues.push(t(`questions.clue.${son && daughter ? 'firstBoth' : son ? 'firstSon' : 'firstDaughter'}`, {son: son && esc(firstName(son)), daughter: daughter && esc(firstName(daughter))}));
    const bs = [...new Set(p.events.filter(e => ['BIRT', 'CHR', 'BAPM'].includes(e.tag)).flatMap(e => e.sources).map(s => D.cites.get(s)?.id || s))];
    next.push(...look(bs, 'again')); next.push(...look(whereToLook(pl, b || 0, b || 0, bs), bs.length ? 'also' : 'others')); if (!next.length) next.push(t('questions.look.birth', {at: at(pl), of: b ? t('questions.ofYear', {year: b}) : ''}));
    const mar = p.fams.map(F).find(x => x.marriage?.date?.y); if (mar) next.push(t('questions.look.marriage', {year: mar.marriage.date.y, at: at(mar.marriage.place)}));
    out.push({k: 'parents', p, q: t(`questions.q.${k}`, {name: p.name}), clues, next, cand, score: cand.length * 3 + clues.length + (bs.length ? 1 : 0)});
  }
  if (!deathOf(p) && !living && b){
    const evs = lifeItems(p).filter(e => !loose(e.date) && !['BURI', 'CREM', 'PROB'].includes(e.tag) && !(e.tag === '_CB' && p.sex === 'M')), last = evs.at(-1), age = last ? last.date.y - b : 0, clues = [], next = [];
    if (last) clues.push(t(age > 0 ? 'questions.clue.seenAged' : 'questions.clue.seen', {year: last.date.y, n: age, what: esc(lower(last.label)), at: last.place ? ` in ${placeBtn(last.place)}` : ''}, age));
    for (const s of p.fams.map(x => P(spouseIn(F(x), p.id))).filter(Boolean)){ const w = deathOf(s); if (w && !loose(w)) clues.push(t('questions.clue.partner', {partner: plink(s), rel: kin().theirPartner(p.sex, s.sex), year: w.y, name})); }
    const y0 = last ? last.date.y : b, y1 = Math.max(y0 + 1, b + 100); next.push(...look(whereToLook(last?.place || pl, y0, y0 + 40), 'there')); next.push(t('questions.look.death', {years: `${y0}–${y1}`, around: around(last?.place)}));
    out.push({k: 'death', p, q: t('questions.q.death', {name: p.name}), clues, next, cand: [], score: clues.length + (last && last.date.y > b ? 1 : 0)});
  }
  if (!b){
    const lo = [], hi = [], clues = [], next = [], clue = (k, v) => clues.push(t(`questions.clue.${k}`, v)), d = deathOf(p); for (const x of p.fams.map(F)) if (x.marriage?.date?.y){ hi.push(x.marriage.date.y - 16); lo.push(x.marriage.date.y - 45); clue('married', {year: x.marriage.date.y}); }
    const kb = childrenOf(p).map(byYear).filter(Boolean); if (kb.length){ const a = ages[p.sex === 'M' ? 'M' : 'F']; hi.push(Math.min(...kb) - Math.min(18, a[0])); lo.push(Math.max(...kb) - a[1] - 5); clue('children', {years: yearsText(kb)}); }
    const sb = siblingsOf(p).map(byYear).filter(Boolean); if (sb.length){ hi.push(Math.min(...sb) + 25); lo.push(Math.max(...sb) - 25); clue('siblings', {years: yearsText(sb)}); } if (d?.y){ hi.push(d.y); lo.push(d.y - 100); clue('died', {year: d.y}); }
    const y0 = Math.max(...lo), y1 = Math.min(...hi), ok = lo.length && y0 <= y1; if (ok) clues.unshift(t(y0 === y1 ? 'questions.clue.bornAbout' : 'questions.clue.bornBetween', {year: y0, years: `${y0}–${y1}`}));
    const from = pl || childrenOf(p).find(c => c.birth?.place)?.birth.place; if (from) next.push(...look(ok ? whereToLook(from, y0, y1) : [], 'there')); next.push(t('questions.look.birthThen', {years: ok ? ` ${y0}–${y1}` : '', around: around(from)}));
    if (!living || d) out.push({k: 'birth', p, q: t('questions.q.birth', {name: p.name}), clues, next, cand: [], score: ok ? 3 : 0});
  }
  return out;
}
export const allCases = () => memo('cases:' + state.home, () => [...ancestorsDist(state.home)].flatMap(([id, v]) => casesOf(P(id)).map(c => ({...c, d: v.d}))).sort((a, b) => !!b.cand.length - !!a.cand.length || a.d - b.d || b.score - a.score));
export function openClues(tab){ if (D) step(() => { state.page = {k: 'clues', tab: tab || CASES.find(k => allCases().some(c => c.k === k)) || 'parents'}; }); }
const strip = h => { const x = document.createElement('div'); x.innerHTML = h; return x.textContent; };

export function init() {
  pageEl.addEventListener('click', async e => {
    const tab = e.target.closest('[data-clue]'); if (tab){ openClues(tab.dataset.clue); return; } if (!e.target.closest('[data-clueact]')) return;
    const heads = ['question', 'person', 'life', 'relation', 'tells', 'check', 'look'].map(k => t(`questions.col.${k}`));
    const rows = allCases().map(c => [c.q, c.p.name, lifespan(c.p), c.d ? bloodLabel(c.d, 0, c.p.sex) : lower(t('common.homePerson')), c.clues.map(strip).join(' '), c.cand.map(({ps, why}) => `${listJoin(ps.map(x => `${x.name} (${lifespan(x)})`))}: ${why.join('; ')}`).join(' | '), c.next.map(strip).join(' ')]), name = t('questions.csvName');
    if (await download(csvBlob([heads, ...rows]), `${name}.csv`)) toast(t('questions.saved', {n: num(rows.length)}, rows.length));
  });
}
