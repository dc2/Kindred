import { both } from '../both.mjs';
// The statistics in both languages: every section, for everyone and for one branch, side by side, filtered, and what is too little to count.
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  const same = /^(Name|Generation|\d+ Generation(en)?)$/, open = (b, k, more = '') => `closePage(); showStats(${JSON.stringify(b)}, '${k}'); ${more}`, secs = ['overview', 'records', 'chains', 'life', 'time', 'people', 'couples', 'surnames', 'given', 'places', 'jobs'];
  await ev(`prefs.kinWide = true; D.source = ''; 0`);
  await both({ev, shot, sleep}, {...Object.fromEntries(secs.map(k => [k, open(0, k)])), branch: open(3, 'overview'), 'branch-chains': open(1, 'chains'), compare: open('all', 'overview'),
    filtered: open(0, 'people', `tState('people').q = 'anna'; 0`), nothing: open(0, 'couples', `tState('couples').q = 'zzz'; 0`), 'other-root': `reroot(branchInfo()[1].id); ${open(0, 'overview')}`}, 'pageEl', same);
  await ev(`overview(); setLang('de')`); await sleep(200);
  await check('numbers and shares are written the German way', `num(1234.5) === '1.234,5' && /^12,3\\s%$/.test(pct(.123))`);
  await ev(`showStats(2, 'overview'); $('[data-statsdo=tree]').click()`); await sleep(500); await check('the branch in the tree', `/^Zweig von .+: \\d+ Personen$/.test(state.hl.label) || state.hl.label`);
  await ev(`globalThis.saved = null; globalThis.URL.createObjectURL = (o => b => { saved = b; return o.call(URL, b); })(URL.createObjectURL); showStats(0, 'couples'); $('[data-stcsv]').click()`); await sleep(400); await check('the CSV file has German headings', `saved.text().then(t => t.replace('\\ufeff', '').startsWith('Ehemann,Ehefrau,Heirat,Ort,') || t.slice(0, 90))`);
  await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 800, deviceScaleFactor: 1, mobile: true});
  for (const k of secs){ await ev(open(1, k)); await sleep(150); await shot(`phone-${k}`); await check(`${k} fits a phone`, `pageEl.scrollWidth <= pageEl.clientWidth || [pageEl.scrollWidth, pageEl.clientWidth]`); }
  // longer words must not make anything move either
  const spots = () => ev(`JSON.stringify([...pageEl.querySelectorAll('.stp h1,.sttabs button,.stw0,.lead,.stl>*,.rec,.st-top>*,.kpi,.stf dt,.rv,.stgrid>*:nth-child(-n+6),.sts th')].map(x => (b => [x.className || x.textContent.slice(0, 20), Math.round(b.left), Math.round(b.top), Math.round(b.width)])(x.getBoundingClientRect())))`);
  for (const w of [390, 1440]){ await send('Emulation.setDeviceMetricsOverride', {width: w, height: 800, deviceScaleFactor: 1, mobile: w < 720}); await sleep(100);
    for (const k of ['overview', 'records', 'life', 'time', 'people', 'couples', 'places']){ await ev(open(0, k)); await sleep(80); const was = JSON.parse(await spots());
      for (const [how, x] of [['the toggle', `$('[data-kinwide]').click()`], ['and back', `$('[data-kinwide]').click()`], ...k === 'overview' ? [] : [['a branch', `$('.sttabs [data-stats="2"]').click()`]]]){ await ev(x); await sleep(60); const now = JSON.parse(await spots()), off = now.filter((n, i) => JSON.stringify(n.slice(1)) !== JSON.stringify(was[i]?.slice(1))); console.log(!off.length && now.length === was.length ? 'ok  ' : 'FAIL', `${k}, ${w} wide: ${how} moves nothing`, off.length ? JSON.stringify([off.length, off.slice(0, 3)]) : ''); } } }
  await send('Emulation.setDeviceMetricsOverride', {width: 1440, height: 900, deviceScaleFactor: 1, mobile: false});
  await ev(`setLang('en'); loadText(['0 HEAD','0 @I1@ INDI','1 NAME A /B/','0 @I2@ INDI','1 NAME C /D/','0 TRLR'].join('\\n'), 'x.ged', {save: false})`); await sleep(400);
  await both({ev, shot, sleep}, Object.fromEntries(['overview', 'records', 'chains', 'life', 'time'].map(k => [`empty-${k}`, open(0, k)])), 'pageEl', same);
};
