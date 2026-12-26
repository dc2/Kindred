import { num, t } from '../i18n.js';
import { words } from '../locales/words.js';
import { byYear } from '../charts/lenses.js';
import { clamp } from '../ui/dom.js';
import { placeFix } from './map.js';
import { minMax, placeKey } from './pages.js';
import { median } from './patterns.js';
import { centuryName, kmApart, pairName, statCouples, statPeople } from './stats.js';

/* =====================================================================
   The family and its time: how it changed over the centuries
   ===================================================================== */
const mean = l => l.reduce((a, v) => a + v, 0) / l.length, SPAN = 20;
// every ten years, over everyone within SPAN years; nothing where they are few
function runningLine(dots, of){
  const r = minMax(dots.map(d => d.x)), out = []; if (!r) return out;
  for (let y = Math.ceil(r[0] / 10) * 10; y <= r[1]; y += 10){ const l = dots.filter(d => Math.abs(d.x - y) <= SPAN).map(d => d.v); out.push(l.length >= 8 ? [y, of(l)] : null); }
  return out;
}
const distance = (a, b) => { // null when one of them is only a region or unknown
  if (!a || !b) return null; const {fix} = placeFix(), [p, q] = [placeKey(a), placeKey(b)], [f, g] = [fix.get(p), fix.get(q)]; if (p === q) return 0; return f && g && f.how !== 'area' && g.how !== 'area' ? kmApart(f, g) : null;
};
export const kmPos = km => km < 1 ? 0 : clamp(.1 + Math.log10(km) / 4 * .9, .1, 1); // each step ten times as far, the bottom is the same place
export function statTime(b){
  const L = statPeople(b), C = statCouples(b);
  const ages = L.filter(x => x.age && x.dd?.y).map(x => ({x: x.dd.y, v: x.age.y, y: Math.min(1, x.age.y / 100), id: x.p.id, sex: x.p.sex, tip: t('stats.time.diedAt', {n: x.age.y}, x.age.y)}));
  const apart = C.map(x => ({c: x, x: x.wed?.y || x.first, km: distance(x.h.birth?.place, x.w.birth?.place)})).filter(o => o.x && o.x < 9999 && o.km != null).map(o => ({x: o.x, v: o.km, y: kmPos(o.km), id: o.c.h.id, name: pairName(o.c.h, o.c.w), sex: 'U', tip: o.km < 1 ? t('stats.time.samePlace') : t('stats.time.km', {n: num(Math.round(o.km))})}));
  const line = (dots, of, pos) => runningLine(dots, of).map(p => p && [p[0], pos(p[1])]);
  const stay = new Map(); for (const x of L){ const y = byYear(x.p), a = x.p.birth?.place, z = x.p.death?.place; if (!y || !a || !z) continue; const d = distance(a, z), same = d != null ? d < 2 : placeKey(a) === placeKey(z), k = Math.floor(y / 50) * 50, e = stay.get(k) || stay.set(k, [0, 0]).get(k); e[same ? 0 : 1]++; }
  const seasons = ds => { const m = new Map(); for (const d of ds) if (d?.y && d.m && !d.qual){ const c = Math.floor(d.y / 100) * 100; (m.get(c) || m.set(c, Array(12).fill(0)).get(c))[d.m - 1]++; } return [...m].sort((a, z) => a[0] - z[0]).map(([c, n]) => { const all = n.reduce((a, v) => a + v, 0); return {c, name: centuryName(c), all, cells: n.map((v, i) => ({v, share: v / all, tip: `${words().monthsFull[i + 1]}, ${centuryName(c)}: ${num(v)} (${Math.round(v / all * 100)} %)`}))}; }).filter(r => r.all >= 12); };
  return {ages, ageLine: line(ages, mean, v => v / 100), apart, apartLine: line(apart, median, kmPos),
    stay: [...stay].sort((a, z) => a[0] - z[0]).filter(([, [s, m]]) => s + m >= 5).map(([k, [s, m]]) => ({name: `${k}–${k + 49}`, share: s / (s + m), n: s + m, same: s})), births: seasons(L.map(x => x.bd)), weddings: seasons(C.map(x => x.wed))};
}
