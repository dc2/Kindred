import { lang, t } from '../i18n.js';
import { cited } from '../charts/proof.js';
import { lifeRange } from '../charts/timeline.js';
import { download, svgToPNG } from '../charts/export.js';
import { D, P } from '../data/relations.js';
import { esc, state } from '../ui/dom.js';
import { toast } from '../ui/files.js';
import { step } from '../ui/steps.js';
import { directLine, memo, stayPut } from './pages.js';

/* =====================================================================
   Horizon of lives: everyone as a hairline from birth to death, the oldest at the bottom, the darker the better sourced
   ===================================================================== */
// 2: birth and death are sourced (for the living, the birth), 1: one of them or anything else, 0: nothing
export const HZ_INK = [.25, .55, 1];
export function lifeGrade(p){
  const has = tags => p.events.some(e => tags.includes(e.tag) && cited(e) && !e.weak), b = has(['BIRT', 'CHR', 'BAPM']), d = has(['DEAT', 'BURI', 'CREM']);
  return b && (d || lifeRange(p)?.open) ? 2 : b || d || p.sources.length || p.docs.length || p.events.some(cited) ? 1 : 0;
}
export const horizon = only => memo('horizon:' + (only || '') + state.home, () => {
  const ids = only ? directLine(state.home) : D.people.keys(), all = [...ids].map(P), rows = all.flatMap(p => { const r = lifeRange(p); return r ? [{id: p.id, s: r.s, e: Math.max(r.e, r.s + 1), est: !!(r.estS || r.estE), g: lifeGrade(p)}] : []; }).sort((a, b) => a.s - b.s || a.e - b.e);
  const known = rows.filter(r => !r.est), n = rows.length, y0 = n ? Math.floor((Math.min(...rows.map(r => r.s)) - 5) / 10) * 10 : 0, y1 = n ? Math.ceil((Math.max(...rows.map(r => r.e)) + 5) / 10) * 10 : 1;
  const lines = [0, 1, 2].flatMap(g => [true, false].map(est => ({g, est, d: rows.map((r, i) => r.g === g && r.est === est ? hzLine(r, i, n, y0) : '').join('')}))).filter(l => l.d);
  return {rows, lines, y0, y1, undated: all.length - n, first: (known.length ? known : rows)[0]?.s, counts: [0, 1, 2].map(g => rows.filter(r => r.g === g).length), years: tens(y0, y1)};
});
export const hzLine = (r, i, n, y0) => `M${r.s - y0} ${n - i - .5}H${r.e - y0}`;
const tens = (a, b) => { const st = b - a > 700 ? 100 : 50, out = []; for (let y = Math.ceil(a / st) * st; y <= b; y += st) out.push(y); return out; };
// whose line is nearest to a year and a row; reach: how many rows away it may be
export function hzAt(h, year, row, reach, slack){
  const i0 = Math.round(h.rows.length - row - .5); for (let k = 0; k <= reach; k++) for (const i of k ? [i0 - k, i0 + k] : [i0]){ const r = h.rows[i]; if (r && year >= r.s - slack && year <= r.e + slack) return i; }
  return -1;
}
export function openHorizon(tab = null){ if (!D) return; if (state.page?.k === 'horizon') stayPut(() => { state.page = {k: 'horizon', tab}; }); else step(() => { state.page = {k: 'horizon', tab}; }); }

export function horizonSVG(only, w = 2400, h = 1500){ // stands alone, no names in it
  const H = horizon(only), n = H.rows.length, m = 90, sx = (w - 2 * m) / (H.y1 - H.y0), sy = (h - 2 * m) / n, ink = '#22302a', X = y => (m + (y - H.y0) * sx).toFixed(1);
  const text = (x, y, size, s, more = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${ink}" ${more}>${esc(s)}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Figtree, sans-serif" lang="${lang()}"><rect width="${w}" height="${h}" fill="#f6f4ec"/>` +
    H.years.map(y => `<path d="M${X(y)} ${m}V${h - m}" stroke="${ink}" opacity=".12"/>${text(X(y), h - m + 40, 22, y, 'text-anchor="middle" opacity=".7"')}`).join('') +
    `<g transform="translate(${m} ${m}) scale(${sx} ${sy})" fill="none" stroke="${ink}">${H.lines.map(l => `<path d="${l.d}" stroke-width="${Math.min(.6, 6 / sy).toFixed(3)}" opacity="${HZ_INK[l.g] * (l.est ? .55 : 1)}"/>`).join('')}</g>` +
    text(m, m + 70, 92, H.first, 'font-family="Fraunces, Georgia, serif" font-weight="600"') + text(m, m + 118, 30, t('horizon.lives', {n}, n)) + '</svg>';
}
export async function saveHorizon(only){ try { const r = await svgToPNG({text: horizonSVG(only), w: 2400, h: 1500, name: t('horizon.file')}, 2); if (await download(r.blob, `${t('horizon.file')}.png`)) toast(t('common.saved', {name: `${t('horizon.file')}.png`})); } catch (e) { toast(t('common.imageFailed')); } }
