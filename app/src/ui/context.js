import { D, P, hasChildren, hasParents, lifespan } from '../data/relations.js';
import { $, clamp, dlg, esc, prefs, q, stage, state } from './dom.js';
import { MOVE, animateCam, cam, zoomedAt } from '../charts/camera.js';
import { hitAt } from '../charts/surface.js';
import { cardEls } from '../charts/tree.js';
import { hideTip } from '../charts/fan.js';
import { setPanel, zoomImage } from './panel.js';
import { goBack, nav, overview, step } from './steps.js';
import { VIEW_NAMES, bothWays, collapse, expand, fitView, goTo, reroot, resetTree, select, shows } from './navigation.js';
import { choose, hits, showResults } from './search.js';
import { branchInTree, branchOnMap, showKeys, showStats } from './dialogs.js';
import { toast } from './files.js';
import { act, closeMenu } from './menu.js';
import { ancestorsDist } from '../data/kinship.js';
import { openRelate } from './related.js';
import { applyHL, clearHL } from '../charts/highlights.js';
import { lifeRange } from '../charts/timeline.js';
import { cap } from '../data/story.js';
import { setTT } from '../charts/timetravel.js';
import { toggleMinimap } from '../charts/minimap.js';
import { quick } from './quick.js';
import { download, openExport } from '../charts/export.js';
import { setHome } from '../pages/lines.js';
import {
  closePage, countFrom, firstName, hub, openBrowse, openProfile, pageName, placeIndex, placeKey, placeParts, plural, sourceIndex, surnameIndex,
} from '../pages/pages.js';
import { branchBits, branchInfo } from '../pages/browse.js';
import { film, playFilm } from '../charts/lights.js';
import { gmapsURL, journeys, mapChoose, mapFit, mapHit, mapNames, mapOpen, mapPerson, mapZoom, mp, placeFix } from '../pages/map.js';
import { openDay } from '../pages/day.js';
import { POSTERS, openPoster, poster } from '../pages/poster.js';
import { contactsOf, openGodNet } from '../pages/godnet.js';
import { openDNA } from '../pages/dna.js';
import { openNote } from '../pages/notebook.js';
import { zoomDoc } from '../pages/documents.js';
import { showWithout } from '../charts/butterfly.js';
import { openCrest } from '../pages/crest.js';
import { openDive } from '../charts/dive.js';

/* =====================================================================
   Context menus — a right click offers what makes sense for what is under it
   ===================================================================== */
