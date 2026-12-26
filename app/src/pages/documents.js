import { nextTick, shallowRef } from 'vue';
import DocDialog from '../components/DocDialog.vue';
import { D, P } from '../data/relations.js';
import { $, dlg, esc, state } from '../ui/dom.js';
import { isImage, mediaURL, picHint, unpercent } from '../ui/photos.js';
import { hideTip } from '../charts/fan.js';
import { lifeItems } from '../ui/panel.js';
import { code, nav, relink, step } from '../ui/steps.js';
import { openDialog } from '../ui/dialogs.js';
import { plural } from './pages.js';

/* =====================================================================
   Documents — scans of the records behind an event, opened one at a time
   ===================================================================== */
const DOC_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/></svg>';
const fileBase = f => unpercent(f).split(/[\\/]/).pop();
// everything documented about someone, each picture once, with all it is evidence for
export function docsOf(p){
  const m = new Map(), add = (x, e) => { let d = m.get(x.file); if (!d) m.set(x.file, d = {file: x.file, title: x.title, note: x.note, uses: []}); const what = e ? e.label : ''; if (!d.uses.some(u => u.what === what && u.src === (x.src || '') && u.date === e?.date)) d.uses.push({what, date: e?.date, src: x.src || '', quay: x.quay || ''}); };
  for (const e of lifeItems(p)) for (const x of e.minor ? [] : e.docs || []) add(x, e);
  for (const x of p.docs) add(x);
  return [...m.values()];
}
export const useText = u => [u.what, u.date?.text].filter(Boolean).join(', ');
export function docName(d){ // many programs put the file name in the title; what it is about says more
  const f = fileBase(d.file), stem = f.replace(/\.\w+$/, ''), u = d.uses?.find(u => u.what);
  return d.title && d.title !== f && d.title !== stem ? d.title : u ? useText(u) : stem.replace(/[-_]+/g, ' ');
}
export const docBtn = (p, docs) => { const n = new Set(docs.map(d => d.file)).size; return `<button class="cite dc" data-doc="${code(docs[0].file)}" data-who="${esc(p.id)}" title="${plural(n, 'document')}" aria-label="Open ${plural(n, 'document')}">${DOC_IC}${n > 1 ? n : ''}</button>`; };
export function docsHTML(p, docs){
  const miss = docs.filter(d => isImage(d) && !mediaURL(d.file)).length;
  return `<div class="docs">${docs.map(d => { const t = docName(d), sub = [...new Set(d.uses.flatMap(u => [useText(u), u.src]))].filter(x => x && x !== t).join(' · '); return `<button data-doc="${code(d.file)}" data-who="${esc(p.id)}" title="${esc(t)}">${DOC_IC}<span><b>${esc(t)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span></button>`; }).join('')}</div>${miss ? picHint(miss) : ''}`;
}
const docNow = () => { const [, id, c] = state.dlg.split('\n'), p = P(id), all = docsOf(p); return {p, all, i: Math.max(0, all.findIndex(d => code(d.file) === c))}; };
export const docView = shallowRef(null); // the document in the viewer; drawn makes the picture start afresh
export function drawDoc(){ docView.value = {...docNow(), drawn: (docView.value?.drawn || 0) + 1}; }
export function openDoc(id, c){ if (!docsOf(P(id)).length) return; step(() => { state.dlg = `doc\n${id}\n${c}`; drawDoc(); openDialog(DocDialog, 'docv', state.dlg); }); }
function docBy(n){ // another one of the same person: the same step
  const {p, all, i} = docNow(), d = all[i + n]; if (!d) return;
  state.dlg = `doc\n${p.id}\n${code(d.file)}`; const s = nav.list[nav.i]; if (s?.dlg) s.dlg = state.dlg; relink();
  drawDoc(); nextTick(() => $(`[data-docby="${n}"]:not(:disabled)`)?.focus());
}
export function zoomDoc(e){ // between the whole page and its real size, keeping what was clicked under the pointer
  const box = $('.dv-pic'), img = box?.querySelector('img'); if (!img || !img.naturalWidth) return;
  const a = img.getBoundingClientRect(), b = box.getBoundingClientRect(), fx = e ? (e.clientX - a.left) / a.width : .5, fy = e ? (e.clientY - a.top) / a.height : .5, x = e ? e.clientX - b.left : b.width / 2, y = e ? e.clientY - b.top : b.height / 2;
  if (box.classList.toggle('full')){ img.style.width = Math.max(img.naturalWidth, a.width * 2) + 'px'; box.scrollLeft = img.offsetLeft + fx * img.offsetWidth - x; box.scrollTop = img.offsetTop + fy * img.offsetHeight - y; } else img.style.width = '';
}
let docDrag = null;

export function init() {
  dlg.addEventListener('pointerdown', e => { const box = e.target.closest('.dv-pic.full'); docDrag = box && e.button === 0 && e.pointerType === 'mouse' ? {box, x: e.clientX, y: e.clientY, l: box.scrollLeft, t: box.scrollTop, far: false} : null; });
  addEventListener('pointermove', e => { const g = docDrag; if (!g || !e.buttons) return; if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 4) g.far = true; g.box.scrollLeft = g.l + g.x - e.clientX; g.box.scrollTop = g.t + g.y - e.clientY; });
  dlg.addEventListener('click', e => {
    const b = e.target.closest('[data-docby]'); if (b) docBy(+b.dataset.docby);
    else if (e.target.closest('.dv-pic img')){ if (!docDrag?.far) zoomDoc(e); docDrag = null; }
    else if (e.target.closest('.dv-side [data-src]')) dlg.close();
  });
  dlg.addEventListener('keydown', e => { if (!state.dlg?.startsWith('doc\n') || e.altKey || e.ctrlKey || e.metaKey) return; const n = {ArrowLeft: -1, ArrowRight: 1}[e.key]; if (n && !$('.dv-pic.full')){ e.preventDefault(); docBy(n); } });
  document.addEventListener('click', e => { const b = D && e.target.closest('[data-doc]'); if (b){ hideTip(); openDoc(b.dataset.who, b.dataset.doc); } });
}
