import { t } from '../i18n.js';
import { esc } from '../ui/dom.js';
import { branchOf } from '../charts/slots.js';
import { ringPath } from '../charts/fan.js';
import { byYear, catColor, countryOf } from '../charts/lenses.js';
import { minMax } from './pages.js';
import { branchBits } from './browse.js';
import { branchSlots } from './stats.js';

/* =====================================================================
   Pictures of the statistics: each gives the view box and what is inside the SVG, or null when there is too little to show
   ===================================================================== */
export function miniFan(b){
  const slots = branchSlots(b), g0 = b ? 2 : 1, G = Math.min(g0 + 8, Math.max(g0, ...slots.map(s => s.g))), r0 = 20, dr = 16, R = g => r0 + (g - g0) * dr, paths = new Map(), top = R(G + 1);
  for (const s of slots){ if (s.g > G) continue; const n = 2 ** (s.g - (b ? 2 : 0)), i = s.n - (b ? (b + 3) * n : n), w = Math.PI / n, t = -Math.PI / 2 + i * w, k = `${branchOf(s)} ${s.g}`; paths.set(k, (paths.get(k) || '') + ringPath(R(s.g), R(s.g + 1) - 1.2, t, t + w)); }
  let bg = ''; for (let g = g0; g <= G; g++) bg += ringPath(R(g), R(g + 1) - 1.2, -Math.PI / 2, Math.PI / 2);
  return {box: `${-top} ${-top} ${2 * top} ${top + 1}`, svg: `<path class="bg" d="${bg}"/>${[...paths].map(([k, d]) => { const [c, g] = k.split(' '); return `<path d="${d}" style="fill:color-mix(in oklab,var(--b${c}) ${Math.max(45, 100 - (g - g0) * 7)}%,var(--card))"/>`; }).join('')}<path d="${ringPath(.01, r0 - 1.5, -Math.PI / 2, Math.PI / 2)}" style="fill:${b ? `var(--b${b})` : 'var(--brand)'}"/>`};
}
/* Births through time, one band for each branch; whoever belongs to several counts in part for each */
export function riverSVG(ppl, only = 0){
  const ys = ppl.filter(byYear), W = 640, H = 120, N = 25; if (ys.length < 8) return null;
  const [y1, y2] = minMax(ys.map(byYear)), a = Math.floor(y1 / N) * N, n = Math.floor((y2 - a) / N) + 1; if (n < 3) return null; const bands = [1, 2, 3, 4, 0], v = bands.map(() => Array(n).fill(0));
  for (const p of ys){ const k = Math.floor((byYear(p) - a) / N); if (only){ v[only - 1][k]++; continue; } const bits = branchBits(p.id), on = bits ? [0, 1, 2, 3].filter(i => bits & 1 << i) : [4]; for (const i of on) v[i][k] += 1 / on.length; }
  const sum = v[0].map((_, k) => v.reduce((t, b) => t + b[k], 0)), max = Math.max(...sum), X = k => (k + .5) / n * W, Y = t => H - t / max * (H - 8); let base = Array(n).fill(0), out = '';
  const line = l => l.slice(1).map((y, k) => { const m = (X(k) + X(k + 1)) / 2; return `C${m.toFixed(1)},${Y(l[k]).toFixed(1)} ${m.toFixed(1)},${Y(y).toFixed(1)} ${X(k + 1).toFixed(1)},${Y(y).toFixed(1)}`; }).join('');
  const back = l => { let d = ''; for (let k = n - 1; k > 0; k--){ const m = (X(k) + X(k - 1)) / 2; d += `C${m.toFixed(1)},${Y(l[k]).toFixed(1)} ${m.toFixed(1)},${Y(l[k - 1]).toFixed(1)} ${X(k - 1).toFixed(1)},${Y(l[k - 1]).toFixed(1)}`; } return d; };
  bands.forEach((c, i) => { if (!v[i].some(Boolean)) return; const to = base.map((t, k) => t + v[i][k]); out += `<path d="M${X(0)},${Y(base[0])}L${X(0)},${Y(to[0])}${line(to)}L${X(n - 1)},${Y(base[n - 1])}${back(base)}Z" style="fill:${c ? `var(--b${c})` : 'var(--u)'}"/>`; base = to; });
  const every = Math.ceil(n * N / 7 / 50) * 50; let ax = ''; for (let y = Math.ceil(a / every) * every; y < a + n * N; y += every){ const x = (y - a) / N / n * W; if (x > 14 && x < W - 14) ax += `<path class="ax" d="M${x},0V${H}"/><text x="${x}" y="${H + 16}" text-anchor="middle">${y}</text>`; }
  return {box: `0 0 ${W} ${H + 20}`, svg: out + ax, text: only ? 'one' : v[4].some(Boolean) ? 'grey' : 'all'};
}
// from the country of birth to the country of death
export function migrationSVG(ppl){
  const flows = new Map(), lt = new Map(), rt = new Map();
  for (const p of ppl){
    const a = countryOf(p.birth?.place), b = countryOf(p.death?.place);
    if (!a || !b) continue;
    lt.set(a, (lt.get(a) || 0) + 1); rt.set(b, (rt.get(b) || 0) + 1);
  }
  const topL = [...lt].sort((x, y) => y[1] - x[1]).slice(0, 6).map(x => x[0]), topR = [...rt].sort((x, y) => y[1] - x[1]).slice(0, 6).map(x => x[0]);
  const name = c => esc(c || t('stats.other')), kl = c => topL.includes(c) ? c : '', kr = c => topR.includes(c) ? c : '';
  let total = 0;
  for (const p of ppl){
    const a = countryOf(p.birth?.place), b = countryOf(p.death?.place);
    if (!a || !b) continue;
    const k = kl(a) + '\u0000' + kr(b); flows.set(k, (flows.get(k) || 0) + 1); total++;
  }
  if (total < 3 || flows.size < 2) return null;
  const sum = (side) => { const m = new Map(); for (const [k, v] of flows){ const s = k.split('\u0000')[side]; m.set(s, (m.get(s) || 0) + v); } return [...m].sort((x, y) => y[1] - x[1]); };
  const L = sum(0), R = sum(1), gap = 8, H = Math.max(180, Math.max(L.length, R.length) * 34), W = 600, x0 = 150, x1 = W - 150, nw = 10;
  const scale = (H - gap * (Math.max(L.length, R.length) - 1)) / total;
  const place = arr => { let y = 0; const m = new Map(); for (const [k, v] of arr){ m.set(k, {y, h: v * scale, off: 0}); y += v * scale + gap; } return m; };
  const LP = place(L), RP = place(R), color = new Map(L.map(([k], i) => [k, !k ? 'var(--u)' : catColor(i)]));
  let rib = '';
  const fl = [...flows].sort((a, b) => b[1] - a[1]);
  fl.forEach(([k, v], i) => {
    const [a, b] = k.split('\u0000'), A = LP.get(a), B = RP.get(b), h = v * scale;
    const ya = A.y + A.off, yb = B.y + B.off; A.off += h; B.off += h;
    const mx = (x0 + nw + x1) / 2;
    rib += `<path class="rib" style="fill:${color.get(a)};--i:${i}" d="M${x0 + nw},${ya}C${mx},${ya} ${mx},${yb} ${x1},${yb}V${yb + h}C${mx},${yb + h} ${mx},${ya + h} ${x0 + nw},${ya + h}Z"><title>${name(a)} → ${name(b)}: ${v}</title></path>`;
  });
  let nodes = '';
  for (const [k, v] of L){ const n = LP.get(k); nodes += `<rect x="${x0}" y="${n.y}" width="${nw}" height="${Math.max(2, n.h)}" rx="3" style="fill:${color.get(k)}"/><text class="sk-l" x="${x0 - 8}" y="${n.y + n.h / 2 + 4}" text-anchor="end">${name(k)} <tspan class="sk-n">${v}</tspan></text>`; }
  for (const [k, v] of R){ const n = RP.get(k); nodes += `<rect x="${x1}" y="${n.y}" width="${nw}" height="${Math.max(2, n.h)}" rx="3" class="sk-r"/><text class="sk-l" x="${x1 + nw + 8}" y="${n.y + n.h / 2 + 4}">${name(k)} <tspan class="sk-n">${v}</tspan></text>`; }
  return {W, H, total, svg: rib + nodes};
}
