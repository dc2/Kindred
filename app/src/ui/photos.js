import { t } from '../i18n.js';
import { IMG_EXT } from '../data/gedcom.js';
import { initials } from '../data/relations.js';
import { esc, prefs } from './dom.js';
import { crestMini } from '../pages/crest.js';

/* ---------- photos ---------- */
// The pictures of the linked folder. A file is only ever looked up in this list, so nothing outside the folder can be reached, whatever a GEDCOM file says.
export const pics = {by: new Map(), hit: new Map(), n: 0, name: '', wait: null}; // by: file name -> [{path, f, url}]; wait: a remembered folder the browser wants to ask about first
export const picPath = t => t.normalize('NFC').toLowerCase().split(/[\\/]+/).filter(x => x && x !== '.' && x !== '..');
export const unpercent = t => { try { return decodeURIComponent(t); } catch (e) { return t; } };
export function clearPics(){ for (const l of pics.by.values()) for (const x of l) if (x.url) URL.revokeObjectURL(x.url); pics.by = new Map(); pics.hit = new Map(); pics.n = 0; pics.name = ''; pics.wait = null; }
export function addPic(path, f){ const p = picPath(path), k = p.at(-1); (pics.by.get(k) || pics.by.set(k, []).get(k)).push({path: p, f}); pics.n++; }
export function findPic(file){ // the one whose path agrees furthest from the end; two that agree equally well are no answer
  if (pics.hit.has(file)) return pics.hit.get(file);
  let best = null, top = 0;
  for (const t of new Set([file, unpercent(file)])){
    const p = picPath(t);
    for (const x of pics.by.get(p.at(-1)) || []){ let n = 1; while (n < p.length && n < x.path.length && p.at(-1 - n) === x.path.at(-1 - n)) n++; if (n > top){ top = n; best = x; } else if (n === top && x !== best) best = null; }
    if (best) break;
  }
  pics.hit.set(file, best); return best;
}
export function mediaURL(file){
  if (/^(https?:|data:|blob:)/i.test(file)) return file;
  const x = findPic(file); return x ? x.url ||= URL.createObjectURL(x.f) : null;
}
export const isImage = m => IMG_EXT.test(m.file) || /^data:image/.test(m.file);
export function picHint(n){
  const files = t('common.files', n), link = pics.wait ? t('docs.allow', {folder: pics.wait.name}) : t(pics.n ? 'docs.linkOther' : 'docs.link');
  return `<p class="missing">${esc(pics.n ? t('docs.notFound', {files, folder: pics.name}) : t('docs.notLinked', {files}))} <button class="link" data-act="pics">${esc(link)}</button></p>`;
}
function photoOf(p){
  const imgs = p.media.filter(isImage);
  imgs.sort((a, b) => (b.prim ? 1 : 0) - (a.prim ? 1 : 0));
  for (const m of imgs){ const u = mediaURL(m.file); if (u) return u; }
  return null;
}
export function avatarInner(p){
  const u = photoOf(p);
  return u ? `<img src="${esc(u)}" alt="" loading="lazy" draggable="false">` : prefs.crests ? crestMini(p) : esc(initials(p).toUpperCase());
}
export const avatar = (p, cls = '') => `<span class="av ${cls}">${avatarInner(p)}</span>`;
