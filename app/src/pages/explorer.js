import { reactive } from 'vue';
import { i18n, lang, num, t } from '../i18n.js';
import { EV, evName, isGod, isMaybe, isPtr, norm, parseDate, parseTree, sub, subNode } from '../data/gedcom.js';
import { D, F, P, childrenOf, fatherOf, motherOf } from '../data/relations.js';
import { pageEl, q, state } from '../ui/dom.js';
import { srcsOf } from '../ui/panel.js';
import { goTo } from '../ui/navigation.js';
import { hl } from '../ui/search.js';
import { toast } from '../ui/files.js';
import { ancestorsDist } from '../data/kinship.js';
import { byYear } from '../charts/lenses.js';
import { cap, listJoin } from '../data/story.js';
import { download } from '../charts/export.js';
import { allEvents, birthOf, connected, countBy, deathOf, memo, openBrowse, refreshPage } from './pages.js';
import { BOOK, lightUp, listQ } from './browse.js';
import { ALIVE_MAX } from './share.js';
import { docsOf } from './documents.js';

/* =====================================================================
   Explorer — everything that is in the file: original records, full text, questions, and the file itself
   ===================================================================== */
export const tagName = tag => i18n.global.te(`explorer.tag.${tag}`) ? t(`explorer.tag.${tag}`) : EV[tag] ? evName(tag) : tag[0] === '_' ? cap(tag.slice(1).toLowerCase().replace(/_/g, ' ')) : tag;
export const rawIndex = () => memo('raw', () => { const by = new Map(), all = parseTree(state.text); for (const r of all) if (r.xref && !by.has(r.xref)) by.set(r.xref, r); return {all, by}; });
export const famName = f => listJoin([f.husb, f.wife].filter(Boolean).map(id => P(id).name)) || t('explorer.unknownParents');
export function pointed(k){ // what a pointer points at: a person, a source, or a text; lost when it is not in the file
  const id = k.value.trim(), r = rawIndex().by.get(id);
  if (D.people.has(id)) return {p: P(id)};
  if (D.sources.has(id)) return {src: id, text: D.sources.get(id).title};
  return D.families.has(id) ? {text: famName(F(id))} : r ? {text: r.value || sub(r, 'NAME') || sub(r, 'TITL') || sub(r, 'FILE') || id} : {text: id, lost: true};
}
// what a record holds that no other part of the page shows
const SHOWN = {INDI: new Set(['NAME', 'SEX', 'FAMC', 'FAMS', 'NOTE', 'SNOTE', 'OBJE', 'SOUR', 'UID', '_UID', ...Object.keys(EV)]), FAM: new Set(['HUSB', 'WIFE', 'CHIL', 'NOTE', 'SNOTE', ...Object.keys(EV)]), EV: new Set(['TYPE', 'DATE', 'PLAC', 'CAUS', 'NOTE', 'SOUR', 'OBJE'])};
const midSentence = label => lang() === 'de' ? label : label.toLowerCase(); // a name of a line within a sentence
function extrasOf(rec, kind){
  const out = [];
  for (const k of rec?.kids || []){
    if (kind === 'INDI' && (isGod(k) || isMaybe(k))) continue;
    if (!SHOWN[kind].has(k.tag)) out.push({l: tagName(k.tag), k});
    else if (EV[k.tag]) for (const c of k.kids || []) if (!SHOWN.EV.has(c.tag) && !(kind === 'INDI' && isGod(c)) && !(c.tag === 'ADDR' && !subNode(k, 'PLAC'))) out.push({l: t('explorer.line', {event: k.tag === 'EVEN' || k.tag === 'FACT' ? sub(k, 'TYPE') || tagName(k.tag) : tagName(k.tag), what: midSentence(tagName(c.tag))}), k: c});
  }
  return out.filter(x => x.k.value.trim() || x.k.kids);
}
export function extrasFor(p){ // in the person's own record and in those of their families
  const {by} = rawIndex(); return [...extrasOf(by.get(p.id), 'INDI'), ...p.fams.flatMap(id => extrasOf(by.get(id), 'FAM').map(x => ({...x, l: t('explorer.ofFamily', {what: midSentence(x.l[0]) + x.l.slice(1)})})))];
}

