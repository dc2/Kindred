import { num, t } from '../i18n.js';
import { shaky } from '../data/weak.js';
import { P, lifespan } from '../data/relations.js';
import { $, esc, prefs, state, picked } from '../ui/dom.js';
import { animateCam, cam, fitBounds, flushCam, kxOf, viewSize } from './camera.js';
import { ctx, hoverSlot, nodeAlpha, paintFrame, setHoverSlot } from './surface.js';
import { genHead, genOf, genTag, genText, lastBounds, setLastBounds, yearSpan } from './tree.js';
import { branchOf, slotTree } from './slots.js';
import { FF, fitName, fitText, mctx } from './fan.js';
import { applyHL } from './highlights.js';
import { byYear, lens, renderLegend } from './lenses.js';
import { applyTT } from './timetravel.js';
import { rc } from './minimap.js';
import { quick } from '../ui/quick.js';
import { drawPedMeets, meetSVG, pedMeets } from '../pages/meet.js';
import { LINK_DASH, bare, linkGrade, proofOn } from './proof.js';

/* ---------- pedigree view ---------- */
// Ancestors in columns, one per generation. Each person is as tall as their known ancestry, and their
// name stays inside the visible part of their block, so the way back to the start is always on screen.
export const PED = {col: 190, row: 24, head: 44, max: 50};
export let pedState = null;
export function renderPed(opts = {}){
  const {top, gens} = slotTree(state.root, PED.max), times = new Map();
  for (const gen of gens) for (const s of gen) times.set(s.pid, (times.get(s.pid) || 0) + 1);
  for (let g = gens.length - 1; g >= 0; g--) for (const s of gens[g]){
    s.rows = (s.fa ? s.fa.rows : 0) + (s.mo ? s.mo.rows : 0) + (!s.fa !== !s.mo ? 1 : 0) || 1;
    s.deep = Math.max(s.g, s.fa ? s.fa.deep : 0, s.mo ? s.mo.deep : 0);
  }
  top.y = 0;
  for (const gen of gens) for (const s of gen){ if (s.fa) s.fa.y = s.y; if (s.mo) s.mo.y = s.y + (s.fa ? s.fa.rows : 1); }
  pedState = {top, gens, times, pids: new Set(times.keys())};
  setLastBounds({x1: 0, y1: 0, x2: gens.length * PED.col, y2: top.rows * PED.row});
  const base = genOf(state.root);
  genHead.innerHTML = gens.map((gen, g) => { const yrs = yearSpan(gen.map(s => s.pid)); return `<button data-g="${g}" title="${esc([genText(base + g), t('chart.known', {n: num(gen.length), max: num(2 ** g)}), yrs && t('chart.born', {years: yrs})].filter(Boolean).join(' · '))}"><b>${genTag(base + g)}</b><span>${t('chart.of', {n: num(gen.length), max: num(2 ** g)})}</span><i>${yrs}</i></button>`; }).join('');
  $('#pedOut').textContent = `${t('chart.ancestors', {n: num(pedState.pids.size - 1)}, pedState.pids.size - 1)} · ${t('chart.generations', {n: gens.length}, gens.length)}`;
  setHoverSlot(null);
  renderLegend([...pedState.pids]);
  applyHL(); applyTT();
  if (opts.fit) animateCam(fitBounds(lastBounds));
  else if (opts.initial || opts.reroot || opts.refit){
    const s = slotOf(state.focus) || top, {w, h} = viewSize(), all = fitBounds(lastBounds), k = state.focus === state.root ? all.k : Math.max(all.k, .75); // everyone at first, or the selected person up close
    const at = k === all.k ? all : {x: 20, y: h / 2 - (s.mo && s.fa ? s.mo.y : s.y + s.rows / 2) * PED.row * k, k};
    const right = at.x + (s.g + 1) * PED.col * kxOf(k); if (right > w - 60) at.x -= right - w + 60;
    animateCam(at, 0);
  }
  flushCam();
}
export function slotOf(pid){ if (!pedState || !pedState.pids.has(pid)) return null; for (const gen of pedState.gens) for (const s of gen) if (s.pid === pid) return s; return null; }
const pedFill = s => {
  const L = lens(), pct = Math.max(16, 38 - s.g * 1.5);
  if (L.keyOf) return `color-mix(in oklab,${L.color(P(s.pid)) || 'var(--u)'} 34%,var(--card))`;
  return s.g ? `color-mix(in oklab,var(--b${branchOf(s)}) ${s.n % 2 ? pct - 5 : pct}%,var(--card))` : 'color-mix(in oklab,var(--brand) 30%,var(--card))';
};
export function drawPed(){
  const {w, h} = paintFrame(); if (!pedState) return;
  const k = cam.k, kx = kxOf(k), cw = PED.col * kx, rh = PED.row * k, X = g => cam.x + g * cw, Y = r => cam.y + r * rh;
  const ink = rc('var(--ink)'), muted = rc('var(--muted)'), line = new Set();
  const outline = [], steps = [];
  if (pedState.selFor !== picked()){ pedState.selFor = picked(); pedState.sel = state.none ? null : slotOf(state.focus); }
  for (let s = pedState.sel; s; s = s.kid) line.add(s);
  const hov = new Set(); for (let s = hoverSlot && hoverSlot.slot; s; s = s.kid) hov.add(s);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const stack = [pedState.top];
  while (stack.length){
    const s = stack.pop(), y1 = Y(s.y), y2 = Y(s.y + s.rows), x1 = X(s.g), bh = y2 - y1;
    if (y2 < 0 || y1 > h || x1 > w) continue;
    const fill = s.fill && s.fk === prefs.lens ? s.fill : (s.fk = prefs.lens, s.fill = pedFill(s));
    if (bh < 1.2 && s.deep > s.g){ // too thin to tell apart: one strip for the whole line
      ctx.globalAlpha = .8; ctx.fillStyle = rc(fill); ctx.fillRect(x1, y1, X(s.deep + 1) - x1, Math.max(.6, bh)); continue;
    }
    if (s.fa) stack.push(s.fa); if (s.mo) stack.push(s.mo);
    if (proofOn() && (s.fa || s.mo) && bh > 5 && X(s.g + 1) > 0) steps.push([X(s.g + 1), y1, y2, linkGrade(P(s.pid))]);
    if (!s.fa !== !s.mo && rh > 11){
      const uy = Y(s.fa ? s.y + s.rows - 1 : s.y), ux = X(s.g + 1);
      if (ux < w && uy < h && uy + rh > 0){ ctx.globalAlpha = state.hl ? .3 : .75; ctx.fillStyle = muted; ctx.font = `italic 400 12px ${FF}`; ctx.fillText(t(s.fa ? 'chart.motherUnknown' : 'chart.fatherUnknown'), ux + 10, uy + rh / 2); }
    }
    if (x1 + cw < 0) continue;
    const p = P(s.pid), sel = s.pid === picked(), gap = bh > 5 ? 1 : 0;
    ctx.globalAlpha = sel ? 1 : nodeAlpha(s.pid);
    ctx.fillStyle = rc(sel ? 'var(--brand)' : fill);
    ctx.beginPath(); ctx.roundRect(x1 + 1, y1 + gap, cw - 2, Math.max(.8, bh - 2 * gap), Math.min(6, bh / 4)); ctx.fill();
    if (bh > 5 && (shaky(s.pid) || bare(s.pid))){ ctx.globalAlpha = .9; ctx.strokeStyle = muted; ctx.lineWidth = 1.2; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = sel ? 1 : nodeAlpha(s.pid); }
    if (line.has(s) || hov.has(s)) outline.push([x1, y1, bh, gap]);
    if (bh < 11.5) continue;
    // the label sits in the middle of whatever part of the block is visible
    const top = Math.max(y1, PED.head), bot = Math.min(y2, h), room = bot - top; if (room < 11) continue;
    const tw = cw - 18, wk = Math.round(cw), tall = room >= 34, tx = x1 + 10;
    if (s.wk !== wk || s.tall !== tall){
      s.wk = wk; s.tall = tall;
      const mark = (pedState.times.get(s.pid) > 1 ? '↺ ' : '') + (quick.isStar(s.pid) ? '★ ' : ''), yrs = lifespan(p);
      if (tall) s.t = [mark + fitName(p, `600 13px ${FF}`, tw - (mark ? 16 : 0)), fitText(yrs, `400 12px ${FF}`, tw)];
      else {
        const nm = mark + fitName(p, `600 12px ${FF}`, tw - (mark ? 16 : 0)); mctx.font = `600 12px ${FF}`;
        const nw = mctx.measureText(nm).width, y = byYear(p); s.nw = nw; s.t = [nm, y && tw - nw > 38 ? String(y) : ''];
      }
    }
    const cy = (top + bot) / 2;
    ctx.fillStyle = sel ? '#fff' : ink; ctx.font = `600 ${tall ? 13 : 12}px ${FF}`; ctx.fillText(s.t[0], tx, tall ? cy - 8 : cy + .5);
    if (s.t[1]){ ctx.fillStyle = sel ? 'rgb(255 255 255 / .8)' : muted; ctx.font = `400 ${tall ? 12 : 11.5}px ${FF}`; tall ? ctx.fillText(s.t[1], tx, cy + 9) : ctx.fillText(s.t[1], tx + s.nw + 6, cy + .5); }
  }
  if (steps.length){ ctx.globalAlpha = state.hl ? .4 : 1; ctx.strokeStyle = ink; ctx.lineCap = 'round'; ctx.lineWidth = 2; for (const [x, a, b, g] of steps){ const m = Math.min(5, (b - a) / 6); ctx.setLineDash(LINK_DASH[g]); ctx.beginPath(); ctx.moveTo(x, a + m); ctx.lineTo(x, b - m); ctx.stroke(); } ctx.setLineDash([]); ctx.lineCap = 'butt'; }
  drawPedMeets(X, Y, w, h);
  ctx.globalAlpha = 1; ctx.strokeStyle = rc('var(--brand-ink)'); ctx.lineWidth = 2;
  for (const [x, y, bh, gap] of outline){ ctx.beginPath(); ctx.roundRect(x + 2, y + gap + 1, cw - 4, Math.max(1, bh - 2 * gap - 2), Math.min(5, bh / 4)); ctx.stroke(); }
}
export function hitPed(px, py){
  if (!pedState || py < PED.head) return null;
  const g = Math.floor((px - cam.x) / (PED.col * kxOf(cam.k))), r = (py - cam.y) / (PED.row * cam.k);
  let s = g >= 0 && r >= 0 && r < pedState.top.rows ? pedState.top : null;
  while (s && s.g < g) s = [s.fa, s.mo].find(c => c && r >= c.y && r < c.y + c.rows) || null;
  if (!s) return null;
  return hoverSlot && hoverSlot.slot === s ? hoverSlot : {slot: s, pid: s.pid, n: s.n};
}
export function pedVisible(pid){ // bring someone's column and block into view, moving as little as possible
  const s = slotOf(pid); if (!s) return;
  const {w, h} = viewSize(), kx = PED.col * kxOf(cam.k), rh = PED.row * cam.k, to = {...cam};
  const x1 = cam.x + s.g * kx, y1 = cam.y + s.y * rh, y2 = y1 + s.rows * rh;
  if (x1 < 10) to.x += 10 - x1; else if (x1 + kx > w - 60) to.x -= x1 + kx - w + 60;
  if (y2 < PED.head + 20 || y1 > h - 80) to.y += h / 2 - (y1 + y2) / 2;
  if (to.x !== cam.x || to.y !== cam.y) animateCam(to);
}
export function pedSVG(){
  const {gens, times} = pedState, base = genOf(state.root); let out = '';
  gens.forEach((gen, g) => {
    const x = g * PED.col;
    out += `<text x="${x + 10}" y="-10" style="font:600 13px var(--sans);fill:var(--ink)">${genTag(base + g)} <tspan style="font-weight:400;fill:var(--muted)">${t('chart.of', {n: num(gen.length), max: num(2 ** g)})}</tspan></text>`;
    for (const s of gen){
      const p = P(s.pid), y = s.y * PED.row, bh = s.rows * PED.row, sel = s.pid === picked();
      out += `<g opacity="${nodeAlpha(s.pid)}"><rect x="${x + 1}" y="${y + 1}" width="${PED.col - 2}" height="${bh - 2}" rx="5" style="fill:${sel ? 'var(--brand)' : pedFill(s)}"${shaky(s.pid) || bare(s.pid) ? ' stroke="#888" stroke-dasharray="5 4"' : ''}/><text x="${x + 10}" y="${y + bh / 2 + 4}" style="font:600 12px var(--sans);fill:${sel ? '#fff' : 'var(--ink)'}">${times.get(s.pid) > 1 ? '↺ ' : ''}${esc(fitName(p, `600 12px ${FF}`, PED.col - 62))}${byYear(p) ? ` <tspan style="font-weight:400;fill:${sel ? '#fff' : 'var(--muted)'}">${byYear(p)}</tspan>` : ''}</text></g>`;
    }
  });
  if (proofOn()) for (const s of gens.flat()) if (s.fa || s.mo) out += `<path d="M${(s.g + 1) * PED.col} ${s.y * PED.row + 4}V${(s.y + s.rows) * PED.row - 4}" style="stroke:var(--ink);stroke-width:2;stroke-linecap:round;stroke-dasharray:${LINK_DASH[linkGrade(P(s.pid))].join(' ') || 'none'}"/>`;
  return out + meetSVG(pedMeets(g => g * PED.col, r => r * PED.row), p => p, .9);
}

// other modules change these through here: imports are read-only
export const setPedState = (v) => (pedState = v);
