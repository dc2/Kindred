import { num, t } from '../i18n.js';
import { words } from '../locales/words.js';
import { ageBetween } from '../data/gedcom.js';
import { D, F, P, childrenOf, fatherOf, lifespan, motherOf, parentFamily, shortPlace, spouseIn } from '../data/relations.js';
import { cap } from '../data/story.js';
import { esc, pageEl, prefs, state } from '../ui/dom.js';
import { branchOf } from '../charts/slots.js';
import { descDist } from '../charts/fan.js';
import { showPath } from '../charts/highlights.js';
import { byYear, countryOf } from '../charts/lenses.js';
import { step } from '../ui/steps.js';
import { reroot, setView } from '../ui/navigation.js';
import { homeSlots } from './lines.js';
import {
  birthOf, countFrom, counting, deathOf, firstName, hub, kinScope, memo, openBrowse, placeKey, placeParts, setHub, setWide, yearsText,
} from './pages.js';
import { branchBits, branchInfo, lightUp, ofBranch } from './browse.js';
import { livingPeople } from './share.js';
import { median, patternsOf } from './patterns.js';
import { journeys, mapSoon, mp, placeFix } from './map.js';
import { stT } from './stats-tables.js';

/* =====================================================================
   Statistics: of everyone (b = 0) or of one of the four branches, its ancestors and everyone descended from them, as on the map.
   'all' puts the branches side by side. Pictures are in stats-pictures.js, tables in stats-tables.js
   ===================================================================== */
