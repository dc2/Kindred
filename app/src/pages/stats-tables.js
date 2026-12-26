import { reactive } from 'vue';
import { t } from '../i18n.js';
import { words } from '../locales/words.js';
import { norm } from '../data/gedcom.js';
import { D, P } from '../data/relations.js';
import { cap } from '../data/story.js';
import { genOf, genTag } from '../charts/tree.js';
import { countryOf } from '../charts/lenses.js';
import { download } from '../charts/export.js';
import { toast } from '../ui/files.js';
import { allEvents, firstName, hub, minMax, placeKey } from './pages.js';
import { branchBits, branchInfo } from './browse.js';
import { median } from './patterns.js';
import { countOf, nText, stMemo, statCouples, statPeople } from './stats.js';

/* ---- tables of the statistics: every column sorts, and the filters stay while one looks around ---- */
export let stT = {D: null, by: {}};
export const tState = k => { if (stT.D !== D) stT = {D, by: {}}; return stT.by[k] ??= reactive({sort: ST_TABLES[k].sort[0], dir: ST_TABLES[k].sort[1], q: '', from: '', to: '', pick: {}, n: 100}); };
export const yearText = d => d.qual ? `${words().short.about} ${d.y}` : String(d.y), ageShort = a => a.approx ? t('stats.approx', {n: a.y}) : String(a.y);
/* a column: k, label, v: what it sorts by, kind and of: how StatsTable.vue shows it and what it shows, t: what goes into the CSV file, n: a number, w: its width, whatever is in it */
const col = (k, label, v, o = {}) => ({k, label: t(`stats.col.${label}`), v, kind: 'text', of: v, t: v, ...o, w: Math.max(o.w || (o.n ? 78 : 150), t(`stats.col.${label}`).length * 7.6 + 46)});
const numCol = (k, label, v, o) => col(k, label, v, {kind: 'num', n: true, ...o}), yearCol = (k, label, v) => col(k, label, v, {kind: 'plain', n: true});
const dateCol = (k, label, d) => col(k, label, x => d(x)?.sort ?? null, {kind: 'date', of: d, n: true, t: x => d(x)?.text || d(x)?.y}), ageCol = (k, label, a, o) => col(k, label, x => a(x)?.v ?? null, {kind: 'age', of: a, n: true, t: x => a(x)?.y, ...o});
const pCol = (k, label, p) => col(k, label, x => norm(`${p(x).surname} ${p(x).given}`), {kind: 'person', of: p, t: x => p(x).name, w: 200}), plCol = (k, label, pl) => col(k, label, x => pl(x) ? norm(placeKey(pl(x))) : null, {kind: 'place', of: pl, t: pl, w: 190}), keyCol = (label, kind) => col('k', label, x => norm(x.k), {kind, of: x => x.k, t: x => x.k});
const branchCol = () => col('branch', 'branch', x => x.bits || null, {kind: 'branch', of: x => branchInfo().filter(b => x.bits & 1 << b.i - 1), t: x => branchInfo().filter(b => x.bits & 1 << b.i - 1).map(b => b.name).join('; '), w: 90});
const nameCols = () => [yearCol('a', 'firstBirth', x => x.a), yearCol('z', 'lastBirth', x => x.z), numCol('life', 'life', x => x.life, {blank: true})], sexCols = () => [numCol('f', 'women', x => x.f), numCol('m', 'men', x => x.m)];

const groupRows = (list, keyOf, more) => { const m = new Map(); for (const x of list) for (const k of keyOf(x)) if (k){ const g = m.get(k); g ? g.push(x) : m.set(k, [x]); } return [...m].map(([k, l]) => { const ys = minMax(l.map(x => x.bd?.y)), ages = l.filter(x => x.age?.y >= 1).map(x => x.age.y); return {k, l, n: l.length, a: ys?.[0] ?? null, z: ys?.[1] ?? null, life: ages.length >= 3 ? median(ages) : null, bits: l.reduce((s, x) => s | x.bits, 0), ...more?.(l, k)}; }); };
const topOf = a => countOf(a)[0]?.[0] || null, sexes = l => ({f: l.filter(x => x.p.sex === 'F').length, m: l.filter(x => x.p.sex === 'M').length, s: topOf(l.map(x => x.p.surname))});
const kidsPick = {id: 'kids', of: ['0', '1', '5'], ok: (x, v) => v === '0' ? !x.kids : v === '1' ? x.kids > 0 && x.kids < 5 : x.kids > 4};

