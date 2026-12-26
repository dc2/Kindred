import { num, t } from '../i18n.js';
import { bloodLabel, kin } from '../locales/kin.js';
import { words } from '../locales/words.js';
import { ageBetween } from '../data/gedcom.js';
import { F, P, childrenOf, fatherOf, motherOf, parentFamily, shortPlace, siblingsOf, spouseIn } from '../data/relations.js';
import { $, pageEl, state } from '../ui/dom.js';
import { lifeItems } from '../ui/panel.js';
import { step } from '../ui/steps.js';
import { toast } from '../ui/files.js';
import { kinship } from '../data/kinship.js';
import { lifeRange } from '../charts/timeline.js';
import { cap, lower } from '../data/story.js';
import { allEvents, birthOf, deathOf, firstName, memo, placeKey } from './pages.js';

/* =====================================================================
   A day in their life — one date, one person, and everyone around them
   ===================================================================== */
export const dayD = s => ({y: Math.floor(s / 10000), m: Math.floor(s / 100) % 100, d: s % 100, sort: s, qual: null});
export const dayText = o => [o.d ? words().day(o.d) : '', o.m ? words().monthsFull[o.m] : '', o.y].filter(Boolean).join(' ');
const daySort = d => d.y * 10000 + (d.m || 0) * 100 + (d.m && d.d || 0);
export const loose = d => !d || d.y == null || ['before', 'after', 'range', '?', 'from', 'until'].includes(d.qual);
// is date a certainly before / after b? null when the file is not exact enough to tell
export function dayCmp(a, b){ if (!a || !b || a.y == null || b.y == null) return null; if (a.y !== b.y) return a.y < b.y ? -1 : 1; if (!a.m || !b.m) return null; if (a.m !== b.m) return a.m < b.m ? -1 : 1; if (!a.d || !b.d) return null; return Math.sign(a.d - b.d); }
export function openDay(pid, sort){
  const p = pid && P(pid); if (!p) return; if (!lifeRange(p)){ toast(t('day.noDates', {name: p.name})); return; }
  step(() => { state.page = {k: 'day', id: pid, key: sort || bestDay(p)}; });
}
function dayStops(p){ // the dated moments of a life
  const seen = new Set(), out = []; for (const e of lifeItems(p)){ if (loose(e.date) || e.date.y < 1 || ['BURI', 'CREM', 'PROB', 'WILL'].includes(e.tag)) continue; const s = daySort(e.date); if (seen.has(s)) continue; seen.add(s); out.push({s, tag: e.tag, l: e.label}); } return out;
}
function bestDay(p){ const st = dayStops(p), r = lifeRange(p), full = x => x.s % 100 > 0; return (st.find(x => x.tag === 'MARR' && full(x)) || st.find(x => x.tag === '_CB' && full(x)) || st.find(x => x.tag !== 'BIRT' && x.tag !== 'DEAT') || {s: Math.round((r.s + r.e) / 2) * 10000}).s; }
// what the file says about someone on that day: st for the kind, how for the text (day.on in the catalogue)
function onDay(p, on){
  const b = birthOf(p), d = deathOf(p), r = lifeRange(p), cb = dayCmp(b, on), cd = dayCmp(d, on), y = on.y;
  const is = (st, how, n = 1, more) => ({st, how, txt: how === 'age' ? num(n) : t(`day.on.${how}`, {n: num(n)}, n), ...more});
  if (!r) return is('unk', 'noDates');
  if (cb === 1 || (!b && r.s > y)){
    const mo = b && b.m && on.m && !b.qual ? (b.y - y) * 12 + b.m - on.m : null; if (mo != null && mo < 12) return is('unborn', mo <= 0 ? 'bornMonth' : 'bornMonths', mo, {mo});
    return is('unborn', !b ? 'bornLater' : b.y === y ? 'bornYear' : loose(b) || b.qual ? 'bornAboutYears' : 'bornYears', b ? b.y - y : 1, {mo});
  }
  if (cd === -1){ const n = y - d.y; return is('dead', n === 0 ? 'diedYear' : loose(d) || d.qual ? 'diedAboutYears' : 'diedYears', n); }
  if (!d && (!r.open && y > r.e || p.deceased && b && y - b.y > 90)) return is('unk', 'noDeath');
  const a = b ? ageBetween(b, on) : null, age = a?.y ?? (b ? y - b.y : null);
  return is('alive', cd === 0 ? 'diedDay' : cb === 0 ? 'bornDay' : a ? a.y === 0 ? 'baby' : a.approx ? 'about' : 'age' : b ? 'about' : 'alive', Math.max(0, age ?? 1), {age});
}
function placeOn(p, t){ // the last place the records name by then
  let l = null; for (const e of lifeItems(p)){ if (e.minor || !e.place || loose(e.date)) continue; const c = dayCmp(e.date, t); if (c === 1) break; l = e.place; } return l;
}
export const nearKin = pid => memo('near:' + pid, () => { // everyone connected, closest first
  const m = new Map([[pid, 0]]); let gen = [pid]; for (let d = 1; d < 40 && gen.length; d++){ const next = [], go = id => { if (id && !m.has(id)){ m.set(id, d); next.push(id); } }; for (const id of gen){ const p = P(id), f = parentFamily(p); if (f){ go(f.husb); go(f.wife); } for (const c of childrenOf(p)) go(c.id); for (const x of p.fams) go(spouseIn(F(x), id)); } gen = next; } m.delete(pid); return m; });
