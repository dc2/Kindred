import { t } from '../i18n.js';
import { D, P, lifespan } from '../data/relations.js';
import { autoExpansion } from '../charts/layout.js';
import { $, dlg, esc, ls, pageEl, prefs, savePrefs, state, picked } from './dom.js';
import { MOVE, animateCam, cam, camFor, camGoal, camTo, clampK, flushCam, kxOf, onFan, stopCam, viewSize } from '../charts/camera.js';
import { genTag } from '../charts/tree.js';
import { hideTip } from '../charts/fan.js';
import { renderPanel } from './panel.js';
import { clearLayers, goTo, render, reroot, setView } from './navigation.js';
import { showKeys } from './dialogs.js';
import { ST_SECS } from '../pages/stats.js';
import { kinship, stepWord } from '../data/kinship.js';
import { openRelate } from './related.js';
import { lifeRange } from '../charts/timeline.js';
import { showChecks } from '../pages/checks.js';
import { setTT } from '../charts/timetravel.js';
import { quick } from './quick.js';
import { openExport } from '../charts/export.js';
import { showAncestors, showLines } from '../pages/lines.js';
import { PAGE_TABS, counting, hub, pageName, placeIndex, samePage, sourceIndex, surnameIndex, syncPage } from '../pages/pages.js';
import { openShare } from '../pages/share.js';
import { film, filmYear } from '../charts/lights.js';
import { mapOn, mapPerson, mapRestore, mapSpot, mp, placeFix } from '../pages/map.js';
import { CASES } from '../pages/questions.js';
import { docsOf, openDoc } from '../pages/documents.js';
import { nameNet } from '../pages/godnet.js';
import { openCrest } from '../pages/crest.js';
import { dive, diveFits, endDive } from '../charts/dive.js';

/* ---------- navigation: back, overview and the trail ---------- */
// Every step (someone selected, a branch opened, another view…) leaves a snapshot to return to.
// Expansion sets are never changed in place, so a snapshot can simply keep a reference to them.
export const nav = {id: '', list: [], i: -1, deep: 0};
export const sameStep = (a, b) => a && a.view === b.view && a.root === b.root && a.focus === b.focus && a.none === b.none && a.exp === b.exp && a.hl === b.hl && samePage(a.page, b.page) && a.dlg === b.dlg && (a.tt == null) === (b.tt == null) && sameMap(a.map, b.map);
const sameMap = (a, b) => a === b || !!(a && b && a.sel === b.sel && a.yr === b.yr);
const snapNow = () => ({view: prefs.view, root: state.root, focus: state.focus, none: state.none, exp: state.exp, hl: state.hl, page: state.page, cam: camGoal(), dlg: dlg.open ? state.dlg || null : null, tt: state.tt?.year ?? null, map: mapOn() ? mapSpot() : null});
const keepSpot = () => { const s = nav.list[nav.i]; if (s){ s.cam = camGoal(); s.scroll = pageEl.scrollTop; if (s.tt != null && state.tt) s.tt = state.tt.year; if (s.map && mapOn()) s.map.cam = {...mp.cam}; } };
export function resetNav(){
  syncPage();
  nav.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7); nav.list = D ? [snapNow()] : []; nav.i = nav.list.length - 1; nav.deep = 0;
  if (D) try { history.replaceState({kn: nav.id, i: 0}, '', hashFor()); } catch (e) {}
  drawTrail();
}
const hashFor = () => '#' + linkNow();
/* A link for everything one can look at: what is after the # says which view, page, dialog or place on the map.
   Letters, digits and hyphens only, and no names: people go by their record id, places and surnames by a short code. */
