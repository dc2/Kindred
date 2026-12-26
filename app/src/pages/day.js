import { words } from '../locales/words.js';
import { ageBetween } from '../data/gedcom.js';
import { F, P, childrenOf, fatherOf, motherOf, parentFamily, shortPlace, siblingsOf, spouseIn, word } from '../data/relations.js';
import { $, clamp, esc, pageEl, state } from '../ui/dom.js';
import { avatar } from '../ui/photos.js';
import { lifeItems } from '../ui/panel.js';
import { step } from '../ui/steps.js';
import { toast } from '../ui/files.js';
import { kinship } from '../data/kinship.js';
import { lifeRange } from '../charts/timeline.js';
import { cap, numw, plink } from '../data/story.js';
import { allEvents, birthOf, deathOf, firstName, memo, placeKey, placeParts, plural, rowsHTML } from './pages.js';
import { pageFrame } from './book.js';

/* =====================================================================
   A day in their life — one date, one person, and everyone around them
   ===================================================================== */
const dayD = s => ({y: Math.floor(s / 10000), m: Math.floor(s / 100) % 100, d: s % 100, sort: s, qual: null});
const dayText = o => [o.d || '', o.m ? words().monthsFull[o.m] : '', o.y].filter(Boolean).join(' ');
const daySort = d => d.y * 10000 + (d.m || 0) * 100 + (d.m && d.d || 0);
export const loose = d => !d || d.y == null || ['before', 'after', 'range', '?', 'from', 'until'].includes(d.qual);
// is date a certainly before / after b? null when the file is not exact enough to tell
export function dayCmp(a, b){ if (!a || !b || a.y == null || b.y == null) return null; if (a.y !== b.y) return a.y < b.y ? -1 : 1; if (!a.m || !b.m) return null; if (a.m !== b.m) return a.m < b.m ? -1 : 1; if (!a.d || !b.d) return null; return Math.sign(a.d - b.d); }
export function openDay(pid, sort){
  const p = pid && P(pid); if (!p) return; if (!lifeRange(p)){ toast(`No dates are recorded for ${p.name}`); return; }
  step(() => { state.page = {k: 'day', id: pid, key: sort || bestDay(p)}; });
}
function dayStops(p){ // the dated moments of a life
  const seen = new Set(), out = []; for (const e of lifeItems(p)){ if (loose(e.date) || e.date.y < 1 || ['BURI', 'CREM', 'PROB', 'WILL'].includes(e.tag)) continue; const s = daySort(e.date); if (seen.has(s)) continue; seen.add(s); out.push({s, l: e.label}); } return out;
}
function bestDay(p){ const st = dayStops(p), r = lifeRange(p), full = x => x.s % 100 > 0; return (st.find(x => x.l === 'Marriage' && full(x)) || st.find(x => /^Birth of/.test(x.l) && full(x)) || st.find(x => x.l !== 'Birth' && x.l !== 'Death') || {s: Math.round((r.s + r.e) / 2) * 10000}).s; }
// what the file says about someone on that day
function onDay(p, t){
  const b = birthOf(p), d = deathOf(p), r = lifeRange(p), cb = dayCmp(b, t), cd = dayCmp(d, t), y = t.y;
  if (!r) return {st: 'unk', txt: 'no dates'};
  if (cb === 1 || (!b && r.s > y)){ let mo = null; if (b && b.m && t.m && !b.qual) mo = (b.y - y) * 12 + b.m - t.m; return {st: 'unborn', mo, txt: mo != null && mo < 12 ? (mo <= 0 ? 'born later that month' : `born ${plural(mo, 'month')} later`) : b ? b.y === y ? 'born later that year' : `born ${loose(b) || b.qual ? 'about ' : ''}${plural(b.y - y, 'year')} later` : 'born later'}; }
  if (cd === -1){ const n = y - d.y; return {st: 'dead', txt: n === 0 ? 'had died earlier that year' : loose(d) || d.qual ? `had died about ${plural(n, 'year')} before` : `had died ${plural(n, 'year')} before`}; }
  if (!d && !r.open && y > r.e) return {st: 'unk', txt: 'no death recorded'};
  if (!d && p.deceased && b && y - b.y > 90) return {st: 'unk', txt: 'no death recorded'};
  const a = b ? ageBetween(b, t) : null; return {st: 'alive', age: a?.y ?? (b ? y - b.y : null), sure: !!d || r.open, txt: cd === 0 ? 'died that day' : cb === 0 ? 'born that day' : a ? (a.y === 0 ? 'under a year old' : `${a.approx ? 'about ' : ''}${a.y}`) : b ? `about ${Math.max(0, y - b.y)}` : 'alive'};
}
function placeOn(p, t){ // the last place the records name by then
  let l = null; for (const e of lifeItems(p)){ if (e.minor || !e.place || loose(e.date)) continue; const c = dayCmp(e.date, t); if (c === 1) break; l = e.place; } return l;
}
export const nearKin = pid => memo('near:' + pid, () => { // everyone connected, closest first
  const m = new Map([[pid, 0]]); let gen = [pid]; for (let d = 1; d < 40 && gen.length; d++){ const next = [], go = id => { if (id && !m.has(id)){ m.set(id, d); next.push(id); } }; for (const id of gen){ const p = P(id), f = parentFamily(p); if (f){ go(f.husb); go(f.wife); } for (const c of childrenOf(p)) go(c.id); for (const x of p.fams) go(spouseIn(F(x), id)); } gen = next; } m.delete(pid); return m; });
