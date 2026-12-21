// Family patterns: every claim must hold for the people it names.
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  await ev(`act('patterns')`); await sleep(300); await shot('1-top'); await ev(`pageEl.scrollTop = 780`); await sleep(100); await shot('2-mid'); await ev(`pageEl.scrollTop = 1e6`); await sleep(100); await shot('3-end');
  console.log(await ev(`(t => JSON.stringify({names: t.names.map(x => x.k + x.ids.length), trades: t.trades.map(x => x.k + x.ids.length), twins: t.twins.length, again: t.again.length, kin: t.kin.map(x => x.k.label), bday: t.lastDay.length}))(patternsOf())`));
  await check('name lines are real', `patternsOf().names.every(x => x.ids.every((id, i) => norm(firstName(P(id))) === x.k && (!i || [fatherOf(P(id)), motherOf(P(id))].filter(Boolean).flatMap(p => [p, fatherOf(p), motherOf(p)]).some(p => p && p.id === x.ids[i - 1]))))`);
  await check('trade lines are real', `patternsOf().trades.every(x => x.ids.every((id, i) => P(id).events.some(e => e.tag === 'OCCU' && norm(e.value.trim()) === x.k) && (!i || childrenOf(P(x.ids[i - 1])).some(c => c.id === id))))`);
  await check('named again after a death', `patternsOf().again.every(([a, b]) => deathOf(a).y <= byYear(b) && parentFamily(a) === parentFamily(b))`);
  await ev(`pageEl.querySelector('.pt-l button').click()`); await sleep(200); await check('opens a profile', `state.page.k === 'person'`); await ev(`goBack()`); await sleep(400); await check('Back', `state.page.tab === 'patterns'`);
  await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 800, deviceScaleFactor: 1, mobile: true}); await sleep(200); await ev(`pageEl.scrollTop = 0`); await shot('phone'); await check('fits a phone', `pageEl.scrollWidth <= innerWidth`);
  const loop = ['0 HEAD','0 @A@ INDI','1 NAME Al /X/','1 FAMC @F1@','1 FAMS @F2@','0 @B@ INDI','1 NAME Al /X/','1 FAMC @F2@','1 FAMS @F1@','0 @F1@ FAM','1 HUSB @B@','1 CHIL @A@','0 @F2@ FAM','1 HUSB @A@','1 CHIL @B@','0 TRLR'];
  await ev(`loadText(${JSON.stringify(loop.join('\n'))}, 'loop.ged', {save: false})`); await sleep(300); await ev(`openBrowse('patterns')`); await check('survives circular ancestry', `pageEl.textContent.includes('Family patterns')`);
};
