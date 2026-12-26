import { plainData } from '../data/weak.js';
import { buildData, decode, norm, parseTree } from '../data/gedcom.js';
import { D, F, P, childrenOf, fatherOf, lifespan, motherOf, setD, spouseIn } from '../data/relations.js';
import { $, esc, pageEl, state } from '../ui/dom.js';
import { srcsOf } from '../ui/panel.js';
import { step } from '../ui/steps.js';
import { busy, frame, loadText, toast } from '../ui/files.js';
import { cap, plink } from '../data/story.js';
import { download } from '../charts/export.js';
import { birthOf, bookD, bookMemo, deathOf, plural, refreshPage, rowsHTML, setBookD, setBookMemo, yearsText } from './pages.js';
import { closeBtn } from './profile.js';
import { personRow } from './browse.js';
import { pageFrame } from './book.js';
import { csvBlob, setFound } from './explorer.js';
import { docName, docsOf } from './documents.js';

/* =====================================================================
   Compare two files — what a newer copy changed, or what a cousin's file adds
   ===================================================================== */
export let cmp = null; // {A, B, name, pair: Map A id -> B id, back, diffs, only: {a, b}}
// run something as if another file were open; nothing drawn, nothing kept
export function withData(d, fn){ const keep = [D, bookD, bookMemo]; setD(d); try { return fn(); } finally { setD(keep[0]); setBookD(keep[1]); setBookMemo(keep[2]); } }
const flat = t => norm(String(t || '')).replace(/[\s,.;]+/g, ' ').trim();
function sumOf(p){ // everything the matching and the comparison need to know, read once
  const b = birthOf(p), d = deathOf(p), id = x => x && x.id, notes = p.notes.map(n => n.trim());
  return {id: p.id, p, name: p.name, life: lifespan(p), sex: p.sex, uid: p.uid, first: [...new Set(p.names.map(n => flat(n.given).split(' ')[0]).filter(Boolean))], given: flat(p.given), last: [...new Set(p.names.map(n => flat(n.surname)).filter(Boolean))], by: b?.y || null, dy: d?.y || null, bd: b && !b.qual && b.d ? b.sort : null, town: flat((p.birth?.place || '').split(',')[0]),
    fa: id(fatherOf(p)), mo: id(motherOf(p)), kids: childrenOf(p).map(id), mates: p.fams.map(f => ({id: spouseIn(F(f), p.id), evs: F(f).events})).filter(m => m.id || m.evs.length), notes, srcs: srcsOf(p), media: p.media.map(m => m.title || m.file.split(/[\\/]/).pop()), docs: docsOf(p).map(docName)};
}
const sameFirst = (a, b) => a.first.some(x => b.first.some(y => x === y || (Math.min(x.length, y.length) < 3 && x[0] === y[0]) || (Math.min(x.length, y.length) > 3 && (x.startsWith(y) || y.startsWith(x)))));
const yearsClash = (a, b) => (a.by && b.by && Math.abs(a.by - b.by) > 5) || (a.dy && b.dy && Math.abs(a.dy - b.dy) > 5) || (a.dy && b.by && a.dy < b.by - 1) || (b.dy && a.by && b.dy < a.by - 1);
const sexClash = (a, b) => a.sex !== 'U' && b.sex !== 'U' && a.sex !== b.sex;
function matchPeople(A, B){ // Maps id -> summary; only sure matches, the rest stays apart
  const pair = new Map(), back = new Map(), queue = [], join = (a, b) => { pair.set(a.id, b.id); back.set(b.id, a.id); queue.push([a, b]); };
  const free = (a, b) => a && b && !pair.has(a.id) && !back.has(b.id);
  const spread = () => { while (queue.length){ // relatives of matched people need less proof
    const [a, b] = queue.pop(), close = (x, y) => free(x, y) && !sexClash(x, y) && !yearsClash(x, y);
    for (const k of ['fa', 'mo']){ const x = A.get(a[k]), y = B.get(b[k]); if (close(x, y) && (sameFirst(x, y) || (x.by && y.by && Math.abs(x.by - y.by) <= 1 && x.last.some(l => y.last.includes(l))))) join(x, y); }
    for (const [xs, ys] of [[a.kids, b.kids], [a.mates.map(m => m.id), b.mates.map(m => m.id)]]) for (const i of xs){ const x = A.get(i); if (!x || pair.has(i)) continue; const c = ys.map(j => B.get(j)).filter(y => close(x, y) && sameFirst(x, y)).sort((y, z) => Math.abs((y.by || x.by) - x.by) - Math.abs((z.by || x.by) - x.by)); if (c.length === 1 || (c.length > 1 && x.by && c[0].by && Math.abs(c[0].by - x.by) < Math.abs((c[1].by || 1e9) - x.by))) join(x, c[0]); }
  } };
  const uids = new Map(), twice = new Set(); for (const b of B.values()) if (b.uid) uids.has(b.uid) ? twice.add(b.uid) : uids.set(b.uid, b);
  const seenUid = new Set(); for (const a of A.values()) if (a.uid){ if (seenUid.has(a.uid)) twice.add(a.uid); seenUid.add(a.uid); }
  for (const a of A.values()){ const b = a.uid && !twice.has(a.uid) && uids.get(a.uid); if (free(a, b) && !sexClash(a, b) && (sameFirst(a, b) || !yearsClash(a, b))) join(a, b); }
  // two copies of one file use the same record numbers for the same people
  let both = 0, agree = 0; for (const a of A.values()){ const b = B.get(a.id); if (b){ both++; if (sameFirst(a, b) && !yearsClash(a, b) && !sexClash(a, b)) agree++; } }
  const copies = both > 0 && agree / both > .7 && agree >= Math.min(A.size, B.size) * .4;
  if (copies) for (const a of A.values()){ const b = B.get(a.id); if (free(a, b) && ((sameFirst(a, b) && !sexClash(a, b)) || (a.by && a.by === b.by) || (a.given === b.given && a.last.join() === b.last.join()))) join(a, b); }
  spread();
  // otherwise names, dates, places and relatives have to agree, and nobody else may fit nearly as well
  const byName = new Map(); for (const b of B.values()) if (!back.has(b.id)) for (const l of b.last.length ? b.last : ['']) for (const f of b.first){ const k = f[0] + '|' + l; (byName.get(k) || byName.set(k, []).get(k)).push(b); }
  for (const M of [A, B]) for (const x of M.values()){ x.faN = M.get(x.fa)?.first[0]; x.moN = M.get(x.mo)?.first[0]; x.mateN = x.mates.map(m => M.get(m.id)?.first[0]).filter(Boolean); }
  const score = (a, b) => {
    if (yearsClash(a, b) || sexClash(a, b) || !sameFirst(a, b)) return 0;
    let s = a.given === b.given ? 2 : 1;
    if (a.by && b.by) s += a.by === b.by ? 3 : Math.abs(a.by - b.by) <= 2 ? 1 : -1; if (a.bd && b.bd) s += a.bd === b.bd ? 3 : -1; if (a.dy && b.dy) s += a.dy === b.dy ? 3 : Math.abs(a.dy - b.dy) <= 2 ? 1 : -1;
    if (a.town && a.town === b.town) s += 1; if (a.faN && b.faN) s += a.faN === b.faN ? 2 : -2; if (a.moN && b.moN) s += a.moN === b.moN ? 2 : -2;
    if (a.mateN.some(m => b.mateN.includes(m))) s += 2; return s; };
  const cand = [], top = new Map(), note = (id, s) => { const t = top.get(id); if (!t) top.set(id, [s, 0]); else if (s > t[0]){ t[1] = t[0]; t[0] = s; } else if (s > t[1]) t[1] = s; };
  for (const a of A.values()) if (!pair.has(a.id)){ const seen = new Set(); for (const l of a.last.length ? a.last : ['']) for (const f of a.first) for (const b of byName.get(f[0] + '|' + l) || []){ if (seen.has(b.id)) continue; seen.add(b.id); const s = score(a, b); if (s > 3){ if (s >= 7) cand.push({a, b, s}); note('a' + a.id, s); note('b' + b.id, s); } } }
  for (const {a, b, s} of cand.sort((x, y) => y.s - x.s)){ if (free(a, b) && s >= top.get('a' + a.id)[0] && s >= top.get('b' + b.id)[0] && s - top.get('a' + a.id)[1] >= 2 && s - top.get('b' + b.id)[1] >= 2){ join(a, b); spread(); } }
  return {pair, back, copies};
}
const evText = e => [e.value, e.date?.text, e.place, e.cause && `cause: ${e.cause}`, e.note].filter(Boolean).join(' · ');
function diffOf(a, b, m, A, B){
  const out = [], lists = (label, xs, ys, key = flat) => { // what is only on one side; one of each is a change
    const count = (l) => { const c = new Map(); for (const x of l) c.set(key(x), (c.get(key(x)) || 0) + 1); return c; }, cx = count(xs), cy = count(ys), l = [], r = [];
    for (const x of xs){ const k = key(x); if (cy.get(k)) cy.set(k, cy.get(k) - 1); else l.push(x); } for (const y of ys){ const k = key(y); if (cx.get(k)) cx.set(k, cx.get(k) - 1); else r.push(y); }
    for (let i = 0; i < Math.max(l.length, r.length); i++) out.push({f: label, a: l[i] || '', b: r[i] || ''});
  };
  if (a.p.name !== b.p.name && a.name.replace(/\s+/g, ' ') !== b.name.replace(/\s+/g, ' ')) out.push({f: 'Name', a: a.name, b: b.name});
  lists('Other name', a.p.names.map(n => n.full).filter(n => n && n !== a.name), b.p.names.map(n => n.full).filter(n => n && n !== b.name));
  if (a.sex !== b.sex) out.push({f: 'Sex', a: {M: 'Male', F: 'Female', U: 'Unknown'}[a.sex], b: {M: 'Male', F: 'Female', U: 'Unknown'}[b.sex]});
  const group = es => { const g = new Map(); for (const e of es) (g.get(e.label) || g.set(e.label, []).get(e.label)).push(evText(e) || 'yes'); return g; }, ga = group(a.p.events), gb = group(b.p.events);
  for (const l of new Set([...ga.keys(), ...gb.keys()])) lists(l, ga.get(l) || [], gb.get(l) || []);
  const nameA = id => A.get(id)?.name, nameB = id => B.get(id)?.name, who = {a: id => id ? m.pair.get(id) || 'a' + id : '', b: id => id || ''};
  for (const [k, l] of [['fa', 'Father'], ['mo', 'Mother']]) if (who.a(a[k]) !== who.b(b[k])) out.push({f: l, a: nameA(a[k]) || '', b: nameB(b[k]) || ''});
  const people = (l, xs, ys) => { const ys2 = new Set(ys), xs2 = new Set(xs.map(who.a)); for (const x of xs) if (!ys2.has(who.a(x))) out.push({f: l, a: nameA(x), b: ''}); for (const y of ys) if (!xs2.has(y)) out.push({f: l, a: '', b: nameB(y)}); };
  people('Partner', a.mates.map(x => x.id).filter(Boolean), b.mates.map(x => x.id).filter(Boolean)); people('Child', a.kids, b.kids);
  for (const x of a.mates){ const y = b.mates.find(y => (x.id || y.id) ? y.id && y.id === m.pair.get(x.id) : true); if (!y) continue; const fa = group(x.evs), fb = group(y.evs); for (const l of new Set([...fa.keys(), ...fb.keys()])) lists(`${l}${x.id ? ' with ' + nameA(x.id) : ''}`, fa.get(l) || [], fb.get(l) || []); }
  lists('Note', a.notes, b.notes); lists('Source', a.srcs, b.srcs); lists('Photo', a.media, b.media); lists('Document', a.docs, b.docs);
  return out;
}
// people found in only one file, as the branches they form, each with the person both files share
function branchesOf(M, isNew){
  const seen = new Set(), out = [], near = s => [[s.fa, 'child'], [s.mo, 'child'], ...s.kids.map(k => [k, 'parent']), ...s.mates.map(m => [m.id, 'partner'])].filter(x => x[0] && M.has(x[0]));
  for (const s of M.values()){
    if (!isNew(s.id) || seen.has(s.id)) continue;
    const ids = [s.id], at = []; seen.add(s.id);
    for (let i = 0; i < ids.length; i++) for (const [id, how] of near(M.get(ids[i]))){ if (!isNew(id)){ if (!at.some(x => x.id === id)) at.push({id, how, of: ids[i]}); } else if (!seen.has(id)){ seen.add(id); ids.push(id); } }
    out.push({ids: ids.sort((x, y) => (M.get(x).by || 9e9) - (M.get(y).by || 9e9)), at});
  }
  return out.sort((x, y) => !!y.at.length - !!x.at.length || y.ids.length - x.ids.length);
}
function compareWith(B, name){
  const sums = d => withData(d, () => new Map([...d.people.values()].map(p => [p.id, sumOf(p)]))), A = sums(plainData()), Bs = sums(B), m = matchPeople(A, Bs), diffs = [];
  for (const [i, j] of m.pair){ const d = diffOf(A.get(i), Bs.get(j), m, A, Bs); if (d.length) diffs.push({id: i, b: j, d}); }
  diffs.sort((x, y) => A.get(x.id).name.localeCompare(A.get(y.id).name));
  cmp = {D, data: B, name, A, B: Bs, ...m, diffs, only: {a: branchesOf(A, id => !m.pair.has(id)), b: branchesOf(Bs, id => !m.back.has(id))}, n: {a: A.size - m.pair.size, b: Bs.size - m.pair.size}};
}
async function compareFile(file){
  if (!file || !D) return;
  busy(`Comparing with ${file.name}…`); await frame();
  try {
    const text = decode(await file.arrayBuffer()), B = buildData(parseTree(text));
    if (!B.people.size){ toast('No people found — is this a GEDCOM file?'); return; }
    compareWith(B, file.name); cmp.text = text; openCompare();
  } catch (e){ toast('Could not compare with this file: ' + e.message); }
  finally { busy(null); }
}
export function openCompare(tab){
  if (!D) return; if (!cmp || cmp.D !== D){ $('#cmpIn').click(); return; }
  step(() => { state.page = {k: 'compare', tab: tab || (cmp.n.b ? 'b' : cmp.diffs.length ? 'diff' : cmp.n.a ? 'a' : 'b')}; });
  refreshPage(); // the same tab may now show another comparison
}
export function compareHTML(tab){
  if (!cmp || cmp.D !== D) return pageFrame('Compare', '<div class="wrap body"><h1>No comparison open</h1><p class="lead">Choose a second GEDCOM file to compare with this one.</p><button class="btn primary" data-act="compare">Choose a file…</button></div>');
  const {A, B, n, diffs, only, name} = cmp, same = cmp.pair.size - diffs.length, tabs = {b: ['Only in the other file', n.b], diff: ['Different', diffs.length], a: ['Only in this file', n.a]};
  const all = !n.a && !n.b && !diffs.length;
  const link = id => D.people.has(id) ? plink(P(id)) : '';
  const facts = s => { const l = [...s.p.events.map(e => [e.label, evText(e)]), ...s.mates.flatMap(m => m.evs.map(e => [e.label + (m.id ? ` with ${B.get(m.id).name}` : ''), evText(e)])), ['Parents', [s.fa, s.mo].map(i => B.get(i)?.name).filter(Boolean).join(' and ')], ['Partners', s.mates.map(m => B.get(m.id)?.name).filter(Boolean).join(', ')], ['Children', s.kids.map(i => B.get(i).name).join(', ')], ...s.notes.map(t => ['Note', t]), ...s.srcs.map(t => ['Source', t])].filter(x => x[1]);
    return l.length ? `<dl class="exd">${l.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : '<p class="missing">Only the name is recorded.</p>'; };
  const branch = (o, side) => { // "12 people joined to Erik Lindqvist"
    const M = side === 'a' ? A : B, x = o.at[0], ys = yearsText(o.ids.map(i => M.get(i).by)), mine = x && (side === 'a' ? x.id : cmp.back.get(x.id)), w = {child: M.get(x?.of)?.sex === 'M' ? 'a son of' : M.get(x?.of)?.sex === 'F' ? 'a daughter of' : 'a child of', parent: M.get(x?.of)?.sex === 'M' ? 'the father of' : M.get(x?.of)?.sex === 'F' ? 'the mother of' : 'a parent of', partner: 'a partner of'}[x?.how];
    return `<h3 class="cx-h">${x ? o.ids.length === 1 ? `${cap(w.replace(/^(a|the) /, ''))} ${link(mine)}` : `${plural(o.ids.length, 'person', 'people')} joined through ${esc(M.get(x.of).name)}, ${w} ${link(mine)}` : `${plural(o.ids.length, 'person', 'people')} not connected to anyone in both files`}${ys ? ` <span>born ${ys}</span>` : ''}</h3>`; };
  const items = list => list.flatMap(o => [{o}, ...o.ids.map(id => ({id}))]);
  let body = '', note = '';
  if (all) body = '';
  else if (tab === 'b'){ note = 'Open a line to see what the other file knows.'; body = n.b ? rowsHTML(items(only.b), x => x.o ? branch(x.o, 'b') : `<details class="cx s-${B.get(x.id).sex}"><summary><b>${esc(B.get(x.id).name)}</b><span>${esc(B.get(x.id).life || 'no dates')}</span></summary>${facts(B.get(x.id))}</details>`) : '<p class="missing">Everyone in the other file is also in this one.</p>'; }
  else if (tab === 'a'){ setFound(only.a.flatMap(o => o.ids).map(P)); note = 'People the other file does not have.'; body = n.a ? rowsHTML(items(only.a), x => x.o ? branch(x.o, 'a') : personRow(P(x.id))) : '<p class="missing">Everyone in this file is also in the other one.</p>'; }
  else { setFound(diffs.map(x => P(x.id))); note = 'The same people, recorded differently.'; body = diffs.length ? rowsHTML(diffs, x => `<details class="cx s-${A.get(x.id).sex}"><summary><b>${esc(A.get(x.id).name)}</b><span>${esc(A.get(x.id).life)}</span><em>${esc([...new Set(x.d.map(d => d.f))].slice(0, 4).join(', '))}</em></summary><table><thead><tr><th></th><th>This file</th><th>Other file</th></tr></thead><tbody>${x.d.map(d => `<tr><th>${esc(d.f)}</th><td>${esc(d.a) || '<span class="missing">–</span>'}</td><td>${esc(d.b) || '<span class="missing">–</span>'}</td></tr>`).join('')}</tbody></table><button class="btn sm" data-profile="${esc(x.id)}">Open profile</button></details>`) : '<p class="missing">Everyone in both files is recorded the same way.</p>'; }
  return `<nav class="pnav top"><div class="wrap"><div class="chips tabs">${all ? '<b class="pt">Compare</b>' : Object.entries(tabs).map(([t, [l, c]]) => `<button data-cmp="${t}" aria-current="${t === tab}">${l} <i>${c.toLocaleString()}</i></button>`).join('')}</div>${closeBtn()}</div></nav><div class="wrap body">
    <h1>${all ? 'No differences' : 'Two files compared'}</h1><p class="lead">This file is ${esc(state.fileName)}, the other is ${esc(name)}. ${cmp.pair.size ? `${plural(cmp.pair.size, 'person', 'people')} ${cmp.pair.size === 1 ? 'is' : 'are'} in both${all ? ', recorded the same way' : `, ${same.toLocaleString()} of them recorded the same way`}.` : 'They have nobody in common.'}</p>
    <p class="hint">${cmp.copies ? 'These look like two copies of one file, so people are matched by record number, then by name, dates and relatives.' : 'People are matched by name, dates, places and relatives. Uncertain matches are left apart, so someone may appear in both lists.'} Compared are names, sex, events, family, notes, sources, photos and documents. Neither file is changed.</p>
    <div class="pa cx-a">${!all && tab !== 'b' && (tab === 'a' ? n.a : diffs.length) ? '<button class="btn sm" data-found="show">Highlight in chart</button>' : ''}${all ? '' : '<button class="btn sm" data-cmpdo="csv">Save all differences as CSV</button>'}<button class="btn sm" data-cmpdo="swap">Open the other file</button><button class="btn sm" data-cmpdo="new">Compare with another file…</button></div>
    ${all ? '' : `<p class="hint">${note}</p><div class="rows">${body}</div>`}</div>`;
}

// other modules change these through here: imports are read-only
export const setCmp = (v) => (cmp = v);

export function init() {
  $('#cmpIn').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; compareFile(f); });
  pageEl.addEventListener('click', async e => {
    const t = e.target.closest('[data-cmp]'), b = e.target.closest('[data-cmpdo]');
    if (t){ openCompare(t.dataset.cmp); return; } if (!b) return;
    if (b.dataset.cmpdo === 'new'){ $('#cmpIn').click(); return; }
    const {A, B, name, text, only, diffs} = cmp;
    if (b.dataset.cmpdo === 'swap'){ const was = {D, name: state.fileName, text: state.text}; if (await loadText(text, name)){ compareWith(was.D, was.name); cmp.text = was.text; toast(`${name} is open now. Your first file is the other one in the comparison.`); } return; }
    const rows = [['Where', 'Name', 'Life', 'What', 'This file', 'Other file']], who = (s, w) => rows.push([w, s.name, s.life, '', '', '']);
    for (const o of only.b) for (const i of o.ids) who(B.get(i), 'Only in the other file'); for (const x of diffs) for (const d of x.d) rows.push(['Different', A.get(x.id).name, A.get(x.id).life, d.f, d.a, d.b]); for (const o of only.a) for (const i of o.ids) who(A.get(i), 'Only in this file');
    if (await download(csvBlob(rows), 'Comparison.csv')) toast(`Saved ${plural(rows.length - 1, 'line')}`);
  });
}
