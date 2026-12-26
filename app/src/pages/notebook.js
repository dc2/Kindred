import { num, t } from '../i18n.js';
import { parseTree, sub, subNode } from '../data/gedcom.js';
import { D, P, lifespan } from '../data/relations.js';
import { $, ls, pageEl, state } from '../ui/dom.js';
import { step } from '../ui/steps.js';
import { toast } from '../ui/files.js';
import { download } from '../charts/export.js';
import { openProfile, refreshPage } from './pages.js';
import { gedText } from './share.js';
import { csvBlob } from './explorer.js';

/* =====================================================================
   Notebook — your own notes, kept in this browser, with a way back into a GEDCOM file
   ===================================================================== */
const NOTE_AT = 'kindred.notes.', book2 = {D: null, list: [], warned: false}, drafts = new Map(); let noteEdit = null, noteGone = null; // what is being edited (its key) and what was just deleted
export function loadNotes(){
  if (book2.D === D) return book2.list; book2.D = D; book2.list = []; drafts.clear(); noteEdit = noteGone = null;
  let l = ls.get(NOTE_AT + state.fileKey, null);
  if (!l){ // a newer copy of the same file: take the notes along
    let best = null; try { for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (k.startsWith(NOTE_AT + state.fileName + ':') && /^\d+$/.test(k.slice((NOTE_AT + state.fileName + ':').length))){ const v = ls.get(k, []), at = Math.max(0, ...v.map(n => n.at)); if (v.length && (!best || at > best.at)) best = {v, at}; } } } catch (e) {}
    if (best){
      const by = new Map(); for (const p of D.people.values()){ const k = p.name + '|' + lifespan(p); by.set(k, by.has(k) ? null : p); }
      l = best.v.map(n => { const at = n.id && P(n.id)?.name === n.name ? P(n.id) : null, same = at && lifespan(at) === n.life ? at : by.get(n.name + '|' + n.life) || at; /* numbers may have moved on to a namesake */ return {...n, id: same ? same.id : null}; }).filter(n => !(n.id && P(n.id).notes.some(x => x.trim() === n.t))); // those already written into the file are done with
      book2.list = l; if (l.length) saveNotes();
    }
  }
  return book2.list = Array.isArray(l) ? l : [];
}
function saveNotes(){
  try { localStorage.setItem(NOTE_AT + state.fileKey, JSON.stringify(book2.list)); return true; }
  catch (e){ if (!book2.warned) toast(t('notes.notKept')); book2.warned = true; return false; }
}
function changeNotes(fn){ // another tab may have written in the meantime
  loadNotes(); if (!book2.warned){ const v = ls.get(NOTE_AT + state.fileKey, null); if (Array.isArray(v)) book2.list = v; } book2.list = fn(book2.list); saveNotes();
}
export const notesOf = id => loadNotes().filter(n => n.id === id);
export const draftOf = id => drafts.get(id) || '', isEdited = n => noteEdit === n.k, justDeleted = () => !!noteGone && noteGone.D === D;
export function openNote(id){ openProfile(id); requestAnimationFrame(() => { const s = $('#sec-mine'); if (s){ s.scrollIntoView(); $('#noteNew')?.focus({preventScroll: true}); } }); }
export function openNotes(){ if (D) step(() => { state.page = {k: 'notes'}; }); }
function gedWithNotes(){ // the same records, with each note added to its person
  const recs = parseTree(state.text), by = new Map(); for (const n of loadNotes()) if (n.id) (by.get(n.id) || by.set(n.id, []).get(n.id)).push(n); let v7 = false, count = 0; const done = new Set();
  const out = recs.map(r => {
    if (r.tag === 'HEAD'){ v7 = sub(subNode(r, 'GEDC') || {}, 'VERS').startsWith('7'); if (v7) return r; const kids = (r.kids || []).filter(k => k.tag !== 'CHAR'); return {...r, kids: [...kids, {tag: 'CHAR', value: 'UTF-8', xref: null, kids: null}]}; }
    const l = r.tag === 'INDI' && !done.has(r.xref) && by.get(r.xref); if (!l) return r; done.add(r.xref); count += l.length; return {...r, kids: [...(r.kids || []), ...l.map(n => ({tag: 'NOTE', value: n.t, xref: null, kids: null}))]};
  });
  return {text: gedText(out, v7), count};
}

export function init() {
  pageEl.addEventListener('input', e => { if (e.target.id === 'noteNew') drafts.set(e.target.dataset.who, e.target.value); });
  pageEl.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.matches('#noteNew,[data-notetext]')){ e.preventDefault(); e.target.parentElement.querySelector('[data-note=add],[data-note=keep]').click(); } });
  pageEl.addEventListener('click', async e => {
    const w = e.target.closest('[data-notefor]'); if (w){ openNote(w.dataset.notefor); return; }
    const b = e.target.closest('[data-note]'); if (!b) return; const a = b.dataset.note, k = b.dataset.k, clean = x => x.replace(/\r\n?/g, '\n').trim();
    if (a === 'add'){ const id = b.dataset.who, text = clean($('#noteNew').value), p = P(id); if (!text){ $('#noteNew').focus(); return; } changeNotes(l => [...l, {k: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), id, name: p.name, life: lifespan(p), t: text, at: Date.now(), done: false}]); drafts.delete(id); }
    else if (a === 'keep'){ const text = clean(pageEl.querySelector(`[data-notetext="${k}"]`).value); if (!text) return; changeNotes(l => l.map(n => n.k === k ? {...n, t: text, at: Date.now()} : n)); noteEdit = null; }
    else if (a === 'done') changeNotes(l => l.map(n => n.k === k ? {...n, done: !n.done} : n));
    else if (a === 'edit') noteEdit = k; else if (a === 'cancel') noteEdit = null;
    else if (a === 'drop'){ const n = loadNotes().find(x => x.k === k); changeNotes(l => l.filter(x => x.k !== k)); noteGone = {D, n}; refreshPage(); return; }
    else if (a === 'undo'){ const n = noteGone.n; noteGone = null; changeNotes(l => [...l.filter(x => x.k !== n.k), n].sort((x, y) => x.at - y.at)); }
    else if (a === 'first'){ openNote(state.focus); return; }
    else if (a === 'csv'){ const rows = [['person', 'life', 'note', 'written', 'done', 'record'].map(x => t(`notes.col.${x}`)), ...loadNotes().map(n => [n.name, n.life, n.t, new Date(n.at).toISOString().slice(0, 10), n.done ? t('notes.yes') : '', (n.id || '').replace(/@/g, '')])]; if (await download(csvBlob(rows), `${t('notes.fileName')}.csv`)) toast(t('notes.saved', {n: num(rows.length - 1)}, rows.length - 1)); return; }
    else if (a === 'ged'){ const r = gedWithNotes(), name = state.fileName.replace(/\.(ged|gedcom|txt)$/i, '') + `${t('notes.gedName')}.ged`; if (await download(new Blob([r.text], {type: 'text/plain'}), name)) toast(t('notes.savedGed', {name, n: num(r.count)}, r.count)); return; }
    noteGone = null; refreshPage(); if (a === 'edit') pageEl.querySelector(`[data-notetext="${k}"]`)?.focus({preventScroll: true});
  });
}