const cx = document.createElement('div');    
let cxRun = [], cxBack = null, cxKey = 0;
async function copyText(t, what = 'Copied'){ try { await navigator.clipboard.writeText(t); toast(what); } catch (e) { toast('The browser did not allow copying'); } }
const cxView = () => VIEW_NAMES[prefs.view];
function ctxPerson(pid, key){
  const p = P(pid), nm = firstName(p), charted = !state.page && !dlg.open, c = charted && prefs.view === 'tree' && (cardEls.get(key) || cardEls.get(pid)), n = c?.n, k = c && n.key, it = [];
  if (charted && shows(pid)) it.push(['Show details', () => { select(pid, {key}); setPanel(true); }]); else it.push([`Show in the ${cxView()}`, () => goTo(pid, {chart: true})]);
  it.push(['Open profile', () => openProfile(pid)]); if (lifeRange(p)) it.push(['A day in this life', () => openDay(pid)]); if (journeys().has(pid)) it.push(['Life on the map', () => openBrowse('map', 'p:' + pid)]); it.push(['DNA', () => openDNA(pid)], ['Family crest', () => openCrest(pid)], ...contactsOf(pid).length ? [['Godparent network', () => openGodNet(pid)]] : [], ['Write a note', () => openNote(pid)]);
  if (pid !== state.home && ancestorsDist(state.home).has(pid)) it.push(['Dive to them', () => openDive(pid)]);
  if (hasChildren(p)) it.push(['Butterfly effect', () => showWithout(pid)]);
  if (pid !== state.home) it.push([`How related to ${firstName(P(state.home))}?`, () => openRelate(state.home, pid)]);
  if (n){ it.push('-'); if (n.up) it.push(['Open all ancestors', () => expand(pid, 'up', k, true)]); if (n.upOpen) it.push(['Hide ancestors', () => collapse(pid, 'up', k)]); if (n.down) it.push(['Open all descendants', () => expand(pid, 'down', k, true)]); if (n.downOpen) it.push(['Hide descendants', () => collapse(pid, 'down', k)]); if (n.sib) it.push(['Show brothers and sisters', () => expand(pid, 'sib', k)]); if (n.sibOpen) it.push(['Hide brothers and sisters', () => collapse(pid, 'sib', k)]); }
  it.push('-'); if (pid !== state.root || !charted) it.push([`Start the ${cxView()} from ${nm}`, () => reroot(pid)]); it.push(['Ancestors and descendants', () => bothWays(pid), {k: pid === state.focus ? 'V' : ''}]); if (pid !== state.home) it.push(['Set as home person', () => setHome(pid)]); it.push([quick.isStar(pid) ? 'Remove star' : 'Add star', () => quick.toggle(pid)]);
  const bi = [1, 2, 4, 8].indexOf(branchBits(pid)) + 1; it.push('-'); if (bi) it.push([`Statistics: ${branchInfo()[bi - 1].name}’s branch`, () => showStats(bi, undefined, {...countFrom(), id: hub()})]); if (hasParents(p)) it.push(['Make a poster…', () => openPoster(pid)]); it.push(['Copy name and dates', () => copyText([p.name, lifespan(p)].filter(Boolean).join(', ')), {stay: true}]);
  return {title: p.name, sub: lifespan(p), it};
}
const ctxBranch = i => { const b = branchInfo()[i - 1]; return {title: `${b.name}’s branch`, sub: b.id ? b.role : '', it: [['Statistics', () => showStats(i, undefined, {...countFrom(), id: hub()})], ['Show in the tree', () => branchInTree(i)], ['Show on the map', () => branchOnMap(i)]]}; };
function ctxPlace(key){
  const n = placeIndex().get(key), it = [['Everyone in this place', () => openBrowse('places', key)]]; if (n && n.evs.some(x => placeFix().fix.has(placeKey(x.e.place)))) it.push(['Show on the map', () => openBrowse('map', 'l:' + key)]);
  const g = gmapsURL(key); if (g) it.push(['Open in Google Maps', null, {href: g}]); it.push('-', ['Copy place name', () => copyText(key), {stay: true}]); return {title: placeParts(key)[0] || key, sub: placeParts(key).slice(1).join(', '), it};
}
const ctxSurname = s => { const ps = surnameIndex().get(s) || []; return {title: s, sub: plural(ps.length, 'person', 'people'), it: [['Open surname page', () => openBrowse('surnames', s)], [`Highlight in the ${cxView()}`, () => step(() => { state.page = null; state.hl = {pids: new Set(ps.map(p => p.id)), pairs: null, label: `${s}: ${plural(ps.length, 'person', 'people')}`}; applyHL(); })], '-', ['Copy surname', () => copyText(s), {stay: true}]]}; };
const ctxSource = id => { const t = sourceIndex().get(id)?.title || id; return {title: t, sub: 'Source', it: [['Open source page', () => openBrowse('sources', id)], '-', ['Copy title', () => copyText(t), {stay: true}]]}; };
function ctxField(el){ // a text field: the usual editing commands
  const has = el.selectionStart !== el.selectionEnd, put = t => { el.focus(); el.setRangeText(t, el.selectionStart, el.selectionEnd, 'end'); el.dispatchEvent(new Event('input', {bubbles: true})); }, cut = () => el.value.slice(el.selectionStart, el.selectionEnd);
  return {it: [['Cut', async () => { const t = cut(); await copyText(t, 'Cut'); put(''); }, {off: !has, stay: true}], ['Copy', () => copyText(cut()), {off: !has, stay: true}], ['Paste', async () => { let t = null; try { t = await navigator.clipboard.readText(); } catch (e) { el.focus(); toast('The browser did not allow pasting from here. Use Ctrl+V or ⌘V.'); } if (t != null) put(t.replace(/\s*\n\s*/g, ' ')); }, {stay: true}], '-', ['Select all', () => { el.focus(); el.select(); }, {off: !el.value, stay: true}], ['Clear', () => { el.select(); put(''); }, {off: !el.value, stay: true}]]};
}
const ctxNav = () => [['Back', goBack, {k: '⌫', off: !(nav.i > 0)}], ['Overview', overview, {k: 'H'}]];
function ctxChart(e){
  const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, z = f => animateCam(zoomedAt(x, y, cam.k * f)), it = [...ctxNav(), '-', ['Zoom in here', () => z(1.6)], ['Zoom out', () => z(1 / 1.6)], ['Fit to screen', fitView, {k: 'F'}], '-'];
  if (state.hl) it.push(['Clear highlight', clearHL]); if (prefs.view === 'tree') it.push(['Reset the tree', resetTree, {k: 'R'}]); if (prefs.view !== 'film' && prefs.view !== 'time') it.push([state.tt ? 'End time travel' : 'Time travel', () => setTT(!state.tt), {k: 'T'}]); if (prefs.view === 'film') it.push([film.on ? 'Pause the film' : 'Play the film', () => playFilm(!film.on)]);
  if (prefs.view === 'tree' || prefs.view === 'time') it.push([prefs.minimap === false ? 'Show minimap' : 'Hide minimap', toggleMinimap, {k: 'M'}]); it.push(['Download image…', openExport, {k: 'E'}]); return {title: cap(cxView()), it};
}
function ctxMap(e){
  const b = e.target.getBoundingClientRect(), q = mapHit(e), x = e.clientX - b.left, y = e.clientY - b.top;
  if (q && q.items.length === 1){ const i = q.items[0], o = ctxPlace(i.s.key); o.sub = [o.sub, plural(i.pids.size, 'person', 'people')].filter(Boolean).join(' · '); o.it = o.it.filter(a => a[0] !== 'Show on the map'); o.it.unshift(['Who was here?', () => mapChoose({items: [i]})]); return o; }
  if (q) return {title: q.name, sub: `${plural(q.items.length, 'place')} close together`, it: [['Zoom in on them', () => mapOpen(q)], ['Branches and places', () => mapChoose({items: q.items})], '-', ...q.items.slice(0, 8).map(i => [`${i.s.how === 'area' ? 'Somewhere in ' : ''}${i.s.name}`, () => mapChoose({items: [i]})])]};
  const one = mapPerson(mp.key); return {title: 'Map', it: [['Zoom in here', () => mapZoom(2, x, y, MOVE)], ['Zoom out', () => mapZoom(.5, x, y, MOVE)], ['Show all', () => mapFit(), {k: 'F'}], '-', one ? ['Family map', () => openBrowse('map')] : [prefs.mapMoves === false ? 'Show moves' : 'Hide moves', () => $('[data-mapdo=moves]').click()], [prefs.mapNames === false ? 'Show names' : 'Hide names', mapNames, {k: 'N'}], ['Save as image', () => $('[data-mapdo=png]').click()], '-', ['Back', goBack, {off: !(nav.i > 0)}]]};
}
async function savePhoto(img){ try { const b = await (await fetch(img.src)).blob(), ext = (b.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace('svg+xml', 'svg'); if (await download(b, (img.title || img.alt || 'Photo').replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.' + ext)) toast('Photo saved'); } catch (e) { toast('Could not save this photo'); } }
function ctxPage(){
  const g = state.page, own = g.id && D.people.has(g.id) ? ctxPerson(g.id) : null, end = [['Back', goBack, {k: '⌫', off: !(nav.i > 0)}], [`Close and show the ${cxView()}`, closePage, {k: 'Esc'}]];
  if (own){ if (g.k === 'person') own.it = own.it.filter(x => x[0] !== 'Open profile'); own.it.push('-', ...end); return own; } return {title: cap(pageName(g)), it: [...end, '-', ['Search', () => q.focus(), {k: '/'}], ['Overview', overview, {k: 'H'}]]};
}
function ctxFor(e, t){
  const near = s => t.closest?.(s), inDlg = dlg.open, d = near('[data-place],[data-sur],[data-src],[data-go],[data-profile],[data-chain],[data-mapsel],[data-godnet],[data-godname]')?.dataset;
  if (near('input:not([type=range],[type=checkbox],[type=radio],[type=file]),textarea')) return ctxField(near('input,textarea'));
  const lb = near('.lightbox'); if (lb) return {it: [['Close', () => lb.remove()], ['Save photo', () => savePhoto(lb.querySelector('img'))]]};
  if (!D) return {it: [['Open GEDCOM file…', () => act('open'), {k: 'O'}], ['Load sample family', () => act('sample')], '-', ['Keyboard shortcuts', showKeys, {k: '?'}]]};
  const dp = near('.dv-pic img'); if (dp) return {title: dp.title, it: [[dp.parentNode.classList.contains('full') ? 'Fit to the window' : 'Enlarge', () => zoomDoc()], ['Save picture', () => savePhoto(dp)], '-', ['Close', () => dlg.close(), {k: 'Esc'}]]};
  const db = near('[data-doc]'); if (db) return {title: 'Document', sub: db.title, it: [['Open', () => db.click()]]};
  const ph = near('.gal img'); if (ph) return {title: ph.title || 'Photo', it: [['View larger', () => zoomImage({target: ph})], ['Save photo', () => savePhoto(ph)]]};
  if (d){ const id = d.go || d.profile || d.chain || d.godnet; if (id && D.people.has(id)) return ctxPerson(id); if (d.place != null || d.mapsel != null) return ctxPlace(d.place ?? d.mapsel); if (d.sur != null || surnameIndex().has(d.godname)) return ctxSurname(d.sur ?? d.godname); if (d.src != null) return ctxSource(d.src); }
  const bb = near('[data-lit],[data-branch],[data-stats]'), bi = bb && +(bb.dataset.lit || bb.dataset.branch || bb.dataset.stats); if (bi) return ctxBranch(bi);
  const hit = near('.res[data-i]'); if (hit){ const h = hits[+hit.dataset.i], id = h?.id ?? h?.p?.id; if (id && D.people.has(id)) return ctxPerson(id); if (h) return {title: h.name, it: [['Open', () => choose(+hit.dataset.i)]]}; }
  if (inDlg) return {it: [['Close', () => dlg.close(), {k: 'Esc'}]]};
  if (near('#psImg')) return {title: 'Poster', it: [['Download PNG', () => $('[data-posterdo=png]').click()], ['Download SVG', () => $('[data-posterdo=svg]').click()], '-', ...Object.entries(POSTERS).filter(([k]) => k !== poster.style).map(([k, l]) => [`Style: ${l}`, () => $(`[data-poster=${k}]`).click()])]};
  if (t.id === 'mapCv') return ctxMap(e);
  if (near('#page,.page')) return ctxPage();
  const el = near('[data-pid]'); if (el && D.people.has(el.dataset.pid)) return ctxPerson(el.dataset.pid, el.dataset.key);
  if (near('#panel')) return ctxPerson(state.focus);
  if (near('#stage') && !near('.ctl,.rail,.genhead,.hlpill')){ const h = hitAt(e); return h ? ctxPerson(h.pid, h.key) : ctxChart(e); }
  if (near('#stage')) return ctxChart(e);
  return {title: state.fileName, it: [...ctxNav(), ['Search', () => q.focus(), {k: '/'}], '-', ['Open another file…', () => act('open'), {k: 'O'}], ['About this file', () => openBrowse('file')], ['Keyboard shortcuts', showKeys, {k: '?'}]]};
}
function closeCtx(back){ if (cx.hidden) return; cx.hidden = true; if (back) cxBack?.focus?.({preventScroll: true}); cxBack = null; }
function openCtx(m, x, y){
  cxRun = []; const tidy = m.it.filter((a, i, l) => a !== '-' || (i && i < l.length - 1 && l[i - 1] !== '-')); // no lines at the ends or twice
  cx.innerHTML = (m.title ? `<div class="ctx-t"><b>${esc(m.title)}</b>${m.sub ? `<span>${esc(m.sub)}</span>` : ''}</div>` : '') + tidy.map(a => { if (a === '-') return '<hr>'; const [l, fn, o = {}] = a; cxRun.push([fn, o]); if (o.href) return `<a role="menuitem" data-cx="${cxRun.length - 1}" href="${esc(o.href)}" target="_blank" rel="noopener noreferrer"><span>${esc(l)}</span></a>`; return `<button role="menuitem" data-cx="${cxRun.length - 1}"${o.off ? ' disabled' : ''}><span>${esc(l)}</span>${o.k ? `<kbd>${esc(o.k)}</kbd>` : ''}</button>`; }).join('');
  cxBack = document.activeElement; (dlg.open ? dlg : document.body).append(cx); cx.hidden = false; cx.style.maxHeight = innerHeight - 16 + 'px'; cx.style.left = cx.style.top = '0px';
  const r = cx.getBoundingClientRect(), px = clamp(x + r.width + 8 > innerWidth ? x - r.width : x, 8, Math.max(8, innerWidth - r.width - 8)), py = clamp(y + r.height + 8 > innerHeight ? y - r.height : y, 8, Math.max(8, innerHeight - r.height - 8)); cx.style.left = px - r.left + 'px'; cx.style.top = py - r.top + 'px'; cx.scrollTop = 0;
  cx.querySelector('a,button:not([disabled])')?.focus({preventScroll: true});
}

export function init() {
  cx.className = 'ctx';
  cx.setAttribute('role', 'menu');
  cx.hidden = true;
  document.body.append(cx);
  document.addEventListener('contextmenu', e => {
    if (e.shiftKey && performance.now() - cxKey > 600) return; // Shift and right click still reaches the browser's own menu
    e.preventDefault(); if (cx.contains(e.target) || (!cx.hidden && performance.now() - cxKey < 600)) return; closeMenu(); hideTip(); const sel = String(getSelection()).trim(); let t = e.target, x = e.clientX, y = e.clientY, m;
    if (performance.now() - cxKey < 600){ // from the keyboard: what has the focus, or else the selected person
      t = document.activeElement; const own = t && t !== document.body && !stage.contains(t) && t.id !== 'page' ? t : null, c = !own && D && !state.page && prefs.view === 'tree' && cardEls.get(state.focus), b = own ? own.getBoundingClientRect() : stage.getBoundingClientRect();
      if (own){ x = b.left + Math.min(30, b.width / 2); y = b.top + b.height; } else { x = b.left + (c ? clamp(cam.x + c.x * cam.k, 20, b.width - 20) : b.width / 2); y = b.top + (c ? clamp(cam.y + c.y * cam.k, 20, b.height - 20) : b.height / 3); }
      m = own ? ctxFor(e, own) : D ? state.page ? ctxPage() : ctxPerson(state.focus) : ctxFor(e, document.body);
    } else m = ctxFor(e, t);
    if (sel && D && !t.closest?.('input,textarea') && getSelection().containsNode(t, true)) m.it.unshift(['Copy selected text', () => copyText(sel), {stay: true}], ...(sel.length < 40 && !sel.includes('\n') ? [[`Search for “${sel}”`, () => { q.value = sel; q.focus(); showResults(); }]] : []), '-');
    openCtx(m, x, y);
  });
  document.addEventListener('keydown', e => { if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) cxKey = performance.now(); }, true);
  cx.addEventListener('click', e => { const b = e.target.closest('[data-cx]'); if (!b) return; const [fn, o] = cxRun[+b.dataset.cx]; if (o.href){ closeCtx(true); return; } e.stopPropagation(); closeCtx(true); if (dlg.open && !o.stay) dlg.close(); fn(); });
  cx.addEventListener('keydown', e => {
    e.stopPropagation(); const all = [...cx.querySelectorAll('a,button:not([disabled])')], i = all.indexOf(document.activeElement), to = {ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: all.length - 1}[e.key];
    if (to != null){ e.preventDefault(); all[(to + all.length) % all.length]?.focus(); } else if (e.key === 'Escape' || e.key === 'Tab'){ e.preventDefault(); closeCtx(true); } else if (e.key === ' ' && document.activeElement.matches('.ctx a')){ e.preventDefault(); document.activeElement.click(); }
  });
  cx.addEventListener('pointermove', e => { const b = e.target.closest('a,button:not([disabled])'); if (b && b !== document.activeElement) b.focus({preventScroll: true}); });
  document.addEventListener('pointerdown', e => { // a click elsewhere only closes the menu
    if (cx.hidden || cx.contains(e.target)) return; closeCtx(); if (e.button) return; e.preventDefault(); e.stopPropagation();
    const eat = c => { c.preventDefault(); c.stopPropagation(); }; document.addEventListener('click', eat, {capture: true, once: true}); setTimeout(() => document.removeEventListener('click', eat, true), 500);
  }, true);
  document.addEventListener('wheel', e => { if (!cx.contains(e.target)) closeCtx(); }, {capture: true, passive: true});
  addEventListener('resize', () => closeCtx());
  addEventListener('blur', () => closeCtx());
}
