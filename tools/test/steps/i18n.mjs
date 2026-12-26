// Both languages have the same texts, and a Vue dialog follows the language.
import { readFileSync } from 'node:fs';
const flat = (o, at = '') => Object.entries(o).flatMap(([k, v]) => typeof v === 'string' ? [at + k] : flat(v, `${at}${k}.`));
export default async ({ev: ev0, shot, sleep}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  const [de, en] = ['de', 'en'].map(l => flat(JSON.parse(readFileSync(new URL(`../../../app/src/locales/${l}.json`, import.meta.url), 'utf8'))));
  const odd = [...de.filter(k => !en.includes(k)), ...en.filter(k => !de.includes(k))]; console.log(odd.length ? 'FAIL' : 'ok  ', 'same texts in both languages', odd.join());
  await ev(`showKeys()`); await sleep(200); await check('English', `$('#dlgBody h2').textContent === 'Keyboard shortcuts' && $('#dlgBody').querySelectorAll('.keys > div').length === 58`);
  await ev(`i18n.global.locale.value = 'de'`); await sleep(100); await check('German, without reopening', `$('#dlgBody h2').textContent === 'Tastenkürzel' && $('#dlgBody').textContent.includes('Rücktaste')`);
  // every dialog in both languages: what reads the same in both must be data from the file, or a word both share
  await ev(`globalThis.words = () => { const w = document.createTreeWalker($('#dlgBody'), NodeFilter.SHOW_TEXT), out = []; while (w.nextNode()){ const x = w.currentNode.data.trim(); if (/[a-zäöü]{2}/i.test(x)) out.push(x); } for (const e of $('#dlgBody').querySelectorAll('[title],[aria-label],[placeholder]')) for (const a of ['title', 'aria-label', 'placeholder']) if (e.getAttribute(a)) out.push(e.getAttribute(a)); return out; };
    globalThis.names = new Set([...D.people.values()].flatMap(p => [p.name, p.given, p.surname, firstName(p), lifespan(p), shortPlace(p.birth?.place || '')])); 0`);
  const both = /^(Generation|Name|PNG|SVG|[A-ZÀ-Þ]{1,2})$|^[\d,.]+ × [\d,.]+ px$/;
  for (const [n, x] of Object.entries({checks: `showChecks()`, share: `openShare()`, lines: `showLines()`, ancestors: `showAncestors(); $('#dlgBody details').open = true`, related: `openRelate(state.home, [...D.people.keys()].find(id => kinship(id, state.home).a > 2 && kinship(id, state.home).b > 2))`, export: `openExport()`, crest: `openCrest(state.home)`})){
    const got = {}; for (const l of ['en', 'de']){ await ev(`i18n.global.locale.value = '${l}'; dlg.open && dlg.close(); 0`); await sleep(150); await ev(x); await sleep(300); got[l] = await ev(`words()`); await shot(`${n}-${l}`); }
    const same = got.de.filter(w => got.en.includes(w) && !both.test(w)), odd = []; for (const w of new Set(same)) if (!await ev(`names.has(${JSON.stringify(w)}) || [...names].some(x => x && ${JSON.stringify(w)}.startsWith(x + ' · ')) || /^[\\d\\s·–.,c]+$/.test(${JSON.stringify(w)})`)) odd.push(w);
    console.log(odd.length || got.de.length < 5 ? 'FAIL' : 'ok  ', `${n}: ${got.de.length} texts, all in German`, JSON.stringify(odd.slice(0, 8))); }
  // German kinship words
  await check('kinship by rule', `JSON.stringify([[1,0,'M'],[3,0,'F'],[4,0,'M'],[6,0,'M'],[0,3,'F'],[1,1,'F',true],[1,2,'M'],[1,3,'F'],[3,1,'M'],[4,1,'F'],[2,2,'M'],[2,4,'F'],[3,3,'U']].map(a => bloodLabel(...a))) === JSON.stringify(['Vater','Urgroßmutter','Ururgroßvater','4×Ur-Großvater','Urenkelin','Halbschwester','Neffe','Großnichte','Großonkel','Urgroßtante','Cousin 1. Grades','Cousine 1. Grades, 2 Generationen versetzt','Cousin oder Cousine 2. Grades']) || [[1,0,'M'],[3,0,'F'],[4,0,'M'],[6,0,'M'],[0,3,'F'],[1,1,'F',true],[1,2,'M'],[1,3,'F'],[3,1,'M'],[4,1,'F'],[2,2,'M'],[2,4,'F'],[3,3,'U']].map(a => bloodLabel(...a))`);
};
