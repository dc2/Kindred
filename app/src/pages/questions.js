import { bloodLabel } from '../locales/kin.js';
import { norm } from '../data/gedcom.js';
import { D, F, P, childrenOf, fatherOf, hasParents, lifespan, motherOf, parentFamily, shortPlace, siblingsOf, spouseIn, word } from '../data/relations.js';
import { esc, pageEl, state } from '../ui/dom.js';
import { avatar } from '../ui/photos.js';
import { lifeItems, placeBtn } from '../ui/panel.js';
import { step } from '../ui/steps.js';
import { toast } from '../ui/files.js';
import { ancestorsDist } from '../data/kinship.js';
import { byYear } from '../charts/lenses.js';
import { cap, listJoin, numw, plink } from '../data/story.js';
import { download } from '../charts/export.js';
import { allEvents, birthOf, countBy, deathOf, firstName, memo, placeKey, placeParts, plural, rowsHTML, sourceIndex, yearsText } from './pages.js';
import { closeBtn } from './profile.js';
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
const famByPlace = () => memo('famplaces', () => { const m = new Map(); for (const f of D.families.values()){ const ks = new Set(); for (const e of f.events) if (e.place) ks.add(placeKey(e.place)); for (const id of [f.husb, f.wife, ...f.children]) if (id) for (const e of P(id).events) if (e.place && !loose(e.date)) ks.add(placeKey(e.place)); const h = f.husb && P(f.husb); if (!h) continue; const n = norm(firstName(h)), tags = ['s ' + norm(h.surname || ''), ...[2, 3, 4].map(l => 'g ' + n.slice(0, l))]; for (const k of ks) for (const t of new Set(tags)) (m.get(k + '\n' + t) || m.set(k + '\n' + t, []).get(k + '\n' + t)).push(f); } return m; }); // by place, with the husband's surname or the start of his first name
// couples of the file who were in the right place at the right time; suggestions, never findings
function couldBeParents(p){
  const by = byYear(p), pl = p.birth?.place || p.events.find(e => e.place)?.place; if (!by || !pl) return []; const ages = parentAges(), out = [], pf = parentFamily(p), sur = norm(p.surname || ''), pat = patronym(p), key = placeKey(pl), down = memo('down:' + p.id, () => { const s = new Set([p.id]); let g = [p.id]; while (g.length){ const n = []; for (const x of g) for (const c of childrenOf(P(x))) if (!s.has(c.id)){ s.add(c.id); n.push(c.id); } g = n; } return s; });
  const idx = famByPlace(), fams = new Set([...(sur && idx.get(`${key}\ns ${sur}`) || []), ...(pat && idx.get(`${key}\ng ${norm(pat).slice(0, 4)}`) || [])]);
  for (const f of fams){
    if (f === pf || f.children.includes(p.id) || [f.husb, f.wife].some(x => x && down.has(x)) || p.fams.includes(f.id)) continue; const h = f.husb && P(f.husb), w = f.wife && P(f.wife); if (!h && !w) continue; if (pf && ((pf.husb && f.husb && pf.husb !== f.husb) || (pf.wife && f.wife && pf.wife !== f.wife))) continue;
    const why = []; let s = 0, no = false;
    for (const [x, k] of [[h, 'M'], [w, 'F']]){ if (!x) continue; const y = byYear(x), d = deathOf(x); if (y){ const a = by - y; if (a < Math.min(16, ages[k][0]) || a > (k === 'F' ? 50 : 70)) no = true; else if (a >= ages[k][0] && a <= ages[k][1]) s++; } if (d && !loose(d) && d.y < by - (k === 'M' ? 1 : 0)) no = true; }
    if (no) continue; const last = h && sur && norm(h.surname || '') === sur; if (last){ s += 3; why.push('same surname'); }
    if (pat && h && norm(firstName(h)).startsWith(norm(pat).slice(0, 4))){ s += 3; why.push(`the surname suggests a father called ${pat}`); }
    const sib = f.children.map(P).filter(c => byYear(c)), here = sib.filter(c => c.birth?.place && placeKey(c.birth.place) === key), near = here.filter(c => Math.abs(byYear(c) - by) <= 12);
    if (sib.some(c => !loose(birthOf(c)) && !birthOf(c).qual && !loose(birthOf(p)) && !birthOf(p).qual && birthOf(c).m && birthOf(p).m && Math.abs((birthOf(c).y - by) * 12 + birthOf(c).m - birthOf(p).m) < 9 && !(birthOf(c).sort === birthOf(p).sort))) continue; // no room for another birth
    if (near.length){ s += 2; why.push(`${near.length === 1 ? 'a child' : numw(near.length) + ' children'} born in ${placeParts(key)[0]} within 12 years`); }
    if (sib.some(c => norm(firstName(c)) === norm(firstName(p)) && !(deathOf(c) && dayCmp(deathOf(c), birthOf(p)) === -1))){ s -= 3; why.push(`but already has a child called ${firstName(p)}`); }
    const kn = new Set(childrenOf(p).map(c => norm(firstName(c)))), nm = [h, w].filter(x => x && kn.has(norm(firstName(x)))); if (nm.length){ s += 1; why.push(`${firstName(p)} named a child ${listJoin(nm.map(firstName))}`); }
    if (s >= 4 && (last || why.some(x => x.startsWith('the surname')))) out.push({f, s, why});
  }
  return out.sort((a, b) => b.s - a.s).slice(0, 3);
}
const placeSources = () => memo('placesrc', () => { const m = new Map(); for (const x of allEvents()) if (x.e.place && x.e.sources.length && x.e.date?.y) for (const s of x.e.sources){ const k = placeKey(x.e.place); (m.get(k) || m.set(k, []).get(k)).push({s: D.cites.get(s)?.id || s, y: x.e.date.y}); } return m; });
function whereToLook(place, y1, y2, skip = []){ // sources of this file that cover the place and time
  const l = place && placeSources().get(placeKey(place)); if (!l) return []; return countBy(l.filter(x => x.y >= y1 - 15 && x.y <= y2 + 15 && !skip.includes(x.s)).map(x => x.s)).slice(0, 2).map(x => x[0]);
}
const srcTitle = id => D.sources.get(id)?.title || sourceIndex().get(id)?.title || id;
export const CASES = {parents: 'Missing parents', death: 'Unknown death', birth: 'Unknown birth'};
export function casesOf(p){ // the open questions about one person
  const out = [], living = memo('living', livingPeople).has(p.id), b = byYear(p), pl = p.birth?.place, f = parentFamily(p), ages = parentAges(), nm = firstName(p), look = (ids, what) => ids.map(s => `<li>${what} <button class="link" data-src="${esc(s)}">${esc(srcTitle(s))}</button>.</li>`);
  if (!hasParents(p) || !f.husb || !f.wife){
    const miss = !hasParents(p) ? ['father', 'mother'] : f.husb ? ['mother'] : ['father'], clues = [], next = [], cand = couldBeParents(p), pat = miss.includes('father') && patronym(p);
    if (b) clues.push(`${cap(listJoin(miss.map(m => { const a = ages[m === 'father' ? 'M' : 'F']; return `${m} probably born ${b - a[1]}–${b - a[0]}`; })))}, going by how old parents usually were.`); if (pl) clues.push(`${esc(nm)} was born in ${placeBtn(pl)}, so the family was there ${b ? `in ${b}` : 'then'}.`);
    if (pat) clues.push(`The surname ${esc(p.surname)} may be a patronymic: look for a father called ${esc(pat)}.`);
    const ks = childrenOf(p).filter(c => c.given), firstB = ks.find(c => c.sex === 'M'), firstG = ks.find(c => c.sex === 'F'), side = p.sex === 'F' ? ['mother’s father', 'mother’s mother'] : ['father’s father', 'father’s mother']; if (firstB || firstG) clues.push(`${[firstB && `The first known son is ${esc(firstName(firstB))}`, firstG && `${firstB ? 'the' : 'The'} first known daughter ${firstB ? '' : 'is '}${esc(firstName(firstG))}`].filter(Boolean).join(', ')}. First children were often named after grandparents.`);
    const bs = [...new Set(p.events.filter(e => ['BIRT', 'CHR', 'BAPM'].includes(e.tag)).flatMap(e => e.sources).map(s => D.cites.get(s)?.id || s))];
    next.push(...look(bs, `Read the birth or baptism again in`)); next.push(...look(whereToLook(pl, b || 0, b || 0, bs), bs.length ? 'Also try' : `Other records from there come from`)); if (!next.length) next.push(`<li>Look for the birth or baptism record${pl ? ` in ${esc(shortPlace(pl))}` : ''}${b ? `, ${b}` : ''}; it usually names the parents.</li>`);
    const mar = p.fams.map(F).find(x => x.marriage?.date?.y); if (mar) next.push(`<li>The marriage record of ${mar.marriage.date.y}${mar.marriage.place ? ` in ${esc(shortPlace(mar.marriage.place))}` : ''} may name the parents too.</li>`);
    out.push({k: 'parents', p, q: `Who ${miss.length > 1 ? 'were the parents' : `was the ${miss[0]}`} of ${p.name}?`, clues, next, cand, score: cand.length * 3 + clues.length + (bs.length ? 1 : 0)});
  }
  if (!deathOf(p) && !living && b){
    const evs = lifeItems(p).filter(e => !loose(e.date) && !['BURI', 'CREM', 'PROB'].includes(e.tag) && !(e.tag === '_CB' && p.sex === 'M')), last = evs.at(-1), age = last ? last.date.y - b : 0, clues = [], next = [], sp = p.fams.map(x => ({f: F(x), s: spouseIn(F(x), p.id) && P(spouseIn(F(x), p.id))})).filter(x => x.s);
    if (last) clues.push(`Last seen in ${last.date.y}${age > 0 ? `, aged about ${age}` : ''}: ${esc(last.label.toLowerCase())}${last.place ? ` in ${placeBtn(last.place)}` : ''}.`); for (const {s} of sp){ const w = deathOf(s); if (w && !loose(w)) clues.push(`${plink(s)}, ${word(p, 'his', 'her', 'the')} ${word(s, 'husband', 'wife', 'partner')}, died in ${w.y}; that record may say whether ${esc(nm)} was still alive.`); }
    const y0 = last ? last.date.y : b, y1 = Math.max(y0 + 1, b + 100); next.push(...look(whereToLook(last?.place || pl, y0, y0 + 40), 'Records from there come from')); next.push(`<li>Search deaths and burials ${y0}–${y1}${last?.place ? ` in and around ${esc(shortPlace(last.place))}` : ''}.</li>`);
    out.push({k: 'death', p, q: `When did ${p.name} die?`, clues, next, cand: [], score: clues.length + (last && last.date.y > b ? 1 : 0)});
  }
  if (!b){
    const lo = [], hi = [], clues = [], next = []; const d = deathOf(p); for (const x of p.fams.map(F)) if (x.marriage?.date?.y){ hi.push(x.marriage.date.y - 16); lo.push(x.marriage.date.y - 45); clues.push(`Married in ${x.marriage.date.y}.`); }
    const kb = childrenOf(p).map(byYear).filter(Boolean); if (kb.length){ const a = ages[p.sex === 'M' ? 'M' : 'F']; hi.push(Math.min(...kb) - Math.min(18, a[0])); lo.push(Math.max(...kb) - a[1] - 5); clues.push(`Children born ${yearsText(kb)}.`); } const sb = siblingsOf(p).map(byYear).filter(Boolean); if (sb.length){ hi.push(Math.min(...sb) + 25); lo.push(Math.max(...sb) - 25); clues.push(`Brothers and sisters born ${yearsText(sb)}.`); } if (d?.y){ hi.push(d.y); lo.push(d.y - 100); clues.push(`Died in ${d.y}.`); }
    const y0 = Math.max(...lo), y1 = Math.min(...hi), ok = lo.length && y0 <= y1; if (ok) clues.unshift(`Probably born ${y0 === y1 ? 'about ' + y0 : `${y0}–${y1}`}.`); const at = pl || childrenOf(p).find(c => c.birth?.place)?.birth.place; if (at) next.push(...look(ok ? whereToLook(at, y0, y1) : [], 'Records from there come from')); next.push(`<li>Look for a birth or baptism${ok ? ` ${y0}–${y1}` : ''}${at ? ` in and around ${esc(shortPlace(at))}` : ''}.</li>`);
    if (!living || d) out.push({k: 'birth', p, q: `When was ${p.name} born?`, clues, next, cand: [], score: ok ? 3 : 0});
  }
  return out;
}
const allCases = () => memo('cases:' + state.home, () => [...ancestorsDist(state.home)].flatMap(([id, v]) => casesOf(P(id)).map(c => ({...c, d: v.d}))).sort((a, b) => !!b.cand.length - !!a.cand.length || a.d - b.d || b.score - a.score));
export function caseHTML(c, full){
  const cd = c.cand.map(({f, why}) => { const ps = [f.husb, f.wife].filter(Boolean).map(P); return `<li>${listJoin(ps.map(x => `${plink(x)} (${esc(lifespan(x) || 'no dates')})`))}<small>${esc(cap(why.join('; ')))}</small></li>`; }).join('');
  return `<article class="case s-${c.p.sex}"><header>${full ? avatar(c.p, 'sm') : ''}<div><h3>${full ? `<button class="link" data-profile="${esc(c.p.id)}">${esc(c.q)}</button>` : esc(c.q)}</h3>${full ? `<p class="hint">${esc(cap(c.d ? bloodLabel(c.d, 0, c.p.sex) : 'home person'))} · ${esc(lifespan(c.p) || 'no dates')}</p>` : ''}</div>${full ? `<button class="btn sm" data-notefor="${esc(c.p.id)}" style="margin-left:auto">Add note</button>` : ''}</header>${c.clues.length ? `<h4>What the file tells</h4><ul>${c.clues.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}${cd ? `<h4>Worth checking</h4><ul class="cand">${cd}</ul>` : ''}<h4>Where to look</h4><ul>${c.next.join('')}</ul></article>`;
}
export function cluesHTML(tab){
  const all = allCases(), n = countBy(all.map(c => c.k)), cnt = k => n.find(x => x[0] === k)?.[1] || 0, t = tab || 'parents', list = all.filter(c => c.k === t), hp = P(state.home), withC = list.filter(c => c.cand.length).length;
  return `<nav class="pnav top"><div class="wrap"><div class="chips tabs">${Object.entries(CASES).map(([k, l]) => `<button data-clue="${k}" aria-current="${k === t}">${l} <i>${cnt(k).toLocaleString()}</i></button>`).join('')}</div>${closeBtn()}</div></nav><div class="wrap body"><h1>Open questions</h1><p class="lead">What is still missing about ${esc(firstName(hp))}’s ancestors, what this file already hints at, and where to look next.</p>
    ${t === 'parents' && withC ? `<p class="hint">For ${plural(withC, 'person', 'people')}, the file has couples who were in the right place at the right time. They come first. These are suggestions to check, not findings: names and places repeat.</p>` : ''}<div class="pa cx-a">${all.length ? '<button class="btn sm" data-clueact="csv">Save as research list (CSV)</button>' : ''}<button class="btn sm" data-act="checks">Research checks</button></div>
    <div class="rows cases">${list.length ? rowsHTML(list, c => caseHTML(c, true)) : `<p class="missing">Nothing open here.</p>`}</div></div>`;
}
export function openClues(tab){ if (D) step(() => { state.page = {k: 'clues', tab: tab || Object.keys(CASES).find(k => allCases().some(c => c.k === k)) || 'parents'}; }); }
const strip = h => { const x = document.createElement('div'); x.innerHTML = h.replace(/<small>/g, ' – <small>'); return x.textContent; };

export function init() {
  pageEl.addEventListener('click', async e => {
    const t = e.target.closest('[data-clue]'); if (t){ openClues(t.dataset.clue); return; } if (!e.target.closest('[data-clueact]')) return;
    const rows = [['Question', 'Person', 'Life', 'Relation', 'What the file tells', 'Worth checking', 'Where to look'], ...allCases().map(c => [c.q, c.p.name, lifespan(c.p), c.d ? bloodLabel(c.d, 0, c.p.sex) : 'home person', c.clues.map(strip).join(' '), c.cand.map(({f, why}) => `${[f.husb, f.wife].filter(Boolean).map(x => `${P(x).name} (${lifespan(P(x))})`).join(' and ')}: ${why.join('; ')}`).join(' | '), c.next.map(strip).join(' ')])];
    if (await download(csvBlob(rows), 'Open questions.csv')) toast(`Saved ${plural(rows.length - 1, 'question')}`);
  });
}
