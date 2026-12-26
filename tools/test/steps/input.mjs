// Real mouse input on the painted views, and files with impossible ancestry.
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  const mouse = (type, x, y, o = {}) => send('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1, ...o});
  const click = async (x, y, n = 1) => { for (let i = 1; i <= n; i++){ await mouse('mousePressed', x, y, {clickCount: i}); await mouse('mouseReleased', x, y, {clickCount: i}); } };
  const at = expr => ev(`(()=>{ const r = stage.getBoundingClientRect(), p = ${expr}; return [r.left + p[0], r.top + p[1]]; })()`);
  await ev(`setDepth('all')`); await sleep(400);
  await ev(`globalThis.far = [...cardEls.values()].find(c => c.n.y === -9 * ROWH && hasParents(P(c.pid)) && c.x * cam.k + cam.x > 300)`);
  let p = await at(`[cam.x + far.x * cam.k, cam.y + far.y * cam.k]`);
  await mouse('mouseMoved', ...p, {button: 'none'}); await sleep(100);
  await check('tooltip on a far-away person', `!tip.hidden && tip.textContent.startsWith(P(far.pid).name)`);
  await click(...p); await sleep(450);
  await check('clicking them selects and zooms in', `state.focus === far.pid && cam.k > .7 && !!far.el`); await shot('1-zoomed-in');
  const k = await ev(`cam.k`); await mouse('mouseWheel', 600, 500, {deltaX: 0, deltaY: 240, button: 'none'}); await sleep(200);
  await check('wheel zooms out', `cam.k < ${k}`);
  const n = await ev(`cardEls.size`); await ev(`$('[data-zoom=focus]').click()`); await sleep(400);
  p = await at(`(()=>{ const b = far.el.querySelector('[data-less]')?.getBoundingClientRect(), r = stage.getBoundingClientRect(); return b ? [b.left + b.width / 2 - r.left, b.top + b.height / 2 - r.top] : [0, 0]; })()`);
  await click(...p); await sleep(400); await check('the − on a card closes that branch', `cardEls.size < ${n}`);
  await ev(`goBack()`); await sleep(500); await check('and Back opens it again', `cardEls.size === ${n}`);
  await ev(`overview(); setView('ped')`); await sleep(400); await shot('2-ped');
  await ev(`globalThis.mo = pedState.top.mo.mo; 0`);
  const spot = `[cam.x + (mo.g + .5) * PED.col * kxOf(cam.k), cam.y + (mo.y + mo.rows / 2) * PED.row * cam.k]`;
  await click(...await at(spot)); await sleep(300); await check('click in the pedigree selects', `state.focus === mo.pid && state.root === state.home`);
  await click(...await at(spot), 2); await sleep(400); await check('double-click on someone selected opens the profile', `state.page?.k === 'person' && state.page.id === mo.pid`); await ev(`closePage(); reroot(mo.pid)`);
  await ev(`setView('fan')`); await sleep(400);
  const f = await ev(`(()=>{ const r = fanLayer.querySelector('[data-n="2"] path.f').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  await click(...f); await sleep(300); await check('click in the fan keeps the centre', `state.focus !== state.root && state.root === mo.pid`);
  // someone who is their own ancestor, and a person with nobody
  await ev(`loadText(['0 HEAD','0 @I1@ INDI','1 NAME A /X/','1 FAMC @F1@','1 FAMS @F2@','0 @I2@ INDI','1 NAME B /X/','1 FAMC @F2@','1 FAMS @F1@','0 @I3@ INDI','1 NAME C /X/','1 FAMS @F1@','1 FAMC @F2@','0 @F1@ FAM','1 HUSB @I2@','1 WIFE @I3@','1 CHIL @I1@','0 @F2@ FAM','1 HUSB @I1@','1 CHIL @I2@','1 CHIL @I3@','0 @I4@ INDI','1 NAME Alone //','0 TRLR'].join('\\n'), 'loop.ged', {save: false})`); await sleep(300);
  for (const v of ['tree', 'fan', 'time', 'ped']){ const t = await ev(`(()=>{ const t = performance.now(); setView('${v}'); flushCam(); return Math.round(performance.now() - t); })()`); await check(`circular ancestry in ${v} (${t} ms)`, `prefs.view === '${v}' && ${t} < 1500`); }
  await ev(`setView('tree'); goTo('@I4@'); showAncestors(); dlg.close(); showLines()`); await check('a person without relatives', `state.focus === '@I4@' && $('#dlgBody').textContent.includes('No ancestors')`); await ev(`dlg.close()`);
};
