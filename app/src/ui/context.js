import { num, t } from '../i18n.js';
import { D, P, hasChildren, hasParents, lifespan } from '../data/relations.js';
import { $, clamp, dlg, esc, prefs, q, stage, state } from './dom.js';
import { MOVE, animateCam, cam, zoomedAt } from '../charts/camera.js';
import { hitAt } from '../charts/surface.js';
import { cardEls } from '../charts/tree.js';
import { hideTip } from '../charts/fan.js';
import { setPanel, zoomImage } from './panel.js';
import { goBack, nav, overview, step } from './steps.js';
import { bothWays, collapse, expand, fitView, goTo, reroot, resetTree, select, shows } from './navigation.js';
import { choose, hits, showResults } from './search.js';
import { showKeys } from './dialogs.js';
import { branchInTree, branchOnMap, showStats } from '../pages/stats.js';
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
  closePage, countFrom, firstName, hub, openBrowse, openProfile, pageName, placeIndex, placeKey, placeParts, sourceIndex, surnameIndex,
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
async function copyText(text, what = t('ctx.copied')){ try { await navigator.clipboard.writeText(text); toast(what); } catch (e) { toast(t('ctx.noCopy')); } }
const cxView = () => t(`nav.view.${prefs.view}`), cxIn = () => t(`nav.in.${prefs.view}`);
function ctxPerson(pid, key){
  const p = P(pid), nm = firstName(p), charted = !state.page && !dlg.open, c = charted && prefs.view === 'tree' && (cardEls.get(key) || cardEls.get(pid)), n = c?.n, k = c && n.key, it = [];
  if (charted && shows(pid)) it.push([t('ctx.details'), () => { select(pid, {key}); setPanel(true); }]); else it.push([t('ctx.show', {in: cxIn()}), () => goTo(pid, {chart: true})]);
  it.push([t('ctx.profile'), () => openProfile(pid)]); if (lifeRange(p)) it.push([t('ctx.day'), () => openDay(pid)]); if (journeys().has(pid)) it.push([t('ctx.lifeMap'), () => openBrowse('map', 'p:' + pid)]); it.push([t('menu.dna'), () => openDNA(pid)], [t('menu.crest'), () => openCrest(pid)], ...contactsOf(pid).length ? [[t('menu.god'), () => openGodNet(pid)]] : [], [t('ctx.note'), () => openNote(pid)]);
  if (pid !== state.home && ancestorsDist(state.home).has(pid)) it.push([t('ctx.dive'), () => openDive(pid)]);
  if (hasChildren(p)) it.push([t('menu.without'), () => showWithout(pid)]);
  if (pid !== state.home) it.push([t('ctx.related', {name: firstName(P(state.home))}), () => openRelate(state.home, pid)]);
  if (n){ it.push('-'); if (n.up) it.push([t('ctx.openUp'), () => expand(pid, 'up', k, true)]); if (n.upOpen) it.push([t('ctx.hideUp'), () => collapse(pid, 'up', k)]); if (n.down) it.push([t('ctx.openDown'), () => expand(pid, 'down', k, true)]); if (n.downOpen) it.push([t('ctx.hideDown'), () => collapse(pid, 'down', k)]); if (n.sib) it.push([t('ctx.openSib'), () => expand(pid, 'sib', k)]); if (n.sibOpen) it.push([t('ctx.hideSib'), () => collapse(pid, 'sib', k)]); }
  it.push('-'); if (pid !== state.root || !charted) it.push([t('ctx.start', {view: cxView(), name: nm}), () => reroot(pid)]); it.push([t('ctx.both'), () => bothWays(pid), {k: pid === state.focus ? 'V' : ''}]); if (pid !== state.home) it.push([t('ctx.home'), () => setHome(pid)]); it.push([t(quick.isStar(pid) ? 'ctx.unstar' : 'ctx.star'), () => quick.toggle(pid)]);
  const bi = [1, 2, 4, 8].indexOf(branchBits(pid)) + 1; it.push('-'); if (bi) it.push([t('ctx.branchStats', {name: branchInfo()[bi - 1].name}), () => showStats(bi, undefined, {...countFrom(), id: hub()})]); if (hasParents(p)) it.push([t('ctx.poster'), () => openPoster(pid)]); it.push([t('ctx.copyDates'), () => copyText([p.name, lifespan(p)].filter(Boolean).join(', ')), {stay: true}]);
  return {title: p.name, sub: lifespan(p), it};
}
const ctxBranch = i => { const b = branchInfo()[i - 1]; return {title: t('ctx.branch', {name: b.name}), sub: b.id ? b.role : '', it: [[t('menu.stats'), () => showStats(i, undefined, {...countFrom(), id: hub()})], [t('ctx.inTree'), () => branchInTree(i)], [t('ctx.onMap'), () => branchOnMap(i)]]}; };
function ctxPlace(key){
  const n = placeIndex().get(key), it = [[t('ctx.here'), () => openBrowse('places', key)]]; if (n && n.evs.some(x => placeFix().fix.has(placeKey(x.e.place)))) it.push([t('ctx.onMap'), () => openBrowse('map', 'l:' + key)]);
  const g = gmapsURL(key); if (g) it.push([t('ctx.google'), null, {href: g}]); it.push('-', [t('ctx.copyPlace'), () => copyText(key), {stay: true}]); return {title: placeParts(key)[0] || key, sub: placeParts(key).slice(1).join(', '), it};
}
const cxPeople = n => t('files.people', {n: num(n)}, n);
const ctxSurname = s => { const ps = surnameIndex().get(s) || [], people = cxPeople(ps.length); return {title: s, sub: people, it: [[t('ctx.surname'), () => openBrowse('surnames', s)], [t('ctx.highlight', {in: cxIn()}), () => step(() => { state.page = null; state.hl = {pids: new Set(ps.map(p => p.id)), pairs: null, label: `${s}: ${people}`}; applyHL(); })], '-', [t('ctx.copySurname'), () => copyText(s), {stay: true}]]}; };
const ctxSource = id => { const title = sourceIndex().get(id)?.title || id; return {title, sub: t('ctx.source'), it: [[t('ctx.sourcePage'), () => openBrowse('sources', id)], '-', [t('ctx.copyTitle'), () => copyText(title), {stay: true}]]}; };
function ctxField(el){ // a text field: the usual editing commands
  const has = el.selectionStart !== el.selectionEnd, put = text => { el.focus(); el.setRangeText(text, el.selectionStart, el.selectionEnd, 'end'); el.dispatchEvent(new Event('input', {bubbles: true})); }, cut = () => el.value.slice(el.selectionStart, el.selectionEnd);
  return {it: [[t('ctx.cut'), async () => { const text = cut(); await copyText(text, t('ctx.cutDone')); put(''); }, {off: !has, stay: true}], [t('ctx.copy'), () => copyText(cut()), {off: !has, stay: true}], [t('ctx.paste'), async () => { let text = null; try { text = await navigator.clipboard.readText(); } catch (e) { el.focus(); toast(t('ctx.noPaste')); } if (text != null) put(text.replace(/\s*\n\s*/g, ' ')); }, {stay: true}], '-', [t('ctx.all'), () => { el.focus(); el.select(); }, {off: !el.value, stay: true}], [t('ctx.clear'), () => { el.select(); put(''); }, {off: !el.value, stay: true}]]};
}
const ctxNav = () => [[t('pageBar.back'), goBack, {k: '⌫', off: !(nav.i > 0)}], [t('shell.overview'), overview, {k: 'H'}]];
function ctxChart(e){
  const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, z = f => animateCam(zoomedAt(x, y, cam.k * f)), it = [...ctxNav(), '-', [t('ctx.zoomIn'), () => z(1.6)], [t('ctx.zoomOut'), () => z(1 / 1.6)], [t('shell.zoom.fit'), fitView, {k: 'F'}], '-'];
  if (state.hl) it.push([t('shell.clear'), clearHL]); if (prefs.view === 'tree') it.push([t('ctx.reset'), resetTree, {k: 'R'}]); if (prefs.view !== 'film' && prefs.view !== 'time') it.push([t(state.tt ? 'ctx.ttEnd' : 'shell.tt'), () => setTT(!state.tt), {k: 'T'}]); if (prefs.view === 'film') it.push([t(film.on ? 'ctx.pause' : 'ctx.play'), () => playFilm(!film.on)]);
  if (prefs.view === 'tree' || prefs.view === 'time') it.push([t(prefs.minimap === false ? 'ctx.mmShow' : 'ctx.mmHide'), toggleMinimap, {k: 'M'}]); it.push([t('menu.export'), openExport, {k: 'E'}]); return {title: cap(cxView()), it};
}
function ctxMap(e){
  const b = e.target.getBoundingClientRect(), q = mapHit(e), x = e.clientX - b.left, y = e.clientY - b.top;
  if (q && q.items.length === 1){ const i = q.items[0], o = ctxPlace(i.s.key); o.sub = [o.sub, cxPeople(i.pids.size)].filter(Boolean).join(' · '); o.it = o.it.filter(a => a[0] !== t('ctx.onMap')); o.it.unshift([t('ctx.who'), () => mapChoose({items: [i]})]); return o; }
  if (q) return {title: q.name, sub: t('ctx.near', q.items.length), it: [[t('ctx.zoomThem'), () => mapOpen(q)], [t('ctx.branches'), () => mapChoose({items: q.items})], '-', ...q.items.slice(0, 8).map(i => [i.s.how === 'area' ? t('ctx.somewhere', {name: i.s.name}) : i.s.name, () => mapChoose({items: [i]})])]};
  const one = mapPerson(mp.key); return {title: t('ctx.map'), it: [[t('ctx.zoomIn'), () => mapZoom(2, x, y, MOVE)], [t('ctx.zoomOut'), () => mapZoom(.5, x, y, MOVE)], [t('ctx.mapAll'), () => mapFit(), {k: 'F'}], '-', one ? [t('ctx.familyMap'), () => openBrowse('map')] : [t(prefs.mapMoves === false ? 'ctx.movesShow' : 'ctx.movesHide'), () => $('[data-mapdo=moves]').click()], [t(prefs.mapNames === false ? 'ctx.namesShow' : 'ctx.namesHide'), mapNames, {k: 'N'}], [t('ctx.mapSave'), () => $('[data-mapdo=png]').click()], '-', [t('pageBar.back'), goBack, {off: !(nav.i > 0)}]]};
}
async function savePhoto(img){ try { const b = await (await fetch(img.src)).blob(), ext = (b.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace('svg+xml', 'svg'); if (await download(b, (img.title || img.alt || t('ctx.photo')).replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.' + ext)) toast(t('ctx.photoSaved')); } catch (e) { toast(t('ctx.photoFailed')); } }
function ctxPage(){
  const g = state.page, own = g.id && D.people.has(g.id) ? ctxPerson(g.id) : null, end = [[t('pageBar.back'), goBack, {k: '⌫', off: !(nav.i > 0)}], [t('ctx.closeShow', {view: cxView()}), closePage, {k: 'Esc'}]];
  if (own){ if (g.k === 'person') own.it = own.it.filter(x => x[0] !== t('ctx.profile')); own.it.push('-', ...end); return own; } return {title: cap(pageName(g)), it: [...end, '-', [t('ctx.search'), () => q.focus(), {k: '/'}], [t('shell.overview'), overview, {k: 'H'}]]};
}
function ctxFor(e, el){
  const near = s => el.closest?.(s), inDlg = dlg.open, d = near('[data-place],[data-sur],[data-src],[data-go],[data-profile],[data-chain],[data-mapsel],[data-godnet],[data-godname]')?.dataset;
  if (near('input:not([type=range],[type=checkbox],[type=radio],[type=file]),textarea')) return ctxField(near('input,textarea'));
  const lb = near('.lightbox'); if (lb) return {it: [[t('shell.close'), () => lb.remove()], [t('ctx.photoSave'), () => savePhoto(lb.querySelector('img'))]]};
  if (!D) return {it: [[t('menu.open'), () => act('open'), {k: 'O'}], [t('menu.sample'), () => act('sample')], '-', [t('menu.keys'), showKeys, {k: '?'}]]};
  const dp = near('.dv-pic img'); if (dp) return {title: dp.title, it: [[t(dp.parentNode.classList.contains('full') ? 'ctx.fit' : 'ctx.enlarge'), () => zoomDoc()], [t('ctx.picSave'), () => savePhoto(dp)], '-', [t('shell.close'), () => dlg.close(), {k: 'Esc'}]]};
  const db = near('[data-doc]'); if (db) return {title: t('ctx.document'), sub: db.title, it: [[t('ctx.open'), () => db.click()]]};
  const ph = near('.gal img'); if (ph) return {title: ph.title || t('ctx.photo'), it: [[t('ctx.larger'), () => zoomImage({target: ph})], [t('ctx.photoSave'), () => savePhoto(ph)]]};
  if (d){ const id = d.go || d.profile || d.chain || d.godnet; if (id && D.people.has(id)) return ctxPerson(id); if (d.place != null || d.mapsel != null) return ctxPlace(d.place ?? d.mapsel); if (d.sur != null || surnameIndex().has(d.godname)) return ctxSurname(d.sur ?? d.godname); if (d.src != null) return ctxSource(d.src); }
  const bb = near('[data-lit],[data-branch],[data-stats]'), bi = bb && +(bb.dataset.lit || bb.dataset.branch || bb.dataset.stats); if (bi) return ctxBranch(bi);
  const hit = near('.res[data-i]'); if (hit){ const h = hits[+hit.dataset.i], id = h?.id ?? h?.p?.id; if (id && D.people.has(id)) return ctxPerson(id); if (h) return {title: h.name, it: [[t('ctx.open'), () => choose(+hit.dataset.i)]]}; }
  if (inDlg) return {it: [[t('shell.close'), () => dlg.close(), {k: 'Esc'}]]};
  if (near('#psImg')) return {title: t('ctx.posterTitle'), it: [[t('common.downloadPng'), () => $('[data-posterdo=png]').click()], [t('common.downloadSvg'), () => $('[data-posterdo=svg]').click()], '-', ...Object.entries(POSTERS).filter(([k]) => k !== poster.style).map(([k, l]) => [t('ctx.style', {name: l}), () => $(`[data-poster=${k}]`).click()])]};
  if (el.id === 'mapCv') return ctxMap(e);
  if (near('#page,.page')) return ctxPage();
  const who = near('[data-pid]'); if (who && D.people.has(who.dataset.pid)) return ctxPerson(who.dataset.pid, who.dataset.key);
  if (near('#panel')) return ctxPerson(state.focus);
  if (near('#stage') && !near('.ctl,.rail,.genhead,.hlpill')){ const h = hitAt(e); return h ? ctxPerson(h.pid, h.key) : ctxChart(e); }
  if (near('#stage')) return ctxChart(e);
  return {title: state.fileName, it: [...ctxNav(), [t('ctx.search'), () => q.focus(), {k: '/'}], '-', [t('ctx.another'), () => act('open'), {k: 'O'}], [t('menu.about'), () => openBrowse('file')], [t('menu.keys'), showKeys, {k: '?'}]]};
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
    e.preventDefault(); if (cx.contains(e.target) || (!cx.hidden && performance.now() - cxKey < 600)) return; closeMenu(); hideTip(); const sel = String(getSelection()).trim(); let el = e.target, x = e.clientX, y = e.clientY, m;
    if (performance.now() - cxKey < 600){ // from the keyboard: what has the focus, or else the selected person
      el = document.activeElement; const own = el && el !== document.body && !stage.contains(el) && el.id !== 'page' ? el : null, c = !own && D && !state.page && prefs.view === 'tree' && cardEls.get(state.focus), b = own ? own.getBoundingClientRect() : stage.getBoundingClientRect();
      if (own){ x = b.left + Math.min(30, b.width / 2); y = b.top + b.height; } else { x = b.left + (c ? clamp(cam.x + c.x * cam.k, 20, b.width - 20) : b.width / 2); y = b.top + (c ? clamp(cam.y + c.y * cam.k, 20, b.height - 20) : b.height / 3); }
      m = own ? ctxFor(e, own) : D ? state.page ? ctxPage() : ctxPerson(state.focus) : ctxFor(e, document.body);
    } else m = ctxFor(e, el);
    if (sel && D && !el.closest?.('input,textarea') && getSelection().containsNode(el, true)) m.it.unshift([t('ctx.copySel'), () => copyText(sel), {stay: true}], ...(sel.length < 40 && !sel.includes('\n') ? [[t('ctx.searchFor', {text: sel}), () => { q.value = sel; q.focus(); showResults(); }]] : []), '-');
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
