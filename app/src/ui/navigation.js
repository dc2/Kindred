import { num, t } from '../i18n.js';
import { D, F, P, childrenOf, parentFamily, spouseIn } from '../data/relations.js';
import { LAY, TREE_MAX, autoExpansion, expansionTo } from '../charts/layout.js';
import { $, app, clamp, fanLayer, prefs, savePrefs, stage, state, picked } from './dom.js';
import { animateCam, applyCam, cam, camFor, fitBounds, onFan, shaped, zoomBy } from '../charts/camera.js';
import { setHoverSlot } from '../charts/surface.js';
import {
  FAR, cardEls, decorateAll, dropCards, ensureVisible, lastBounds, lastNodes, reach, renderTree, setCardEls, setRailRows, setTreeLinks, setTreeRows,
  treeRows,
} from '../charts/tree.js';
import { PED, pedState, pedVisible, renderPed, setPedState, slotOf } from '../charts/pedigree.js';
import { FAN_MAX, descDist, fanDepth, fanDownDepth, fanDownMax, fanFitted, fanPids, hideTip, markFan, renderFan, setFanSpots } from '../charts/fan.js';
import { renderPanel, setPanel } from './panel.js';
import { rememberView, restoreCam, step } from './steps.js';
import { ancestorsDist, kinship } from '../data/kinship.js';
import { openPath } from '../charts/highlights.js';
import { hideScrub, renderTimeline, setTlState, showBar, tlAxis, tlLayer, tlState, updateAxis } from '../charts/timeline.js';
import { applyTT } from '../charts/timetravel.js';
import { scheduleMinimap } from '../charts/minimap.js';
import { quick } from './quick.js';
import { closePage } from '../pages/pages.js';
import { filmData, filmVisible, playFilm, renderFilm } from '../charts/lights.js';
import { mapOn } from '../pages/map.js';
import { showMeetBtn } from '../pages/meet.js';
import { dive } from '../charts/dive.js';
import { leafSel, setLeafAll, setLeafNow, setLeafPic, setLeafSel } from '../charts/shapes.js';

