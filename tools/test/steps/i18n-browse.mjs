// Browse, the search box and the lines of the file in both languages
import { both } from '../both.mjs';
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); }, one = (tab, key) => `openBrowse('${tab}', ${key})`;
  await ev(`quick.stars().length || quick.toggle(state.home); 0`);
  await both({ev, shot, sleep}, {start: `openBrowse()`, patterns: `openBrowse('patterns')`, people: `openBrowse('people'); pageEl.querySelector('.ask').open = true`, age: `openBrowse('people'); listQ.sort = 'age'`, nobody: `openBrowse('people'); listQ.people = 'zzzz'`,
    surnames: `listQ.sort = 'name'; listQ.people = ''; openBrowse('surnames')`, 'no-surname': `openBrowse('surnames'); listQ.surnames = 'zzzz'`, places: `listQ.surnames = ''; openBrowse('places')`, 'no-place': `openBrowse('places'); listQ.places = 'zzzz'`, sources: `listQ.places = ''; openBrowse('sources')`, 'no-source': `openBrowse('sources'); listQ.sources = 'zzzz'`, file: `listQ.sources = ''; openBrowse('file')`,
    surname: one('surnames', `'Lindqvist'`), country: one('places', `'Sweden'`), town: one('places', `'Lyon, Rhône, France'`), nowhere: one('places', `'Nowhere'`), source: one('sources', `[...sourceIndex().values()].sort((a, b) => b.cites.length - a.cites.length)[0].id`), 'lost-source': one('sources', `'@X@'`), mentions: one('find', `'fisherman'`), 'no-mentions': one('find', `'zzzz'`)}, 'pageEl', /^(Name|Nowhere|.+\.ged)$/);
  await both({ev, shot, sleep}, {record: `openProfile(state.home); for (const d of pageEl.querySelectorAll('.rawd')) d.open = true; $('#sec-record').scrollIntoView()`}, `$('#sec-record')`, /^(Name|Format|Status)$/);
  await both({ev, shot, sleep}, Object.fromEntries([['results', 'lyon'], ['text', 'fisherman'], ['nothing', 'zzzz'], ['quick', '']].map(([k, w]) => [k, `closePage(); q.value = '${w}'; showResults()`])), 'results'); await ev(`q.value = ''; results.hidden = true`);
  // a file with little of everything, and lines nobody knows
  const G = ['0 HEAD','1 SOUR FTM','2 NAME Family Tree Maker','1 SUBM @U@','1 DATE 3 MAR 2020','1 GEDC','2 VERS 5.5.1','1 CHAR UTF-8','1 LANG Latin','1 COPR Oak','1 NOTE Hello','0 @U@ SUBM','1 NAME Pat /Doe/','0 @A@ INDI','1 NAME Ann /Oak/','1 SEX F','1 REFN X-77','1 ASSO @GONE@','2 RELA Neighbour','1 _HAIR red','1 BIRT','2 AGE 0y','2 PLAC Ulm','1 FAMS @F@','0 @B@ INDI','1 NAME Bo /Elm/','1 SEX M','1 FAMS @F@','0 @F@ FAM','1 HUSB @B@','1 WIFE @A@','1 NCHI 4','1 MARR','2 HUSB','3 AGE 30y','0 @G@ FAM','0 @R@ REPO','1 NAME City archive','0 @N@ NOTE Hi','0 @O@ OBJE','0 @P@ _PLAC Ulm','0 @Q@ _ODD x','0 TRLR'];
  await ev(`loadText(${JSON.stringify(G.join('\n'))}, 'odd.ged', {save: false})`); await sleep(400);
  await both({ev, shot, sleep}, Object.fromEntries(['start', 'patterns', 'people', 'surnames', 'sources', 'file'].map(t => ['odd-' + t, `openBrowse('${t}')`])), 'pageEl', /^(Name|_\w+|.+\.ged)$/);
  await both({ev, shot, sleep}, {'odd-record': `openProfile('@A@'); for (const d of pageEl.querySelectorAll('.rawd')) d.open = true`}, `$('#sec-record')`, /^Name$/);
  // words that no page shows
  await ev(`act('sample')`); await sleep(500);
  const both2 = async (what, x) => { const got = {}; for (const l of ['en', 'de']){ await ev(`setLang('${l}')`); await sleep(100); got[l] = await ev(x); } const same = got.en.filter((w, i) => w === got.de[i]); console.log(same.length ? 'FAIL' : 'ok  ', what, JSON.stringify([got.en.slice(0, 4), got.de.slice(0, 4), same])); };
  await both2('names of the pages', `['map', 'day', 'clues', 'cal', 'notes', 'god', 'meet', 'stats', 'person', 'chain', 'book', 'compare'].map(k => pageName(k === 'map' ? {k: 'browse', tab: k, key: null} : {k}))`);
  await both2('how couples are related', `[[2, 2], [2, 4], [1, 2], [3, 1]].flatMap(([a, b]) => [false, true].map(maybe => marriedKin({k: {a, b, maybe}, f: {wife: state.home}})))`);
  await both2('branches', `branchInfo().map(b => b.role)`);
  await check('found in German', `['patennetz', 'statistik', 'geburtstage', 'möglich', 'wappen'].map(w => searchLists([norm(w)]).some(r => r.sub === 'Öffnen')).join() === 'true,true,true,true,true' || ['patennetz', 'statistik', 'geburtstage', 'möglich', 'wappen'].map(w => searchLists([norm(w)]).map(r => r.name).join())`);
  await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 800, deviceScaleFactor: 1, mobile: true});
  for (const t of ['start', 'patterns', 'people', 'places', 'file']){ await ev(`openBrowse('${t}'); { const d = pageEl.querySelector('.ask'); if (d) d.open = true; }`); await sleep(250); await shot('phone-' + t); await check('German fits a phone: ' + t, `pageEl.scrollWidth <= innerWidth`); }
  await ev(`setLang('en')`);
};
