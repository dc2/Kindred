import KeysDialog from '../components/KeysDialog.vue';
import { createApp } from 'vue';
import { i18n } from '../i18n.js';
import { MN, ageBetween, norm } from '../data/gedcom.js';
import { D, F, P, childrenOf, fatherOf, lifespan, motherOf, parentFamily, shortPlace, spouseIn } from '../data/relations.js';
import { $, dlg, esc, pageEl, prefs, state } from './dom.js';
import { avatar } from './photos.js';
import { genOf, genTag } from '../charts/tree.js';
import { branchOf } from '../charts/slots.js';
import { descDist, ringPath } from '../charts/fan.js';
import { drawTrail, nav, relink, sameStep, step } from './steps.js';
import { reroot, setView } from './navigation.js';
import { toast } from './files.js';
import { ancestorsDist } from '../data/kinship.js';
import { showPath } from '../charts/highlights.js';
import { byYear, countryOf } from '../charts/lenses.js';
import { completenessHTML, migrationSVG, onThisDay } from '../pages/checks.js';
import { MONTH_FULL, cap, plink } from '../data/story.js';
import { download } from '../charts/export.js';
import { homeSlots, pct } from '../pages/lines.js';
import {
  allEvents, birthOf, connected, countFrom, counting, deathOf, directLine, firstName, hub, kinScope, memo, minMax, openBrowse, placeKey, placeParts,
  plural, refreshPage, setHub, setWide, yearsText,
} from '../pages/pages.js';
import { closeBtn } from '../pages/profile.js';
import { branchBits, branchInfo, lightUp, ofBranch } from '../pages/browse.js';
import { chainStart, handSteps } from '../pages/chain.js';
import { livingPeople } from '../pages/share.js';
import { median, patternsOf } from '../pages/patterns.js';
import { journeys, litCard, mapSoon, mp, placeFix } from '../pages/map.js';

/* ---------- statistics & dialogs ---------- */
let dlgApp = null;
// body: a Vue component, or HTML for the dialogs not moved to Vue yet
export function openDialog(body, cls, key){ step(() => { dlgApp?.unmount(); dlgApp = null; state.dlg = key; dlg.className = cls || ''; if (typeof body === 'string') $('#dlgBody').innerHTML = body; else (dlgApp = createApp(body).use(i18n)).mount('#dlgBody'); if (!dlg.open) dlg.showModal(); $('#dlgBody').scrollTop = 0; }); }

export const bars = (entries, max) => `<div class="bars">${entries.map(([l, v]) => `<div class="barrow"><span class="lb">${esc(l)}</span><span class="tr"><i style="width:${(v / max * 100).toFixed(1)}%"></i></span><span class="v">${v.toLocaleString()}</span></div>`).join('')}</div>`;
/* Statistics of everyone (b = 0) or of one of the four branches: its ancestors and everyone descended from them, as on the map.
   'all' puts the branches side by side */
