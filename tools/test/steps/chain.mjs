// Chain of hands: every link must be close kin whose lives overlapped.
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',bubbles:true}))`); await sleep(300); await shot('1-chain');
  console.log(await ev(`pageEl.querySelector('h1').textContent + ' | ' + pageEl.querySelector('.prose').textContent + ' | ' + handSteps().map(s => s.d + ':' + s.y).join(' ')`));
  await check('every link holds', `[...handsFromHome()].every(([id, v]) => { if (!v.prev) return id === state.home; const a = sureLife(P(id)), b = sureLife(P(v.prev)); return handsFromHome().get(v.prev).d === v.d - 1 && closeKin(P(v.prev)).has(id) && Math.min(a.e, b.e) - Math.max(a.s, b.s) >= KNOWN_AGE; })`);
  await check('kin goes both ways', `[...D.people.values()].every(p => [...closeKin(p)].every(id => closeKin(P(id)).has(p.id)))`);
  await ev(`pageEl.scrollTop = 1e6`); await sleep(100); await shot('2-steps');
  await ev(`pageEl.querySelector('.steps button').click()`); await sleep(200); await check('a step opens its chain', `state.page.id === handSteps()[0].id`);
  await ev(`goBack()`); await sleep(400); await check('Back', `state.page.id === handSteps().at(-1).id`);
  await ev(`openProfile(state.page.id)`); await sleep(200); await ev(`pageEl.querySelector('[data-chain]').click()`); await sleep(200); await check('from a profile', `state.page.k === 'chain'`);
  await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 800, deviceScaleFactor: 1, mobile: true}); await sleep(300); await shot('3-phone'); await check('fits a phone', `pageEl.scrollWidth <= innerWidth`);
  await send('Emulation.setDeviceMetricsOverride', {width: 1440, height: 900, deviceScaleFactor: 1, mobile: false});
  await ev(`loadText(['0 HEAD','0 @I1@ INDI','1 NAME Ada /Falk/','1 SEX F','1 FAMC @F1@','0 @I2@ INDI','1 NAME Bo /Falk/','1 SEX M','1 FAMS @F1@','1 FAMC @F2@','0 @I3@ INDI','1 NAME Carl /Falk/','1 SEX M','1 BIRT','2 DATE 1920','1 DEAT','2 DATE 2001','1 FAMS @F2@','1 FAMC @F3@','0 @I4@ INDI','1 NAME Dan /Falk/','1 SEX M','1 BIRT','2 DATE 1850','1 DEAT','2 DATE 1930','1 FAMS @F3@','0 @F1@ FAM','1 HUSB @I2@','1 CHIL @I1@','0 @F2@ FAM','1 HUSB @I3@','1 CHIL @I2@','0 @F3@ FAM','1 HUSB @I4@','1 CHIL @I3@','0 TRLR'].join('\\n'), 'living.ged', {save: false})`); await sleep(300); await ev(`openChain()`); await sleep(200); await shot('4-no-dates');
  await check('without dates it starts with the closest ancestor who has them', `chainStart() === '@I3@' && state.page.id === '@I4@' && pageEl.textContent.includes('starts with Ada’s grandfather, because the file has no dates for Ada')`);
  await ev(`loadText(['0 HEAD','0 @I1@ INDI','1 NAME Alone //','0 TRLR'].join('\\n'), 'bare.ged', {save: false})`); await sleep(300); await ev(`openChain()`); await check('nobody to know', `pageEl.textContent.includes('No chain yet')`);
};
