import { t } from '../i18n.js';
import { bloodLabel, kin } from '../locales/kin.js';
import { F, P, childrenOf, fatherOf, motherOf, parentFamily, siblingsOf, spouseIn } from '../data/relations.js';
import { LAY } from './layout.js';
import { $, prefs, savePrefs, state } from '../ui/dom.js';
import { cam } from './camera.js';
import { ctx } from './surface.js';
import { cardEls, svgPen, traceLink, treeLinks } from './tree.js';
import { descDist } from './fan.js';
import { render } from '../ui/navigation.js';
import { ancestorsDist } from '../data/kinship.js';
import { HUES, byYear, catColor } from './lenses.js';
import { cap } from '../data/story.js';
import { rc } from './minimap.js';
import { firstName, memo, placeKey, placeParts } from '../pages/pages.js';
import { placeFix } from '../pages/map.js';

/* =====================================================================
   Places — where someone belongs, as a layer in the tree and the fan chart
   ===================================================================== */
// The birthplace or christening (sure), else the best hint: own events, the earliest first; then where brothers and sisters, children, parents or partners were born
export function bestPlace(p){
  const m = memo('best', () => new Map()); if (m.has(p.id)) return m.get(p.id);
  const at = e => !!e?.place && !!placeKey(e.place), birth = x => ['BIRT', 'CHR', 'BAPM'].map(t => x.events.find(e => e.tag === t && at(e))).find(Boolean);
  const made = (e, how, sure = false) => ({place: e.place, key: placeKey(e.place), how, sure}), y0 = byYear(p);
  const ofKin = (l, rel) => { const o = l.map(x => ({x, e: birth(x)})).filter(o => o.e); return o.length ? (({x, e}) => made(e, t(`origin.kin.${e.tag}`, {who: `${cap(rel(x.sex))} ${firstName(x)}`, place: e.place})))(o[0]) : null; };
  const own = () => { const late = e => ['DEAT', 'BURI', 'CREM', 'PROB', 'WILL', 'IMMI'].includes(e.tag) ? 1 : 0, l = [...p.events, ...p.fams.flatMap(id => F(id).events)].filter(at).sort((a, b) => late(a) - late(b) || (a.date?.sort ?? Infinity) - (b.date?.sort ?? Infinity) || 0), e = l[0]; return e ? made(e, t(e.date?.y ? 'origin.eventYear' : 'origin.event', {what: e.label, place: e.place, year: e.date?.short})) : null; };
  const near = l => { const far = x => y0 && byYear(x) ? Math.abs(byYear(x) - y0) : 999; return l.slice().sort((a, b) => far(a) - far(b)); }, e = birth(p), pf = parentFamily(p), wed = pf?.events.find(e => e.tag === 'MARR' && at(e));
  const b = e ? made(e, t(`origin.${e.tag}`, {place: e.place}), true) : own() || ofKin(near(siblingsOf(p)), sx => bloodLabel(1, 1, sx)) || ofKin(childrenOf(p), kin().child) || (wed ? made(wed, t('origin.parents', {place: wed.place})) : null) || ofKin([motherOf(p), fatherOf(p)].filter(Boolean), kin().parent) || ofKin(p.fams.map(id => spouseIn(F(id), p.id)).filter(Boolean).map(P), sx => kin().partner(sx));
  if (b){ const s = placeFix().fix.get(b.key); b.spot = s && s.how !== 'area' ? s.key : b.key; b.town = placeParts(b.spot)[0]; } // spellings of one place count as one
  m.set(p.id, b); return b;
}
export const townText = p => { const b = bestPlace(p); return b ? (b.sure ? '' : '~ ') + b.town : ''; };
export const placesOn = () => !!prefs.places && (prefs.view === 'tree' || prefs.view === 'fan');
// ten places of the home person's direct line have a colour, the others share a neutral one. Every generation has the same say, or the many far ancestors would leave none for the family's own towns
const placeTops = () => memo('tops:' + state.home, () => {
  const m = new Map(), add = (id, d) => { const k = bestPlace(P(id))?.spot; if (k) m.set(k, (m.get(k) || 0) + 2 ** -d); };
  for (const [id, v] of ancestorsDist(state.home)) add(id, v.d); for (const [id, d] of descDist(state.home)) if (d) add(id, d);
  return new Map([...m].sort((x, y) => y[1] - x[1]).slice(0, HUES.length).map(([k], i) => [k, catColor(i)]));
});
export const placeCol = p => { const b = bestPlace(p); return b ? placeTops().get(b.spot) || 'var(--u)' : null; };
export const placeGroup = p => { const b = bestPlace(p); return !b ? 'pl:none' : placeTops().has(b.spot) ? 'pl:' + b.spot : 'pl:other'; };
export const placeLegend = () => [...[...placeTops()].map(([k, color]) => ({key: 'pl:' + k, label: placeParts(k)[0], title: k, color})), {key: 'pl:other', label: t('chart.otherPlaces'), color: 'var(--u)'}, {key: 'pl:none', label: t('chart.noPlace'), color: null}];
// Islands behind the tree: everyone on the ground of their place, joined along the lines while the family stays there. [colour, strong, cards, links]
function placeGround(cards, links){
  const m = new Map(), get = p => { const b = p && bestPlace(p); if (!b) return null; const k = b.spot + (b.sure ? '|' : '~'); return m.get(k) || m.set(k, {col: placeCol(p), sure: b.sure, cards: [], links: []}).get(k); };
  for (const c of cards) get(P(c.pid))?.cards.push(c);
  const who = k => { const c = k && cardEls.get(k); return c && P(c.pid); };
  for (const l of links){
    const all = [l.a, l.b, ...(l.kids || [])].filter(who), of = new Map(); for (const k of all){ const s = bestPlace(who(k))?.spot; if (s) (of.get(s) || of.set(s, []).get(s)).push(k); }
    for (const ks of of.values()) if (ks.length > 1){ const on = k => ks.includes(k) ? k : null, part = {...l, a: on(l.a), b: on(l.b), kids: l.kids?.filter(on)}; if (l.kids && l.kind !== 'sibs' && (!part.a && !part.b || !part.kids.length)) continue; (ks.every(k => bestPlace(who(k)).sure) ? get(who(ks[0])) : get(who(ks.find(k => !bestPlace(who(k)).sure)))).links.push(part); }
  }
  return [...m.values()].sort((a, b) => a.sure - b.sure);
}
const GROUND = 10, groundCol = g => `color-mix(in oklab,${g.col} ${g.sure ? 38 : 17}%,var(--bg))`;
export function paintGround(cards, links){
  const {W, H} = LAY, k = cam.k, pad = Math.max(GROUND, 3 / k), all = placeGround(cards, links);
  ctx.globalAlpha = state.hl ? .35 : 1; ctx.setLineDash([]);
  for (const g of all){ if (!g.links.length) continue; ctx.strokeStyle = rc(groundCol(g)); ctx.lineWidth = Math.max(18, 4 / k); ctx.beginPath(); for (const l of g.links) traceLink(l, ctx); ctx.stroke(); }
  for (const g of all){ ctx.fillStyle = rc(groundCol(g)); ctx.beginPath(); for (const c of g.cards) ctx.roundRect(c.x - W / 2 - pad, c.y - H / 2 - pad, W + 2 * pad, H + 2 * pad, 22); ctx.fill(); }
  ctx.globalAlpha = 1;
}
export function groundSVG(){
  const {W, H} = LAY, all = placeGround(cardEls.values(), treeLinks);
  return all.map(g => { const pen = svgPen(); for (const l of g.links) traceLink(l, pen); return pen.d ? `<path d="${pen.d}" style="fill:none;stroke:${groundCol(g)};stroke-width:18;stroke-linecap:round;stroke-linejoin:round"/>` : ''; }).join('') +
    all.map(g => g.cards.map(c => `<rect x="${c.x - W / 2 - GROUND}" y="${c.y - H / 2 - GROUND}" width="${W + 2 * GROUND}" height="${H + 2 * GROUND}" rx="22" style="fill:${groundCol(g)}"/>`).join('')).join('');
}

export function init() {
  $('#placesBtn').onclick = () => { prefs.places = !prefs.places; savePrefs(); if (state.hl?.lk?.startsWith('pl:')) state.hl = null; render({instant: true}); };
}
