import { EV, evName, isGod, isMaybe, isPtr, norm, parseDate, parseTree, sub, subNode } from '../data/gedcom.js';
import { D, F, P, childrenOf, fatherOf, lifespan, motherOf } from '../data/relations.js';
import { esc, pageEl, q, state } from '../ui/dom.js';
import { avatar } from '../ui/photos.js';
import { srcsOf } from '../ui/panel.js';
import { goTo } from '../ui/navigation.js';
import { hl } from '../ui/search.js';
import { toast } from '../ui/files.js';
import { ancestorsDist } from '../data/kinship.js';
import { byYear } from '../charts/lenses.js';
import { cap, listJoin, plink } from '../data/story.js';
import { download } from '../charts/export.js';
import { allEvents, birthOf, connected, countBy, deathOf, firstName, memo, openBrowse, plural, refreshPage, rowsHTML } from './pages.js';
import { BOOK, drawPeople, lightUp, listQ } from './browse.js';
import { ALIVE_MAX } from './share.js';
import { docsOf } from './documents.js';

/* =====================================================================
   Explorer — everything that is in the file: original records, full text, questions, and the file itself
   ===================================================================== */
const TAGN = { NAME: 'Name', GIVN: 'Given name', SURN: 'Surname', SPFX: 'Surname prefix', NPFX: 'Name prefix', NSFX: 'Name suffix', NICK: 'Nickname', SEX: 'Sex', FAMC: 'Child in family', FAMS: 'Partner in family', HUSB: 'Husband', WIFE: 'Wife', CHIL: 'Child', NCHI: 'Number of children', NMR: 'Number of marriages',
  NOTE: 'Note', SNOTE: 'Shared note', OBJE: 'Media', FILE: 'File', FORM: 'Format', SOUR: 'Source', PAGE: 'Page', QUAY: 'Certainty of evidence', DATA: 'Data', TEXT: 'Quoted text', AUTH: 'Author', PUBL: 'Publication', ABBR: 'Short title', REPO: 'Archive', CALN: 'Call number', DATE: 'Date', TIME: 'Time', PLAC: 'Place', MAP: 'Map', LATI: 'Latitude', LONG: 'Longitude', TYPE: 'Type', CAUS: 'Cause', AGE: 'Age', AGNC: 'Agency', ADDR: 'Address', ADR1: 'Address line 1', ADR2: 'Address line 2', ADR3: 'Address line 3', CITY: 'City', STAE: 'State', POST: 'Postcode', CTRY: 'Country', PHON: 'Phone', EMAIL: 'Email', WWW: 'Website', FAX: 'Fax', PEDI: 'Kind of parentage', STAT: 'Status', ASSO: 'Association', RELA: 'Relationship', ROLE: 'Role', PHRASE: 'In words', ALIA: 'Possibly the same person', REFN: 'Reference number', RIN: 'Record number', RFN: 'Permanent record number', AFN: 'Ancestral File number', UID: 'Unique id', _UID: 'Unique id', EXID: 'External id', CHAN: 'Last changed', CREA: 'Created', RESN: 'Restriction', SUBM: 'Submitter', SUBN: 'Submission', ANCI: 'Research interest: ancestors', DESI: 'Research interest: descendants', HEAD: 'File header', LANG: 'Language', IDNO: 'Identity number', SSN: 'Social security number', RESI: 'Residence', BAPL: 'LDS baptism', CONL: 'LDS confirmation', ENDL: 'LDS endowment', SLGC: 'LDS sealing to parents', SLGS: 'LDS sealing to spouse', TEMP: 'LDS temple', _FREL: 'Relation to father', _MREL: 'Relation to mother', _PRIM: 'Main picture', _MARNM: 'Married name', _FSFTID: 'FamilySearch id', _APID: 'Ancestry id', TITL: 'Title', HUSB_: '', TRAN: 'Translation', LABL: 'Label', CROP: 'Crop', MIME: 'File type', NO: 'Did not happen', INIL: 'LDS initiatory', SDATE: 'Sort date'};