export const code = text => { let h = 2166136261; for (const c of String(text)) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return h.toString(36); };
const uncode = (keys, c) => { for (const k of keys) if (code(k) === c) return k; };
const LISTS = {places: () => placeIndex().keys(), surnames: () => surnameIndex().keys(), sources: () => sourceIndex().keys()};
function linkNow(){
  const tok = id => state.tok.get(id), g = state.page, [d, a, b] = dlg.open && state.dlg ? state.dlg.split('\n') : [];
  if (d === 'doc') return `doc-${tok(a)}-${b}`;
  if (d === 'crest') return `crest-${tok(a)}`;
  if (d) return d === 'related' ? `related-${tok(a)}-and-${tok(b)}` : d === 'lines' || d === 'list' ? `${d}-${tok(state.root)}` : d;
  if (!g){ const y = prefs.view === 'film' ? (film.D === D ? film.year : null) : prefs.view === 'time' ? null : state.tt?.year; return `${prefs.view}-${tok(state.focus)}${state.root === state.focus ? '' : `-from-${tok(state.root)}`}${y > 0 ? `-y${Math.round(y)}` : ''}`; }
  if (g.k === 'day') return `day-${g.key}-${tok(g.id)}`; if (g.k === 'dna') return `dna-${g.tab}-${tok(g.id)}`; if (g.k === 'cal') return `cal-${g.key}`; if (g.k === 'clues') return `clues-${g.tab}`;
  const from = counting(g) ? `${g.wide ? '-wide' : ''}${hub() === state.home ? '' : `-from-${tok(hub())}`}` : '';
  if (g.k === 'stats') return `stats${g.tab ? `-${g.tab}` : ''}${g.key !== 'overview' ? `-${g.key}` : ''}${from}`;
  if (g.k === 'docs') return g.tab ? 'docs-list' : 'docs'; if (g.k === 'horizon') return g.tab ? 'horizon-line' : 'horizon'; if (g.k === 'god' && g.key) return `god-name-${code(g.key)}`;
  if (g.k !== 'browse') return g.id ? `${g.k}-${tok(g.id)}` : g.k; if (g.tab === 'start') return 'browse';
  if (g.film) return `map-film${from}`;
  if (g.tab === 'map'){ const sel = mp.sel?.items.length === 1 ? mp.sel.items[0].s.key : null, pid = mapPerson(g.key); return `map${pid ? `-p-${tok(pid)}` : g.key?.startsWith('l:') ? `-l-${code(g.key.slice(2))}` : ''}${sel ? `-at-${code(sel)}` : ''}${mp.yr != null && !pid ? `-y${mp.yr}` : ''}${from}`; }
  if (g.tab === 'branches' && g.key) return 'branches-names';
  return g.tab === 'find' ? 'people' : g.tab + (g.key != null && LISTS[g.tab] ? '-' + code(g.key) : '');
}
export function readLink(h){ // the other way round; null if it means nothing in this file
  const id = x => state.untok.get(x), page = (k, more) => ({page: {k, ...more}}); let m;
  if (id(h)) return {focus: id(h)}; // links from before there were views in them
  if ((m = /^(tree|leaf|sky|rings|river|fan|time|ped|film)-(.+?)(?:-from-(.+?))?(?:-y(\d{1,4}))?$/.exec(h)) && id(m[2])) return {view: m[1], focus: id(m[2]), root: id(m[3]) || id(m[2]), year: m[4] ? +m[4] : null};
  if ((m = /^(person|chain|book|poster)-(.+)$/.exec(h)) && id(m[2])) return {...page(m[1], {id: id(m[2])}), ...m[1] === 'person' ? {focus: id(m[2])} : {}};
  if ((m = /^dna-(all|y|mt|x)-(.+)$/.exec(h)) && id(m[2])) return page('dna', {id: id(m[2]), tab: m[1]});
  if ((m = /^day-(\d{5,8})-(.+)$/.exec(h)) && id(m[2]) && lifeRange(P(id(m[2])))) return page('day', {id: id(m[2]), key: +m[1]});
  if ((m = /^cal-(\d+)$/.exec(h)) && m[1] >= 1 && m[1] <= 12) return page('cal', {key: +m[1]});
  if ((m = /^clues-(\w+)$/.exec(h)) && CASES.includes(m[1])) return page('clues', {tab: m[1]});
  if (h === 'notes' || h === 'meet') return page(h); if (h === 'god') return page('god', {id: null, key: null}); if (h === 'docs' || h === 'docs-list') return page('docs', {tab: h === 'docs' ? null : 'list'}); if (h === 'horizon' || h === 'horizon-line') return page('horizon', {tab: h === 'horizon' ? null : 'line'});
  if (m = /^god-name-([a-z0-9]+)$/.exec(h)) return page('god', {id: null, key: uncode(nameNet().at.keys(), m[1]) ?? uncode(LISTS.surnames(), m[1]) ?? null});
  if ((m = /^god-(.+)$/.exec(h)) && id(m[1])) return page('god', {id: id(m[1]), key: null});
  if ((m = /^map-film(-wide)?(?:-from-(.+))?$/.exec(h))) return page('browse', {tab: 'map', key: null, film: true, id: id(m[2]) || state.home, wide: !!m[1]});
  if (m = /^map(?:-p-(.+?)|-l-([a-z0-9]+))?(-anc)?(?:-at-([a-z0-9]+))?(?:-y(\d{1,4}))?(-wide)?(?:-from-(.+))?$/.exec(h)){ // -anc: from older links, now the usual
    const pid = m[1] && id(m[1]), pl = m[2] && uncode(LISTS.places(), m[2]), at = m[4] && uncode(placeFix().spots.keys(), m[4]);
    return {...page('browse', {tab: 'map', key: pid ? 'p:' + pid : pl ? 'l:' + pl : null, ...pid ? {} : {id: id(m[7]) || state.home, wide: !!m[6]}}), map: {sel: at || '', yr: m[5] ? +m[5] : null}};
  }
  if (h === 'branches-names') return page('browse', {tab: 'branches', key: 'names'}); if (h === 'browse') return page('browse', {tab: 'start', key: null}); if (Object.hasOwn(PAGE_TABS, h) && h !== 'start') return page('browse', {tab: h, key: null});
  if (m = /^(places|surnames|sources)-([a-z0-9]+)$/.exec(h)){ const key = uncode(LISTS[m[1]](), m[2]); return page('browse', {tab: m[1], key: key ?? null}); }
  if (m = new RegExp(`^stats(?:-([1-4]|all))?(?:-(${ST_SECS.join('|')}))?(-wide)?(?:-from-(.+))?$`).exec(h)) return page('stats', {tab: m[1] === 'all' ? 'all' : +m[1] || 0, key: m[2] || 'overview', id: id(m[4]) || state.home, wide: !!m[3]});
  if (['checks', 'keys', 'share', 'export'].includes(h)) return {dlg: h};
  if ((m = /^(lines|list)-(.+)$/.exec(h)) && id(m[2])) return {dlg: m[1], root: id(m[2])};
  if ((m = /^doc-(.+)-([a-z0-9]+)$/.exec(h)) && id(m[1]) && docsOf(P(id(m[1]))).some(x => code(x.file) === m[2])) return {dlg: `doc\n${id(m[1])}\n${m[2]}`};
  if ((m = /^crest-(.+)$/.exec(h)) && id(m[1])) return {dlg: `crest\n${id(m[1])}`};
  if ((m = /^related-(.+)-and-(.+)$/.exec(h)) && id(m[1]) && id(m[2])) return {dlg: `related\n${id(m[1])}\n${id(m[2])}`};
  return null;
}
const DIALOGS = {checks: () => showChecks(), keys: () => showKeys(), share: () => openShare(), export: () => openExport(), lines: () => showLines(), list: () => showAncestors(), related: (a, b) => openRelate(a, b), doc: (a, b) => openDoc(a, b), crest: a => openCrest(a)};
const reopen = d => { const [k, a, b] = d.split('\n'); DIALOGS[k](a, b); };
export const quietly = fn => { nav.deep++; try { return fn(); } finally { nav.deep--; } }; // moves around without leaving a step
export function followLink(l, start){ // start: this is where the history begins
  if (!start) keepSpot();
  quietly(() => {
    if (dlg.open) dlg.close(); state.page = null;
    if (l.view && l.view !== prefs.view) setView(l.view);
    if (l.root && l.root !== state.root) reroot(l.root); if (l.focus && l.focus !== picked()) goTo(l.focus, {chart: true});
    if (l.view && l.view !== 'time'){ if (l.view === 'film'){ if (l.year) filmYear(l.year); } else if (l.year){ state.tt = {year: l.year}; setTT(true); } else if (state.tt) setTT(false); }
    state.page = l.page || null; syncPage(); if (l.map) mapRestore({...l.map}); if (l.dlg) reopen(l.dlg);
  });
  saveSpot(); if (start){ resetNav(); return; }
  nav.list.length = ++nav.i; nav.list.push(snapNow()); try { history.replaceState({kn: nav.id, i: nav.i}, '', hashFor()); } catch (e) {} drawTrail();
}
export function relink(){ if (!D || nav.i < 0) return; try { history.replaceState({kn: nav.id, i: nav.i}, '', hashFor()); } catch (e) {} } // same step, but the link should say more
// run something that moves around, as one step that Back can undo
export function step(fn, always){
  if (nav.deep++ === 0 && nav.i >= 0) keepSpot();
  try { return fn(); }
  finally {
    if (--nav.deep === 0 && D){
      syncPage(); const s = snapNow();
      if (always || !sameStep(nav.list[nav.i], s)){
        nav.list.length = ++nav.i; nav.list.push(s);
        if (nav.i >= 200) nav.list[nav.i - 200] = null;
        try { history.pushState({kn: nav.id, i: nav.i}, '', hashFor()); } catch (e) {}
      }
      saveSpot(); drawTrail(); if (dive.on && !diveFits()) endDive(true);
    }
  }
}
// what each file's views looked like: open branches, and where each chart was
export let viewMem = {cams: {}}, viewTimer = 0;
function camSpot(){ const {w, h} = viewSize(); return {x: (w / 2 - cam.x) / kxOf(cam.k), y: (h / 2 - cam.y) / cam.k, k: cam.k, ax: cam.ax, root: state.root, focus: state.focus}; }
export function rememberView(){
  clearTimeout(viewTimer); viewTimer = 0; if (!D || !state.fileKey) return;
  if (!camTo && !onFan()) viewMem.cams[prefs.view] = camSpot();
  if (film.D === D) viewMem.year = film.on ? null : film.year;
  const who = {}; for (const id of [state.home, state.root, state.focus, ...quick.stars()]) who[id] = P(id).name;
  ls.set('kindred.view.' + state.fileKey, {...viewMem, root: state.root, exp: {up: [...state.exp.up], down: [...state.exp.down], sib: [...state.exp.sib]}, who});
}
export const rememberSoon = () => { if (!viewTimer && D) viewTimer = setTimeout(rememberView, 500); };

