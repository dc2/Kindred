// Butterfly effect: who would be missing without one person, and what the river shows of it.
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  await ev(`prefs.fanGens = 9; setView('river'); overview(); globalThis.who = slotTree(state.home, 6).gens[5].find(s => s.n % 2 && hasParents(P(s.pid))).pid`); await sleep(400);
  await ev(`ctxPerson(who).it.find(x => x[0] === 'Butterfly effect')[1]()`); await sleep(300); await check('at first everyone is there', `state.hl.at < 1 && nodeAlpha(state.home) === 1`); await sleep(1300); await shot('1-wave');
  await check('it goes dark from the top', `state.hl.at > 0 && state.hl.at < state.hl.gens && nodeAlpha(who) === .1 && nodeAlpha(state.home) === 1`);
  const w0 = await ev(`$('#hlPill').offsetWidth`); await sleep(3200); await shot('2-done'); const w1 = await ev(`$('#hlPill').offsetWidth`); console.log(Math.abs(w0 - w1) < 2 ? 'ok  ' : 'FAIL', 'the label keeps its width while counting', w0, w1);
  await check('and ends', `state.hl.at === Infinity && nodeAlpha(state.home) === .1`);
  await check('exactly the descendants are missing', `(m => m.size === state.hl.gone.size && [...m.keys()].every(id => state.hl.gone.has(id)))(descDist(who))`);
  await check('nobody missing has two parents left', `[...state.hl.gone.keys()].filter(id => id !== who).every(id => bioOf(P(id)).some(p => p && state.hl.gone.has(p.id)))`);
  await check('the ancestors of that person stay', `[...ancestorsDist(who).keys()].filter(id => id !== who).every(id => nodeAlpha(id) === 1)`);
  await check('the panel shows them', `$('#panel, .panel').textContent.includes(P(who).name)`); await check('the label is one low box', `$('#hlPill').offsetHeight < 64 && $('#hlText').scrollWidth <= $('#hlText').clientWidth + 1`);
  await check('the count is right', `$('#hlText .cnt').textContent === (state.hl.gone.size - 1).toLocaleString() && $('#hlText').textContent.includes('among them')`);
  await check('the label is clear of legend and chart', `(p => p.left >= $('#legend').parentElement.getBoundingClientRect().right && p.right <= stage.getBoundingClientRect().right && leafNow.items.every(i => i.y1 * cam.k + cam.y > p.bottom - stage.getBoundingClientRect().top))($('#hlPill').getBoundingClientRect())`);
  await check('image', `(x => !/NaN|undefined/.test(x.text.replace(/<style>[\\s\\S]*?<\\/style>/g, '')) && x.text.includes('never born') && !new DOMParser().parseFromString(x.text, 'image/svg+xml').querySelector('parsererror'))(exportSVG())`);
  await ev(`$('#hlAgain').click()`); await sleep(100); await check('again', `state.hl.at < 1`); await ev(`$('#hlClose').click()`); await sleep(900); await check('closing brings everyone back', `!state.hl && $('#hlPill').hidden && nodeAlpha(state.home) === 1`);
  await ev(`goBack()`); await sleep(500); await check('Back returns to it, finished', `state.hl?.who === who && state.hl.at === Infinity`); await ev(`clearHL()`);
  await ev(`setView('tree'); globalThis.uncle = siblingsOf(P(fatherOf(fatherOf(P(state.home))).id)).find(hasChildren) || [...D.people.values()].find(p => hasChildren(p) && !ancestorsDist(state.home).has(p.id) && !descDist(state.home).has(p.id)); showWithout(uncle.id)`); await sleep(400); await check('someone outside the direct line is put in the middle', `prefs.view === 'river' && state.root === uncle.id && leafNow.items.some(i => state.hl.gone.has(i.pid))`); await ev(`clearHL()`);
  await ev(`globalThis.lone = [...D.people.values()].find(p => !hasChildren(p)); showWithout(lone.id)`); await check('without children nothing happens', `!state.hl && !ctxPerson(lone.id).it.some(x => x[0] === 'Butterfly effect')`);
  await ev(`overview(); prefs.fanGens = 3; render(); showWithout(who)`); await sleep(400); await check('the chart reaches up to them', `leafNow.pids.has(who)`);
  await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 800, deviceScaleFactor: 1, mobile: true}); await sleep(3500); await ev(`setPanel(false); fitView()`); await sleep(400); await shot('3-phone'); await check('fits a phone', `(b => b.left >= 0 && b.right <= innerWidth)($('#hlPill').getBoundingClientRect())`);
  // circular ancestry must not hang, adoption passes on no blood
  const g = ['0 HEAD', '0 @I1@ INDI', '1 NAME A /X/', '1 SEX M', '1 FAMS @F1@', '1 FAMC @F2@', '0 @I2@ INDI', '1 NAME B /X/', '1 SEX M', '1 FAMC @F1@', '1 FAMS @F2@', '0 @I3@ INDI', '1 NAME C /X/', '1 FAMC @F1@', '2 PEDI adopted', '0 @F1@ FAM', '1 HUSB @I1@', '1 CHIL @I2@', '1 CHIL @I3@', '0 @F2@ FAM', '1 HUSB @I2@', '1 CHIL @I1@', '0 TRLR'].join('\n');
  await ev(`loadText(${JSON.stringify(g)}, 'c.ged', {save: false})`); await sleep(300); await check('adopted children stay, circles end', `[...without('@I1@').keys()].join() === '@I1@,@I2@'`);
};
