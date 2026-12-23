// Statistics: a page with records, chains and tables, for everyone, for each branch, and side by side.
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(500);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  const type = (sel, v) => ev(`(i => { i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event('input', {bubbles: true})); })($('${sel}'))`), clean = `!/NaN|undefined|null|\\[object/.test(pageEl.innerText)`;
  await ev(`act('stats')`); await sleep(200); await shot('1-everyone');
  await check('a page, everyone first, with a tab for each branch', `state.page.k === 'stats' && !dlg.open && $('.kpi b').textContent === '951' && document.querySelectorAll('.sttabs button').length === 6 && ${clean}`);
  await ev(`$('.sttabs [data-stats="3"]').click()`); await sleep(200); await shot('2-branch');
  await check('a branch has its own numbers', `$('.kpi b').textContent === ofBranch(D.people.keys(), 3).length.toLocaleString() && $('.stp h1').textContent.includes(branchInfo()[2].name)`);
  await check('its ancestors are those above the grandparent', `[1, 2, 3, 4].every(i => { const a = statsOf(i).anc, up = new Set(ancestorsDist(branchInfo()[i - 1].id).keys()); return a.size === up.size && [...a].every(x => up.has(x)); })`);
  await check('no generation knows more than there can be', `[0, 1, 2, 3, 4].every(i => statsOf(i).pc.rows.every(r => r.known > 0 && r.known <= r.total))`);
  await check('the generations add up to the whole', `statsOf(0).pc.rows.filter(r => r.g > 1).every(r => r.known === [1, 2, 3, 4].reduce((a, i) => a + (statsOf(i).pc.rows.find(x => x.g === r.g)?.known || 0), 0))`);
  await check('pictures of the branch', `!!$('.st-top .mfan') && !!$('.rv svg path')`);
  await ev(`$('.sttabs [data-stats=all]').click()`); await sleep(200); await shot('4-side-by-side'); await check('side by side', `document.querySelectorAll('.stt thead button').length === 4 && $('.stt').scrollWidth <= $('.stt').clientWidth + 1`);
  await ev(`goBack()`); await sleep(300); await check('Back returns to the branch', `state.page.tab === 3 && location.hash === '#stats-3'`);
  // records, counted again in another way
  await ev(`showStats(0, 'records')`); await sleep(200); await shot('5-records'); await check('records are complete', `document.querySelectorAll('.rec').length >= 15 && ${clean}`);
  await ev(`globalThis.rec = t => statRecords(0).flatMap(x => x[1]).find(x => x[0] === t)[2]; 0`);
  await check('the oldest person', `(m => { const x = rec('Oldest person')[0].p; return ageBetween(birthOf(x), deathOf(x)).y === m || m; })(Math.max(...[...D.people.values()].map(p => ageBetween(birthOf(p), deathOf(p))?.y || 0)))`);
  await check('the overview names the same person', `statsOf(0).oldest.p.id === rec('Oldest person')[0].p.id`);
  await check('most children', `rec('Most children')[0].val === Math.max(...[...D.families.values()].map(f => f.children.length)) + ' children'`);
  await check('most descendants', `(o => o.val === (descDist(o.p.id).size - 1).toLocaleString())(rec('Most descendants')[0])`);
  await check('longest marriage ends with the first death', `statCouples(0).filter(c => c.len && !c.sofar).every(c => [c.h, c.w].some(p => deathOf(p)?.y - c.wed.y - c.len.y <= 1 && deathOf(p)?.y >= c.wed.y))`);
  await check('no one dead among the living', `rec('Oldest living').every(o => !deathOf(o.p) && !o.p.deceased)`);
  // chains
  await ev(`showStats(0, 'chains')`); await sleep(200); await shot('6-chains');
  await check('chains run from parent to child', `statChains(0).filter(c => !/first name/.test(c.title)).every(c => c.runs.every(ids => ids.slice(1).every((id, i) => [fatherOf(P(id))?.id, motherOf(P(id))?.id].includes(ids[i])))) && statChains(0).length >= 5`);
  await check('the male line is male, the female female', `['Father to son', 'Mother to daughter'].every((t, i) => statChains(0).find(c => c.title === t).runs.flat().every(id => P(id).sex === 'MF'[i]))`);
  await check('and none is longer', `(m => { let best = 0; for (const p of D.people.values()){ let n = 0; for (let q = p; q && q.sex === 'M'; q = fatherOf(q)) n++; best = Math.max(best, n); } return best === m; })(statChains(0).find(c => c.title === 'Father to son').runs[0].length)`);
  await send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-color-scheme', value: 'dark'}]}); await sleep(100); await shot('6-dark'); await send('Emulation.setEmulatedMedia', {features: []});
  await ev(`$('[data-stpath]').click()`); await sleep(500); await check('a chain in the tree', `!state.page && prefs.view === 'tree' && state.hl.pids.size === statChains(0)[0].runs[0].length && statChains(0)[0].runs[0].every(id => cardEls.has(id)) || [!!state.page, prefs.view, state.hl?.pids.size, statChains(0)[0].runs[0].map(id => cardEls.has(id))]`); await shot('7-chain-tree'); await ev(`goBack()`); await sleep(300);
  await ev(`showStats(0, 'life')`); await sleep(200); await shot('8-life'); await check('ages and seasons', `document.querySelectorAll('.stgrid section').length >= 8 && ${clean}`);
  // tables
  await ev(`showStats(0, 'people')`); await sleep(200); await shot('9-people'); await check('everyone is in the table', `tRows('people', 0).length === 951 && document.querySelectorAll('.sts tbody tr').length === 100`);
  await ev(`$('[data-stsort=age]').click()`); await check('sorted by age, oldest first, unknown last', `(l => l.every((x, i) => !i || (l[i - 1].age || l[i - 1].now || {v: -1}).v >= (x.age || x.now || {v: -1}).v))(tRows('people', 0)) && $('.sts th[aria-sort=descending]').textContent.startsWith('Age')`);
  await ev(`$('[data-stsort=age]').click()`); await check('and the other way round', `$('.sts th[aria-sort=ascending]').textContent.startsWith('Age') && (l => l[0].age.v <= l[50].age.v && !(l.at(-1).age || l.at(-1).now))(tRows('people', 0))`);
  await ev(`$('.stl [data-stf=q]').focus()`); await type('.stl [data-stf=q]', 'lindqvist koping'.replace('koping', '')); await check('filtered by name', `tRows('people', 0).length > 0 && tRows('people', 0).every(x => /lindqvist/i.test(x.p.name + x.p.birth?.place)) && document.activeElement.dataset.stf === 'q'`);
  await type('[data-stp=sex]', 'F'); await type('[data-stf=from]', '1800'); await type('[data-stf=to]', '1899'); await check('and by sex and years', `(l => l.length > 0 && l.every(x => x.p.sex === 'F' && x.bd.y >= 1800 && x.bd.y <= 1899))(tRows('people', 0)) && $('.tn').textContent.includes('of 951')`); await shot('10-filtered');
  await ev(`$('.sts tbody [data-go]').click()`); await sleep(200); await check('to a profile', `state.page.k === 'person'`); await ev(`goBack()`); await sleep(300); await check('and Back keeps the filters', `state.page.key === 'people' && $('[data-stf=from]').value === '1800' && $('.tn').textContent.includes('of 951')`);
  await ev(`$('[data-stclear]').click()`); await check('cleared', `$('.tn').textContent.startsWith('951 people') && $('[data-stf=from]').value === ''`); await ev(`$('[data-stmore]').click()`); await check('more rows', `document.querySelectorAll('.sts tbody tr').length === 300`);
  for (const k of ['couples', 'surnames', 'given', 'places', 'jobs']){ await ev(`$('.tabs [data-stsec=${k}]').click()`); await sleep(100); await check(`${k}: every column sorts`, `(cols => cols.every(c => { const s = tState('${k}'); s.sort = c.k; s.dir = 1; const v = tRows('${k}', 0).map(c.v).filter(x => x != null); return v.length > 0 && v.every((x, i) => !i || (typeof x === 'string' ? v[i - 1].localeCompare(x) <= 0 : v[i - 1] <= x)); }))(ST_TABLES.${k}.cols()) && ${clean} && location.hash === '#stats-${k}'`); await ev(`stT.D = null; refreshPage()`); await shot(`11-${k}`); }
  await check('surnames add up', `tRows('surnames', 0).reduce((a, x) => a + x.n, 0) === [...D.people.values()].filter(p => p.surname).length`);
  await ev(`globalThis.saved = null; globalThis.URL.createObjectURL = (o => b => { saved = b; return o.call(URL, b); })(URL.createObjectURL); $('[data-stcsv]').click()`); await sleep(400); await check('CSV of the table', `saved ? saved.text().then(t => t.trim().split('\\r\\n').length === tRows('jobs', 0).length + 1) : 'nothing saved'`);
  await ev(`showStats(2, 'people')`); await sleep(100); await check('tables follow the branch', `$('.tn').textContent.startsWith(ofBranch(D.people.keys(), 2).length + ' people')`);
  await ev(`showStats(3, 'overview'); $('[data-statsdo=tree]').click()`); await sleep(500); await check('shown in the tree', `prefs.view === 'tree' && !state.page && state.hl.pids.size === ofBranch(D.people.keys(), 3).length`);
  await ev(`showStats(3, 'overview'); $('[data-statsdo=map]').click()`); await sleep(500); await check('shown on the map', `mapOn() && mp.pin === 3 && !$('#mapSay').hidden`);
  await ev(`$('[data-branchstats]').click()`); await sleep(200); await check('and from the map to the statistics', `state.page.k === 'stats' && state.page.tab === 3`); await ev(`goBack()`); await sleep(400);
  await ev(`$('[data-unpin]').click()`); await check('all branches again', `mp.pin === 0 && $('#mapSay').hidden`);
  await check('a right click on someone of one branch', `ctxPerson(branchInfo()[1].id).it.some(x => /^Statistics/.test(x[0]))`);
  await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 800, deviceScaleFactor: 1, mobile: true});
  for (const k of ['overview', 'records', 'chains', 'life', 'people']){ await ev(`showStats(1, '${k}')`); await sleep(150); await shot(`12-phone-${k}`); await check(`${k} fits a phone`, `pageEl.scrollWidth <= pageEl.clientWidth || [pageEl.scrollWidth, pageEl.clientWidth]`); }
  await ev(`loadText(['0 HEAD','0 @I1@ INDI','1 NAME A /B/','0 TRLR'].join('\\n'), 'x.ged', {save: false})`); await sleep(400);
  for (const k of ['overview', 'records', 'chains', 'life', 'people', 'couples', 'places']){ await ev(`showStats(2, '${k}')`); await check(`${k} of a file with one person`, `state.page.tab === 0 && !$('.sttabs') && ${clean}`); }
};