const townFolk = () => memo('townfolk', () => { const m = new Map(); for (const x of allEvents()) if (x.e.place && !loose(x.e.date)){ const k = placeKey(x.e.place); for (const id of [x.pid, x.pid2]) if (id) (m.get(k) || m.set(k, new Set()).get(k)).add(id); } return m; });
export function dayHTML(id, key){
  const p = P(id), t = dayD(key), nm = esc(firstName(p)), me = onDay(p, t), r = lifeRange(p), stops = dayStops(p), when = t.d ? `on ${dayText(t)}` : t.m ? `in ${dayText(t)}` : `in ${t.y}`, here = placeOn(p, t);
  const job = lifeItems(p).filter(e => e.tag === 'OCCU' && e.value && (loose(e.date) || dayCmp(e.date, t) !== 1)).at(-1)?.value;
  const line = me.st === 'alive' ? `${nm} was ${me.txt === 'born that day' ? 'born that day' : me.txt === 'died that day' ? `${me.age ?? ''} years old and died that day` : /year old/.test(me.txt) ? me.txt : me.age != null ? `${me.txt} years old` : 'alive'}${here ? `. The last place recorded by then is ${esc(shortPlace(here))}` : ''}${job && (me.age ?? 0) > 13 ? `${here ? '; the work' : '. The work'} recorded is ${esc(job.toLowerCase())}` : ''}.` : `${nm} ${me.st === 'unborn' ? 'was ' : ''}${me.txt}.`;
  // the people closest, group by group
  const used = new Set([id]), f = parentFamily(p), par = [fatherOf(p), motherOf(p)].filter(Boolean), gp = par.flatMap(x => [fatherOf(x), motherOf(x)]).filter(Boolean), kids = childrenOf(p), sp = p.fams.map(x => ({f: F(x), p: spouseIn(F(x), id) && P(spouseIn(F(x), id))})).filter(x => x.p);
  const row = (x, rel, extra) => { const o = onDay(x, t); return {x, rel: extra || rel, o}; }, grp = (title, list) => { const l = list.filter(x => x && !used.has(x.x.id) && used.add(x.x.id)).sort((a, b) => (birthOf(a.x)?.sort ?? 9e9) - (birthOf(b.x)?.sort ?? 9e9)); return l.length ? {title, l} : null; };
  const groups = [grp('Grandparents', gp.map(x => row(x, word(x, 'grandfather', 'grandmother', 'grandparent')))), grp('Parents', par.map(x => row(x, word(x, 'father', 'mother', 'parent')))), grp('Brothers and sisters', siblingsOf(p).map(x => row(x, word(x, 'brother', 'sister', 'sibling')))),
    grp(sp.length > 1 ? 'Partners' : 'Partner', sp.map(({f, p: x}) => { const c = dayCmp(f.marriage?.date, t), w = word(x, 'husband', 'wife', 'partner'); return row(x, w, c === 1 ? 'future ' + w : c === 0 ? 'married that day' : w); })), grp('Children', kids.map(x => row(x, word(x, 'son', 'daughter', 'child')))), grp('Grandchildren', kids.flatMap(childrenOf).map(x => row(x, word(x, 'grandson', 'granddaughter', 'grandchild'))))].filter(Boolean);
  const card = ({x, rel, o}) => `<button class="row dy ${o.st} s-${x.sex}" data-go="${esc(x.id)}">${avatar(x, 'sm')}<span class="a"><b>${esc(x.name)}</b><small>${esc(cap(rel))}</small></span><span class="b">${o.st === 'alive' && o.age != null && /^\D*\d+$/.test(o.txt) ? `${esc(o.txt)} ${o.age === 1 ? 'year' : 'years'} old` : esc(o.txt)}</span></button>`;
  const show = g => { const near = g.title === 'Grandchildren' || g.title === 'Children' ? g.l.filter(c => c.o.st !== 'unborn' || (c.o.mo != null && c.o.mo < 9)) : g.l, later = g.l.length - near.length; return `<div><h3>${g.title}</h3>${near.map(card).join('')}${later ? `<p class="hint">${near.length ? plural(later, 'more', 'more') + ' born later' : `${plural(later, word1(g.title), g.title.toLowerCase())} born later`}</p>` : ''}</div>`; };
  const word1 = s => ({Children: 'child', Grandchildren: 'grandchild'})[s];
  const expecting = [...new Map([...nearKin(id)].filter(([, d]) => d <= 4).flatMap(([x]) => childrenOf(P(x))).concat(kids).map(c => [c.id, c])).values()].map(c => ({c, o: onDay(c, t)})).filter(({o}) => o.st === 'unborn' && o.mo != null && o.mo <= 8 && t.m).map(({c, o}) => { const m = motherOf(c); return m && `${plink(m)} was expecting ${plink(c)}, ${o.mo <= 0 ? 'born later that month' : `born ${plural(o.mo, 'month')} later`}.`; }).filter(Boolean);
  // what happened then
  const evs = allEvents().filter(x => !loose(x.e.date) && x.e.date.y === t.y).map(x => ({...x, c: dayCmp(x.e.date, t)})), same = evs.filter(x => x.c === 0 && t.d), year = evs.filter(x => x.c !== 0 || !t.d).sort((a, b) => (nearKin(id).get(a.pid) ?? (a.pid === id ? 0 : 99)) - (nearKin(id).get(b.pid) ?? (b.pid === id ? 0 : 99)) || a.e.date.sort - b.e.date.sort);
  const ev = x => { const a = P(x.pid), b = x.pid2 && P(x.pid2); return `<li><b>${esc(x.e.date.text)}</b> ${esc(x.e.label)}${x.e.value ? `, ${esc(x.e.value)}` : ''}: ${plink(a)}${b ? ` and ${plink(b)}` : ''}${x.e.place ? `, ${esc(shortPlace(x.e.place))}` : ''}</li>`; };
  // neighbours: others whose last recorded place was the same town
  const folk = here ? [...(townFolk().get(placeKey(here)) || [])].filter(x => !used.has(x)).map(x => ({x: P(x), o: onDay(P(x), t)})).filter(({x, o}) => { if (o.st !== 'alive') return false; const l = placeOn(x, t); return l && placeKey(l) === placeKey(here); }).sort((a, b) => (nearKin(id).get(a.x.id) ?? 99) - (nearKin(id).get(b.x.id) ?? 99)) : [];
  const alive = [...nearKin(id).keys()].filter(x => onDay(P(x), t).st === 'alive'), gens = me.st === 'alive' ? [gp, par, [p], kids, kids.flatMap(childrenOf)].filter(l => l.some(x => onDay(x, t).st === 'alive')).length : 0;
  const relRow = x => { const k = kinship(x.id, id), o = onDay(x, t); return `<button class="row s-${x.sex}" data-go="${esc(x.id)}">${avatar(x, 'sm')}<span class="a"><b>${esc(x.name)}</b><small>${esc(cap(k.label))}</small></span><span class="b">${o.age != null ? esc(o.txt) : ''}</span></button>`; };
  const y0 = r.s, y1 = Math.max(r.s + 1, r.e), near = stops.reduce((m, s) => Math.abs(s.s - key) < Math.abs((m?.s ?? 9e9) - key) ? s : m, null);
  return pageFrame('A day in their life', `<div class="wrap body dayp"><p class="bc"><button class="link" data-profile="${esc(id)}">${esc(p.name)}</button></p><h1>${esc(cap(dayText(t)))}</h1><p class="lead">${line}</p>
    <div class="dyc"><label class="mapyr"><input type="range" id="dayYr" min="${y0}" max="${y1}" value="${clamp(t.y, y0, y1)}" aria-label="Year"><output id="dayYrT">${t.y}</output></label><span class="hint">or a day the file knows about:</span></div>
    <div class="tags dys">${stops.map(s => `<button data-day="${s.s}" aria-current="${s.s === key}">${esc(s.l)} <i>${Math.floor(s.s / 10000)}</i></button>`).join('')}</div>
    ${same.length ? `<h3>That day</h3><ul class="dye">${same.slice(0, 12).map(ev).join('')}</ul>` : ''}${expecting.length ? `<h3>On the way</h3><ul class="dye">${expecting.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}
    ${groups.length ? `<h2 class="dyh">The closest family</h2><div class="dyg">${groups.map(show).join('')}</div>` : ''}
    ${folk.length ? `<h2 class="dyh">Also in ${esc(placeParts(here)[0])}</h2><p class="hint">${plural(folk.length, 'other person', 'other people')} whose last recorded place by then was the same. The file cannot say whether they knew each other.</p><div class="rows">${folk.slice(0, 12).map(({x, o}) => `<button class="row s-${x.sex}" data-go="${esc(x.id)}">${avatar(x, 'sm')}<span class="a"><b>${esc(x.name)}</b><small>${esc(nearKin(id).has(x.id) ? cap(kinship(x.id, id).label) : 'Not related in this file')}</small></span><span class="b">${o.age != null ? esc(o.txt) : ''}</span></button>`).join('')}</div>${folk.length > 12 ? `<p class="hint">and ${(folk.length - 12).toLocaleString()} more</p>` : ''}` : ''}
    ${year.length ? `<h2 class="dyh">${t.d ? 'The rest of ' : 'In '}${t.y}</h2><ul class="dye">${year.slice(0, 14).map(ev).join('')}</ul>${year.length > 14 ? `<p class="hint">and ${plural(year.length - 14, 'more event')} in the file</p>` : ''}` : ''}
    ${me.st === 'alive' && alive.length ? `<h2 class="dyh">If they had all come to dinner</h2><p class="hint">${plural(alive.length, 'relative')} ${alive.length === 1 ? 'was' : 'were'} alive ${when}, in-laws included${gens > 2 ? `, among them ${numw(gens)} generations from grandparents to grandchildren` : ''}. Closest first, with ages. People without a recorded death count for 60 years after their birth.</p><div class="rows">${rowsHTML(alive, x => relRow(P(x)))}</div>` : ''}</div>`);
}

export function init() {
  pageEl.addEventListener('click', e => { const b = e.target.closest('[data-day]'); if (b && state.page) openDay(b.dataset.who || state.page.id, +b.dataset.day || null); });
  pageEl.addEventListener('input', e => { if (e.target.id === 'dayYr') $('#dayYrT').textContent = e.target.value; });
  pageEl.addEventListener('change', e => { if (e.target.id === 'dayYr') openDay(state.page.id, +e.target.value * 10000); });
}