const tagName = t => TAGN[t] || (EV[t] && evName(t)) || (t[0] === '_' ? cap(t.slice(1).toLowerCase().replace(/_/g, ' ')) : t);
export const rawIndex = () => memo('raw', () => { const by = new Map(), all = parseTree(state.text); for (const r of all) if (r.xref && !by.has(r.xref)) by.set(r.xref, r); return {all, by}; });
const famName = f => listJoin([f.husb, f.wife].filter(Boolean).map(id => P(id).name)) || 'unknown parents';
function rawValue(k){ // pointers become links to what they point at
  if (!isPtr(k.value)) return esc(k.value);
  const id = k.value.trim(), r = rawIndex().by.get(id);
  if (D.people.has(id)) return plink(P(id));
  if (D.families.has(id)) return esc(famName(F(id)));
  if (D.sources.has(id)) return `<button class="link" data-src="${esc(id)}">${esc(D.sources.get(id).title)}</button>`;
  return r ? esc(r.value || sub(r, 'NAME') || sub(r, 'TITL') || sub(r, 'FILE') || id) : `${esc(id)} <span class="missing">(not in the file)</span>`;
}
const rawTree = kids => kids && kids.length ? `<ul class="raw">${kids.map(k => `<li><code title="${esc(tagName(k.tag))}">${esc(k.tag)}</code><span><em>${esc(tagName(k.tag))}</em> ${rawValue(k)}</span>${rawTree(k.kids)}</li>`).join('')}</ul>` : '';
// what a record holds that no other part of the page shows
const SHOWN = {INDI: new Set(['NAME', 'SEX', 'FAMC', 'FAMS', 'NOTE', 'SNOTE', 'OBJE', 'SOUR', 'UID', '_UID', ...Object.keys(EV)]), FAM: new Set(['HUSB', 'WIFE', 'CHIL', 'NOTE', 'SNOTE', ...Object.keys(EV)]), EV: new Set(['TYPE', 'DATE', 'PLAC', 'CAUS', 'NOTE', 'SOUR', 'OBJE'])};
function extrasOf(rec, kind){
  const out = [], flat = k => [rawValue(k), ...(k.kids || []).map(c => `<small>${esc(tagName(c.tag))}:</small> ${flat(c)}`)].filter(x => x.trim()).join(' ');
  for (const k of rec?.kids || []){
    if (kind === 'INDI' && (isGod(k) || isMaybe(k))) continue;
    if (!SHOWN[kind].has(k.tag)) out.push({l: tagName(k.tag), h: flat(k)});
    else if (EV[k.tag]) for (const c of k.kids || []) if (!SHOWN.EV.has(c.tag) && !(kind === 'INDI' && isGod(c)) && !(c.tag === 'ADDR' && !subNode(k, 'PLAC'))) out.push({l: `${k.tag === 'EVEN' || k.tag === 'FACT' ? sub(k, 'TYPE') || tagName(k.tag) : tagName(k.tag)}: ${tagName(c.tag).toLowerCase()}`, h: flat(c)});
  }
  return out.filter(x => x.h);
}
export function recordHTML(p){
  const {by} = rawIndex(), rec = by.get(p.id), ex = [...extrasOf(rec, 'INDI'), ...p.fams.flatMap(id => extrasOf(by.get(id), 'FAM').map(x => ({...x, l: `Family, ${x.l[0].toLowerCase() + x.l.slice(1)}`})))];
  return `${ex.length ? `<dl class="exd">${ex.map(x => `<div><dt>${esc(x.l)}</dt><dd>${x.h}</dd></div>`).join('')}</dl>` : ''}
    <details class="rawd" data-rec="${esc(p.id)}"><summary>Everything recorded about ${esc(firstName(p))}, line by line</summary></details>${p.fams.map(id => `<details class="rawd" data-rec="${esc(id)}"><summary>Family record: ${esc(famName(F(id)))}</summary></details>`).join('')}`;
}