/* ---------- navigation ---------- */
export function buildTokens(){
  state.tok.clear(); state.untok.clear();
  for (const id of D.people.keys()){
    const tok = id.replace(/^@|@$/g, '').replace(/[^A-Za-z0-9-]/g, '-') || 'p';
    let u = tok, i = 2; while (state.untok.has(u)) u = tok + '-' + i++;
    state.tok.set(id, u); state.untok.set(u, id);
  }
}
// select: highlight and show details — never rebuilds or hides anything
export function select(pid, opts = {}){
  if (!D || !D.people.has(pid)) return;
  step(() => {
    const changed = pid !== picked();
    state.focus = pid;
    if (changed) quick.visit(pid);
    if (prefs.view === 'tree'){
      decorateAll();
      const c = cardEls.get(opts.key) || cardEls.get(pid), {W, H} = LAY;
      if (c && cam.k < FAR) animateCam(camFor(c.x, c.y, .8));
      else if (c) ensureVisible({x1: c.x - W / 2, x2: c.x + W / 2, y1: c.y - H / 2, y2: c.y + H / 2}, null);
    } else if (prefs.view === 'time') showBar(pid);
    else if (onFan()) markFan(opts.slot);
    else if (prefs.view === 'film') filmVisible(pid);
    else pedVisible(pid);
    applyCam();
    if (changed) renderPanel();
  });
  if (innerWidth <= 720 && prefs.panel && !opts.keepPanel) setPanel(false);
}
// a click on empty ground
export function selectNone(){
  if (!D || state.none || dive.on) return;
  step(() => {
    state.focus = state.root; state.none = true;
    if (prefs.view === 'tree') decorateAll(); else if (prefs.view === 'time') showBar(null); else if (onFan()) markFan();
    applyCam(); scheduleMinimap(); renderPanel();
  });
}
// open a branch a few generations at a time, or all of it
const EXPAND_GENS = 4;
export const copyExp = () => ({up: new Set(state.exp.up), down: new Set(state.exp.down), sib: new Set(state.exp.sib)});
function expandFrom(ex, pid, kind, gens){
  const set = ex[kind];
  if (kind === 'sib'){ set.add(pid); return; }
  let gen = [pid], n = 0;
  const seen = new Set(gen);
  for (let g = 0; gen.length && g < gens && n < TREE_MAX; g++){
    const next = [];
    for (const id of gen){
      const p = P(id);
      if (kind === 'up'){
        const f = parentFamily(p); if (!f) continue;
        set.add(id);
        for (const x of [f.husb, f.wife]) if (x && !seen.has(x)){ seen.add(x); next.push(x); n++; }
      } else {
        if (!p.fams.length) continue;
        set.add(id);
        for (const fid of p.fams) for (const c of F(fid).children) if (!seen.has(c)){ seen.add(c); next.push(c); n += 2; }
      }
    }
    gen = next;
  }
}
export function expand(pid, kind, key, all){ step(() => { const ex = copyExp(); expandFrom(ex, pid, kind, all ? Infinity : EXPAND_GENS); state.exp = ex; render({anchor: key, reveal: true}); }); }
export function collapse(pid, kind, key){
  step(() => {
    const ex = copyExp(); ex[kind].delete(pid); state.exp = ex;
    render({anchor: key});
    if (!cardEls.has(state.focus)){ state.focus = pid; decorateAll(); renderPanel(); } // never leave a hidden person selected
  });
}
export function reroot(pid, opts = {}){
  if (!D || !D.people.has(pid)) return;
  step(() => {
    const changed = pid !== picked();
    state.page = null; state.root = state.focus = pid;
    state.exp = autoExpansion(pid);
    if (changed) quick.visit(pid);
    render({anchor: cardEls.has(pid) ? pid : null, reroot: true, refit: true});
    renderPanel();
  });
}
export function resetTree(){ prefs.depth = null; savePrefs(); step(() => { state.exp = autoExpansion(state.root); if (!shows(state.focus)) state.focus = state.root; render({fit: true}); renderPanel(); }); }
export function relationKind(p, pid){
  const f = parentFamily(p);
  if (f && (f.husb === pid || f.wife === pid)) return 'up';
  if (p.fams.some(fid => { const ff = F(fid); return ff.children.includes(pid) || spouseIn(ff, p.id) === pid; })) return 'down';
  if (f && f.children.includes(pid)) return 'sib';
  return null;
}
export const shows = pid => prefs.view === 'tree' ? cardEls.has(pid) : onFan() ? fanPids.has(pid) : prefs.view === 'ped' ? !!pedState && pedState.pids.has(pid) : prefs.view === 'film' ? filmData().by.has(pid) : true;
// opens as many rings as someone needs to be in the fan; false if they are not in this family line or too far out
function fanOpen(pid){ const a = fanNeeds(pid), d = descDist(state.root).get(pid); if (a) prefs.fanGens = Math.max(prefs.fanGens, a); else if (d && d <= FAN_MAX) prefs.fanDown = Math.max(prefs.fanDown ?? 99, d); else return false; savePrefs(); return true; }
// rings the fan chart needs to include an ancestor, 0 if they are not one or too far out
const fanNeeds = pid => { const v = ancestorsDist(state.root).get(pid); return v && v.d <= FAN_MAX ? v.d : 0; };
// go to a relative: open just the line that leads to them, and only re-centre if there is none
export function goTo(pid, opts = {}){
  if (!D || !D.people.has(pid)) return;
  const paged = state.page && !opts.chart; // while reading, a name leads to that person's profile
  step(() => {
    state.page = null;
    if (!shows(pid)){
      if (prefs.view === 'tree'){
        const k = kinship(pid, state.root);
        if (k && k.path && k.path.length <= 60){ state.exp = openPath(k.path, copyExp()); render({anchor: cardEls.has(state.focus) ? state.focus : null}); }
      }
      else if (onFan() && fanOpen(pid)) render({refit: true});
      if (!shows(pid)) reroot(pid, opts);
    }
    select(pid, opts);
    if (paged) state.page = {k: 'person', id: pid};
  });
}
// how many generations up and down are open, out of how many there are
let depthMemo = {};
function treeDepth(root){
  if (depthMemo.root === root && depthMemo.D === D) return depthMemo;
  let gen = [root], down = 0; const seen = new Set(gen);
  while (gen.length){ const next = []; for (const id of gen) for (const c of childrenOf(P(id))) if (!seen.has(c.id)){ seen.add(c.id); next.push(c.id); } if (next.length) down++; gen = next; }
  return depthMemo = {root, D, up: reach(root).g, down};
}
function openDepth(){ let up = 0, down = 0; for (const r of prefs.view === 'time' ? (tlState?.items || []).map(it => it.g) : treeRows.keys()){ up = Math.max(up, -r); down = Math.max(down, r); } return {up, down}; }
function setDepth(kind, d){ // d: -1, +1 or 'all'
  const have = treeDepth(state.root), now = openDepth(), want = {up: now.up, down: now.down};
  if (kind === 'all') want.up = want.down = Infinity; else want[kind] = clamp(now[kind] + d, 0, have[kind]);
  prefs.depth = {up: want.up >= have.up ? 99 : want.up, down: want.down >= have.down ? 99 : want.down}; savePrefs(); // 99: all there are
  step(() => {
    state.exp = expansionTo(state.root, want.up, want.down, TREE_MAX);
    if (prefs.view === 'time'){ render({refit: true}); return; }
    const keep = kind !== 'all';
    render(keep ? {anchor: state.root} : {fit: true});
    if (!cardEls.has(state.focus)){ state.focus = state.root; decorateAll(); renderPanel(); }
  });
}
function showDepth(){
  const have = treeDepth(state.root), now = openDepth();
  for (const o of document.querySelectorAll('[data-depth-out]')){ const k = o.dataset.depthOut; o.textContent = `${Math.min(now[k], have[k])}/${have[k]}`; }
  for (const b of document.querySelectorAll('[data-depth]')){
    const [k, d] = b.dataset.depth.split(':');
    b.disabled = k === 'all' ? now.up >= have.up && now.down >= have.down : d < 0 ? now[k] <= 0 : now[k] >= have[k];
  }
}