/* ---------- words anywhere in the file ---------- */
const textIndex = () => memo('text', () => {
  const out = [], add = (pid, what, text) => { if (text && text.trim() && P(pid)) out.push({pid, what, text: text.trim(), key: norm(text)}); };
  const events = (pid, es) => { for (const e of es){ add(pid, e.label, e.value); add(pid, t('search.note', {what: e.label}), e.note); add(pid, t('search.cause', {what: e.label}), e.cause); } };
  for (const p of D.people.values()){ events(p.id, p.events); p.notes.forEach(n => add(p.id, t('search.what.note'), n)); p.gods.forEach(g => { add(p.id, t('search.what.god'), [g.name, g.as].filter(Boolean).join(', ')); add(p.id, t('search.note', {what: t('search.what.god')}), g.note); }); p.media.forEach(m => add(p.id, t('search.what.photo'), m.title)); docsOf(p).forEach(m => { add(p.id, t('search.what.doc'), m.title); add(p.id, t('search.note', {what: t('search.what.doc')}), m.note); }); add(p.id, t('search.what.record'), p.id.replace(/@/g, '')); }
  for (const f of D.families.values()){ const pid = f.husb || f.wife || f.children[0]; if (pid){ events(pid, f.events); f.notes.forEach(n => add(pid, t('search.what.family'), n)); } }
  for (const [id, r] of rawIndex().by){ const kind = D.people.has(id) ? 'INDI' : D.families.has(id) ? 'FAM' : null; if (!kind) continue; const pid = kind === 'INDI' ? id : F(id).husb || F(id).wife; if (!pid) continue;
    const walk = (k, l) => { if (!isPtr(k.value) && k.tag !== 'DATE' && k.tag !== 'TIME') add(pid, l, k.value); (k.kids || []).forEach(c => walk(c, l)); };
    for (const k of r.kids || []) if (!SHOWN[kind].has(k.tag) && !(kind === 'INDI' && isGod(k)) && k.tag !== 'CHAN' && k.tag !== 'CREA') walk(k, tagName(k.tag)); }
  return out;
});
export const textHits = toks => toks.length && toks.join('').length > 2 ? textIndex().filter(x => toks.every(t => x.key.includes(t))) : [];
export function snippet(x, toks){ const i = Math.max(0, x.key.indexOf(toks[0]) - 45), a = i ? x.text.indexOf(' ', i) + 1 || i : 0, t = x.text.slice(a, a + 150); return (a ? '… ' : '') + hl(t.replace(/\s+/g, ' '), toks) + (a + 150 < x.text.length ? ' …' : ''); }
export function searchText(toks, have){ // for the list under the search box
  const hs = textHits(toks), seen = new Set(have), out = [];
  for (const x of hs){ if (seen.has(x.pid)) continue; seen.add(x.pid); if (out.length < 3) out.push({name: P(x.pid).name, sub: t('search.hit', {what: x.what, text: x.text.replace(/\s+/g, ' ').slice(0, 90)}), icon: BOOK, open: () => goTo(x.pid)}); }
  if (hs.length > 3) out.push({name: t('search.all', {n: num(hs.length), text: q.value.trim()}), sub: t('search.allHint'), icon: BOOK, open: (text => () => openBrowse('find', text))(q.value.trim())});
  return out;
}
/* ---------- questions about people ---------- */
export const ASK0 = {from: '', to: '', place: '', word: '', has: '', rel: '', miss: ''}, ask = reactive({...ASK0}); export let askD = null;
export const rels = () => ['', 'anc', 'desc', 'blood', 'none'].map(v => [v, t(`explorer.rel.${v || 'any'}`)]);
export const lacks = () => ['', 'born', 'place', 'died', 'parents', 'source', 'photo'].map(v => [v, t(`explorer.miss.${v || 'none'}`)]);
export const hasTags = () => [...tagIndex()].filter(([tag]) => (EV[tag] && tag !== 'EVEN' && tag !== 'FACT') || ['ASSO', 'NOTE', 'OBJE', 'NICK', 'PEDI', '_MARNM'].includes(tag) || tag === ask.has).map(([tag, s]) => [tag, t('explorer.hasTag', {tag: tagName(tag), n: num(s.size)})]).sort((a, b) => a[1].localeCompare(b[1]));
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
export let found = [];
export function csvBlob(rows){ const cell = v => { let t = String(v ?? ''); if (/^[=+\-@]/.test(t)) t = "'" + t; return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }; return new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n')], {type: 'text/csv'}); }

/* ---------- the file itself ---------- */
export function fileFacts(){ // what the head of the file says about it
  const {all, by} = rawIndex(), head = all.find(r => r.tag === 'HEAD') || {kids: []}, src = subNode(head, 'SOUR') || {value: '', kids: []}, subm = all.find(r => r.tag === 'SUBM'), note = sub(head, 'NOTE');
  return [['source', [sub(src, 'NAME') || src.value, sub(src, 'VERS')].filter(Boolean).join(' ')], ['date', [parseDate(sub(head, 'DATE'))?.text, sub(subNode(head, 'DATE') || {}, 'TIME')].filter(Boolean).join(', ')], ['by', subm && [sub(subm, 'NAME').replace(/\//g, ''), sub(subm, 'EMAIL') || sub(subm, 'EMAI')].filter(Boolean).join(', ')],
    ['version', sub(subNode(head, 'GEDC') || {}, 'VERS')], ['charset', sub(head, 'CHAR')], ['lang', sub(head, 'LANG')], ['copyright', sub(head, 'COPR')], ['note', isPtr(note) ? by.get(note)?.value : note]].filter(x => x[1]);
}
export function fileRecords(){ // how many records of each kind
  const PLACE = ['_PLAC', '_PLAC_DEFN', '_LOC'], kind = tag => tag === 'SNOTE' ? 'NOTE' : PLACE.includes(tag) ? 'place' : i18n.global.te(`explorer.rec.${tag}`) ? tag : 'other';
  return countBy(rawIndex().all.map(r => ['HEAD', 'TRLR'].includes(r.tag) ? null : r.tag)).map(([tag, n]) => t(`explorer.rec.${kind(tag)}`, {n: num(n), tag: tagName(tag)}, n)).join(', ');
}
export function fullness(){ // k: what may be missing (also the filter for it), of how many people, how many have it
  const ps = [...D.people.values()], dead = ps.filter(p => p.deceased || (byYear(p) || 0) < new Date().getFullYear() - ALIVE_MAX);
  return [['born', ps, p => birthOf(p)], ['place', ps, p => p.birth?.place], ['died', dead, p => deathOf(p)], ['parents', ps, p => fatherOf(p) || motherOf(p)], ['source', ps, p => srcsOf(p).length], ['photo', ps, p => p.media.length]]
    .map(([k, set, has]) => { const n = set.filter(has).length, v = set.length ? n / set.length : 0; return {k, v, pct: v > 0 && v < .01 ? '<1' : v < 1 && v > .99 ? '>99' : Math.round(v * 100), lacking: set.length - n}; });
}
export function fileTags(){ // the kinds of lines in people's and families' records, those Kindred uses and the others
  const count = countBy(rawIndex().all.filter(r => r.tag === 'INDI' || r.tag === 'FAM').flatMap(r => (r.kids || []).map(k => k.tag))), known = ([tag]) => SHOWN.INDI.has(tag) || SHOWN.FAM.has(tag);
  return {known: count.filter(known), odd: count.filter(x => !known(x))};
}

// other modules change these through here: imports are read-only
export const setAskD = (v) => (askD = v);
export const setFound = (v) => (found = v);

export function init() {
  pageEl.addEventListener('click', async e => {
    if (e.target.closest('[data-tag],[data-missing]')) askD = D;
    const l = e.target.closest('[data-tag]'); if (l){ Object.assign(ask, ASK0, {has: l.dataset.tag}); listQ.people = listQ.only = ''; openBrowse('people'); return; }
    const m = e.target.closest('[data-missing]'); if (m){ Object.assign(ask, ASK0, {miss: m.dataset.missing}); listQ.people = listQ.only = ''; openBrowse('people'); return; }
    const b = e.target.closest('[data-found]'); if (!b) return;
    if (b.dataset.found === 'clear'){ Object.assign(ask, ASK0); listQ.people = listQ.only = ''; refreshPage(); return; }
    if (!found.length){ toast(t('explorer.noOne')); return; }
    if (b.dataset.found === 'show'){
      const ids = found.map(p => p.id);
      lightUp(ids, t('explorer.found', {n: num(ids.length)}, ids.length));
      return;
    }
    const rows = [['name', 'sex', 'born', 'birthplace', 'died', 'deathplace', 'occupation', 'father', 'mother', 'record'].map(k => t(`explorer.col.${k}`)), ...found.map(p => [p.name, p.sex, birthOf(p)?.text, p.birth?.place, deathOf(p)?.text, p.death?.place, p.events.filter(x => x.tag === 'OCCU').map(x => x.value).join('; '), fatherOf(p)?.name, motherOf(p)?.name, p.id.replace(/@/g, '')])];
    if (await download(csvBlob(rows), `${t('explorer.csvName')}.csv`)) toast(t('explorer.saved', {n: num(found.length)}, found.length));
  });
}
