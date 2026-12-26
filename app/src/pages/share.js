import { isPtr, norm, parseTree, sub, subNode } from '../data/gedcom.js';
import { D, P } from '../data/relations.js';
import { $, dlg, state } from '../ui/dom.js';
import { rowHTML } from '../ui/panel.js';
import { openDialog } from '../ui/dialogs.js';
import { loadText, toast } from '../ui/files.js';
import { byYear } from '../charts/lenses.js';
import { download } from '../charts/export.js';
import { birthOf, deathOf, placeKey, plural } from './pages.js';

/* =====================================================================
   Safe sharing — a copy of the file without the details of living people
   ===================================================================== */
export const ALIVE_MAX = 110;
// Anyone not shown to have died counts as living, unless dates in the file make it impossible.
export function livingPeople(NOW = new Date().getFullYear()){
  const latest = new Map(), cut = NOW - ALIVE_MAX; // latest possible birth year
  const cap = (id, y) => { if (y != null && y < (latest.get(id) ?? Infinity)){ latest.set(id, y); return true; } return false; };
  const sure = d => d && d.y != null && d.qual !== 'after' && d.qual !== 'from' && d.qual !== '?' ? d.y : null; // no later than about this year
  for (const p of D.people.values()){
    for (const e of p.events) if (e.date){ const y = e.date.qual === 'range' ? Math.max(e.date.y, ...(e.date.text.match(/\d{3,4}/g) || []).map(Number)) : sure(e.date); cap(p.id, y); }
    if (byYear(p) && !['before', 'after', 'range', '?'].includes(birthOf(p).qual)) cap(p.id, byYear(p));
  }
  for (const f of D.families.values()) for (const id of [f.husb, f.wife]) if (id){ const y = sure(f.marriage?.date); if (y != null) cap(id, y - 12); }
  // a parent is at least 12 years older than a child; a child is born by the year after either parent's death
  for (let again = true, i = 0; again && i < 60; i++){
    again = false;
    for (const f of D.families.values()) for (const c of f.children) for (const id of [f.husb, f.wife]) if (id){ const y = latest.get(c); if (y != null && cap(id, y - 12)) again = true; const d = sure(deathOf(P(id))); if (d != null && !P(c).famc.some(x => x.id === f.id && x.pedi && x.pedi !== 'birth') && cap(c, d + 1)) again = true; }
  }
  return new Set([...D.people.values()].filter(p => !p.deceased && (latest.get(p.id) ?? Infinity) > cut).map(p => p.id));
}
// does a text name one of these people?
export function namesIn(living){
  // names to look for in free text: the first given name together with the surname
  const names = new Map();
  for (const id of living) for (const n of P(id).names){ const g = norm(n.given).split(/[\s.]+/)[0], s = norm(n.surname); if (g && s) (names.get(g) || names.set(g, new Set()).get(g)).add(s); }
  return t => { const x = norm(t); if (!names.size || !x) return false; for (const w of new Set(x.split(/[^\p{L}\p{N}]+/u))) if (names.has(w)) for (const s of names.get(w)) if (new RegExp(`(^|[^\\p{L}])${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'u').test(x)) return true; return false; };
}
const PRIVATE_TAGS = new Set(['NOTE', 'SNOTE', 'OBJE', 'TEXT']);
function safeCopy({mode = 'mask', notes = false} = {}){
  const recs = parseTree(state.text), living = livingPeople(), gone = new Set(), stats = {living: living.size, notes: 0, named: 0};
  const mentions = namesIn(living);
  const leaf = (tag, value) => ({tag, value, xref: null, kids: null}), ptr = k => isPtr(k.value) ? k.value.trim() : null, pub = new Set();
  const members = r => r.kids?.filter(k => ['HUSB', 'WIFE', 'CHIL'].includes(k.tag) && ptr(k)) || [];
  if (mode === 'drop'){ for (const id of living) gone.add(id);
    for (const r of recs) if (r.tag === 'FAM'){ const m = members(r), left = m.filter(k => !living.has(ptr(k))); if (m.length > left.length && left.length < 2) gone.add(r.xref); } }
  for (const r of recs) if (r.xref && (r.tag === 'SUBM' || r.tag === 'SUBN' || (!notes && PRIVATE_TAGS.has(r.tag)))) gone.add(r.xref);
  // shared notes and media that name a living person
  if (notes) for (const r of recs) if (r.xref && PRIVATE_TAGS.has(r.tag)){ const all = n => n.value + ' ' + (n.kids || []).map(all).join(' '); if (mentions(all(r))){ gone.add(r.xref); stats.named++; } }
  const clean = (k, inName) => {
    if (ptr(k) && gone.has(ptr(k))) return null;
    if (ptr(k) && living.has(ptr(k))) return leaf(k.tag, k.value.trim()); // the link only, not what is said about it
    if (!notes && PRIVATE_TAGS.has(k.tag)){ stats.notes++; return null; }
    if (['SUBM', 'SUBN', 'ANCI', 'DESI'].includes(k.tag)) return null;
    if (!inName && k.tag !== 'NAME' && k.tag !== 'PLAC' && !ptr(k) && k.value && mentions(k.value)){ stats.named++; return null; }
    const kids = k.kids && k.kids.map(c => clean(c, inName || k.tag === 'NAME')).filter(Boolean);
    if (k.tag === 'ASSO' && ptr(k) === '@VOID@' && !subNode({kids}, 'PHRASE')) return null; // nothing left of a bare name
    return {...k, kids};
  };
  const out = [];
  for (const r of recs){
    if (r.xref && gone.has(r.xref)) continue;
    if (r.tag === 'HEAD'){
      const v7 = sub(subNode(r, 'GEDC') || {}, 'VERS').startsWith('7'); stats.v7 = v7;
      const kids = [leaf('SOUR', 'KINDRED'), ...(r.kids || []).filter(k => ['GEDC', 'LANG', 'SCHMA'].includes(k.tag) || (/^_(ROOT|HOME|HOMEPERSON)$/.test(k.tag) && !gone.has(k.value.trim())))];
      if (!v7) kids.push(leaf('SUBM', '@KSUBM@'), leaf('CHAR', 'UTF-8'));
      out.push({...r, kids}); if (!v7) out.push({tag: 'SUBM', xref: '@KSUBM@', value: '', kids: [leaf('NAME', 'Not shared')]});
    } else if (r.tag === 'INDI' && living.has(r.xref)){
      const keep = (r.kids || []).filter(k => k.tag === 'SEX' || ((k.tag === 'FAMC' || k.tag === 'FAMS') && ptr(k))).map(k => leaf(k.tag, k.value.trim()));
      out.push({...r, kids: [leaf('NAME', 'Living //'), ...keep]});
    } else if (r.tag === 'FAM' && members(r).some(k => k.tag !== 'CHIL' && living.has(ptr(k))))
      out.push({...r, kids: members(r).filter(k => !gone.has(ptr(k))).map(k => leaf(k.tag, k.value.trim()))});
    else if (r.tag === 'SOUR' && r.xref){ // keep the source so that citations still lead somewhere
      const c = clean({...r, value: ''}); if (!sub(c, 'TITL') && sub(r, 'TITL')) c.kids = [leaf('TITL', 'Private source'), ...(c.kids || [])]; out.push(c);
    } else { const c = clean(r, r.tag === 'TRLR'); if (c) out.push(c); }
  }
  const isPl = r => ['_PLAC', '_PLAC_DEFN', '_LOC'].includes(r.tag), used = new Set(), see = k => { if (k.tag === 'PLAC') used.add(placeKey(k.value)); if (ptr(k)) used.add(ptr(k)); (k.kids || []).forEach(see); };
  for (const r of out) if (!isPl(r)) see(r);
  const kept = out.filter(r => !isPl(r) || used.has(r.xref) || used.has(placeKey(r.tag === '_PLAC' ? r.value : sub(r, r.tag === '_LOC' ? 'NAME' : 'PLAC') || ''))); out.length = 0; for (const r of kept) out.push(r);
  return {text: gedText(out, stats.v7), living, stats};
}
export function gedText(recs, v7){ // records back to GEDCOM lines
  const lines = [], max = v7 ? Infinity : 200;
  const put = (lvl, k) => {
    const parts = String(k.value).split('\n');
    parts.forEach((t, i) => {
      let tag = i ? 'CONT' : k.tag, l = i ? lvl + 1 : lvl, head = i || !k.xref ? '' : k.xref + ' ';
      for (;;){
        let cut = t.length; // break long lines inside a word: spaces at either end tend to get lost
        if (cut > max){ cut = max; while (cut > 1 && (t[cut - 1] === ' ' || t[cut] === ' ' || /[\uDC00-\uDFFF]/.test(t[cut]))) cut--; }
        lines.push(`${l} ${head}${tag}${cut ? ' ' + t.slice(0, cut) : ''}`);
        t = t.slice(cut); if (!t) break; tag = 'CONC'; l = lvl + 1; head = '';
      }
    });
    for (const c of k.kids || []) put(lvl + 1, c);
  };
  for (const r of recs) put(0, r);
  return '\ufeff' + lines.join('\r\n') + '\r\n';
}
export function openShare(){
  const ids = [...livingPeople()], ps = ids.map(P).sort((a, b) => (byYear(a) || 9e9) - (byYear(b) || 9e9)), unsure = ps.filter(p => !byYear(p)).length;
  openDialog(`<h2>Share safely</h2>
    <p class="missing" style="margin-top:-8px">Make a copy of your GEDCOM file without the details of living people. Your own file stays as it is.</p>
    <div class="kpis share"><div class="kpi"><b>${ps.length.toLocaleString()}</b><span>treated as living</span></div><div class="kpi"><b>${(D.people.size - ps.length).toLocaleString()}</b><span>shared in full</span></div></div>
    <p>Anyone without a recorded death counts as living, unless dates in the file show they would be over ${ALIVE_MAX}.${unsure ? ` ${plural(unsure, 'person', 'people')} without a birth year ${unsure === 1 ? 'is' : 'are'} included to be safe.` : ''}</p>
    ${ps.length ? `<details><summary>Who is treated as living</summary><div>${ps.slice(0, 300).map(p => rowHTML(p)).join('')}${ps.length > 300 ? `<p class="missing">and ${ps.length - 300} more</p>` : ''}</div></details>` : ''}
    <fieldset class="ex-size"><legend>Living people</legend><label><input type="radio" name="shm" value="mask" checked><b>Show as “Living”</b><span>Names, dates and everything else removed; their place in the tree and their sex stay.</span></label><label><input type="radio" name="shm" value="drop"><b>Leave them out</b><span>As if they were not in the file.</span></label></fieldset>
    <label class="chk"><input type="checkbox" id="shNotes" checked><span><b>Also leave out all notes, quoted text and photo links</b><br>Recommended. If you keep them, only passages with a living person’s first name and surname are removed; nicknames and descriptions like “her youngest son” are not recognised.</span></label>
    <p class="missing">The name and address of whoever made the file are always removed. Read the copy through before you pass it on.</p>
    <div class="acts2 ex-acts"><button class="btn" data-sh="look">Open the copy here</button><button class="btn primary" data-sh="save">Download safe copy</button></div>`, '', 'share');
  const box = $('#dlgBody');
  box.querySelector('.ex-acts').addEventListener('click', async e => {
    const b = e.target.closest('[data-sh]'); if (!b) return;
    const r = safeCopy({mode: box.querySelector('[name=shm]:checked').value, notes: !$('#shNotes').checked}), name = state.fileName.replace(/\.(ged|gedcom|txt)$/i, '') + ' (safe copy).ged';
    if (b.dataset.sh === 'look'){ dlg.close(); await loadText(r.text.slice(1), name, {save: false}); toast('This is the safe copy. Open your own file again to go on with it.'); return; }
    if (await download(new Blob([r.text], {type: 'text/plain'}), name)) toast(`Saved ${name}`);
  });
}