export function render(opts = {}){
  app.dataset.view = prefs.view;
  markViews();
  for (const [id, v] of [['genTree', 'tree'], ['genFan', 'fan'], ['genTime', 'time'], ['genPed', 'ped'], ['genFilm', 'film'], ['filmHud', 'film']]) $('#' + id).hidden = v === 'fan' ? !onFan() : prefs.view !== v;
  for (const b of document.querySelectorAll('[data-shape]')) b.setAttribute('aria-pressed', prefs.view === b.dataset.shape);
  $('#lensSel').value = prefs.lens || 'default';
  for (const b of document.querySelectorAll('#spanSeg button')) b.setAttribute('aria-selected', +b.dataset.span === prefs.fanSpan);
  if (prefs.view === 'tree'){
    renderTree(opts);
    $('#shownOut').textContent = t('nav.shown', {n: num(new Set(lastNodes.map(n => n.pid)).size), all: num(D.people.size)}, D.people.size);
  } else if (prefs.view === 'time') renderTimeline(opts);
  else if (prefs.view === 'ped') renderPed(opts);
  else if (prefs.view === 'film') renderFilm(opts);
  else {
    renderFan(opts);
    const d = fanDepth(), max = Math.max(1, Math.min(FAN_MAX, reach(state.root).g));
    $('#fanOut').textContent = `${d}/${max}`; $('#fanFit').setAttribute('aria-pressed', fanFitted()); $('#fanGrid').setAttribute('aria-pressed', !!prefs.fanGrid); $('#fanSibs').setAttribute('aria-pressed', !!prefs.fanSibs);
    const dd = fanDownDepth(), dm = fanDownMax(); $('#fanDownBox').hidden = !dm; $('#fanDownOut').textContent = `${dd}/${dm}`;
    for (const b of document.querySelectorAll('[data-step]')){ const [k, x] = b.dataset.step.split(':'), up = k === 'fanGens', v = (up ? d : dd) + +x; b.disabled = v < (up ? dd ? 0 : 1 : d ? 0 : 1) || v > (up ? max : dm); }
  }
  if (prefs.view === 'tree' || prefs.view === 'time') showDepth(); showMeetBtn();
  updateAxis();
  if (prefs.view === 'time') applyTT();
  applyCam();
}
export function clearLayers(){
  dropCards(); setCardEls(new Map()); setTreeRows(new Map()); setTreeLinks([]); setRailRows([]); setPedState(setLeafNow(setLeafSel(setLeafPic(setLeafAll(null))))); playFilm(false); fanLayer.innerHTML = ''; setFanSpots([]);
  tlLayer.innerHTML = ''; setTlState(null); setHoverSlot(null); stage.style.cursor = '';
  state.hover = null; hideScrub(); tlAxis.hidden = true;
  scheduleMinimap(); applyCam();
}
export function setView(v){
  if (!D) return;
  if (v === prefs.view){ closePage(); return; }
  rememberView();
  step(() => {
    state.page = null; prefs.view = v; savePrefs();
    hideTip(); clearLayers();
    // the ancestor charts start from the selected person unless they already contain them
    if ((onFan(v) || v === 'ped') && !ancestorsDist(state.root).has(state.focus) && !(onFan(v) && descDist(state.root).has(state.focus))){ state.root = state.focus; state.exp = autoExpansion(state.root); }
    render({initial: true});
    if (v !== 'film' && !shows(state.focus)) v === 'tree' ? goTo(state.focus) : onFan(v) ? fanOpen(state.focus) && render({initial: true}) : (prefs.fanGens = fanNeeds(state.focus), savePrefs(), render({initial: true}));
    restoreCam(); renderPanel();
  });
}
export const markViews = () => { for (const b of document.querySelectorAll('#viewSeg button')) b.setAttribute('aria-selected', b.dataset.view ? !state.page && b.dataset.view === (shaped() ? 'tree' : prefs.view) : !!D && mapOn()); };