/* ---------- words anywhere in the file ---------- */
const textIndex = () => memo('text', () => {
  const out = [], add = (pid, what, text) => { if (text && text.trim() && P(pid)) out.push({pid, what, text: text.trim(), key: norm(text)}); };
  const events = (pid, es) => { for (const e of es){ add(pid, e.label, e.value); add(pid, `${e.label}, note`, e.note); add(pid, `${e.label}, cause`, e.cause); } };
  for (const p of D.people.values()){ events(p.id, p.events); p.notes.forEach(n => add(p.id, 'Note', n)); p.gods.forEach(g => { add(p.id, 'Godparent', [g.name, g.as].filter(Boolean).join(', ')); add(p.id, 'Godparent, note', g.note); }); p.media.forEach(m => add(p.id, 'Photo', m.title)); docsOf(p).forEach(m => { add(p.id, 'Document', m.title); add(p.id, 'Document, note', m.note); }); add(p.id, 'Record', p.id.replace(/@/g, '')); }
  for (const f of D.families.values()){ const pid = f.husb || f.wife || f.children[0]; if (pid){ events(pid, f.events); f.notes.forEach(n => add(pid, 'Family note', n)); } }
  for (const [id, r] of rawIndex().by){ const kind = D.people.has(id) ? 'INDI' : D.families.has(id) ? 'FAM' : null; if (!kind) continue; const pid = kind === 'INDI' ? id : F(id).husb || F(id).wife; if (!pid) continue;
    const walk = (k, l) => { if (!isPtr(k.value) && k.tag !== 'DATE' && k.tag !== 'TIME') add(pid, l, k.value); (k.kids || []).forEach(c => walk(c, l)); };
    for (const k of r.kids || []) if (!SHOWN[kind].has(k.tag) && !(kind === 'INDI' && isGod(k)) && k.tag !== 'CHAN' && k.tag !== 'CREA') walk(k, tagName(k.tag)); }
  return out;
});
const textHits = toks => toks.length && toks.join('').length > 2 ? textIndex().filter(x => toks.every(t => x.key.includes(t))) : [];
function snippet(x, toks){ const i = Math.max(0, x.key.indexOf(toks[0]) - 45), a = i ? x.text.indexOf(' ', i) + 1 || i : 0, t = x.text.slice(a, a + 150); return (a ? '… ' : '') + hl(t.replace(/\s+/g, ' '), toks) + (a + 150 < x.text.length ? ' …' : ''); }
export function searchText(toks, have){ // for the list under the search box
  const hs = textHits(toks), seen = new Set(have), out = [];
  for (const x of hs){ if (seen.has(x.pid)) continue; seen.add(x.pid); if (out.length < 3) out.push({name: P(x.pid).name, sub: `${x.what}: ${x.text.replace(/\s+/g, ' ').slice(0, 90)}`, icon: BOOK, open: () => goTo(x.pid)}); }
  if (hs.length > 3) out.push({name: `All ${hs.length.toLocaleString()} mentions of “${q.value.trim()}”`, sub: 'In notes, occupations, events and other text', icon: BOOK, open: (t => () => openBrowse('find', t))(q.value.trim())});
  return out;
}
export function findPage(text){
  const toks = norm(text).split(/[\s,]+/).filter(Boolean), hs = textHits(toks);
  return `<h1>“${esc(text)}”</h1><p class="lead">${hs.length ? `${plural(hs.length, 'mention')} for ${plural(new Set(hs.map(x => x.pid)).size, 'person', 'people')}` : 'No mentions'} in notes, occupations, events and other text.</p>
    <div class="rows fx">${rowsHTML(hs, x => { const p = P(x.pid); return `<button class="row s-${p.sex}" data-go="${esc(p.id)}">${avatar(p, 'sm')}<span class="a"><b>${esc(p.name)}</b><small>${esc(lifespan(p) || 'no dates')}</small></span><span class="fx-t"><small>${esc(x.what)}</small>${snippet(x, toks)}</span></button>`; })}</div>`;
}

