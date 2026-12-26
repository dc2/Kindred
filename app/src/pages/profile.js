import { dayMonth, num } from '../i18n.js';
import { bloodLabel, kin } from '../locales/kin.js';
import { ageBetween, norm } from '../data/gedcom.js';
import { D, F, P, childrenOf, fatherOf, lifespan, motherOf, siblingsOf, spouseIn } from '../data/relations.js';
import { esc, prefs } from '../ui/dom.js';
import { avatar } from '../ui/photos.js';
import { reach } from '../charts/tree.js';
import { lifeItems } from '../ui/panel.js';
import { VIEW_NAMES } from '../ui/navigation.js';
import { ancestorsDist } from '../data/kinship.js';
import { lifeRange } from '../charts/timeline.js';
import { cap } from '../data/story.js';
import { birthOf, deathOf, firstName, memo, placeKey, placeParts, yearsText } from './pages.js';

/* ---------- profile ---------- */
export const fcard = (p, rel, cls = '') => `<button class="fc s-${p.sex} ${cls}" data-go="${esc(p.id)}">${avatar(p, 'sm')}<span class="t"><span class="n">${esc(p.name)}</span><span class="y">${esc(lifespan(p))}</span>${rel ? `<span class="r">${esc(rel)}</span>` : ''}</span></button>`;
// the lives around this one, for a shared scale; empty when there is nobody to compare with
export function lifetimesOf(p){
  const me = lifeRange(p); if (!me) return [];
  const rows = [], seen = new Set([p.id]), add = (x, rel) => { if (x && !seen.has(x.id)){ seen.add(x.id); const r = lifeRange(x); if (r) rows.push({p: x, rel: cap(rel), ...r}); } };
  add(fatherOf(p), bloodLabel(1, 0, 'M')); add(motherOf(p), bloodLabel(1, 0, 'F'));
  for (const s of siblingsOf(p)) add(s, bloodLabel(1, 1, s.sex));
  rows.sort((a, b) => a.s - b.s); rows.push({p, rel: '', ...me, self: true});
  for (const fid of p.fams){ const sp = P(spouseIn(F(fid), p.id)); if (sp) add(sp, kin().partner(sp.sex)); for (const c of F(fid).children.map(P)) add(c, kin().child(c.sex)); }
  return rows.length > 1 ? rows : [];
}
// who stood godparent to whom; a bare name is never matched to anyone
export const godkids = () => memo('godkids', () => { const m = new Map(); for (const c of D.people.values()) for (const g of c.gods) if (g.id) (m.get(g.id) || m.set(g.id, []).get(g.id)).push({c, g}); return m; });
export function journeyOf(p){
  const stops = [];
  for (const e of lifeItems(p)){
    if (!e.place || e.minor) continue;
    const key = placeKey(e.place), last = stops.at(-1), x = {l: e.label, y: e.date?.y};
    if (last?.key === key) last.ev.push(x); else stops.push({key, ev: [x]});
  }
  if (new Set(stops.map(s => s.key)).size < 2) return [];
  return stops.map(({key, ev}) => { const [town, ...region] = placeParts(key); return {key, town, region: region.join(', '), what: [yearsText(ev.map(e => e.y)), [...new Set(ev.map(e => e.l))].join(', ')].filter(Boolean).join(' · ')}; });
}
// things worth knowing that no single record says: a text of the catalogue and its values, people as lists
export function factsOf(p){
  const out = [], add = (k, v) => out.push({k, v}), bd = birthOf(p), dd = deathOf(p), name = firstName(p), fa = fatherOf(p), mo = motherOf(p), me = lifeRange(p);
  const sure = r => r && !r.estS && !r.estE, ageThen = x => { const a = x && ageBetween(birthOf(x), bd); return a && a.y >= 12 ? a.y : null; }, af = ageThen(fa), am = ageThen(mo);
  if (af || am) add(af && am ? 'ages' : af ? 'ageFather' : 'ageMother', {name, ...af && {fa: [fa], af}, ...am && {mo: [mo], am}});
  const gps = [fa, mo].filter(Boolean).flatMap(x => [fatherOf(x), motherOf(x)]).filter(Boolean).map(lifeRange).filter(sure), all = gps.length;
  if (bd?.y && all > 1){ const n = gps.filter(r => r.e > bd.y).length; add(n === all ? (n === 2 ? 'grandBoth' : 'grandAll') : n ? 'grandSome' : 'grandNone', {n, all, name}); }
  if (sure(me) && !me.open){ const sib = siblingsOf(p).map(lifeRange).filter(r => sure(r) && !r.open); if (sib.length > 1 && sib.every(r => r.e - r.s < me.e - me.s)) add('longest', {n: sib.length + 1}); }
  for (const f of p.fams.map(F)){ const sp = P(spouseIn(f, p.id)), a = sp && !f.divorced && deathOf(sp); if (a && dd && !a.qual && !dd.qual && dd.y - a.y > 1) add('outlived', {who: [sp], n: dd.y - a.y}); }
  let gen = [p.id], g = 0, n = 0; const seen = new Set(gen);
  while (gen.length){ const next = []; for (const id of gen) for (const c of childrenOf(P(id))) if (!seen.has(c.id)){ seen.add(c.id); next.push(c.id); } if (next.length){ g++; n += next.length; } gen = next; }
  if (g > 1) add('descendants', {n: num(n), g});
  const r = reach(p.id); if (r.g > 1) add('ancestors', {n: num(r.n), g: r.g});
  let nk = null; const f1 = p.given && norm(name);
  if (f1) for (const [id, v] of ancestorsDist(p.id)) if (v.d > 1 && P(id).given && norm(firstName(P(id))) === f1 && (!nk || v.d < nk.d)) nk = {id, d: v.d};
  if (nk) add('namesake', {who: [P(nk.id)], kin: kin().of(bloodLabel(nk.d, 0, P(nk.id).sex), name)});
  if (bd && bd.m && bd.d && !bd.qual){
    const same = memo('birthdays', () => { const m = new Map(); for (const x of D.people.values()){ const d = x.birth?.date; if (d && d.m && d.d && !d.qual){ const k = d.m * 100 + d.d; m.has(k) ? m.get(k).push(x) : m.set(k, [x]); } } return m; }).get(bd.m * 100 + bd.d)?.filter(x => x.id !== p.id) || [];
    if (same.length) add(same.length > 2 ? 'birthdayMore' : 'birthday', {day: dayMonth(bd.d, bd.m), who: same.slice(0, 2), ...same.length > 2 && {n: same.length - 2}});
  }
  return out;
}
export const PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 21s7-6.2 7-11.500A7 7 0 0 0 5 9.500C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/></svg>';
export const TAG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M3 19c.6-3.5 3-5 6-5s5.4 1.5 6 5M16 5a3.5 3.5 0 0 1 0 6M18 14.500c1.6.7 2.6 2.2 3 4.5"/></svg>';
const XIC = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';
export const closeBtn = () => `<button class="btn icon" data-close title="Back to the ${VIEW_NAMES[prefs.view]} (Esc)" aria-label="Close this page">${XIC}</button>`;