/* A branch at a glance: a half circle with a ring per generation, filled where the ancestor is known. b = 0: all four */
function miniFan(b, W = 300){
  const slots = branchSlots(b), g0 = b ? 2 : 1, G = Math.min(g0 + 8, Math.max(g0, ...slots.map(s => s.g))), r0 = 20, dr = 16, R = g => r0 + (g - g0) * dr, paths = new Map(), top = R(G + 1);
  for (const s of slots){ if (s.g > G) continue; const n = 2 ** (s.g - (b ? 2 : 0)), i = s.n - (b ? (b + 3) * n : n), w = Math.PI / n, t = -Math.PI / 2 + i * w, k = `${branchOf(s)} ${s.g}`; paths.set(k, (paths.get(k) || '') + ringPath(R(s.g), R(s.g + 1) - 1.2, t, t + w)); }
  let bg = ''; for (let g = g0; g <= G; g++) bg += ringPath(R(g), R(g + 1) - 1.2, -Math.PI / 2, Math.PI / 2);
  return `<svg class="mfan" viewBox="${-top} ${-top} ${2 * top} ${top + 1}" style="max-width:${W}px" role="img" aria-label="Known ancestors, a ring for each generation"><path class="bg" d="${bg}"/>${[...paths].map(([k, d]) => { const [c, g] = k.split(' '); return `<path d="${d}" style="fill:color-mix(in oklab,var(--b${c}) ${Math.max(45, 100 - (g - g0) * 7)}%,var(--card))"/>`; }).join('')}<path d="${ringPath(.01, r0 - 1.5, -Math.PI / 2, Math.PI / 2)}" style="fill:${b ? `var(--b${b})` : 'var(--brand)'}"/></svg>`;
}
/* Births through time, one band for each branch; whoever belongs to several counts in part for each */
function riverSVG(ppl, only = 0){
  const ys = ppl.filter(byYear), W = 640, H = 120, N = 25; if (ys.length < 8) return '';
  const [y1, y2] = minMax(ys.map(byYear)), a = Math.floor(y1 / N) * N, n = Math.floor((y2 - a) / N) + 1; if (n < 3) return ''; const bands = [1, 2, 3, 4, 0], v = bands.map(() => Array(n).fill(0));
  for (const p of ys){ const k = Math.floor((byYear(p) - a) / N); if (only){ v[only - 1][k]++; continue; } const bits = branchBits(p.id), on = bits ? [0, 1, 2, 3].filter(i => bits & 1 << i) : [4]; for (const i of on) v[i][k] += 1 / on.length; }
  const sum = v[0].map((_, k) => v.reduce((t, b) => t + b[k], 0)), max = Math.max(...sum), X = k => (k + .5) / n * W, Y = t => H - t / max * (H - 8); let base = Array(n).fill(0), out = '';
  const line = l => l.slice(1).map((y, k) => { const m = (X(k) + X(k + 1)) / 2; return `C${m.toFixed(1)},${Y(l[k]).toFixed(1)} ${m.toFixed(1)},${Y(y).toFixed(1)} ${X(k + 1).toFixed(1)},${Y(y).toFixed(1)}`; }).join('');
  const back = l => { let d = ''; for (let k = n - 1; k > 0; k--){ const m = (X(k) + X(k - 1)) / 2; d += `C${m.toFixed(1)},${Y(l[k]).toFixed(1)} ${m.toFixed(1)},${Y(l[k - 1]).toFixed(1)} ${X(k - 1).toFixed(1)},${Y(l[k - 1]).toFixed(1)}`; } return d; };
  bands.forEach((c, i) => { if (!v[i].some(Boolean)) return; const to = base.map((t, k) => t + v[i][k]); out += `<path d="M${X(0)},${Y(base[0])}L${X(0)},${Y(to[0])}${line(to)}L${X(n - 1)},${Y(base[n - 1])}${back(base)}Z" style="fill:${c ? `var(--b${c})` : 'var(--u)'}"/>`; base = to; });
  const every = Math.ceil(n * N / 7 / 50) * 50; let ax = ''; for (let y = Math.ceil(a / every) * every; y < a + n * N; y += every){ const x = (y - a) / N / n * W; if (x > 14 && x < W - 14) ax += `<path class="ax" d="M${x},0V${H}"/><text x="${x}" y="${H + 16}" text-anchor="middle">${y}</text>`; }
  return `<figure class="rv"><svg viewBox="0 0 ${W} ${H + 20}" role="img" aria-label="Births through time">${out}${ax}</svg><figcaption>Births through time${only ? '' : ', by branch'}${!only && v[4].some(Boolean) ? '; grey: not related by blood' : ''}</figcaption></figure>`;
}
const countOf = arr => { const m = new Map(); for (const v of arr) if (v) m.set(v, (m.get(v) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
const branchSlots = i => homeSlots().gens.slice(1).flat().filter(s => i ? s.g > 1 && branchOf(s) === i : true);
const around = p => (p.birth?.date || p.birthAlt?.date)?.qual ? 'about ' : '';
function statsOf(b){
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
    cent: countOf(ppl.map(p => p.birth?.date?.y > 0 ? Math.floor(p.birth.date.y / 100) * 100 : null)).sort((a, b) => a[0] - b[0]).map(([c, v]) => [`${c}s`, v]),
    pc: {rows: rows.map((known, g) => ({g, known, total: 2 ** (g - (b ? 2 : 0))})).filter(Boolean)}};
}
/* The statistics page: {k: 'stats', tab: b, key: section}. Everything is worked out for the people of the scope b and kept per file */
export const ST_SECS = {overview: 'Overview', records: 'Records', chains: 'Longest chains', life: 'Ages and seasons', people: 'People', couples: 'Couples', surnames: 'Surnames', given: 'First names', places: 'Places', jobs: 'Occupations'};
const statScopes = () => branchInfo().filter(x => branchSlots(x.i).length);
export function showStats(b = 0, key = state.page?.k === 'stats' ? state.page.key : 'overview', from = countFrom()){
  if (!D) return; step(() => {
    state.page = {k: 'stats', tab: 0, key, ...from}; const got = statScopes(); b = b === 'all' ? got.length > 1 ? b : 0 : got.some(x => x.i === +b) ? +b : 0;
    state.page = {...state.page, tab: b, key: b === 'all' ? 'overview' : key};
  });
}
export const hubBtn = cls => hub() === state.home ? '' : `<button class="${cls}" data-hubhome title="Count from the home person">Count from ${esc(firstName(P(state.home)))}</button>`;
const statIds = b => b ? ofBranch(kinScope(), b) : [...kinScope()];

const stMemo = (name, b, make) => memo(`st:${name}:${b}:${state.page?.wide ? 'wide' : ''}:${hub()}`, make);
// an age in years with the part of a year behind the point where both days are known, so that close ages rank rightly
function exactAge(a, b){
  const g = ageBetween(a, b); if (!g) return null; if (g.approx || !a.d || !b.d) return {v: g.y, y: g.y, approx: g.approx};
  let m = b.m - a.m - (b.d < a.d ? 1 : 0); if (m < 0) m += 12; return {v: g.y + (m + ((b.d - a.d + 31) % 31) / 31) / 12, y: g.y, m};
}
const ageText = a => `${a.approx ? 'about ' : ''}${plural(a.y, 'year')}${a.m ? `, ${plural(a.m, 'month')}` : ''}`;
const today = () => { const t = new Date(); return {y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate()}; };
const statPeople = b => stMemo('people', b, () => {
  const ppl = statIds(b).map(P), living = livingPeople(), slots = homeSlots().by, down = descDist(hub()), now = today(), big = D.people.size > 30000;
  const kidsOf = p => [...new Set(childrenOf(p))].filter(c => c.id !== p.id);
  const below = p => { const seen = new Set([p.id]), q = [p]; while (q.length) for (const c of childrenOf(q.pop())) if (!seen.has(c.id)){ seen.add(c.id); q.push(c); } return seen.size - 1; };
  return ppl.map(p => {
    const bd = birthOf(p), dd = deathOf(p), kids = kidsOf(p), wed = p.fams.map(id => F(id).marriage?.date).filter(d => d?.y).sort((x, y) => x.sort - y.sort)[0], fa = fatherOf(p), mo = motherOf(p), o = slots.get(p.id);
    const at2 = (c, q) => (q.sex === 'F' ? motherOf(c) : q.sex === 'M' ? fatherOf(c) : null)?.id === q.id && bd && birthOf(c) ? exactAge(bd, birthOf(c)) : null, at = x => x && bd && birthOf(x) ? exactAge(birthOf(x), bd) : null, age = exactAge(bd, dd), wa = wed && exactAge(bd, wed), alive = !dd && !p.deceased && living.has(p.id);
    return {p, bd, dd, age, raised: kids.map(c => ({c, a: at2(c, p)})).filter(x => x.a), alive, now: alive && bd ? exactAge(bd, now) : null, kids: kids.length, grand: new Set(kids.flatMap(k => childrenOf(k).map(c => c.id))).size, desc: big ? null : kids.length ? below(p) : 0, weds: p.fams.filter(id => spouseIn(F(id), p.id)).length, wed, wa: wa && wa.y >= 12 ? wa : null, moAge: at(mo), faAge: at(fa), fa, mo, gen: o ? o.slots[0].g : down.has(p.id) ? -down.get(p.id) : null, bits: branchBits(p.id)};
  });
});
const statCouples = b => stMemo('couples', b, () => {
  const has = new Set(statPeople(b).map(x => x.p.id)), living = livingPeople(), now = today(), out = [];
  for (const f of D.families.values()){
    if (!f.husb || !f.wife || !(has.has(f.husb) || has.has(f.wife))) continue; const h = P(f.husb), w = P(f.wife), wed = f.marriage?.date?.y ? f.marriage.date : null, hb = birthOf(h), wb = birthOf(w), ends = [deathOf(h), deathOf(w)].filter(d => d?.y).sort((x, y) => x.sort - y.sort);
    const ys = f.children.map(c => byYear(P(c))).filter(Boolean), both = !f.divorced && living.has(h.id) && living.has(w.id), last = deathOf(ends[0] === deathOf(h) ? w : h);
    out.push({f, h, w, wed, place: f.marriage?.place, ha: wed && hb ? exactAge(hb, wed) : null, wa: wed && wb ? exactAge(wb, wed) : null, gap: hb?.y && wb?.y ? Math.abs(hb.y - wb.y) : null, len: wed && !f.divorced ? ends.length ? exactAge(wed, ends[0]) : both ? exactAge(wed, now) : null : null, sofar: both && !ends.length, widow: ends.length > 1 && has.has((ends[0] === deathOf(h) ? w : h).id) ? {a: exactAge(ends[0], last), p: ends[0] === deathOf(h) ? w : h} : null, kids: f.children.length, span: ys.length > 1 ? Math.max(...ys) - Math.min(...ys) : null, first: ys.length ? Math.min(...ys) : null});
  } return out;
});
export const kmApart = (a, b) => { const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(h))); };