export function restoreCam(){ // only if the chart still starts from the same person, with the same one selected
  const c = viewMem.cams[prefs.view]; if (!c || c.root !== state.root || c.focus !== state.focus || onFan()) return;
  stopCam(); if (c.ax) cam.ax = c.ax; Object.assign(cam, camFor(c.x, c.y, clampK(c.k))); flushCam();
}
// a newer copy of a file with the same name carries on where the last one was, as far as the people are the same
export function recallFile(){
  const files = ls.get('kindred.files', []), old = files.find(f => f.name === state.fileName && f.key !== state.fileKey), at = k => 'kindred.' + k + '.';
  let v = ls.get(at('view') + state.fileKey, null);
  if (!v && old && !files.some(f => f.key === state.fileKey)){
    v = ls.get(at('view') + old.key, null); const same = id => id && v?.who?.[id] && P(id)?.name === v.who[id];
    for (const k of ['home', 'root', 'focus']){ const id = ls.get(at(k) + old.key, null); if (same(id)) ls.set(at(k) + state.fileKey, id); }
    const stars = ls.get(at('stars') + old.key, []).filter(same); if (stars.length) ls.set(at('stars') + state.fileKey, stars);
    if (v && !same(v.root)) v = null;
  }
  const keep = [{name: state.fileName, key: state.fileKey}, ...files.filter(f => f.key !== state.fileKey)];
  for (const f of keep.splice(12)) try { localStorage.removeItem(at('view') + f.key); } catch (e) {}
  ls.set('kindred.files', keep);
  viewMem = {cams: v?.cams || {}, year: v?.year ?? null, map: v?.map || null}; return v;
}
function saveSpot(){ ls.set('kindred.focus.' + state.fileKey, state.focus); ls.set('kindred.root.' + state.fileKey, state.root); }
function restoreStep(i){
  const s = nav.list[i]; if (!s || i === nav.i || !D) return;
  if (nav.i >= 0) keepSpot();
  const same = s.view === prefs.view && s.root === state.root && s.exp === state.exp, onPage = samePage(s.page, state.page);
  nav.i = i; 
  if (s.view !== prefs.view){ prefs.view = s.view; savePrefs(); hideTip(); clearLayers(); }
  state.root = s.root; state.focus = s.focus; state.none = s.none; state.exp = s.exp; state.hl = s.hl; state.page = s.page;
  if (counting(s.page) && !!prefs.kinWide !== !!s.page.wide){ prefs.kinWide = !!s.page.wide; savePrefs(); }
  render({instant: true});
  animateCam(s.cam, same ? MOVE : 0);
  renderPanel(); saveSpot(); syncPage(s.scroll);
  quietly(() => {
    if ((s.tt ?? null) !== (state.tt?.year ?? null)){ state.tt = s.tt == null ? null : {year: s.tt}; setTT(s.tt != null); }
    if (s.map && mapOn()) mapRestore(s.map, onPage ? MOVE : 0);
    if (s.dlg && !(dlg.open && state.dlg === s.dlg)) reopen(s.dlg); else if (!s.dlg && dlg.open) dlg.close();
  });
  drawTrail();
}
let backTimer = 0;
export function goBack(){
  if (nav.i < 1 || !nav.list[nav.i - 1]) return;
  const st = history.state, to = nav.i - 1;
  // step through the browser's own history when it is in sync, so its Back button agrees with ours
  if (st && st.kn === nav.id && st.i === nav.i){ history.back(); clearTimeout(backTimer); backTimer = setTimeout(() => { if (nav.i > to) restoreStep(to); }, 200); }
  else restoreStep(to);
}

