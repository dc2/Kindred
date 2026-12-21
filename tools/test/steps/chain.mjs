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
  await ev(`loadText(['0 HEAD','0 @I1@ INDI','1 NAME Alone //','0 TRLR'].join('\\n'), 'bare.ged', {save: false})`); await sleep(300); await ev(`openChain()`); await check('nobody to know', `pageEl.textContent.includes('No chain yet')`);
};
