import { reactive } from 'vue';
import { D, P, surnameOf } from '../data/relations.js';
import { findPic, isImage } from '../ui/photos.js';
import { state } from '../ui/dom.js';
import { step } from '../ui/steps.js';
import { docsOf } from './documents.js';
import { memo, stayPut } from './pages.js';

/* =====================================================================
   Wall of documents: every scan of the file at once, in a column for each family it says something about
   ===================================================================== */
export const allDocs = () => memo('allDocs', () => {
  const m = new Map();
  for (const p of D.people.values()) for (const d of docsOf(p)){ let x = m.get(d.file); if (!x) m.set(d.file, x = {file: d.file, title: d.title, uses: [], who: []}); x.who.push(p.id); for (const u of d.uses) if (!x.uses.some(o => o.what === u.what && o.date === u.date && o.src === u.src)) x.uses.push(u); }
  for (const x of m.values()){ x.year = Math.min(...x.uses.map(u => u.date?.y).filter(Boolean)); if (x.year === Infinity) x.year = null; }
  return [...m.values()].sort((a, b) => (a.year ?? 9e9) - (b.year ?? 9e9));
});
// a marriage record stands with both families. people: how many there are, sourced: how many of them have a document
export const docFamilies = () => memo('docFamilies', () => {
  const m = new Map(), of = p => m.get(surnameOf(p)) || (m.set(surnameOf(p), {name: surnameOf(p), docs: [], people: 0, sourced: 0}), m.get(surnameOf(p)));
  for (const p of D.people.values()){ const f = of(p); f.people++; if (docsOf(p).length) f.sourced++; }
  for (const d of allDocs()) for (const f of new Set(d.who.map(id => of(P(id))))) f.docs.push(d);
  return [...m.values()].sort((a, b) => b.docs.length - a.docs.length || b.people - a.people);
});
export function openDocs(tab = null){ if (!D) return; if (state.page?.k === 'docs') stayPut(() => { state.page = {k: 'docs', tab}; }); else step(() => { state.page = {k: 'docs', tab}; }); }

export const docSort = reactive({k: 'year', dir: 1}); // how the list is sorted, kept for Back

/* Small pictures: scans are large, so each is read once, made small and kept as that. A few at a time, only what is in sight. */
const TW = 104, thumbs = reactive(new Map()), thumbQ = []; let thumbJobs = 0;
export const thumbOf = d => { const x = isImage(d) && findPic(d.file); return x ? thumbs.get(x) : undefined; };
export const lost = d => isImage(d) && !findPic(d.file);
export function wantThumb(d){ const x = isImage(d) && findPic(d.file); if (x && !thumbs.has(x) && !thumbQ.includes(x)){ thumbQ.push(x); nextThumb(); } }
async function nextThumb(){
  if (thumbJobs >= 3 || !thumbQ.length) return; thumbJobs++; const x = thumbQ.shift();
  try {
    const b = await createImageBitmap(x.f, {resizeWidth: TW, resizeQuality: 'medium'}), c = document.createElement('canvas'); c.width = TW; c.height = Math.min(b.height, TW * 1.4); c.getContext('2d').drawImage(b, 0, 0); b.close();
    thumbs.set(x, c.toDataURL('image/jpeg', .8));
  } catch (e) { thumbs.set(x, ''); } // not a picture the browser can read: stays a sheet of paper
  thumbJobs--; nextThumb();
}
export const thumbsBusy = () => thumbJobs + thumbQ.length;