/* ---- records ---- */
function statRecords(b){
  const L = statPeople(b), C = statCouples(b), {fix} = placeFix(), top = (list, val, ok = v => v > 0, dir = 1) => list.map(x => ({x, v: val(x)})).filter(o => o.v != null && ok(o.v)).sort((p, q) => (q.v - p.v) * dir).slice(0, 5);
  const one = (o, val, sub = '') => ({p: o.x.p, name: o.x.p.name, val, sub: sub || lifespan(o.x.p)}), two = (o, val, sub = '') => ({p: o.x.h, name: `${o.x.h.name} and ${o.x.w.name}`, val, sub: sub || (o.x.wed ? `married ${o.x.wed.y}` : '')});
  const yrs = a => ageText(a), parent = (list, k, dir, lo, hi) => list.filter(x => x.p.sex === (k === 'moAge' ? 'F' : 'M')).map(x => ({p: x.p, o: x.raised.filter(o => o.a.y >= lo && o.a.y <= hi).sort((p, q) => (q.a.v - p.a.v) * dir)[0]})).filter(x => x.o).sort((p, q) => (q.o.a.v - p.o.a.v) * dir).slice(0, 5).map(({p, o}) => ({p, name: p.name, val: yrs(o.a), sub: `at the birth of ${firstName(o.c)}${byYear(o.c) ? `, ${byYear(o.c)}` : ''}`}));
  const far = L.map(x => { const a = x.p.birth?.place && fix.get(placeKey(x.p.birth.place)), z = x.p.death?.place && fix.get(placeKey(x.p.death.place)); return {x, v: a && z && a !== z && a.how !== 'area' && z.how !== 'area' ? kmApart(a, z) : 0, a, z}; }).filter(o => o.v >= 1).sort((p, q) => q.v - p.v).slice(0, 5);
  const who = new Set(statIds(b)), sibs = [...D.families.values()].filter(f => f.children.length > 1 && (who.has(f.husb) || who.has(f.wife))).map(f => { const k = f.children.map(P).filter(byYear).sort((x, y) => birthOf(x).sort - birthOf(y).sort); return {k, f, v: k.length > 1 ? byYear(k.at(-1)) - byYear(k[0]) : 0}; }).filter(o => o.v > 0 && o.v < 45).sort((p, q) => q.v - p.v).slice(0, 5);
  return [
    ['Long lives', [
      ['Oldest person', 'by age at death', top(L, x => x.age?.v).map(o => one(o, yrs(o.x.age)))],
      ['Oldest living', 'no death recorded', top(L, x => x.now?.v).map(o => one(o, yrs(o.x.now)))],
      ['Earliest birth', '', L.filter(x => x.bd?.y > 0).sort((p, q) => p.bd.sort - q.bd.sort).slice(0, 5).map(x => ({p: x.p, name: x.p.name, val: around(x.p) + x.bd.y, sub: shortPlace(x.p.birth?.place) || lifespan(x.p)}))],
      ['Longest widowed', 'years after the partner’s death', top(C, x => x.widow?.a?.v, v => v >= 1).map(o => ({p: o.x.widow.p, name: o.x.widow.p.name, val: yrs(o.x.widow.a), sub: `after ${firstName(o.x.widow.p === o.x.h ? o.x.w : o.x.h)}`}))]]],
    ['Families', [
      ['Most children', 'with one partner', top(C, x => x.kids, v => v > 1).map(o => two(o, plural(o.v, 'child', 'children')))],
      ['Most grandchildren', '', top(L, x => x.grand, v => v > 1).map(o => one(o, o.v.toLocaleString()))],
      ['Most descendants', 'known in this file', top(L, x => x.desc, v => v > 1).map(o => one(o, o.v.toLocaleString()))],
      ['Eldest to youngest', 'years between a couple’s children', sibs.map(o => { const [a, z] = [o.f.husb, o.f.wife].filter(Boolean).map(P); return {p: a, name: z ? `${a.name} and ${z.name}` : a.name, val: plural(o.v, 'year'), sub: `${firstName(o.k[0])}, ${byYear(o.k[0])}, to ${firstName(o.k.at(-1))}, ${byYear(o.k.at(-1))}`}; })],
      ['Youngest mothers', '', parent(L, 'moAge', -1, 12, 60)], ['Oldest mothers', '', parent(L, 'moAge', 1, 12, 60)], ['Youngest fathers', '', parent(L, 'faAge', -1, 12, 90)], ['Oldest fathers', '', parent(L, 'faAge', 1, 12, 90)]]],
    ['Marriages', [
      ['Longest marriage', 'until the first death', top(C, x => x.len?.v, v => v >= 1).map(o => two(o, yrs(o.x.len) + (o.x.sofar ? ' so far' : '')))],
      ['Largest age difference', '', top(C, x => x.gap, v => v > 1 && v < 60).map(o => two(o, plural(o.v, 'year')))],
      ['Youngest at marriage', '', top(L, x => x.wa?.v, v => v > 0, -1).map(o => one(o, yrs(o.x.wa), `in ${o.x.wed.y}`))], ['Oldest at first marriage', '', top(L, x => x.wa?.v).map(o => one(o, yrs(o.x.wa), `in ${o.x.wed.y}`))],
      ['Most partners', '', top(L, x => x.weds, v => v > 1).map(o => one(o, String(o.v)))]]],
    ['On the move', [['Furthest from birth to death', 'as the crow flies', far.map(o => ({p: o.x.p, name: o.x.p.name, val: `${Math.round(o.v).toLocaleString()} km`, sub: `${o.a.name} to ${o.z.name}`}))],
      ['Most places in one life', '', L.map(x => ({x, v: new Set((journeys().get(x.p.id) || []).filter(s => s.s.how !== 'area').map(s => s.s)).size})).filter(o => o.v > 2).sort((p, q) => q.v - p.v).slice(0, 5).map(o => one(o, plural(o.v, 'place')))]]]
  ];
}
const recordsHTML = b => { const all = statRecords(b), nil = '<li class="nil" aria-hidden="true"><button tabindex="-1"><b>–</b><span>–</span><small>–</small></button></li>'; // every card is there, with room for five, whoever counts
  return !all.some(x => x[1].some(c => c[2].length)) ? '<p class="missing">There are not enough dates in this file.</p>' : all.map(([t, l]) => `<h2>${t}</h2><div class="recs">${l.map(([title, note, [a, ...rest]]) => `<section class="rec"><h3>${title}${note ? ` <small>${note}</small>` : ''}</h3>${a ? `<button class="rec1 s-${a.p.sex}" data-go="${esc(a.p.id)}">${avatar(a.p)}<span><strong>${esc(a.val)}</strong><b title="${esc(a.name)}">${esc(a.name)}</b><small>${esc(a.sub) || '&nbsp;'}</small></span></button>` : '<div class="rec1 nil"><span class="av"></span><span><strong>–</strong><b>None known</b><small>&nbsp;</small></span></div>'}<ol start="2">${rest.map(o => `<li><button data-go="${esc(o.p.id)}"><b title="${esc(o.name)}">${esc(o.name)}</b><span>${esc(o.val)}</span><small>${esc(o.sub) || '&nbsp;'}</small></button></li>`).join('')}${nil.repeat(4 - rest.length)}</ol></section>`).join('')}</div>`).join(''); };

