import { P, childrenOf, parentFamily } from '../data/relations.js';
import { LAY, autoExpansion } from './layout.js';
import { $, cardsEl, prefs, stage, state } from '../ui/dom.js';
import { animateCam, applyCam, camFor, drag, dragDist, fitBounds } from './camera.js';
import { cardEls, decorateAll } from './tree.js';
import { renderPanel } from '../ui/panel.js';
import { step } from '../ui/steps.js';
import { copyExp, relationKind, render, setView } from '../ui/navigation.js';
import { stepWord } from '../data/kinship.js';
import { scheduleMinimap } from './minimap.js';
import { withoutHTML } from './butterfly.js';

/* ---------- highlights: a path, a legend group, or the hovered person's line ---------- */
export function applyHL(){
  const h = state.hl;
  stage.classList.toggle('dimmed', !!h);
  decorateAll();
  for (const el of document.querySelectorAll('#fanLayer .fseg[data-pid], #tlLayer .tlbar')) el.classList.toggle('hl', !!h && h.pids.has(el.dataset.pid));
  $('#hlPill').hidden = !h;
  if (h?.gone) $('#hlText').innerHTML = withoutHTML(h); else $('#hlText').textContent = h ? h.label : ''; $('#hlAgain').hidden = !h?.gone; $('#hlPill').classList.toggle('without', !!h?.gone); stage.classList.toggle('missing-one', !!h?.gone);
  for (const b of document.querySelectorAll('#legend .lg')) b.classList.toggle('on', !!h && h.lk === b.dataset.lk);
  scheduleMinimap(); applyCam();
}
export function clearHL(){ if (!state.hl) return false; step(() => { state.hl = null; applyHL(); }); return true; }
export function fitPids(pids){
  const {W, H} = LAY, b = {x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity};
  for (const id of pids){ const c = cardEls.get(id); if (!c) continue; b.x1 = Math.min(b.x1, c.x - W / 2); b.x2 = Math.max(b.x2, c.x + W / 2); b.y1 = Math.min(b.y1, c.y - H / 2); b.y2 = Math.max(b.y2, c.y + H / 2); }
  if (b.x1 === Infinity) return null;
  b.y1 -= 50 / fitBounds(b, 1).k; // room for the label at the top
  return fitBounds(b, 1);
}
// add to an expansion exactly what it takes to show a chain of relatives
export function openPath(path, ex){
  for (let i = 0; i < path.length - 1; i++){
    const u = path[i], v = path[i + 1], kind = relationKind(P(u), v);
    if (kind) ex[kind].add(u);
    if (i > 0 && kind === 'down'){ const w = path[i - 1], fw = parentFamily(P(w)); if (fw && (fw.husb === u || fw.wife === u) && fw.children.includes(v)) ex.sib.add(w); }
  }
  return ex;
}
function revealPath(path, only){
  const none = () => ({up: new Set(), down: new Set(), sib: new Set()});
  state.exp = openPath(path, only ? none() : copyExp());
  if (only && !path.includes(state.root)) state.root = path[0];
  render({anchor: cardEls.has(state.focus) ? state.focus : null});
  if (path.some(id => !cardEls.has(id))){
    // re-root on the highest person of the path so both ends hang below them
    let lv = 0, best = 0, top = path[0];
    for (let i = 0; i < path.length - 1; i++){ lv += stepWord(path[i], path[i + 1]).dl; if (lv < best){ best = lv; top = path[i + 1]; } }
    state.root = top; state.exp = openPath(path, only ? none() : autoExpansion(top)); render({reroot: true});
  }
}
// only: hide everyone who is not on the path (or married into it)
export function showPath(path, label, opts = {}){
  if (!path || path.length < 2) return;
  step(() => {
    state.page = null;
    if (prefs.view !== 'tree') setView('tree');
    state.hover = null; state.hl = null;
    revealPath(path, opts.only);
    if (!cardEls.has(state.focus)){ state.focus = path[path.length - 1]; renderPanel(); }
    state.hl = {pids: new Set(path), pairs: path.slice(1).map((v, i) => [path[i], v]), label};
    applyHL();
    // the whole route if names stay readable, otherwise the person at the end of it
    const to = fitPids(path), end = cardEls.get(path[path.length - 1]);
    if (to) animateCam(to.k >= .2 || !end ? to : camFor(end.x, end.y, .8));
  });
}

// hover a card for a moment: its direct line is drawn stronger
let hoverTimer = 0;

function setLineage(pid){
  if (pid && ((drag && dragDist > 4) || prefs.view !== 'tree')) return;
  if (!pid){ if (!state.hover) return; state.hover = null; }
  else {
    const set = new Set([pid]), pairs = [];
    let gen = [pid];
    while (gen.length){ const next = []; for (const id of gen){ const f = parentFamily(P(id)); if (!f) continue; for (const x of [f.husb, f.wife]) if (x && cardEls.has(x) && !set.has(x)){ set.add(x); pairs.push([x, id]); next.push(x); } } gen = next; }
    gen = [pid];
    while (gen.length){ const next = []; for (const id of gen) for (const c of childrenOf(P(id))) if (cardEls.has(c.id) && !set.has(c.id)){ set.add(c.id); pairs.push([id, c.id]); next.push(c.id); } gen = next; }
    state.hover = set.size < 2 ? null : {pids: set, pairs};
  }
  decorateAll(); applyCam();
}

export function init() {
  $('#hlClose').onclick = () => clearHL();
  cardsEl.addEventListener('pointerover', e => {
    if (e.pointerType !== 'mouse' || state.hl) return;
    const el = e.target.closest('.card'); if (!el) return;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => setLineage(el.dataset.pid), 420);
  });
  cardsEl.addEventListener('pointerout', e => {
    const el = e.target.closest('.card'); if (!el || (e.relatedTarget && el.contains(e.relatedTarget))) return;
    clearTimeout(hoverTimer); hoverTimer = setTimeout(() => setLineage(null), 140);
  });
}
