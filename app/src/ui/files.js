import { num, t } from '../i18n.js';
import { syncWeak } from '../data/weak.js';
import { IMG_EXT, buildData, decode, parseTree } from '../data/gedcom.js';
import { D, setD } from '../data/relations.js';
import { autoExpansion } from '../charts/layout.js';
import { $, app, dlg, ls, prefs, stage, state } from './dom.js';
import { addPic, clearPics, findPic, isImage, picPath, pics, unpercent } from './photos.js';
import { genHead, rail } from '../charts/tree.js';
import { clearPanel, renderPanel, setPanel } from './panel.js';
import { followLink, nav, readLink, recallFile, rememberView, resetNav, restoreCam } from './steps.js';
import { buildTokens, clearLayers, goTo, render, shows } from './navigation.js';
import { ancestorsDist } from '../data/kinship.js';
import { setLensCache } from '../charts/lenses.js';
import { setTT } from '../charts/timetravel.js';
import { refreshPage } from '../pages/pages.js';
import { setCmp } from '../pages/compare.js';
import { drawDoc } from '../pages/documents.js';

/* ---------- files ---------- */
export const idb = {
  open(){ return new Promise((res, rej) => { const r = indexedDB.open('kindred', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
  async run(mode, fn){ try { const db = await this.open(); return await new Promise((res, rej) => { const tx = db.transaction('files', mode); const r = fn(tx.objectStore('files')); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); }); } catch (e) { return null; } },
  put(v){ return this.run('readwrite', s => s.put(v, 'last')); },
  get(){ return this.run('readonly', s => s.get('last')); },
  del(){ return this.run('readwrite', s => s.delete('last')); },
  putDir(name, dir){ return this.run('readwrite', s => s.put(dir, 'pics:' + name)); },
  getDir(name){ return this.run('readonly', s => s.get('pics:' + name)); },
};
let busyTimer = 0;
export function busy(text){ clearTimeout(busyTimer); if (text == null){ $('#busy').hidden = true; return; } $('#busyText').textContent = text; busyTimer = setTimeout(() => { $('#busy').hidden = false; }, 120); }
let toastTimer = 0;
export function toast(msg){ const el = $('#toast'); el.textContent = msg; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => el.hidden = true, 4200); }
export const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
export const fmtBytes = n => n < 1024 * 1024 ? Math.round(n / 1024) + ' KB' : num(n / 1048576, {minimumFractionDigits: 1, maximumFractionDigits: 1}) + ' MB';

export function nameFile(){ $('#fileName').textContent = state.fileName; $('#fileCount').textContent = t('files.people', {n: num(D.people.size)}, D.people.size); }
export async function loadText(text, name, opts = {}){
  busy(t('files.building', {name}));
  await frame();
  let data;
  try { data = buildData(parseTree(text), prefs.weak); }
  catch (e){ busy(null); toast(t('files.unreadable', {why: e.message})); return false; }
  if (!data.people.size){ busy(null); toast(t('files.nobody')); return false; }
  const link = D ? null : location.hash.slice(1); rememberView(); setD(data); setCmp(null); state.page = null;
  if (state.fileName !== name) clearPics();
  state.text = text; state.fileName = name; state.fileKey = name + ':' + text.length;
  buildTokens();
  if (opts.save !== false && text.length < 80e6) idb.put({name, text});
  const recalled = recallFile();
  const l = link ? readLink(link) : null, fromHash = l?.focus; if (l?.view) prefs.view = l.view;
  const saved = ls.get('kindred.focus.' + state.fileKey, null);
  state.focus = fromHash || (saved && D.people.has(saved) ? saved : D.home);
  const savedRoot = ls.get('kindred.root.' + state.fileKey, null);
  state.root = l?.root || (savedRoot && D.people.has(savedRoot) ? savedRoot : state.focus);
  const savedHome = ls.get('kindred.home.' + state.fileKey, null);
  state.home = savedHome && D.people.has(savedHome) ? savedHome : D.home;
  nav.i = -1; nav.list = [];
  if (!savedRoot && fromHash && !l.root && ancestorsDist(state.home).has(fromHash)) state.root = state.home;
  state.exp = autoExpansion(state.root);
  if (recalled?.exp && recalled.root === state.root){ const set = a => new Set((a || []).filter(id => D.people.has(id))); state.exp = {up: set(recalled.exp.up), down: set(recalled.exp.down), sib: set(recalled.exp.sib)}; }
  nameFile();
  for (const id of ['fileChip', 'browseBtn', 'statsBtn', 'searchBox', 'viewSeg', 'panelBtn', 'zoomCtl', 'lensBox', 'trail']) $('#' + id).hidden = false;
  $('#welcome').hidden = true; syncWeak();
  setLensCache(null); state.hl = null; state.tt = null;
  clearLayers();
  setPanel(prefs.panel && innerWidth > 720);
  nav.deep = 1; // opening a file is where the history starts, not a step in it
  try { render({initial: true}); if (!shows(state.focus)) goTo(state.focus); restoreCam(); renderPanel(); } finally { nav.deep = 0; }
  if (l) followLink(l, true); else resetNav();
  busy(null);
  recallPics();
  return true;
}
async function loadFile(file){
  if (!file) return;
  busy(t('files.reading', {name: file.name, size: fmtBytes(file.size)}));
  try { const text = decode(await file.arrayBuffer()); await loadText(text, file.name); }
  catch (e){ busy(null); toast(t('files.cannotOpen', {why: e.message})); }
}
export function closeFile(){
  setCmp(null); clearPanel();
  rememberView();
  setD(null); state.text = ''; state.focus = null; state.page = null; resetNav();
  idb.del();
  state.hl = null; setLensCache(null); clearLayers(); setTT(false);
  stage.classList.remove('dimmed'); rail.hidden = genHead.hidden = true;
  for (const id of ['fileChip', 'browseBtn', 'statsBtn', 'searchBox', 'viewSeg', 'panelBtn', 'zoomCtl', 'genTree', 'genFan', 'genTime', 'genPed', 'genFilm', 'filmHud', 'lensBox', 'legend', 'hlPill']) $('#' + id).hidden = true;
  app.classList.add('no-panel');
  $('#welcome').hidden = false;
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
}
export function loadSample(){ loadText($('#sample-ged').textContent.trim(), 'Lindqvist sample family.ged'); }

const allMedia = () => [...[...D.people.values()].flatMap(p => [...p.media, ...p.docs, ...p.events.flatMap(e => e.docs)]), ...[...D.families.values()].flatMap(f => f.events.flatMap(e => e.docs))];
function showPics(quiet){
  if (!quiet){ const fs = new Set(allMedia().filter(m => isImage(m) && !/^(https?|data|blob):/i.test(m.file)).map(m => m.file)), n = [...fs].filter(findPic).length; toast(fs.size ? t('files.picsFound', {n: num(n), all: num(fs.size), folder: pics.name}, fs.size) : t('files.noPics')); }
  render({instant: true}); renderPanel(); refreshPage(); if (dlg.open && state.dlg?.startsWith('doc\n')) drawDoc();
}
export async function choosePics(){
  if (!window.showDirectoryPicker){ $('#dirIn').click(); return; }
  let dir; try { dir = await showDirectoryPicker({id: 'kindred-pics', mode: 'read'}); } catch (e) { if (e.name !== 'AbortError') $('#dirIn').click(); return; } // not allowed inside a frame
  if (!D) return; idb.putDir(state.fileName, dir); await usePics(dir);
}
async function usePics(dir, quiet){
  const d = D, want = new Set(allMedia().filter(isImage).flatMap(m => [m.file, unpercent(m.file)]).map(x => picPath(x).at(-1))), found = [];
  const walk = async (h, path, deep) => { for await (const [name, x] of h.entries()){ if (name[0] === '.') continue; if (x.kind === 'directory'){ if (deep < 12) await walk(x, `${path}/${name}`, deep + 1); } else if (want.has(picPath(name)[0])) found.push([`${path}/${name}`, await x.getFile()]); } };
  if (!quiet) busy(t('files.picsLooking', {folder: dir.name}));
  try { await walk(dir, dir.name, 0); } catch (e) { if (D === d && !quiet) toast(t('files.folderUnreadable', {why: e.message})); return; } finally { if (!quiet) busy(null); }
  if (D !== d) return; // another file was opened meanwhile
  clearPics(); pics.name = dir.name; for (const [path, f] of found) addPic(path, f);
  showPics(quiet);
}
async function recallPics(){ // the folder linked last time, if the browser still allows it; else a button asks
  const d = D, dir = await idb.getDir(state.fileName); if (!dir || D !== d) return;
  let ok = ''; try { ok = await dir.queryPermission({mode: 'read'}); } catch (e) { return; }
  if (D !== d) return; if (ok === 'granted') await usePics(dir, true); else if (ok === 'prompt' && !pics.n){ pics.wait = dir; showPics(true); }
}
export async function allowPics(){
  const dir = pics.wait; if (!dir){ choosePics(); return; }
  let ok = ''; try { ok = await dir.requestPermission({mode: 'read'}); } catch (e) {}
  if (ok === 'granted') await usePics(dir); else toast(t('files.picsHidden'));
}
let dragDepth = 0;

export function init() {
  $('#fileIn').addEventListener('change', e => { loadFile(e.target.files[0]); e.target.value = ''; });
  /* The folder with the pictures. Where the browser can remember a folder (Chromium), it is kept per file name and only what the file mentions is opened;
     elsewhere it is chosen again each time. Either way only read. */
  $('#dirIn').addEventListener('change', e => {
    const fs = [...e.target.files].filter(f => IMG_EXT.test(f.name)); e.target.value = '';
    if (!D || !fs.length) { if (D) toast(t('files.folderEmpty')); return; }
    clearPics(); pics.name = fs[0].webkitRelativePath.split('/')[0]; for (const f of fs) addPic(f.webkitRelativePath || f.name, f);
    showPics();
  });
  addEventListener('dragenter', e => { if ([...e.dataTransfer.types].includes('Files')){ dragDepth++; $('#drop').hidden = false; } });
  addEventListener('dragleave', () => { if (--dragDepth <= 0){ dragDepth = 0; $('#drop').hidden = true; } });
  addEventListener('dragover', e => e.preventDefault());
  addEventListener('drop', e => { e.preventDefault(); dragDepth = 0; $('#drop').hidden = true; const f = e.dataTransfer.files[0]; if (f) loadFile(f); });
}