const townFolk = () => memo('townfolk', () => { const m = new Map(); for (const x of allEvents()) if (x.e.place && !loose(x.e.date)){ const k = placeKey(x.e.place); for (const id of [x.pid, x.pid2]) if (id) (m.get(k) || m.set(k, new Set()).get(k)).add(id); } return m; });
const byBirth = (a, b) => (birthOf(a.x)?.sort ?? 9e9) - (birthOf(b.x)?.sort ?? 9e9);
function leadOf(p, me, here, job){
  const name = firstName(p); if (me.st !== 'alive') return t(`day.lead.${me.st}`, {name, how: me.txt});
  const how = me.how === 'about' ? 'age' : me.how === 'diedDay' && me.age == null ? 'died' : me.how, work = job && (me.age ?? 0) > 13;
  const more = here || work ? t(`day.last.${here ? work ? 'both' : 'place' : 'work'}`, {place: shortPlace(here), job: job && lower(job)}) : '';
  return [t(`day.lead.${how}`, {name, n: how === 'age' ? me.txt : me.age}, me.age ?? 1), more].filter(Boolean).join(' ');
}
// everything the page shows: the person on that day, the people closest, what happened, and who else was there
export function dayOf(id, key){
  const p = P(id), on = dayD(key), me = onDay(p, on), r = lifeRange(p), here = placeOn(p, on), near = nearKin(id), dist = x => x === id ? 0 : near.get(x) ?? 99;
  const job = lifeItems(p).filter(e => e.tag === 'OCCU' && e.value && (loose(e.date) || dayCmp(e.date, on) !== 1)).at(-1)?.value;
  const used = new Set([id]), par = [fatherOf(p), motherOf(p)].filter(Boolean), gp = par.flatMap(x => [fatherOf(x), motherOf(x)]).filter(Boolean), kids = childrenOf(p), grandkids = kids.flatMap(childrenOf), sp = p.fams.map(x => ({f: F(x), p: P(spouseIn(F(x), id))})).filter(x => x.p);
  const row = (x, rel) => { const o = onDay(x, on); return {x, rel: cap(rel), st: o.st, mo: o.mo, end: o.st === 'alive' && o.age != null && ['age', 'about'].includes(o.how) ? t('day.old', {n: o.txt}, o.age) : o.txt}; };
  const blood = (l, a, b) => l.map(x => row(x, bloodLabel(a, b, x.sex)));
  const wed = ({f, p: x}) => { const c = dayCmp(f.marriage?.date, on); return row(x, c === 1 ? kin().futurePartner(x.sex) : c === 0 ? t('day.wedding') : kin().partner(x.sex)); };
  const groups = Object.entries({grandparents: blood(gp, 2, 0), parents: blood(par, 1, 0), siblings: blood(siblingsOf(p), 1, 1), partners: sp.map(wed), children: blood(kids, 0, 1), grandchildren: blood(grandkids, 0, 2)}).map(([k, list]) => {
    const l = list.filter(c => !used.has(c.x.id) && used.add(c.x.id)).sort(byBirth), show = k === 'children' || k === 'grandchildren' ? l.filter(c => c.st !== 'unborn' || (c.mo != null && c.mo < 9)) : l, later = l.length - show.length;
    return {k, title: t(`day.group.${k}`, sp.length), all: l.length, show, later: later ? t(`day.later.${show.length ? 'more' : k}`, later) : ''};
  }).filter(g => g.all);
  const expecting = [...new Map([...near].filter(([, d]) => d <= 4).flatMap(([x]) => childrenOf(P(x))).concat(kids).map(c => [c.id, c])).values()].map(c => ({child: c, mother: motherOf(c), o: onDay(c, on)})).filter(({mother, o}) => mother && o.st === 'unborn' && o.mo != null && o.mo <= 8 && on.m);
  const evs = allEvents().filter(x => !loose(x.e.date) && x.e.date.y === on.y).map(x => ({e: x.e, ps: [P(x.pid), P(x.pid2)].filter(Boolean), near: dist(x.pid), then: on.d && dayCmp(x.e.date, on) === 0}));
  // neighbours: others whose last recorded place was the same town
  const folk = here ? [...(townFolk().get(placeKey(here)) || [])].filter(x => !used.has(x)).map(x => ({x: P(x), o: onDay(P(x), on)})).filter(({x, o}) => { if (o.st !== 'alive') return false; const l = placeOn(x, on); return l && placeKey(l) === placeKey(here); }).sort((a, b) => dist(a.x.id) - dist(b.x.id)) : [];
  const lives = x => onDay(x, on).st === 'alive', alive = me.st === 'alive' ? [...near.keys()].filter(x => lives(P(x))) : [];
  return {
    p, on, here, groups, expecting, folk, alive, lead: leadOf(p, me, here, job), stops: dayStops(p), from: r.s, to: Math.max(r.s + 1, r.e), gens: [gp, par, [p], kids, grandkids].filter(l => l.some(lives)).length,
    same: evs.filter(x => x.then), year: evs.filter(x => !x.then).sort((a, b) => a.near - b.near || a.e.date.sort - b.e.date.sort),
    // someone further away: how they are related, and their age then
    rowOf: x => { const o = onDay(x, on); return {note: near.has(x.id) ? cap(kinship(x.id, id).label) : t('day.stranger'), end: o.age != null ? o.txt : ''}; },
  };
}

export function init() {
  pageEl.addEventListener('click', e => { const b = e.target.closest('[data-day]'); if (b && state.page) openDay(b.dataset.who || state.page.id, +b.dataset.day || null); });
  pageEl.addEventListener('input', e => { if (e.target.id === 'dayYr') $('#dayYrT').textContent = e.target.value; });
  pageEl.addEventListener('change', e => { if (e.target.id === 'dayYr') openDay(state.page.id, +e.target.value * 10000); });
}