// the tree comes back in the shape last chosen; whatever opens the tree to show something on it calls setView('tree') for the cards
export const openTree = () => setView(prefs.shape && shaped(prefs.shape) ? prefs.shape : 'tree');

// the selected person in the middle, with ancestors on one side and descendants on the other
export function bothWays(pid = state.focus){
  if (!D) return;
  step(() => {
    state.page = null; if (prefs.view !== 'tree' && !onFan()) setView('tree');
    if (onFan()){ if (prefs.fanGens < 1) prefs.fanGens = 6; prefs.fanDown = 99; savePrefs(); reroot(pid); return; }
    if (pid !== state.root) reroot(pid); else state.focus = pid; state.exp = expansionTo(pid, Infinity, Infinity, TREE_MAX); render({fit: true}); renderPanel();
    const c = cardEls.get(pid), f = fitBounds(lastBounds, 1.1); if (c && f.k < .3) animateCam(camFor(c.x, c.y, .3)); // too big to read at once: the person in the middle instead
  });
}

export const fitView = () => { if (lastBounds) animateCam(fitBounds(lastBounds, onFan() ? 1.2 : 1.1)); };

export function init() {
  for (const b of document.querySelectorAll('[data-depth]')) b.onclick = () => { const [k, d] = b.dataset.depth.split(':'); setDepth(k, +d); };
  for (const b of document.querySelectorAll('#viewSeg [data-view]')) b.onclick = () => b.dataset.view === 'tree' ? openTree() : setView(b.dataset.view);
  for (const b of document.querySelectorAll('[data-shape]')) b.onclick = () => { prefs.shape = prefs.view === b.dataset.shape ? 'tree' : b.dataset.shape; setView(prefs.shape); };
  for (const b of document.querySelectorAll('[data-step]')) b.onclick = () => { const [k, x] = b.dataset.step.split(':'); if (k === 'fanGens') prefs.fanGens = clamp(fanDepth() + +x, 0, FAN_MAX); else { const v = clamp(fanDownDepth() + +x, 0, FAN_MAX); prefs.fanDown = v >= fanDownMax() ? 99 : v; } savePrefs(); render({refit: true}); };
  for (const b of document.querySelectorAll('[data-both]')) b.onclick = () => bothWays();
  $('#fanSibs').onclick = () => { prefs.fanSibs = !prefs.fanSibs; savePrefs(); render(); };
  $('#fanGrid').onclick = () => { prefs.fanGrid = !prefs.fanGrid; savePrefs(); render(); };
  $('#fanFit').onclick = () => { prefs.fanFit = !fanFitted(); savePrefs(); render({refit: true}); };
  $('#resetBtn').onclick = () => resetTree();
  for (const b of document.querySelectorAll('#spanSeg button')) b.onclick = () => { prefs.fanSpan = +b.dataset.span; savePrefs(); render({refit: true}); };
  $('#zoomCtl').addEventListener('click', e => {
    const b = e.target.closest('[data-zoom]'); if (!b) return;
    const z = b.dataset.zoom;
    if (z === 'in') zoomBy(1.3); else if (z === 'out') zoomBy(1 / 1.3);
    else if (z === 'fit') fitView();
    else if (z === 'focus'){
      if (prefs.view === 'fan') fitView();
      else if (shaped()) leafSel && state.focus !== state.root ? animateCam(camFor(...leafSel.p, Math.max(cam.k, .9))) : fitView();
      else if (prefs.view === 'time') showBar(state.focus);
      else if (prefs.view === 'film') filmVisible(state.focus, true);
      else if (prefs.view === 'ped'){ const s = slotOf(state.focus) || pedState.top, k = Math.max(cam.k, .75); animateCam(camFor((s.g + .5) * PED.col, (s.y + s.rows / 2) * PED.row, k)); }
      else { const c = cardEls.get(state.focus) || cardEls.get(state.root); if (c) animateCam(camFor(c.x, c.y, Math.max(cam.k, .8))); }
    }
  });
}