/* ---- chains: the longest runs from parent to child in which something holds ---- */
const statChains = b => stMemo('chains', b, () => {
  const L = statPeople(b), by = new Map(L.map(x => [x.p.id, x])), out = [], both = p => [fatherOf(p), motherOf(p)].filter(Boolean);
  const run = (title, note, ok, ups, min) => {
    const best = new Map(), go = p => { if (best.has(p.id)) return best.get(p.id); best.set(p.id, null); const x = by.get(p.id); if (!x || !ok(x)) return null; let u = null; for (const q of ups(p)){ const r = go(q); if (r && (!u || r.n > u.n)) u = r; } const r = {n: u ? u.n + 1 : 1, id: p.id, up: u}; best.set(p.id, r); return r; };
    for (const x of L) go(x.p); const used = new Set(), found = [];
    for (const r of [...best.values()].filter(r => r && r.n >= min).sort((x, y) => y.n - x.n)){ const ids = []; for (let q = r; q; q = q.up) ids.unshift(q.id); if (ids.some(id => used.has(id))) continue; ids.forEach(id => used.add(id)); found.push(ids); if (found.length === 3) break; }
    if (found.length) out.push({title, note, runs: found});
  };
  const town = p => p.birth?.place && placeParts(p.birth.place).length > 1 ? placeKey(p.birth.place) : null, firstborn = x => { const f = parentFamily(x.p), k = f && f.children.map(P).filter(byYear); return !!k && k.length > 1 && byYear(x.p) && k.every(c => c === x.p || birthOf(c).sort > birthOf(x.p).sort); };
  run('Longest known line', 'From parent to child, through fathers and mothers alike.', () => true, both, 3);
  run('Father to son', 'The longest unbroken male line.', x => x.p.sex === 'M', p => [fatherOf(p)].filter(Boolean), 3);
  run('Mother to daughter', 'The longest unbroken female line. Mitochondrial DNA travels this way.', x => x.p.sex === 'F', p => [motherOf(p)].filter(Boolean), 3);
  run('Born in the same town', 'Parent and child born in the same place, again and again.', x => town(x.p), p => both(p).filter(q => town(q) === town(p)), 3);
  run('Long lives in a row', 'Everyone in the line reached 70.', x => x.age?.y >= 70, both, 3);
  run('First-born of first-born', 'Each the eldest of several children with known births.', firstborn, both, 3);
  run('Big families', 'Everyone in the line had five children or more.', x => x.kids >= 5, both, 3);
  const pt = patternsOf(), keep = l => l.filter(x => x.ids.every(id => by.has(id))).slice(0, 3);
  const names = keep(pt.names), jobs = keep(pt.trades); if (names.length) out.push({title: 'The same first name', note: 'Handed on from a parent or grandparent.', runs: names.map(x => x.ids)}); if (jobs.length) out.push({title: 'The same trade', note: 'The occupation passed from parent to child.', runs: jobs.map(x => x.ids), tags: jobs.map(x => cap(x.k))});
  return out;
});
function chainsHTML(b){
  const l = statChains(b), step1 = !b && hub() === state.home && handSteps().at(-1), hand = step1 && kinScope().has(step1.id) ? step1 : null;
  const strip = ids => `<div class="pt-l"><div>${ids.map(id => { const p = P(id); return `<button class="s-${p.sex}" data-go="${esc(id)}"><b>${esc(firstName(p))} ${esc(p.surname)}</b><span>${esc(lifespan(p))}</span></button>`; }).join('')}</div></div>`;
  return `${hand ? `<section class="chn"><h2>Chain of hands</h2><p class="hint">Close relatives whose lives overlapped, so that each could have met the next.</p><p class="big"><b>${plural(hand.d, 'handshake')}</b> from ${plink(P(chainStart()))} back to ${plink(P(hand.id))}, born about ${hand.y}. <button class="link" data-chain="${esc(hand.id)}">See the chain</button></p></section>` : ''}
    ${l.map((c, i) => `<section class="chn"><h2>${c.title}</h2><p class="hint">${c.note}</p>${c.runs.map((ids, k) => { const ys = yearsText(ids.map(id => byYear(P(id)))), head = `<b>${plural(ids.length, /name/.test(c.title) ? 'time' : 'generation')}</b>${c.tags ? `, ${esc(c.tags[k])}` : ''}${ys ? `, born ${ys}` : ''} <button class="link" data-stpath="${i}:${k}">Show in the tree</button>`; return k ? `<details><summary>${k + 1}. ${plural(ids.length, 'generation')}${c.tags ? `, ${esc(c.tags[k])}` : ''}: ${esc(P(ids[0]).name)} to ${esc(P(ids.at(-1)).name)}</summary><p>${head}</p>${strip(ids)}</details>` : `<p class="big">${head}</p>${strip(ids)}`; }).join('')}</section>`).join('')}${l.length || hand ? '' : '<p class="missing">No line of three generations or more.</p>'}`;
}

/* ---- ages and seasons ---- */
const colsHTML = (title, note, entries, tip) => { const max = Math.max(...entries.map(e => e[1])), n = entries.reduce((a, e) => a + e[1], 0); return `<section><h3>${title}</h3><p class="hint">${n < 5 ? 'Too few dates.' : note}</p><figure class="hist pt-m"><div>${entries.map(([l, v]) => `<i style="height:${v ? Math.max(2, v / max * 100).toFixed(1) : 0}%" data-tip="${esc(tip(l, v))}"></i>`).join('')}</div><figcaption>${entries.map(([l]) => `<span>${esc(String(l))}</span>`).join('')}</figcaption></figure></section>`; };
function lifeHTML(b){
  const L = statPeople(b), C = statCouples(b), ages = L.filter(x => x.age), bin = (vals, st, a, z, last) => { const n = Array(Math.floor((z - a) / st) + 1).fill(0); for (const v of vals) if (v >= a) n[Math.min(n.length - 1, Math.floor((v - a) / st))]++; return n.map((v, i) => [last && i === n.length - 1 ? `${a + i * st}+` : a + i * st, v]); }, mon = ds => MN.slice(1).map((m, i) => [m, ds.filter(d => d?.m === i + 1 && !d.qual).length]), most = l => { const t = l.reduce((x, y) => y[1] > x[1] ? y : x); return MONTH_FULL[MN.indexOf(t[0])]; };
  const cent = new Map(), at = y => { const c = Math.floor(y / 100) * 100; return cent.get(c) || cent.set(c, {c, age: [], adult: [], wm: [], wf: []}).get(c); }; for (const x of L){ if (!x.bd?.y || x.bd.y < 1) continue; const e = at(x.bd.y); if (x.age && x.bd.y < today().y - 100){ e.age.push(x.age.y); if (x.age.y >= 20) e.adult.push(x.age.y); } if (x.wa) (x.p.sex === 'M' ? e.wm : x.p.sex === 'F' ? e.wf : []).push(x.wa.y); }
  const cs = [...cent.values()].sort((x, y) => x.c - y.c), mid = a => a.length >= 5 ? median(a) : null, by = (title, note, k) => { const l = cs.map(e => [`${e.c}s`, mid(e[k])]).filter(e => e[1] != null); return l.length > 1 ? `<section><h3>${title}</h3><p class="hint">${note}</p>${bars(l, Math.max(...l.map(e => e[1])))}</section>` : ''; };
  const births = mon(L.map(x => x.bd)), deaths = mon(L.map(x => x.dd)), weds = mon(C.map(x => x.wed)), kids = bin(C.filter(x => x.kids && (x.first || 9999) < today().y - 45).map(x => x.kids), 1, 1, 12, true), pt = (l, w) => `${most(l)} has the most ${w}.`;
  const html = [colsHTML('Age at death', `The middle is ${median(ages.map(x => x.age.y)) ?? '–'} years, of ${plural(ages.length, 'person', 'people')} with both dates.`, bin(ages.map(x => x.age.y), 10, 0, 100, true), (l, v) => `${String(l).includes('+') ? l : `${l} to ${l + 9}`} years: ${plural(v, 'person', 'people')}`),
    colsHTML('Age at first marriage', 'Women and men together.', bin(L.filter(x => x.wa).map(x => x.wa.y), 5, 15, 60, true), (l, v) => `${String(l).includes('+') ? l : `${l} to ${l + 4}`} years: ${plural(v, 'person', 'people')}`), colsHTML('Children per couple', 'Couples with children, complete by now.', kids, (l, v) => `${l} ${l === 1 ? 'child' : 'children'}: ${plural(v, 'couple')}`),
    colsHTML('Births by month', pt(births, 'births'), births, (l, v) => `${l}: ${plural(v, 'birth')}`), colsHTML('Marriages by month', pt(weds, 'marriages'), weds, (l, v) => `${l}: ${plural(v, 'marriage')}`), colsHTML('Deaths by month', pt(deaths, 'deaths'), deaths, (l, v) => `${l}: ${plural(v, 'death')}`),
    by('Lifespan by century of birth', 'Middle age at death, children included, where at least five are known.', 'age'), by('Lifespan of those who reached 20', 'The same without early deaths.', 'adult'), by('Women marry at', 'Middle age at first marriage, by century of birth.', 'wf'), by('Men marry at', 'Middle age at first marriage, by century of birth.', 'wm')].join('');
  return ages.length + births.reduce((a, e) => a + e[1], 0) ? `<div class="stgrid">${html}</div>` : '<p class="missing">There are not enough dates in this file.</p>';
}