/* ---------- questions about people ---------- */
export const ASK0 = {from: '', to: '', place: '', word: '', has: '', rel: '', miss: ''}, ask = {...ASK0}; export let askD = null;
const RELS = {'': 'Any relation', anc: 'Ancestors of the home person', desc: 'Descendants of the home person', blood: 'Blood relatives of the home person', none: 'Not connected to the home person'};
const MISS = {'': 'Nothing in particular', born: 'A birth date', place: 'A birthplace', died: 'A death date', parents: 'Any parent', source: 'Any source', photo: 'A photo'};
// who has which kind of line in their own or their family's record
const tagIndex = () => memo('tags', () => {
  const m = new Map(), add = (t, pid) => (m.get(t) || m.set(t, new Set()).get(t)).add(pid);
  for (const [id, r] of rawIndex().by){ const who = D.people.has(id) ? [id] : D.families.has(id) ? [F(id).husb, F(id).wife].filter(Boolean) : []; if (!who.length) continue; const walk = k => { for (const w of who) add(k.tag, w); (k.kids || []).forEach(walk); }; (r.kids || []).forEach(walk); }
  return m;
});
const relatives = rel => memo(`rel:${rel}:${state.home}`, () => {
  const out = new Set(), flood = (start, next) => { const g = [...start]; g.forEach(x => out.add(x)); while (g.length) for (const id of next(g.pop())) if (!out.has(id)){ out.add(id); g.push(id); } }, kids = id => childrenOf(P(id)).map(c => c.id);
  if (rel === 'anc'){ for (const id of ancestorsDist(state.home).keys()) out.add(id); out.delete(state.home); }
  else if (rel === 'desc'){ flood([state.home], kids); out.delete(state.home); }
  else if (rel === 'blood'){ flood([state.home, ...ancestorsDist(state.home).keys()], kids); out.delete(state.home); }
  else { const inside = connected(state.home); for (const id of D.people.keys()) if (!inside.has(id)) out.add(id); }
  return out;
});
export const asked = () => Object.keys(ask).filter(k => ask[k]).length;
export function askFilter(){
  const a = +ask.from || -Infinity, b = +ask.to || Infinity, pl = norm(ask.place.trim()), w = norm(ask.word).split(/\s+/).filter(Boolean), rel = ask.rel && relatives(ask.rel), tag = ask.has && (tagIndex().get(ask.has) || new Set()), words = w.length && new Set(textHitsAny(w).map(x => x.pid));
  const placed = pl && new Set(allEvents().filter(x => x.e.place && norm(x.e.place).includes(pl)).flatMap(x => [x.pid, x.pid2]));
  const miss = {born: p => !birthOf(p), place: p => !p.birth?.place, died: p => !deathOf(p) && (p.deceased || (byYear(p) || 0) < new Date().getFullYear() - ALIVE_MAX), parents: p => !fatherOf(p) && !motherOf(p), source: p => !srcsOf(p).length, photo: p => !p.media.length}[ask.miss];
  return p => { if (ask.from || ask.to){ const y = byYear(p); if (!y || y < a || y > b) return false; } return (!rel || rel.has(p.id)) && (!tag || tag.has(p.id)) && (!words || words.has(p.id)) && (!placed || placed.has(p.id)) && (!miss || miss(p)); };
}
const textHitsAny = toks => textIndex().filter(x => toks.every(t => x.key.includes(t)));
export function askHTML(){
  const opt = (o, v) => Object.entries(o).map(([k, l]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(l)}</option>`).join('');
  const tags = [...tagIndex()].filter(([t]) => (EV[t] && t !== 'EVEN' && t !== 'FACT') || ['ASSO', 'NOTE', 'OBJE', 'NICK', 'PEDI', '_MARNM'].includes(t) || t === ask.has).map(([t, s]) => [t, `${tagName(t)} (${s.size.toLocaleString()})`]).sort((a, b) => a[1].localeCompare(b[1]));
  return `<details class="ask"${asked() ? ' open' : ''}><summary>More filters</summary><div class="ask-g">
      <label>Born from<input data-ask="from" inputmode="numeric" maxlength="4" value="${esc(ask.from)}" placeholder="1800"></label><label>to<input data-ask="to" inputmode="numeric" maxlength="4" value="${esc(ask.to)}" placeholder="1850"></label>
      <label>Something happened in<input data-ask="place" value="${esc(ask.place)}" placeholder="Town, region or country"></label><label>Occupation, note or other text<input data-ask="word" value="${esc(ask.word)}" placeholder="farmer"></label>
      <label>Has<select data-ask="has"><option value="">Anything</option>${opt(Object.fromEntries(tags), ask.has)}</select></label><label>Is missing<select data-ask="miss">${opt(MISS, ask.miss)}</select></label><label class="wide">Relation<select data-ask="rel">${opt(RELS, ask.rel)}</select></label></div></details>
    <div class="ask-a"><button class="btn sm" data-found="show">Highlight in chart</button><button class="btn sm" data-found="csv">Save list as CSV</button><button class="btn sm" data-found="clear">Clear filters</button></div>`;
}
export let found = [];
export function csvBlob(rows){ const cell = v => { let t = String(v ?? ''); if (/^[=+\-@]/.test(t)) t = "'" + t; return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }; return new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n')], {type: 'text/csv'}); }

/* ---------- the file itself ---------- */
export function filePage(){
  const {all} = rawIndex(), head = all.find(r => r.tag === 'HEAD') || {kids: []}, src = subNode(head, 'SOUR') || {value: '', kids: []}, subm = all.find(r => r.tag === 'SUBM'), ps = [...D.people.values()], n = ps.length || 1;
  const facts = [['Made with', [sub(src, 'NAME') || src.value, sub(src, 'VERS')].filter(Boolean).join(' ')], ['Saved on', [parseDate(sub(head, 'DATE'))?.text, sub(subNode(head, 'DATE') || {}, 'TIME')].filter(Boolean).join(', ')], ['Compiled by', subm && [sub(subm, 'NAME').replace(/\//g, ''), sub(subm, 'EMAIL') || sub(subm, 'EMAI')].filter(Boolean).join(', ')], ['GEDCOM version', sub(subNode(head, 'GEDC') || {}, 'VERS')], ['Text encoding', sub(head, 'CHAR')], ['Language', sub(head, 'LANG')], ['Copyright', sub(head, 'COPR')], ['Note', isPtr(sub(head, 'NOTE')) ? rawIndex().by.get(sub(head, 'NOTE'))?.value : sub(head, 'NOTE')]].filter(x => x[1]);
  const gone = p => p.deceased || (byYear(p) || 0) < new Date().getFullYear() - ALIVE_MAX, dead = ps.filter(gone), full = [['Birth date', ps, p => birthOf(p), 'born'], ['Birthplace', ps, p => p.birth?.place, 'place'], ['Death date', dead, p => deathOf(p), 'died'], ['At least one parent', ps, p => fatherOf(p) || motherOf(p), 'parents'], ['Sources', ps, p => srcsOf(p).length, 'source'], ['Photos', ps, p => p.media.length, 'photo']];
  const recs = countBy(all.map(r => ['HEAD', 'TRLR'].includes(r.tag) ? null : r.tag)), RN = {INDI: ['person', 'people'], FAM: ['family', 'families'], SOUR: ['source'], NOTE: ['shared note'], SNOTE: ['shared note'], OBJE: ['media file'], REPO: ['archive'], SUBM: ['submitter'], SUBN: ['submission'], _PLAC: ['place record'], _PLAC_DEFN: ['place record'], _LOC: ['place record']};
  const count = new Map(); for (const r of all) if (r.tag === 'INDI' || r.tag === 'FAM') for (const k of r.kids || []) count.set(k.tag, (count.get(k.tag) || 0) + 1);
  const known = t => SHOWN.INDI.has(t) || SHOWN.FAM.has(t), tags = [...count].sort((a, b) => b[1] - a[1]), row = ([t, c]) => `<button class="row" data-tag="${esc(t)}"><code>${esc(t)}</code><span class="a"><b>${esc(tagName(t))}</b></span><span class="b">${plural(c, 'line')}</span></button>`;
  const odd = tags.filter(x => !known(x[0]));
  return `<h1>${esc(state.fileName)}</h1><p class="lead">${recs.map(([t, c]) => plural(c, ...(RN[t] || [`${esc(tagName(t))} record`]))).join(', ')}.</p>
    <dl class="exd">${facts.map(([l, v]) => `<div><dt>${l}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    <div class="pa" style="margin:22px 0 0"><button class="btn" data-act="checks">Research checks</button><button class="btn" data-act="stats">Statistics</button><button class="btn" data-act="compare">Compare with another file…</button><button class="btn" data-act="share">Share safely…</button></div>
    <h2>How complete is it?</h2><p class="hint">Choose a line to see who is missing it.</p><div class="cmp">${full.map(([l, set, f, k]) => { const c = set.filter(f).length, v = set.length ? c / set.length : 0; return `<button data-missing="${k}"><span>${l}</span><i><u style="width:${(v * 100).toFixed(1)}%"></u></i><b>${v > 0 && v < .01 ? '<1' : v < 1 && v > .99 ? '>99' : Math.round(v * 100)}%</b><small>${(set.length - c).toLocaleString()} missing</small></button>`; }).join('')}</div>
    <div class="two even"><div><h2>What is recorded</h2><p class="hint">The lines in people’s and families’ records. Choose one to see who has it.</p><div class="rows">${tags.filter(x => known(x[0])).map(row).join('')}</div></div>
      <div><h2>Less common lines</h2><p class="hint">${odd.length ? 'Kindred does not use these in charts and stories. You find them on each profile under “In the file”.' : 'None. Everything in this file has a place in Kindred.'}</p><div class="rows">${odd.map(row).join('')}</div></div></div>`;
}

// other modules change these through here: imports are read-only
export const setAskD = (v) => (askD = v);
export const setFound = (v) => (found = v);

export function init() {
  pageEl.addEventListener('toggle', e => { const d = e.target; if (d.dataset?.rec && d.open && d.children.length === 1) d.insertAdjacentHTML('beforeend', rawTree(rawIndex().by.get(d.dataset.rec)?.kids) || '<p class="missing">Nothing recorded.</p>'); }, true);
  pageEl.addEventListener('input', e => { const k = e.target.dataset.ask; if (!k) return; ask[k] = e.target.value; drawPeople(); });
  pageEl.addEventListener('click', async e => {
    if (e.target.closest('[data-tag],[data-missing]')) askD = D;
    const t = e.target.closest('[data-tag]'); if (t){ Object.assign(ask, ASK0, {has: t.dataset.tag}); listQ.people = listQ.only = ''; openBrowse('people'); return; }
    const m = e.target.closest('[data-missing]'); if (m){ Object.assign(ask, ASK0, {miss: m.dataset.missing}); listQ.people = listQ.only = ''; openBrowse('people'); return; }
    const b = e.target.closest('[data-found]'); if (!b) return;
    if (b.dataset.found === 'clear'){ Object.assign(ask, ASK0); listQ.people = listQ.only = ''; refreshPage(); return; }
    if (!found.length){ toast('No one matches'); return; }
    if (b.dataset.found === 'show'){
      const ids = found.map(p => p.id);
      lightUp(ids, `${plural(ids.length, 'person', 'people')} found`);
      return;
    }
    const rows = [['Name', 'Sex', 'Born', 'Birthplace', 'Died', 'Place of death', 'Occupation', 'Father', 'Mother', 'Record'], ...found.map(p => [p.name, p.sex, birthOf(p)?.text, p.birth?.place, deathOf(p)?.text, p.death?.place, p.events.filter(x => x.tag === 'OCCU').map(x => x.value).join('; '), fatherOf(p)?.name, motherOf(p)?.name, p.id.replace(/@/g, '')])];
    if (await download(csvBlob(rows), 'People.csv')) toast(`Saved ${plural(found.length, 'person', 'people')}`);
  });
}
