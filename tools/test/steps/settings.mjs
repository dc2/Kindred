// Views remember how they were left: after switching, after a reload, and in a newer copy of the same file.
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  const reload = async () => { await send('Page.reload'); await sleep(1500); }, near = (a, b) => `(Math.abs(${a} - ${b}) < 1.5)`;
  await ev(`setDepth('up', -1); setDepth('up', -1); setDepth('up', -1)`); await sleep(400); const up = await ev(`openDepth().up`), n = await ev(`cardEls.size`);
  await ev(`zoomBy(1.4)`); await sleep(400); await ev(`cam.x += 150; applyCam()`); await sleep(700); const c = await ev(`({...cam})`);
  await ev(`setView('ped')`); await sleep(200); await ev(`cam.y -= 90; applyCam()`); await sleep(100); const pc = await ev(`({...cam})`); await ev(`setView('tree')`); await sleep(300);
  await check('switching away and back keeps the place', `${near('cam.x', c.x)} && ${near('cam.y', c.y)} && ${near('cam.k * 100', c.k * 100)}`);
  await ev(`setView('film')`); await sleep(200); await ev(`$('#fmRate').click(); filmYear(1800)`); await sleep(100); await ev(`setView('tree')`); await sleep(700);
  await reload(); await check('depth and open branches after a reload', `openDepth().up === ${up} && cardEls.size === ${n}`); await check('camera after a reload', `${near('cam.x', c.x)} && ${near('cam.y', c.y)}`); 
  await ev(`setView('ped')`); await sleep(200); await check('pedigree place after a reload', `${near('cam.y', pc.y)}`); await ev(`setView('film')`); await sleep(200); await check('Lights year and speed', `film.year === 1800 && film.rate === 2 && $('#fmRate').textContent === '2×'`); await ev(`setView('tree')`);
  await ev(`overview()`); await sleep(400); await check('Overview keeps the chosen depth', `openDepth().up === ${up}`); await ev(`reroot(fatherOf(P(state.home)).id)`); await sleep(400); await check('a new start keeps it too', `openDepth().up === ${up}`);
  await ev(`goTo(state.home)`); await sleep(300); await ev(`overview()`); await sleep(300); await ev(`collapse(motherOf(P(state.home)).id, 'up')`); await sleep(800); const m = await ev(`cardEls.size`); await reload(); await check('a branch closed by hand stays closed', `cardEls.size === ${m}`);
  await ev(`quick.toggle(motherOf(P(state.home)).id); setHome(fatherOf(P(state.home)).id); overview()`); await sleep(800); const home = await ev(`state.home`);
  await ev(`loadText(state.text + '\\n0 @NEW1@ INDI\\n1 NAME New /Person/', state.fileName, {save: false})`); await sleep(500); await check('a newer copy carries on', `D.people.has('@NEW1@') && state.home === '${home}' && state.root === '${home}' && quick.stars().length === 1`);
  await ev(`loadText(['0 HEAD','0 ${home} INDI','1 NAME Someone /Else/','0 @Q@ INDI','1 NAME Q //','0 TRLR'].join('\\n'), 'other.ged', {save: false})`); await sleep(400); await check('another file does not', `state.home === '${home}' && P(state.home).name === 'Someone Else' && state.exp.up.size === 0`);
  await ev(`act('sample')`); await sleep(500); await ev(`resetTree()`); await sleep(400); await check('Reset goes back to the automatic depth', `prefs.depth === null && openDepth().up !== ${up}`);
  await ev(`setPanel(true)`); await check('no more than 12 files kept', `(() => { for (let i = 0; i < 20; i++){ state.fileName = 'f' + i; state.fileKey = 'k' + i; recallFile(); rememberView(); } return Object.keys(localStorage).filter(k => k.startsWith('kindred.view.')).length <= 12; })()`);
};