/* ---- tables: every column sorts, and the filters stay while one looks around ---- */
let stT = {D: null, by: {}};
const yCell = d => d?.y ? `<span title="${esc(d.text || '')}">${d.qual ? 'c. ' : ''}${d.y}</span>` : '', aCell = a => a ? `${a.approx ? 'c. ' : ''}${a.y}` : '', dotsOf = bits => [1, 2, 3, 4].filter(i => bits & 1 << i - 1).map(i => `<i class="bd" style="--c:var(--b${i})" title="${esc(branchInfo()[i - 1].name)}"></i>`).join(''), bitNames = bits => branchInfo().filter(x => bits & 1 << x.i - 1).map(x => x.name).join('; ');
// a column: k, label, v: what it sorts by, h: how it shows, t: what goes into the CSV file, n: a number
const col = (k, label, v, h, o = {}) => ({k, label, v, h: h || (x => `<span title="${esc(String(v(x) ?? ''))}">${esc(String(v(x) ?? ''))}</span>`), t: o.t || v, n: o.n, w: Math.max(o.w || (o.n ? 78 : 150), label.length * 7.6 + 42)}); // w: its width, whatever is in it
const numCol = (k, label, v, o = {}) => col(k, label, v, x => v(x) ? v(x).toLocaleString() : v(x) === 0 && !o.blank ? '<span class="missing">0</span>' : '', {n: true, ...o}), dateCol = (k, label, d) => col(k, label, x => d(x)?.sort ?? null, x => yCell(d(x)), {n: true, t: x => d(x)?.text || d(x)?.y}), ageCol = (k, label, a) => col(k, label, x => a(x)?.v ?? null, x => aCell(a(x)), {n: true, t: x => a(x)?.y}), pCol = (k, label, p) => col(k, label, x => norm(`${p(x).surname} ${p(x).given}`), x => `<button class="link" data-go="${esc(p(x).id)}">${esc(p(x).name)}</button>`, {t: x => p(x).name, w: 200}), plCol = (k, label, pl) => col(k, label, x => pl(x) ? norm(placeKey(pl(x))) : null, x => pl(x) ? `<button class="link q" data-place="${esc(placeKey(pl(x)))}" title="${esc(pl(x))}">${esc(shortPlace(pl(x)))}</button>` : '', {t: pl, w: 190});
const groupRows = (list, keyOf, more) => { const m = new Map(); for (const x of list) for (const k of keyOf(x)) if (k){ const g = m.get(k); g ? g.push(x) : m.set(k, [x]); } return [...m].map(([k, l]) => { const ys = minMax(l.map(x => x.bd?.y)), ages = l.filter(x => x.age?.y >= 1).map(x => x.age.y); return {k, l, n: l.length, a: ys?.[0] ?? null, z: ys?.[1] ?? null, life: ages.length >= 3 ? median(ages) : null, bits: l.reduce((s, x) => s | x.bits, 0), ...more?.(l, k)}; }); };
const topOf = a => countOf(a)[0]?.[0] || null;
const branchCol = col('branch', 'Branch', x => x.bits || null, x => dotsOf(x.bits), {t: x => bitNames(x.bits), w: 90}), nameCols = [numCol('a', 'First birth', x => x.a, {blank: true}), numCol('z', 'Last birth', x => x.z, {blank: true}), numCol('life', 'Usual age at death', x => x.life, {blank: true})];