// everyone between the home person and the selected one
export const trailPath = () => { const k = D && kinship(state.focus, state.home); return k && k.path ? k.path : D ? [state.focus] : []; };
// the next person on the way back to the home person
export function towardHome(){ const way = trailPath(); return way.length > 1 ? way[way.length - 2] : null; }
export function overview(){
  if (!D) return;
  step(() => {
    state.page = null; state.hl = null; state.root = state.focus = state.home; state.exp = autoExpansion(state.root);
    render({fit: true}); renderPanel();
  });
}
export function drawTrail(){
  const bar = $('#trail'); bar.hidden = !D; if (!D) return;
  const prev = nav.i > 0 && nav.list[nav.i - 1], b = $('#backBtn'), hp = P(state.home);
  b.disabled = !prev;
  const where = prev && (prev.dlg ? t(`nav.dlg.${prev.dlg.split('\n')[0]}`) : prev.page ? pageName(prev.page) : prev.view !== prefs.view || state.page ? t(`nav.view.${prev.view}`) : '');
  b.title = prev ? t(where ? 'nav.backIn' : 'nav.back', {name: P(prev.focus).name, where}) : t('nav.noBack');
  for (const x of pageEl.querySelectorAll('[data-navback]')){ x.disabled = b.disabled; x.title = b.title; }
  $('#homeBtn').title = t('nav.home', {name: hp.name});
  const way = trailPath(), next = towardHome(), nb = $('#downBtn');
  let g = 1;
  $('#crumbs').innerHTML = way.map((id, i) => {
    if (i) g -= stepWord(way[i - 1], id).dl;
    const p = P(id), last = i === way.length - 1;
    return `<button data-go="${esc(id)}"${last ? ' aria-current="true"' : ''} title="${esc(p.name)}${lifespan(p) ? ', ' + esc(lifespan(p)) : ''}"><i>${genTag(g)}</i>${esc(last ? p.name : (p.given || p.name).split(' ')[0])}</button>`;
  }).join('<span aria-hidden="true">›</span>');
  nb.hidden = !next;
  if (next){
    const dl = stepWord(state.focus, next).dl, n = P(next);
    $('#downText').textContent = t(`nav.${dl > 0 ? 'down' : dl < 0 ? 'up' : 'over'}`, {name: (n.given || n.name).split(' ')[0]});
    nb.title = t('nav.toward', {name: n.name, home: hp.name}); nb.dataset.dl = dl;
  }
  $('#crumbs').scrollLeft = 1e6;
}

export function init() {
  addEventListener('pagehide', rememberView);
  addEventListener('popstate', e => {
    if (!D) return;
    const st = e.state;
    if (nav.closing){ nav.closing = false; if (st?.i !== nav.i) relink(); return; } // our own step out of a dialog; if something else came in between, that stays
    if (st && st.kn === nav.id && nav.list[st.i]){ clearTimeout(backTimer); restoreStep(st.i); return; }
    const l = readLink(location.hash.slice(1)); if (l) followLink(l, !!st); else relink(); // typed or pasted: one more step; from before a reload: the history begins again there
  });
  $('#backBtn').onclick = goBack;
  $('#homeBtn').onclick = overview;
  $('#downBtn').onclick = () => { const n = towardHome(); if (n) goTo(n); };
  $('#crumbs').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) goTo(b.dataset.go); });
  $('#crumbs').addEventListener('wheel', e => { e.preventDefault(); $('#crumbs').scrollLeft += e.deltaY || e.deltaX; }, {passive: false});
}
