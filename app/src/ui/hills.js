import { lifeRange } from '../charts/timeline.js';
import { P } from '../data/relations.js';

/* ---------- how many were alive in each year, as hills over a year slider ---------- */
export function livingBy(pids, lo, hi){
  const d = new Array(hi - lo + 2).fill(0);
  for (const id of pids){ const r = lifeRange(P(id)); if (r && r.e >= lo && r.s <= hi){ d[Math.max(r.s, lo) - lo]++; d[Math.min(r.e, hi) - lo + 1]--; } }
  let n = 0; return d.slice(0, -1).map(x => n += x);
}
export function hillPath(pids, lo, hi){ const l = livingBy(pids, lo, hi), top = Math.max(1, ...l), last = Math.max(1, hi - lo); return `M0 100${l.map((n, i) => `L${(i / last * 100).toFixed(2)} ${(100 - n / top * 100).toFixed(1)}`).join('')}L100 100Z`; }
// the same for sliders of the charts, which no component keeps up to date
export function setHills(input, pids){ const d = hillPath(pids, +input.min, +input.max); for (const p of input.parentElement.querySelectorAll('path')) if (p.getAttribute('d') !== d) p.setAttribute('d', d); }
export const setHillYear = input => input.parentElement.style.setProperty('--p', ((input.value - input.min) / (input.max - input.min || 1) * 100).toFixed(2) + '%');