const ST_TABLES = {
  people: {what: ['person', 'people'], sort: ['born', 1], rows: statPeople, find: x => `${x.p.name} ${x.p.birth?.place || ''} ${x.p.death?.place || ''}`, year: x => x.bd?.y, yl: 'Born',
    cols: () => [pCol('name', 'Name', x => x.p), dateCol('born', 'Born', x => x.bd), plCol('where', 'Birthplace', x => x.p.birth?.place), dateCol('died', 'Died', x => x.dd), ageCol('age', 'Age', x => x.age || x.now), ageCol('wed', 'Married at', x => x.wa), numCol('kids', 'Children', x => x.kids), numCol('grand', 'Grandchildren', x => x.grand), numCol('desc', 'Descendants', x => x.desc), ageCol('mo', 'Mother’s age', x => x.moAge), ageCol('fa', 'Father’s age', x => x.faAge), col('gen', 'Generation', x => x.gen, x => x.gen == null ? '' : genTag(genOf(hub()) + x.gen), {n: true}), branchCol],
    picks: [['sex', 'Women and men', [['F', 'Women'], ['M', 'Men']], (x, v) => x.p.sex === v], ['who', 'Everyone', [['anc', 'Ancestors'], ['desc', 'Descendants'], ['blood', 'Related by blood', true], ['in', 'Not related by blood', true], ['alive', 'Presumably living'], ['full', 'Birth and death known']], (x, v) => v === 'anc' ? x.gen > 0 : v === 'desc' ? x.gen < 0 : v === 'blood' ? x.bits > 0 : v === 'in' ? !x.bits : v === 'alive' ? x.alive : !!x.age], ['kids', 'Any number of children', [['0', 'No children'], ['1', '1 to 4 children'], ['5', '5 or more']], (x, v) => v === '0' ? !x.kids : v === '1' ? x.kids > 0 && x.kids < 5 : x.kids > 4]]},
  couples: {what: ['couple', 'couples'], sort: ['len', -1], rows: statCouples, find: x => `${x.h.name} ${x.w.name} ${x.place || ''}`, year: x => x.wed?.y, yl: 'Married',
    cols: () => [pCol('h', 'Husband', x => x.h), pCol('w', 'Wife', x => x.w), dateCol('wed', 'Married', x => x.wed), plCol('where', 'Place', x => x.place), ageCol('ha', 'His age', x => x.ha), ageCol('wa', 'Her age', x => x.wa), numCol('gap', 'Age difference', x => x.gap), col('len', 'Years married', x => x.len?.v ?? null, x => aCell(x.len) + (x.sofar && x.len ? ' so far' : ''), {n: true, t: x => x.len?.y}), numCol('kids', 'Children', x => x.kids), numCol('span', 'First to last child', x => x.span, {blank: true})],
    picks: [['kids', 'Any number of children', [['0', 'No children'], ['1', '1 to 4 children'], ['5', '5 or more']], (x, v) => v === '0' ? !x.kids : v === '1' ? x.kids > 0 && x.kids < 5 : x.kids > 4], ['end', 'All marriages', [['div', 'Divorced'], ['long', '50 years or more']], (x, v) => v === 'div' ? !!x.f.divorced : x.len?.y >= 50]]},
  surnames: {what: ['surname', 'surnames'], sort: ['n', -1], rows: b => stMemo('sur', b, () => groupRows(statPeople(b), x => [x.p.surname], l => ({pl: topOf(l.map(x => x.p.birth?.place)), g: topOf(l.map(x => x.p.given && firstName(x.p)))}))), find: x => x.k, year: x => x.a, yl: 'First birth',
    cols: () => [col('k', 'Surname', x => norm(x.k), x => `<button class="link" data-sur="${esc(x.k)}">${esc(x.k)}</button>`, {t: x => x.k}), numCol('n', 'People', x => x.n), ...nameCols, plCol('pl', 'Most often born in', x => x.pl), col('g', 'Top first name', x => x.g), branchCol]},
  given: {what: ['name', 'names'], sort: ['n', -1], rows: b => stMemo('giv', b, () => groupRows(statPeople(b), x => x.p.given ? [firstName(x.p)] : [], l => ({f: l.filter(x => x.p.sex === 'F').length, m: l.filter(x => x.p.sex === 'M').length, s: topOf(l.map(x => x.p.surname))}))), find: x => x.k, year: x => x.a, yl: 'First birth',
    cols: () => [col('k', 'First name', x => norm(x.k), x => `<b>${esc(x.k)}</b>`, {t: x => x.k}), numCol('n', 'People', x => x.n), numCol('f', 'Women', x => x.f), numCol('m', 'Men', x => x.m), ...nameCols, col('s', 'Top surname', x => x.s), branchCol], picks: [['sex', 'Women and men', [['F', 'Women'], ['M', 'Men']], (x, v) => v === 'F' ? x.f > x.m : x.m > x.f]]},
  places: {what: ['place', 'places'], sort: ['n', -1], rows: b => stMemo('pla', b, () => { const by = new Map(statPeople(b).map(x => [x.p.id, x])), m = new Map(); for (const e of allEvents()){ if (!e.e.place) continue; const on = [e.pid, e.pid2].filter(id => by.has(id)); if (!on.length) continue; const k = placeKey(e.e.place), g = m.get(k) || m.set(k, {k, ids: new Set(), ev: 0, births: 0, weds: 0, deaths: 0, ys: []}).get(k); g.ev++; on.forEach(id => g.ids.add(id)); if (e.e.date?.y) g.ys.push(e.e.date.y); if (e.e.tag === 'BIRT') g.births++; if (e.e.tag === 'MARR') g.weds++; if (e.e.tag === 'DEAT') g.deaths++; } return [...m.values()].map(g => { const r = minMax(g.ys); return {...g, n: g.ids.size, a: r?.[0] ?? null, z: r?.[1] ?? null, s: topOf([...g.ids].map(id => P(id).surname)), bits: [...g.ids].reduce((t, id) => t | branchBits(id), 0), c: countryOf(g.k)}; }); }), find: x => x.k, year: x => x.a, yl: 'First event',
    cols: () => [col('k', 'Place', x => norm(x.k), x => `<button class="link" data-place="${esc(x.k)}" title="${esc(x.k)}">${esc(placeParts(x.k)[0])}</button>`, {t: x => x.k}), col('c', 'Country or region', x => x.c), numCol('n', 'People', x => x.n), numCol('ev', 'Events', x => x.ev), numCol('births', 'Births', x => x.births), numCol('weds', 'Marriages', x => x.weds), numCol('deaths', 'Deaths', x => x.deaths), col('a', 'First', x => x.a, null, {n: true}), col('z', 'Last', x => x.z, null, {n: true}), col('s', 'Top surname', x => x.s), branchCol]},
  jobs: {what: ['occupation', 'occupations'], sort: ['n', -1], rows: b => stMemo('job', b, () => groupRows(statPeople(b), x => [...new Set(x.p.events.filter(e => e.tag === 'OCCU' && e.value).map(e => cap(e.value.trim())))], l => ({f: l.filter(x => x.p.sex === 'F').length, m: l.filter(x => x.p.sex === 'M').length, s: topOf(l.map(x => x.p.surname))}))), find: x => x.k, year: x => x.a, yl: 'First birth',
    cols: () => [col('k', 'Occupation', x => norm(x.k), x => `<b>${esc(x.k)}</b>`, {t: x => x.k}), numCol('n', 'People', x => x.n), numCol('f', 'Women', x => x.f), numCol('m', 'Men', x => x.m), ...nameCols, col('s', 'Top surname', x => x.s), branchCol]}
};
const tState = k => { if (stT.D !== D) stT = {D, by: {}}; return stT.by[k] ??= {sort: ST_TABLES[k].sort[0], dir: ST_TABLES[k].sort[1], q: '', from: '', to: '', pick: {}, n: 100}; };
function tRows(k, b){
  const T = ST_TABLES[k], s = tState(k), c = T.cols().find(c => c.k === s.sort) || T.cols()[0], words = norm(s.q).split(/\s+/).filter(Boolean), from = +s.from || null, to = +s.to || null;
  const l = T.rows(b).filter(x => (!words.length || (t => words.every(w => t.includes(w)))(norm(T.find(x)))) && (!from && !to || (y => y != null && (!from || y >= from) && (!to || y <= to))(T.year(x))) && (T.picks || []).every(([id, , , ok]) => !s.pick[id] || ok(x, s.pick[id])));
  return l.map(x => [x, c.v(x)]).sort(([, p], [, q]) => p == null || q == null ? (p == null) - (q == null) : (typeof p === 'string' ? p.localeCompare(q) : p - q) * s.dir).map(x => x[0]); // the unknown always come last
}
function tableBody(k, b){
  const T = ST_TABLES[k], s = tState(k), cols = T.cols(), l = tRows(k, b), all = T.rows(b).length, on = s.q || s.from || s.to || Object.values(s.pick).some(Boolean);
  return `<p class="hint tn" role="status">${l.length === all ? plural(all, ...T.what) : `${l.length.toLocaleString()} of ${plural(all, ...T.what)}`}${on ? ' <button class="link" data-stclear>Clear filters</button>' : ''}${l.length ? '<button class="link csv" data-stcsv>Save as CSV</button>' : ''}</p>
    ${l.length ? `<div class="stw"><table class="sts" style="min-width:${Math.round(56 + cols.reduce((a, c) => a + c.w, 0))}px"><colgroup><col style="width:56px">${cols.map(c => `<col style="width:${Math.round(c.w)}px">`).join('')}</colgroup><thead><tr><td></td>${cols.map(c => `<th scope="col"${c.n ? ' class="n"' : ''} aria-sort="${s.sort === c.k ? s.dir > 0 ? 'ascending' : 'descending' : 'none'}"><button data-stsort="${c.k}">${c.label}<i>${s.sort === c.k ? s.dir > 0 ? '▲' : '▼' : ''}</i></button></th>`).join('')}</tr></thead><tbody>${l.slice(0, s.n).map((x, i) => `<tr><td>${(i + 1).toLocaleString()}</td>${cols.map(c => `<td${c.n ? ' class="n"' : ''}>${c.h(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${l.length > s.n ? `<button class="btn" data-stmore>Show ${Math.min(200, l.length - s.n)} more (${(l.length - s.n).toLocaleString()} left)</button>` : ''}` : '<p class="missing">Nothing matches these filters.</p>'}`;
}
function tableHTML(k, b){
  const T = ST_TABLES[k], s = tState(k), opt = (v, l, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`;
  return `<div class="lh stl"><input type="search" data-stf="q" value="${esc(s.q)}" placeholder="Filter ${T.what[1]}…" aria-label="Filter ${T.what[1]}" autocomplete="off" spellcheck="false">${(T.picks || []).map(([id, any, os]) => `<select data-stp="${id}" aria-label="${any}">${opt('', any, s.pick[id] || '')}${os.map(([v, l, far]) => far && !state.page.wide ? opt(v, l, s.pick[id]).replace('<option', '<option disabled') : opt(v, l, s.pick[id])).join('')}</select>`).join('')}<span class="yr"><label>${T.yl} <input type="number" data-stf="from" value="${esc(s.from)}" placeholder="from" aria-label="${T.yl} from year"></label><label>to <input type="number" data-stf="to" value="${esc(s.to)}" placeholder="year" aria-label="${T.yl} to year"></label></span></div><div id="stBody">${tableBody(k, b)}</div>`;
}
const drawTable = () => { const g = state.page; $('#stBody').innerHTML = tableBody(g.key, g.tab); };

export function statsHTML(b, sec){
  const info = branchInfo(), got = statScopes(); if (b !== 'all' && b && !got.some(x => x.i === b) || b === 'all' && got.length < 2) b = 0; if (!ST_SECS[sec]) sec = 'overview';
  const tab = (k, label, c, title) => `<button data-stats="${k}" aria-pressed="${k === b}"${c ? ` style="--c:var(--b${c})"` : ''} title="${esc(title)}">${c ? '<i></i>' : ''}${esc(label)}</button>`;
  const tabs = got.length ? `<div class="sttabs">${tab(0, 'All branches', 0, 'Everyone who counts')}${got.map(x => tab(x.i, x.name, x.i, `${cap(x.role)} of ${P(hub()).name}`)).join('')}${got.length > 1 ? tab('all', 'Side by side', 0, 'Compare the branches') : ''}</div>` : '';
  const x = b && b !== 'all' && info[b - 1], home = esc(firstName(P(hub()))), who = p => `<button class="link" data-go="${esc(p.id)}">${esc(p.name)}</button>`;
  const body = b === 'all' ? `${riverSVG([...kinScope()].map(P).filter(p => branchBits(p.id)))}${statsTable(got)}` : sec === 'overview' ? overviewHTML(b) : sec === 'records' ? recordsHTML(b) : sec === 'chains' ? chainsHTML(b) : sec === 'life' ? lifeHTML(b) : tableHTML(sec, b);
  const wide = !!state.page.wide, up = ancestorsDist(hub()).size - 1, down = descDist(hub()).size - 1, rest = D.people.size - connected(hub()).size, me = who(P(hub()));
  const lead = b === 'all' ? `The four branches of ${me} compared.` : b ? `Through ${x.id ? `${who(P(x.id))}, ${home}’s ${x.role}` : `${home}’s ${x.role}`}.` : `Counted from ${me}: ${plural(up, 'ancestor')}, ${plural(down, 'descendant')}, ${(connected(hub()).size - directLine(hub()).size).toLocaleString()} indirectly related.`;
  const foot = rest ? `<p class="missing">${plural(rest, 'person', 'people')} in this file ${rest === 1 ? 'has' : 'have'} no known connection to ${home} and never count${rest === 1 ? 's' : ''}.</p>` : '';
  const from = `<div class="stw0"><label class="chk"><input type="checkbox" data-kinwide${wide ? ' checked' : ''}><span>Include indirectly related people <small>brothers and sisters, cousins, partners and their families</small></span></label>${hubBtn('link')}</div>`;
  return `<nav class="pnav top"><div class="wrap"><div class="chips tabs">${Object.entries(ST_SECS).map(([k, l]) => `<button data-stsec="${k}" aria-current="${b !== 'all' && k === sec}">${l}</button>`).join('')}</div>${closeBtn()}</div></nav><div class="wrap body stp${b !== 'all' && ST_TABLES[sec] ? ' wide' : ''}${b && b !== 'all' ? ' stb' : ''}"${b && b !== 'all' ? ` style="--c:var(--b${b})"` : ''}><h1>Statistics</h1>${tabs}${from}<p class="lead">${lead}</p>${body}${foot}</div>`;
}
function overviewHTML(b){
  const t = statsOf(b), home = esc(firstName(P(hub()))), who = p => `<button class="link" data-go="${esc(p.id)}">${esc(p.name)}</button>`, all = sec => `<button class="link" data-stsec="${sec}">See all</button>`;
  const pad = k => '<div class="barrow nil" aria-hidden="true"><span class="lb">–</span><span class="tr"></span><span class="v">0</span></div>'.repeat(Math.max(0, k)); // room for all of them, so that nothing moves when who counts changes
  const box = (title, a, n, none, sec) => `<div><h3>${title}${sec ? ` ${all(sec)}` : ''}</h3>${bars(a.slice(0, n), Math.max(1, ...a.map(e => e[1]))).replace(/<\/div>$/, () => (n < 99 ? pad(n - a.length) : '') + '</div>')}${a.length ? '' : `<p class="missing">${none}</p>`}</div>`, kpi = (v, l) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`, shared = b ? t.ppl.filter(p => branchBits(p.id) !== 1 << b - 1).length : 0, line = statChains(b)[0];
  const facts = [['Earliest known ancestor', t.first && `${who(t.first)}, born ${around(t.first)}${byYear(t.first)}`], ['Longest life', t.oldest && `${who(t.oldest.p)}, ${t.oldest.a.approx ? 'about ' : ''}${t.oldest.a.y} years`], ['Most children', t.big && (t.big.husb || t.big.wife) && `${[t.big.husb, t.big.wife].filter(Boolean).map(id => who(P(id))).join(' and ')}, ${t.big.children.length}`, 2],
    ['Longest line', line && `${plural(line.runs[0].length, 'generation')}, ${who(P(line.runs[0][0]))} to ${who(P(line.runs[0].at(-1)))}`, 2], ['Usual age at marriage', (t.wf.length >= 5 || t.wm.length >= 5) && [t.wf.length >= 5 && `women ${median(t.wf)}`, t.wm.length >= 5 && `men ${median(t.wm)}`].filter(Boolean).join(', ')], ['Children per couple', t.kids && `${t.kids.toFixed(1)} on average`]];
  return `<div class="st-top">${t.anc.size ? `<figure>${miniFan(b, 440)}<figcaption>${b ? 'Known ancestors in this branch' : `${home}’s known ancestors`}, up to nine generations</figcaption></figure>` : ''}<div><div class="kpis">${kpi(t.ppl.length.toLocaleString(), b ? `people (${pct(t.ppl.length / kinScope().size)})` : 'people')}${kpi(t.anc.size.toLocaleString(), 'direct ancestors')}${kpi(t.years || '—', 'years covered')}${kpi(t.life ? Math.round(t.life) : '—', 'average lifespan')}</div>
      ${facts.some(x => x[1]) ? `<dl class="stf">${facts.map(([l, v, two]) => `<dt>${l}</dt><dd${two ? ' class="d2"' : ''}>${v || '<span class="missing">–</span>'}</dd>`).join('')}</dl><p><button class="link" data-stsec="records">All records</button> · <button class="link" data-stsec="chains">Longest chains</button></p>` : ''}</div></div>${riverSVG(t.ppl, b)}
    <div class="stgrid">${box('Most common surnames', t.sur, 10, 'None recorded.', 'surnames')}${box('Most common first names', t.giv, 10, 'None recorded.', 'given')}${box('Births by century', t.cent, 99, 'No birth dates.')}${box('Countries and regions', t.places, 8, 'No places.', 'places')}${box('Occupations', t.jobs, 8, 'None recorded.', 'jobs')}${t.anc.size ? `<div><h3>How far back ${b ? 'this branch' : `${home}’s ancestry`} is known</h3>${completenessHTML(t.pc)}</div>` : ''}</div>
    ${b ? '' : onThisDay(kinScope())}${migrationSVG(t.ppl)}
    ${b ? `<div class="pa"><button class="btn sm" data-statsdo="tree">Show in the tree</button><button class="btn sm" data-statsdo="map">Show on the map</button></div>` : ''}
    <p class="missing">${t.sex.map(([s, v]) => `${v.toLocaleString()} ${s === 'M' ? 'male' : s === 'F' ? 'female' : 'unknown'}`).join(' · ')}${shared ? ` · ${shared.toLocaleString()} also belong to another branch` : ''}${!b && D.source ? ` · exported by ${esc(D.source)}` : ''}${!b && D.version ? ` · GEDCOM ${esc(D.version)}` : ''}</p>`;
}
function statsTable(got){
  const ts = got.map(x => statsOf(x.i)), none = '<span class="missing">–</span>', top = a => a.length ? esc(a[0][0]) : none, mid = a => a.length >= 5 ? median(a) : none;
  const rows = [['People', t => t.ppl.length.toLocaleString(), t => t.ppl.length], ['Direct ancestors', t => t.anc.size.toLocaleString(), t => t.anc.size], ['Generations back', t => t.back, t => t.back], ['Earliest known birth', t => t.first ? cap(around(t.first)) + byYear(t.first) : none], ['Average lifespan', t => t.life ? Math.round(t.life) : none, t => t.life], ['Women marry at', t => mid(t.wf)], ['Men marry at', t => mid(t.wm)], ['Children per couple', t => t.kids ? t.kids.toFixed(1) : none, t => t.kids], ['Top surname', t => top(t.sur)], ['Top given name', t => top(t.giv)], ['Main country or region', t => top(t.places)], ['Top occupation', t => top(t.jobs)]];
  return `<div class="stt"><table><thead><tr><td></td>${got.map(x => `<th scope="col"><button data-stats="${x.i}" style="--c:var(--b${x.i})">${miniFan(x.i, 110)}<i></i>${esc(x.name)}<small>${x.role}</small></button></th>`).join('')}</tr></thead><tbody>${rows.map(([l, f, n]) => { const max = n && Math.max(...ts.map(t => n(t) || 0)); return `<tr><th scope="row">${l}</th>${ts.map(t => `<td style="--c:var(--b${t.b})">${f(t)}${max ? `<u style="width:${((n(t) || 0) / max * 100).toFixed(0)}%"></u>` : ''}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div><p class="missing">A branch is one grandparent and that grandparent’s ancestors${state.page.wide ? ', with everyone descended from them' : ''}, so ${esc(firstName(P(hub())))} ${state.page.wide ? 'and close family count' : 'counts'} in more than one. Ages at marriage are the middle value, shown where at least five are known.</p>`;
}
async function saveTable(k, b){
  const cell = v => { let t = String(v ?? ''); if (/^[=+\-@]/.test(t)) t = "'" + t; return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }, cols = ST_TABLES[k].cols(), l = tRows(k, b);
  if (await download(new Blob(['\ufeff' + [cols.map(c => c.label), ...l.map(x => cols.map(c => c.t(x)))].map(r => r.map(cell).join(',')).join('\r\n')], {type: 'text/csv'}), `${ST_SECS[k]}${b ? ` ${branchInfo()[b - 1].name}` : ''}.csv`)) toast(`Saved ${plural(l.length, ...ST_TABLES[k].what)}`);
}

export function branchInTree(b){ const ids = ofBranch(counting(state.page) ? kinScope() : D.people.keys(), b); showIn(ids, `${branchInfo()[b - 1].name}’s branch: ${plural(ids.length, 'person', 'people')}`); }
export function showIn(ids, label){ const from = hub(); step(() => { state.page = null; if (prefs.view !== 'tree') setView('tree'); if (state.root !== from) reroot(from); lightUp(ids, label, 400); }); }
export function branchOnMap(b){ openBrowse('map', null, {...countFrom(), id: hub()}); mp.pin = b; litCard(); mapSoon(); }
export const showKeys = () => openDialog(KeysDialog, '', 'keys');

export function init() {
  dlg.addEventListener('close', () => { // closed by hand: go back to the step before it, rather than adding one
    const cur = nav.list[nav.i], prev = nav.list[nav.i - 1], st = history.state; if (dlg.open || !D || !cur?.dlg) return;
    if (!prev || !sameStep({...cur, dlg: null}, prev)){ step(() => {}); return; }
    nav.i--; drawTrail(); if (st && st.kn === nav.id && st.i === nav.i + 1){ nav.closing = true; history.back(); } else relink();
  });
  $('#dlgClose').onclick = () => dlg.close();
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  pageEl.addEventListener('click', e => { const g = state.page; if (!counting(g)) return; if (e.target.closest('[data-kinwide]')){ if (stT.by.people) stT.by.people.pick.who = ''; setWide(!g.wide); pageEl.querySelector('[data-kinwide]')?.focus({preventScroll: true}); } else if (e.target.closest('[data-hubhome]')) setHub(state.home); });
  for (const c of nameCols.slice(0, 2)) c.h = x => c.v(x) ?? '';
  pageEl.addEventListener('click', e => {
    const g = state.page, b = e.target.closest('button'); if (g?.k !== 'stats' || !b) return; const d = b.dataset, again = s => pageEl.querySelector(s)?.focus({preventScroll: true});
    if (d.stats){ const y = pageEl.scrollTop; showStats(d.stats); pageEl.scrollTop = y; again(`.sttabs [data-stats="${d.stats}"]`); } else if (d.stsec){ showStats(g.tab === 'all' ? 0 : g.tab, d.stsec); again(`.tabs [data-stsec="${d.stsec}"]`); }
    else if (d.statsdo) d.statsdo === 'map' ? branchOnMap(g.tab) : branchInTree(g.tab);
    else if (d.stpath){ const [i, k] = d.stpath.split(':'), c = statChains(g.tab)[i], ids = c.runs[k]; showPath(ids, `${c.title}: ${P(ids[0]).name} to ${P(ids.at(-1)).name}`); }
    else if (d.stsort){ const s = tState(g.key), c = ST_TABLES[g.key].cols().find(c => c.k === d.stsort); if (s.sort === c.k) s.dir = -s.dir; else { s.sort = c.k; s.dir = c.n && c.k !== 'born' && c.k !== 'a' ? -1 : 1; } const x = $('.stw').scrollLeft; drawTable(); $('.stw').scrollLeft = x; again(`[data-stsort="${c.k}"]`); }
    else if (d.stmore != null){ tState(g.key).n += 200; drawTable(); } else if (d.stcsv != null) saveTable(g.key, g.tab);
    else if (d.stclear != null){ Object.assign(tState(g.key), {q: '', from: '', to: '', pick: {}, n: 100}); refreshPage(); }
  });
  pageEl.addEventListener('input', e => { const g = state.page, d = e.target.dataset; if (g?.k !== 'stats' || !(d.stf || d.stp)) return; const s = tState(g.key); if (d.stf) s[d.stf] = e.target.value; else s.pick[d.stp] = e.target.value; s.n = 100; drawTable(); });
}
