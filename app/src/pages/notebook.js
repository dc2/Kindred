import { md } from '../data/markdown.js';
import { parseTree, sub, subNode } from '../data/gedcom.js';
import { D, P, lifespan } from '../data/relations.js';
import { $, esc, ls, pageEl, state } from '../ui/dom.js';
import { step } from '../ui/steps.js';
import { toast } from '../ui/files.js';
import { download } from '../charts/export.js';
import { openProfile, plural, refreshPage } from './pages.js';
import { gedText } from './share.js';
import { pageFrame } from './book.js';
import { csvBlob } from './explorer.js';

/* =====================================================================
   Notebook — your own notes, kept in this browser, with a way back into a GEDCOM file
   ===================================================================== */
const NOTE_AT = 'kindred.notes.', book2 = {D: null, list: [], warned: false}, drafts = new Map(); let noteEdit = null, noteGone = null;
function loadNotes(){
  if (book2.D === D) return book2.list; book2.D = D; book2.list = []; drafts.clear(); noteEdit = noteGone = null;
  let l = ls.get(NOTE_AT + state.fileKey, null);
  if (!l){ // a newer copy of the same file: take the notes along
    let best = null; try { for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (k.startsWith(NOTE_AT + state.fileName + ':') && /^\d+$/.test(k.slice((NOTE_AT + state.fileName + ':').length))){ const v = ls.get(k, []), at = Math.max(0, ...v.map(n => n.at)); if (v.length && (!best || at > best.at)) best = {v, at}; } } } catch (e) {}
    if (best){
      const by = new Map(); for (const p of D.people.values()){ const k = p.name + '|' + lifespan(p); by.set(k, by.has(k) ? null : p); }
      l = best.v.map(n => { const at = n.id && P(n.id)?.name === n.name ? P(n.id) : null, same = at && lifespan(at) === n.life ? at : by.get(n.name + '|' + n.life) || at; /* numbers may have moved on to a namesake */ return {...n, id: same ? same.id : null}; }).filter(n => !(n.id && P(n.id).notes.some(t => t.trim() === n.t))); // those already written into the file are done with
      book2.list = l; if (l.length) saveNotes();
    }
  }
  return book2.list = Array.isArray(l) ? l : [];
}
function saveNotes(){
  try { localStorage.setItem(NOTE_AT + state.fileKey, JSON.stringify(book2.list)); return true; }
  catch (e){ if (!book2.warned) toast('This browser does not keep notes. Save them from the Notebook before you leave.'); book2.warned = true; return false; }
}
function changeNotes(fn){ // another tab may have written in the meantime
  loadNotes(); if (!book2.warned){ const v = ls.get(NOTE_AT + state.fileKey, null); if (Array.isArray(v)) book2.list = v; } book2.list = fn(book2.list); saveNotes();
}
const notesOf = id => loadNotes().filter(n => n.id === id);
function noteHTML(n, full){
  if (noteGone?.n.k === n.k) return '';
  const p = n.id && P(n.id), when = new Date(n.at).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'}), head = full ? `<h3>${p ? `<button class="link" data-profile="${esc(p.id)}">${esc(p.name)}</button>` : esc(n.name)} <small class="hint">${esc(p ? lifespan(p) : n.life || '')}</small></h3>` : '';
  if (noteEdit === n.k) return `<article class="mynote">${head}<textarea data-notetext="${n.k}" aria-label="Edit note" maxlength="20000">${esc(n.t)}</textarea><footer><button class="btn sm primary" data-note="keep" data-k="${n.k}">Save</button><button class="btn sm" data-note="cancel" data-k="${n.k}">Cancel</button></footer></article>`;
  return `<article class="mynote${n.done ? ' done' : ''}">${head}<div class="md">${md(n.t)}</div><footer><span>${when}</span><button class="link" data-note="done" data-k="${n.k}">${n.done ? 'Not done yet' : 'Mark as done'}</button><button class="link" data-note="edit" data-k="${n.k}">Edit</button><button class="link" data-note="drop" data-k="${n.k}">Delete</button></footer></article>`;
}
const goneHTML = () => noteGone && noteGone.D === D ? '<p class="missing" role="status">Note deleted. <button class="link" data-note="undo">Undo</button></p>' : '';
export const mineHTML = p => `${goneHTML()}${notesOf(p.id).map(n => noteHTML(n)).join('')}<div class="nadd"><textarea id="noteNew" data-who="${esc(p.id)}" maxlength="20000" placeholder="What to check next, what someone told you…" aria-label="New note about ${esc(p.name)}">${esc(drafts.get(p.id) || '')}</textarea><button class="btn sm" data-note="add" data-who="${esc(p.id)}">Add note</button></div>`;
export function openNote(id){ openProfile(id); requestAnimationFrame(() => { const s = $('#sec-mine'); if (s){ s.scrollIntoView(); $('#noteNew')?.focus({preventScroll: true}); } }); }
export function openNotes(){ if (D) step(() => { state.page = {k: 'notes'}; }); }
export function notesHTML(){
  const l = [...loadNotes()].sort((a, b) => !!a.done - !!b.done || b.at - a.at), open = l.filter(n => !n.done).length, inFile = l.filter(n => n.id).length;
  return pageFrame('Notebook', `<div class="wrap body"><h1>Notebook</h1><p class="lead">${l.length ? `${plural(l.length, 'note')} of your own, ${open.toLocaleString()} still open.` : 'Your own notes about anyone in this file.'}</p>${l.length ? `<div class="pa" style="margin-bottom:18px"><button class="btn" data-note="ged"${inFile ? '' : ' disabled'}>Save a GEDCOM copy with these notes</button><button class="btn" data-note="csv">Save as list (CSV)</button></div>` : `<p>Open a profile, or right-click someone and choose “Write a note”.</p><p><button class="btn" data-note="first">Write about ${esc(P(state.focus).name)}</button></p>`}
    ${goneHTML()}${l.map(n => noteHTML(n, true)).join('')}<p class="hint">Notes are kept in this browser only and your file is not changed. They come along when you open a newer copy with the same file name. Clearing the browser’s data deletes them, so save a copy now and then.</p></div>`);
}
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
    const b = e.target.closest('[data-note]'); if (!b) return; const a = b.dataset.note, k = b.dataset.k, clean = t => t.replace(/\r\n?/g, '\n').trim();
    if (a === 'add'){ const id = b.dataset.who, t = clean($('#noteNew').value), p = P(id); if (!t){ $('#noteNew').focus(); return; } changeNotes(l => [...l, {k: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), id, name: p.name, life: lifespan(p), t, at: Date.now(), done: false}]); drafts.delete(id); }
    else if (a === 'keep'){ const t = clean(pageEl.querySelector(`[data-notetext="${k}"]`).value); if (!t) return; changeNotes(l => l.map(n => n.k === k ? {...n, t, at: Date.now()} : n)); noteEdit = null; }
    else if (a === 'done') changeNotes(l => l.map(n => n.k === k ? {...n, done: !n.done} : n));
    else if (a === 'edit') noteEdit = k; else if (a === 'cancel') noteEdit = null;
    else if (a === 'drop'){ const n = loadNotes().find(x => x.k === k); changeNotes(l => l.filter(x => x.k !== k)); noteGone = {D, n}; refreshPage(); return; }
    else if (a === 'undo'){ const n = noteGone.n; noteGone = null; changeNotes(l => [...l.filter(x => x.k !== n.k), n].sort((x, y) => x.at - y.at)); }
    else if (a === 'first'){ openNote(state.focus); return; }
    else if (a === 'csv'){ const rows = [['Person', 'Life', 'Note', 'Written', 'Done', 'Record'], ...loadNotes().map(n => [n.name, n.life, n.t, new Date(n.at).toISOString().slice(0, 10), n.done ? 'yes' : '', (n.id || '').replace(/@/g, '')])]; if (await download(csvBlob(rows), 'Notes.csv')) toast(`Saved ${plural(rows.length - 1, 'note')}`); return; }
    else if (a === 'ged'){ const r = gedWithNotes(), name = state.fileName.replace(/\.(ged|gedcom|txt)$/i, '') + ' (with notes).ged'; if (await download(new Blob([r.text], {type: 'text/plain'}), name)) toast(`Saved ${name} with ${plural(r.count, 'note')}`); return; }
    noteGone = null; refreshPage(); if (a === 'edit') pageEl.querySelector(`[data-notetext="${k}"]`)?.focus({preventScroll: true});
  });
}