export const nText = (key, n, named) => t(key, {n: num(n), ...named}, n); // a text with a number in it, written as the language does
export const pairName = (a, b) => t('common.and', {a: a.name, b: b.name}), centuryName = c => t('stats.century', {y: c, n: c / 100 + 1});
export const countOf = arr => { const m = new Map(); for (const v of arr) if (v) m.set(v, (m.get(v) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
export const branchSlots = i => homeSlots().gens.slice(1).flat().filter(s => i ? s.g > 1 && branchOf(s) === i : true);
export const bornIn = p => (p.birth?.date || p.birthAlt?.date)?.qual ? t('stats.about', {y: byYear(p)}) : String(byYear(p));
export function statsOf(b){
  const ppl = statIds(b).map(P), has = new Set(ppl.map(p => p.id)), slots = branchSlots(b), anc = new Set(slots.map(s => s.pid)), avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const fams = [...D.families.values()].filter(f => has.has(f.husb) || has.has(f.wife)), NOW = new Date().getFullYear();
  const lived = ppl.map(p => ({p, a: ageBetween(p.birth?.date, p.death?.date)})).filter(x => x.a && x.a.y >= 1), big = fams.reduce((m, f) => f.children.length > (m?.children.length || 0) ? f : m, null);
  const wed = sex => ppl.filter(p => p.sex === sex).map(p => { const m = p.fams.map(id => F(id).marriage?.date).filter(d => d?.y).sort((x, z) => x.sort - z.sort)[0], a = m && ageBetween(p.birth?.date || p.birthAlt?.date, m); return a && a.y >= 12 ? a.y : null; }).filter(Boolean);
  const kids = fams.filter(f => { const y = f.marriage?.date?.y || Math.min(...f.children.map(c => byYear(P(c)) || 9999)); return f.children.length && y < NOW - 45; }).map(f => f.children.length); // families that are complete by now
  const rows = []; for (const s of slots) rows[s.g] = (rows[s.g] || 0) + 1;
  const born = [...anc].map(P).filter(byYear).sort((x, y) => byYear(x) - byYear(y));
  return {b, ppl, anc, fams, big, sur: countOf(ppl.map(p => p.surname)), giv: countOf(ppl.map(p => (p.given || '').split(' ')[0])), sex: countOf(ppl.map(p => p.sex)),
    years: yearsText(ppl.flatMap(p => [p.birth?.date?.y, p.death?.date?.y]).filter(y => y > 0)), places: countOf(ppl.flatMap(p => p.events.map(e => countryOf(e.place)))),
    jobs: countOf(ppl.flatMap(p => [...new Set(p.events.filter(e => e.tag === 'OCCU' && e.value).map(e => cap(e.value.trim())))])),
    life: avg(lived.map(x => x.a.y)), oldest: lived.map(x => ({p: x.p, a: exactAge(x.p.birth.date, x.p.death.date)})).reduce((m, x) => !m || x.a.v > m.a.v ? x : m, null), wm: wed('M'), wf: wed('F'), kids: avg(kids), first: born[0], back: Math.max(0, ...slots.map(s => s.g)),
    cent: countOf(ppl.map(p => p.birth?.date?.y > 0 ? Math.floor(p.birth.date.y / 100) * 100 : null)).sort((a, b) => a[0] - b[0]).map(([c, v]) => [centuryName(c), v]),
    pc: {rows: rows.map((known, g) => ({g, known, total: 2 ** (g - (b ? 2 : 0))})).filter(Boolean)}};
}
/* The statistics page: {k: 'stats', tab: b, key: section}. Everything is worked out for the people of the scope b and kept per file */
export const ST_SECS = ['overview', 'records', 'chains', 'life', 'time', 'people', 'couples', 'surnames', 'given', 'places', 'jobs'];
export const statScopes = () => branchInfo().filter(x => branchSlots(x.i).length);
export function showStats(b = 0, key = state.page?.k === 'stats' ? state.page.key : 'overview', from = countFrom()){
  if (!D) return; step(() => {
    state.page = {k: 'stats', tab: 0, key, ...from}; const got = statScopes(); b = b === 'all' ? got.length > 1 ? b : 0 : got.some(x => x.i === +b) ? +b : 0;
    state.page = {...state.page, tab: b, key: b === 'all' ? 'overview' : key};
  });
}
export const hubBtn = cls => hub() === state.home ? '' : `<button class="${cls}" data-hubhome title="${esc(t('stats.fromHomeTip'))}">${esc(t('stats.fromHome', {name: firstName(P(state.home))}))}</button>`;
const statIds = b => b ? ofBranch(kinScope(), b) : [...kinScope()];

export const stMemo = (name, b, make) => memo(`st:${name}:${b}:${state.page?.wide ? 'wide' : ''}:${hub()}`, make);
// an age in years with the part of a year behind the point where both days are known, so that close ages rank rightly
function exactAge(a, b){
  const g = ageBetween(a, b); if (!g) return null; if (g.approx || !a.d || !b.d) return {v: g.y, y: g.y, approx: g.approx};
  let m = b.m - a.m - (b.d < a.d ? 1 : 0); if (m < 0) m += 12; return {v: g.y + (m + ((b.d - a.d + 31) % 31) / 31) / 12, y: g.y, m};
}
const lifeText = a => a.approx ? t('common.aboutYears', a.y) : `${t('common.years', a.y)}${a.m ? `, ${t('stats.months', a.m)}` : ''}`;
export const today = () => { const t = new Date(); return {y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate()}; };
export const statPeople = b => stMemo('people', b, () => {
  const ppl = statIds(b).map(P), living = livingPeople(), slots = homeSlots().by, down = descDist(hub()), now = today(), big = D.people.size > 30000;
  const kidsOf = p => [...new Set(childrenOf(p))].filter(c => c.id !== p.id);
  const below = p => { const seen = new Set([p.id]), q = [p]; while (q.length) for (const c of childrenOf(q.pop())) if (!seen.has(c.id)){ seen.add(c.id); q.push(c); } return seen.size - 1; };
  return ppl.map(p => {
    const bd = birthOf(p), dd = deathOf(p), kids = kidsOf(p), wed = p.fams.map(id => F(id).marriage?.date).filter(d => d?.y).sort((x, y) => x.sort - y.sort)[0], fa = fatherOf(p), mo = motherOf(p), o = slots.get(p.id);
    const at2 = (c, q) => (q.sex === 'F' ? motherOf(c) : q.sex === 'M' ? fatherOf(c) : null)?.id === q.id && bd && birthOf(c) ? exactAge(bd, birthOf(c)) : null, at = x => x && bd && birthOf(x) ? exactAge(birthOf(x), bd) : null, age = exactAge(bd, dd), wa = wed && exactAge(bd, wed), alive = !dd && !p.deceased && living.has(p.id);
    return {p, bd, dd, age, raised: kids.map(c => ({c, a: at2(c, p)})).filter(x => x.a), alive, now: alive && bd ? exactAge(bd, now) : null, kids: kids.length, grand: new Set(kids.flatMap(k => childrenOf(k).map(c => c.id))).size, desc: big ? null : kids.length ? below(p) : 0, weds: p.fams.filter(id => spouseIn(F(id), p.id)).length, wed, wa: wa && wa.y >= 12 ? wa : null, moAge: at(mo), faAge: at(fa), fa, mo, gen: o ? o.slots[0].g : down.has(p.id) ? -down.get(p.id) : null, bits: branchBits(p.id)};
  });
});
export const statCouples = b => stMemo('couples', b, () => {
  const has = new Set(statPeople(b).map(x => x.p.id)), living = livingPeople(), now = today(), out = [];
  for (const f of D.families.values()){
    if (!f.husb || !f.wife || !(has.has(f.husb) || has.has(f.wife))) continue; const h = P(f.husb), w = P(f.wife), wed = f.marriage?.date?.y ? f.marriage.date : null, hb = birthOf(h), wb = birthOf(w), ends = [deathOf(h), deathOf(w)].filter(d => d?.y).sort((x, y) => x.sort - y.sort);
    const ys = f.children.map(c => byYear(P(c))).filter(Boolean), both = !f.divorced && living.has(h.id) && living.has(w.id), last = deathOf(ends[0] === deathOf(h) ? w : h);
    out.push({f, h, w, wed, place: f.marriage?.place, ha: wed && hb ? exactAge(hb, wed) : null, wa: wed && wb ? exactAge(wb, wed) : null, gap: hb?.y && wb?.y ? Math.abs(hb.y - wb.y) : null, len: wed && !f.divorced ? ends.length ? exactAge(wed, ends[0]) : both ? exactAge(wed, now) : null : null, sofar: both && !ends.length, widow: ends.length > 1 && has.has((ends[0] === deathOf(h) ? w : h).id) ? {a: exactAge(ends[0], last), p: ends[0] === deathOf(h) ? w : h} : null, kids: f.children.length, span: ys.length > 1 ? Math.max(...ys) - Math.min(...ys) : null, first: ys.length ? Math.min(...ys) : null});
  } return out;
});
export const kmApart = (a, b) => { const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(h))); };

/* ---- records ---- */
export function statRecords(b){
  const L = statPeople(b), C = statCouples(b), {fix} = placeFix(), top = (list, val, ok = v => v > 0, dir = 1) => list.map(x => ({x, v: val(x)})).filter(o => o.v != null && ok(o.v)).sort((p, q) => (q.v - p.v) * dir).slice(0, 5);
  const one = (o, val, sub = '') => ({p: o.x.p, name: o.x.p.name, val, sub: sub || lifespan(o.x.p)}), two = (o, val, sub = '') => ({p: o.x.h, name: pairName(o.x.h, o.x.w), val, sub: sub || (o.x.wed ? t('stats.marriedIn', {y: o.x.wed.y}) : '')});
  const card = (k, list, note) => [t(`stats.rec.${k}`), note ? t(`stats.recNote.${k}`) : '', list], parent = (list, k, dir, lo, hi) => list.filter(x => x.p.sex === (k === 'moAge' ? 'F' : 'M')).map(x => ({p: x.p, o: x.raised.filter(o => o.a.y >= lo && o.a.y <= hi).sort((p, q) => (q.a.v - p.a.v) * dir)[0]})).filter(x => x.o).sort((p, q) => (q.o.a.v - p.o.a.v) * dir).slice(0, 5).map(({p, o}) => ({p, name: p.name, val: lifeText(o.a), sub: t(byYear(o.c) ? 'stats.atBirthIn' : 'stats.atBirth', {name: firstName(o.c), y: byYear(o.c)})}));
  const far = L.map(x => { const a = x.p.birth?.place && fix.get(placeKey(x.p.birth.place)), z = x.p.death?.place && fix.get(placeKey(x.p.death.place)); return {x, v: a && z && a !== z && a.how !== 'area' && z.how !== 'area' ? kmApart(a, z) : 0, a, z}; }).filter(o => o.v >= 1).sort((p, q) => q.v - p.v).slice(0, 5);
  const who = new Set(statIds(b)), sibs = [...D.families.values()].filter(f => f.children.length > 1 && (who.has(f.husb) || who.has(f.wife))).map(f => { const k = f.children.map(P).filter(byYear).sort((x, y) => birthOf(x).sort - birthOf(y).sort); return {k, f, v: k.length > 1 ? byYear(k.at(-1)) - byYear(k[0]) : 0}; }).filter(o => o.v > 0 && o.v < 45).sort((p, q) => q.v - p.v).slice(0, 5);
  return [
    [t('stats.group.lives'), [
      card('oldest', top(L, x => x.age?.v).map(o => one(o, lifeText(o.x.age))), true),
      card('living', top(L, x => x.now?.v).map(o => one(o, lifeText(o.x.now))), true),
      card('earliest', L.filter(x => x.bd?.y > 0).sort((p, q) => p.bd.sort - q.bd.sort).slice(0, 5).map(x => ({p: x.p, name: x.p.name, val: bornIn(x.p), sub: shortPlace(x.p.birth?.place) || lifespan(x.p)}))),
      card('widowed', top(C, x => x.widow?.a?.v, v => v >= 1).map(o => ({p: o.x.widow.p, name: o.x.widow.p.name, val: lifeText(o.x.widow.a), sub: t('stats.after', {name: firstName(o.x.widow.p === o.x.h ? o.x.w : o.x.h)})})), true)]],
    [t('stats.group.families'), [
      card('children', top(C, x => x.kids, v => v > 1).map(o => two(o, t('stats.children', o.v))), true),
      card('grand', top(L, x => x.grand, v => v > 1).map(o => one(o, num(o.v)))),
      card('descendants', top(L, x => x.desc, v => v > 1).map(o => one(o, num(o.v))), true),
      card('siblings', sibs.map(o => { const [a, z] = [o.f.husb, o.f.wife].filter(Boolean).map(P); return {p: a, name: z ? pairName(a, z) : a.name, val: t('common.years', o.v), sub: t('stats.to', {a: `${firstName(o.k[0])}, ${byYear(o.k[0])},`, b: `${firstName(o.k.at(-1))}, ${byYear(o.k.at(-1))}`})}; }), true),
      card('youngMothers', parent(L, 'moAge', -1, 12, 60)), card('oldMothers', parent(L, 'moAge', 1, 12, 60)), card('youngFathers', parent(L, 'faAge', -1, 12, 90)), card('oldFathers', parent(L, 'faAge', 1, 12, 90))]],
    [t('stats.group.marriages'), [
      card('marriage', top(C, x => x.len?.v, v => v >= 1).map(o => two(o, o.x.sofar ? t('stats.soFar', {n: lifeText(o.x.len)}) : lifeText(o.x.len))), true),
      card('gap', top(C, x => x.gap, v => v > 1 && v < 60).map(o => two(o, t('common.years', o.v)))),
      card('youngWed', top(L, x => x.wa?.v, v => v > 0, -1).map(o => one(o, lifeText(o.x.wa), t('stats.inYear', {y: o.x.wed.y})))), card('oldWed', top(L, x => x.wa?.v).map(o => one(o, lifeText(o.x.wa), t('stats.inYear', {y: o.x.wed.y})))),
      card('partners', top(L, x => x.weds, v => v > 1).map(o => one(o, String(o.v))))]],
    [t('stats.group.move'), [card('far', far.map(o => ({p: o.x.p, name: o.x.p.name, val: `${num(Math.round(o.v))} km`, sub: t('stats.to', {a: o.a.name, b: o.z.name})})), true),
      card('places', L.map(x => ({x, v: new Set((journeys().get(x.p.id) || []).filter(s => s.s.how !== 'area').map(s => s.s)).size})).filter(o => o.v > 2).sort((p, q) => q.v - p.v).slice(0, 5).map(o => one(o, t('stats.places', o.v))))]]
  ];
}

/* ---- chains: the longest runs from parent to child in which something holds ---- */
export const statChains = b => stMemo('chains', b, () => {
  const L = statPeople(b), by = new Map(L.map(x => [x.p.id, x])), out = [], chain = k => ({k, title: t(`stats.chain.${k}`), note: t(`stats.chainNote.${k}`)}), both = p => [fatherOf(p), motherOf(p)].filter(Boolean);
  const run = (k, ok, ups, min) => {
    const best = new Map(), go = p => { if (best.has(p.id)) return best.get(p.id); best.set(p.id, null); const x = by.get(p.id); if (!x || !ok(x)) return null; let u = null; for (const q of ups(p)){ const r = go(q); if (r && (!u || r.n > u.n)) u = r; } const r = {n: u ? u.n + 1 : 1, id: p.id, up: u}; best.set(p.id, r); return r; };
    for (const x of L) go(x.p); const used = new Set(), found = [];
    for (const r of [...best.values()].filter(r => r && r.n >= min).sort((x, y) => y.n - x.n)){ const ids = []; for (let q = r; q; q = q.up) ids.unshift(q.id); if (ids.some(id => used.has(id))) continue; ids.forEach(id => used.add(id)); found.push(ids); if (found.length === 3) break; }
    if (found.length) out.push({...chain(k), runs: found});
  };
  const town = p => p.birth?.place && placeParts(p.birth.place).length > 1 ? placeKey(p.birth.place) : null, firstborn = x => { const f = parentFamily(x.p), k = f && f.children.map(P).filter(byYear); return !!k && k.length > 1 && byYear(x.p) && k.every(c => c === x.p || birthOf(c).sort > birthOf(x.p).sort); };
  run('line', () => true, both, 3);
  run('sons', x => x.p.sex === 'M', p => [fatherOf(p)].filter(Boolean), 3);
  run('daughters', x => x.p.sex === 'F', p => [motherOf(p)].filter(Boolean), 3);
  run('town', x => town(x.p), p => both(p).filter(q => town(q) === town(p)), 3);
  run('long', x => x.age?.y >= 70, both, 3);
  run('first', firstborn, both, 3);
  run('big', x => x.kids >= 5, both, 3);
  const pt = patternsOf(), keep = l => l.filter(x => x.ids.every(id => by.has(id))).slice(0, 3);
  const names = keep(pt.names), jobs = keep(pt.trades); if (names.length) out.push({...chain('names'), runs: names.map(x => x.ids)}); if (jobs.length) out.push({...chain('trades'), runs: jobs.map(x => x.ids), tags: jobs.map(x => cap(x.k))});
  return out;
});

/* ---- ages and seasons: charts of columns (cols: [label, how many, tip]) and bars by century (bars: [label, value]) ---- */
export function statLife(b){
  const L = statPeople(b), C = statCouples(b), ages = L.filter(x => x.age), bin = (vals, st, a, z) => { const n = Array(Math.floor((z - a) / st) + 1).fill(0); for (const v of vals) if (v >= a) n[Math.min(n.length - 1, Math.floor((v - a) / st))]++; return n.map((v, i) => { const x = a + i * st, last = i === n.length - 1; return [last ? `${x}+` : String(x), v, last || st === 1 ? `${x}${last ? '+' : ''}` : t('stats.to', {a: x, b: x + st - 1})]; }); };
  const aged = l => l.map(([x, v, ages]) => [x, v, t('stats.ageTip', {ages, n: num(v)}, v)]), months = (what, ds) => { const n = words().months.slice(1).map((_, i) => ds.filter(d => d?.m === i + 1 && !d.qual).length), top = n.indexOf(Math.max(...n)) + 1; return {title: t(`stats.life.${what}`), note: t(`stats.lifeNote.${what}`, {month: words().monthsFull[top]}), cols: n.map((v, i) => [words().months[i + 1], v, `${words().months[i + 1]}: ${nText(`stats.${what}`, v)}`])}; };
  const cent = new Map(), at = y => { const c = Math.floor(y / 100) * 100; return cent.get(c) || cent.set(c, {c, age: [], adult: [], wm: [], wf: []}).get(c); }; for (const x of L){ if (!x.bd?.y || x.bd.y < 1) continue; const e = at(x.bd.y); if (x.age && x.bd.y < today().y - 100){ e.age.push(x.age.y); if (x.age.y >= 20) e.adult.push(x.age.y); } if (x.wa) (x.p.sex === 'M' ? e.wm : x.p.sex === 'F' ? e.wf : []).push(x.wa.y); }
  const cs = [...cent.values()].sort((x, y) => x.c - y.c), by = k => ({title: t(`stats.life.${k}`), note: t(`stats.lifeNote.${k}`), bars: cs.filter(e => e[k].length >= 5).map(e => [centuryName(e.c), median(e[k])])});
  const chart = (k, cols, note = t(`stats.lifeNote.${k}`)) => ({title: t(`stats.life.${k}`), note, cols}), births = months('births', L.map(x => x.bd));
  if (!ages.length && !births.cols.some(c => c[1])) return [];
  return [chart('death', aged(bin(ages.map(x => x.age.y), 10, 0, 100)), t('stats.lifeNote.death', {m: median(ages.map(x => x.age.y)) ?? '–', n: num(ages.length)}, ages.length)), chart('wed', aged(bin(L.filter(x => x.wa).map(x => x.wa.y), 5, 15, 60))),
    chart('kids', bin(C.filter(x => x.kids && (x.first || 9999) < today().y - 45).map(x => x.kids), 1, 1, 12).map(([x, v], i) => [x, v, `${t('stats.children', {n: x}, i + 1)}: ${nText('stats.couples', v)}`])),
    births, months('marriages', C.map(x => x.wed)), months('deaths', L.map(x => x.dd)), ...['age', 'adult', 'wf', 'wm'].map(by).filter(c => c.bars.length > 1)];
}

/* ---- this day in other years ---- */
export function onThisDay(who){
  const now = today(), out = [], here = d => d && !d.qual && d.m === now.m && d.d === now.d, of = (event, name) => t('stats.eventOf', {event, name});
  for (const p of [...who].map(P)) for (const e of p.events) if (['BIRT', 'DEAT', 'CHR', 'BAPM', 'BURI'].includes(e.tag) && here(e.date)) out.push({y: e.date.y, p, text: of(e.label, p.name)});
  for (const f of D.families.values()) if (here(f.marriage?.date) && (who.has(f.husb) || who.has(f.wife))){ const [a, b] = [f.husb, f.wife].filter(Boolean).map(P); out.push({y: f.marriage.date.y, p: a, text: of(words().ev.MARR, b ? pairName(a, b) : a.name)}); }
  return {day: `${words().day(now.d)} ${words().months[now.m]}`, rows: out.sort((a, b) => a.y - b.y).slice(0, 10)};
}

export function branchInTree(b){ const ids = ofBranch(counting(state.page) ? kinScope() : D.people.keys(), b); showIn(ids, nText('stats.branchIs', ids.length, {name: branchInfo()[b - 1].name})); }
export function showIn(ids, label){ const from = hub(); step(() => { state.page = null; if (prefs.view !== 'tree') setView('tree'); if (state.root !== from) reroot(from); lightUp(ids, label, 400); }); }
export function branchOnMap(b){ openBrowse('map', null, {...countFrom(), id: hub()}); mp.pin = b; mapSoon(); }

export function init() {
  pageEl.addEventListener('click', e => { const g = state.page; if (!counting(g)) return; if (e.target.closest('[data-kinwide]')){ if (stT.by.people) stT.by.people.pick.who = ''; setWide(!g.wide); pageEl.querySelector('[data-kinwide]')?.focus({preventScroll: true}); } else if (e.target.closest('[data-hubhome]')) setHub(state.home); });
  pageEl.addEventListener('click', e => {
    const g = state.page, b = e.target.closest('button'); if (g?.k !== 'stats' || !b) return; const d = b.dataset, again = s => pageEl.querySelector(s)?.focus({preventScroll: true});
    if (d.stats){ const y = pageEl.scrollTop; showStats(d.stats); pageEl.scrollTop = y; again(`.sttabs [data-stats="${d.stats}"]`); } else if (d.stsec){ showStats(g.tab === 'all' ? 0 : g.tab, d.stsec); again(`.tabs [data-stsec="${d.stsec}"]`); }
    else if (d.statsdo) d.statsdo === 'map' ? branchOnMap(g.tab) : branchInTree(g.tab);
    else if (d.stpath){ const [i, k] = d.stpath.split(':'), c = statChains(g.tab)[i], ids = c.runs[k]; showPath(ids, t('lines.path', {line: c.title, from: P(ids[0]).name, to: P(ids.at(-1)).name})); }
  });
}
