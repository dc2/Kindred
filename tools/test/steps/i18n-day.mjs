// Day, open questions, calendar, DNA, notebook, chain of hands and family book in both languages, with their files.
import { both } from '../both.mjs';
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  await ev(`globalThis.per = fatherOf(fatherOf(P(state.home))); globalThis.man = [...D.people.values()].find(p => p.sex === 'M' && dnaLine(p, 0).length > 5).id; globalThis.whoIs = f => [...D.people.values()].find(f).id;
    globalThis.noFather = [...D.people.values()].find(p => p.sex === 'F' && !fatherOf(p)).id; globalThis.two = () => changeNotes(() => [{k: 'a', id: state.home, name: 'Maja', life: '', t: 'Sala', at: 1.7e12, done: false}, {k: 'b', id: null, name: 'Sala', life: '1700', t: 'Lyon', at: 1.6e12, done: true}]); 0`);
  const same = /^(Partner|Generation( \d+)?|Name|Y-DNA|X-DNA)$|: Y-DNA$|^[\d.,–  ]+$/;
  const pages = {
    day: `openDay(per.id)`, 'day-year': `openDay(per.id, (birthOf(per).y + 30) * 10000)`, 'day-born': `openDay(per.id, daySort(birthOf(per)))`, 'day-before': `openDay(per.id, (birthOf(per).y - 3) * 10000 + 615)`, 'day-after': `openDay(per.id, (deathOf(per).y + 2) * 10000)`,
    parents: `openClues('parents')`, death: `openClues('death')`, birth: `openClues('birth')`,
    calendar: `prefs.calWho = 'all'; openCal(5)`, living: `prefs.calWho = 'living'; openCal(2); refreshPage()`,
    dna: `openDNA(state.home)`, 'dna-y': `openDNA(man, 'y')`, 'dna-y-woman': `openDNA(state.home, 'y')`, 'dna-y-none': `openDNA(noFather, 'y')`, 'dna-mt': `openDNA(state.home, 'mt')`, 'dna-x': `openDNA(state.home, 'x')`, 'dna-x-man': `openDNA(man, 'x')`,
    'notes-empty': `changeNotes(() => []); openNotes(); refreshPage()`, notes: `two(); openNotes(); refreshPage()`, 'notes-edit': `two(); openNotes(); refreshPage(); pageEl.querySelector('[data-note=edit]').click()`, 'notes-deleted': `pageEl.querySelector('[data-note=cancel]')?.click(); two(); refreshPage(); pageEl.querySelector('[data-note=drop]').click()`,
    chain: `openChain()`, 'chain-start': `openChain(state.home)`, 'chain-short': `openChain(handSteps()[0].id)`, 'chain-none': `openChain(whoIs(p => !handsFromHome().has(p.id)))`,
    book: `openBook()`, 'book-all': `$('#bkHide').checked && $('#bkHide').click(); refreshPage()`,
  };
  await both({ev, shot, sleep}, pages, 'pageEl', same);
  await ev(`$('#bkHide') && !$('#bkHide').checked && $('#bkHide').click()`);
  await both({ev, shot, sleep}, {'profile-open': `openProfile(allCases()[0].p.id); $('#sec-open').scrollIntoView()`}, `$('#sec-open')`, same);
  await both({ev, shot, sleep}, {'profile-notes': `two(); openProfile(state.home); refreshPage(); $('#sec-mine').scrollIntoView()`}, `$('#sec-mine')`, same);
  await ev(`prefs.calWho = 'all'; setLang('de')`);
  await check('every day in German', `(() => { const bad = []; for (const p of [...D.people.values()].filter((p, i) => lifeRange(p) && i % 12 === 0)){ const x = document.createElement('div'), a = createApp(...PAGES.day({id: p.id, key: bestDay(p)})).use(i18n); a.mount(x); const w = x.textContent.match(/undefined|NaN|\\bnull\\b|\\b(was|were|born|died|years?)\\b/); if (w) bad.push([p.name, w[0]]); a.unmount(); } return !bad.length || bad.slice(0, 4); })()`);
  await check('every open question in German', `(() => { const t = allCases().map(c => [c.q, ...c.clues, ...c.cand.flatMap(x => x.why), ...c.next].map(strip).join(' ')).filter(x => /undefined|NaN|\\b(the|was|born|died|parents|records?|child|in and)\\b/.test(x)); return !t.length || t.slice(0, 3); })()`);
  await check('the .ics file in German', `(t => t.includes('SUMMARY:Geburtstag: ') && t.includes('SUMMARY:Zum Gedenken: ') && t.includes('X-WR-CALNAME:Familientage') && /Vater von/.test(t) && !/\\b(Birthday|Wedding|Born|Married|Died)\\b|’s /.test(t))(icsOf(calList()).replace(/\\r\\n /g, ''))`);
  await check('the downloaded book in German', `(d => d.name.startsWith('Die-Vorfahren-von-') && d.text.startsWith('<!DOCTYPE html><html lang="de">') && !d.text.includes('\\u0002') && !/\\b(was born|Sources|Living|known)\\b/.test(d.text.replace(/<style>[^]*?<\\/style>/g, '')))(bookDoc(state.home))`);
  await check('no living person is named in it', `(() => { const living = livingPeople(), dead = new Set([...D.people.values()].filter(p => !living.has(p.id)).map(p => p.name)), t = strip(bookDoc(state.home).text.replace(/<style>[^]*?<\\/style>/g, '')).replaceAll(P(state.home).name, ''); return [...living].map(P).filter(p => !dead.has(p.name) && t.includes(p.name)).map(p => p.name).join() || true; })()`);
  await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 800, deviceScaleFactor: 1, mobile: true});
  for (const [n, x] of Object.entries({day: `openDay(per.id)`, clues: `openClues('birth')`, calendar: `openCal(5)`, dna: `openDNA(state.home)`, notes: `openNotes()`, chain: `openChain()`, book: `openBook()`})){ await ev(x); await sleep(250); await shot(`phone-${n}`); await check(`${n} fits a phone in German`, `pageEl.scrollWidth <= innerWidth`); }
};