/* year: what the filter by years looks at, named by the column `when`; picks: choices, those in `wide` only where everyone related counts */
export const ST_TABLES = {
  people: {sort: ['born', 1], rows: b => statPeople(b), find: x => `${x.p.name} ${x.p.birth?.place || ''} ${x.p.death?.place || ''}`, year: x => x.bd?.y, when: 'born',
    cols: () => [pCol('name', 'name', x => x.p), dateCol('born', 'born', x => x.bd), plCol('where', 'birthplace', x => x.p.birth?.place), dateCol('died', 'died', x => x.dd), ageCol('age', 'age', x => x.age || x.now), ageCol('wed', 'marriedAt', x => x.wa), numCol('kids', 'children', x => x.kids), numCol('grand', 'grandchildren', x => x.grand), numCol('desc', 'descendants', x => x.desc), ageCol('mo', 'motherAge', x => x.moAge), ageCol('fa', 'fatherAge', x => x.faAge), col('gen', 'generation', x => x.gen, {kind: 'plain', of: x => x.gen == null ? '' : genTag(genOf(hub()) + x.gen), n: true}), branchCol()],
    picks: [{id: 'sex', of: ['F', 'M'], ok: (x, v) => x.p.sex === v}, {id: 'who', of: ['anc', 'desc', 'blood', 'in', 'alive', 'full'], wide: ['blood', 'in'], ok: (x, v) => v === 'anc' ? x.gen > 0 : v === 'desc' ? x.gen < 0 : v === 'blood' ? x.bits > 0 : v === 'in' ? !x.bits : v === 'alive' ? x.alive : !!x.age}, kidsPick]},
  couples: {sort: ['len', -1], rows: b => statCouples(b), find: x => `${x.h.name} ${x.w.name} ${x.place || ''}`, year: x => x.wed?.y, when: 'married',
    cols: () => [pCol('h', 'husband', x => x.h), pCol('w', 'wife', x => x.w), dateCol('wed', 'married', x => x.wed), plCol('where', 'place', x => x.place), ageCol('ha', 'hisAge', x => x.ha), ageCol('wa', 'herAge', x => x.wa), numCol('gap', 'gap', x => x.gap), ageCol('len', 'yearsMarried', x => x.len, {kind: 'length'}), numCol('kids', 'children', x => x.kids), numCol('span', 'span', x => x.span, {blank: true})],
    picks: [kidsPick, {id: 'end', of: ['div', 'long'], ok: (x, v) => v === 'div' ? !!x.f.divorced : x.len?.y >= 50}]},
  surnames: {sort: ['n', -1], rows: b => stMemo('sur', b, () => groupRows(statPeople(b), x => [x.p.surname], l => ({pl: topOf(l.map(x => x.p.birth?.place)), g: topOf(l.map(x => x.p.given && firstName(x.p)))}))), find: x => x.k, year: x => x.a, when: 'firstBirth',
    cols: () => [keyCol('surname', 'surname'), numCol('n', 'people', x => x.n), ...nameCols(), plCol('pl', 'bornIn', x => x.pl), col('g', 'topGiven', x => x.g), branchCol()]},
  given: {sort: ['n', -1], rows: b => stMemo('giv', b, () => groupRows(statPeople(b), x => x.p.given ? [firstName(x.p)] : [], sexes)), find: x => x.k, year: x => x.a, when: 'firstBirth',
    cols: () => [keyCol('given', 'bold'), numCol('n', 'people', x => x.n), ...sexCols(), ...nameCols(), col('s', 'topSurname', x => x.s), branchCol()], picks: [{id: 'sex', of: ['F', 'M'], ok: (x, v) => v === 'F' ? x.f > x.m : x.m > x.f}]},
  places: {sort: ['n', -1], rows: b => stMemo('pla', b, () => { const by = new Map(statPeople(b).map(x => [x.p.id, x])), m = new Map(); for (const e of allEvents()){ if (!e.e.place) continue; const on = [e.pid, e.pid2].filter(id => by.has(id)); if (!on.length) continue; const k = placeKey(e.e.place), g = m.get(k) || m.set(k, {k, ids: new Set(), ev: 0, births: 0, weds: 0, deaths: 0, ys: []}).get(k); g.ev++; on.forEach(id => g.ids.add(id)); if (e.e.date?.y) g.ys.push(e.e.date.y); if (e.e.tag === 'BIRT') g.births++; if (e.e.tag === 'MARR') g.weds++; if (e.e.tag === 'DEAT') g.deaths++; } return [...m.values()].map(g => { const r = minMax(g.ys); return {...g, n: g.ids.size, a: r?.[0] ?? null, z: r?.[1] ?? null, s: topOf([...g.ids].map(id => P(id).surname)), bits: [...g.ids].reduce((t, id) => t | branchBits(id), 0), c: countryOf(g.k)}; }); }), find: x => x.k, year: x => x.a, when: 'firstEvent',
    cols: () => [keyCol('place', 'town'), col('c', 'country', x => x.c), numCol('n', 'people', x => x.n), numCol('ev', 'events', x => x.ev), numCol('births', 'births', x => x.births), numCol('weds', 'marriages', x => x.weds), numCol('deaths', 'deaths', x => x.deaths), yearCol('a', 'first', x => x.a), yearCol('z', 'last', x => x.z), col('s', 'topSurname', x => x.s), branchCol()]},
  jobs: {sort: ['n', -1], rows: b => stMemo('job', b, () => groupRows(statPeople(b), x => [...new Set(x.p.events.filter(e => e.tag === 'OCCU' && e.value).map(e => cap(e.value.trim())))], sexes)), find: x => x.k, year: x => x.a, when: 'firstBirth',
    cols: () => [keyCol('job', 'bold'), numCol('n', 'people', x => x.n), ...sexCols(), ...nameCols(), col('s', 'topSurname', x => x.s), branchCol()]}
};
export function tRows(k, b){
  const T = ST_TABLES[k], s = tState(k), c = T.cols().find(c => c.k === s.sort) || T.cols()[0], toks = norm(s.q).split(/\s+/).filter(Boolean), from = +s.from || null, to = +s.to || null;
  const l = T.rows(b).filter(x => (!toks.length || (t => toks.every(w => t.includes(w)))(norm(T.find(x)))) && (!from && !to || (y => y != null && (!from || y >= from) && (!to || y <= to))(T.year(x))) && (T.picks || []).every(p => !s.pick[p.id] || p.ok(x, s.pick[p.id])));
  return l.map(x => [x, c.v(x)]).sort(([, p], [, q]) => p == null || q == null ? (p == null) - (q == null) : (typeof p === 'string' ? p.localeCompare(q) : p - q) * s.dir).map(x => x[0]); // the unknown always come last
}
export function sortBy(k, c){ const s = tState(k); if (s.sort === c.k) s.dir = -s.dir; else { s.sort = c.k; s.dir = c.n && c.k !== 'born' && c.k !== 'a' ? -1 : 1; } }
export async function saveTable(k, b){
  const cell = v => { let x = String(v ?? ''); if (/^[=+\-@]/.test(x)) x = "'" + x; return /[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; }, cols = ST_TABLES[k].cols(), l = tRows(k, b);
  if (await download(new Blob(['\ufeff' + [cols.map(c => c.label), ...l.map(x => cols.map(c => c.t(x)))].map(r => r.map(cell).join(',')).join('\r\n')], {type: 'text/csv'}), `${t(`stats.sec.${k}`)}${b ? ` ${branchInfo()[b - 1].name}` : ''}.csv`)) toast(t('common.saved', {name: nText(`stats.${k}`, l.length)}));
}
