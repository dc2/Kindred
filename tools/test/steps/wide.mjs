// The timeline fills the width at every zoom, its axis shows only years someone lived in, and no labels touch.
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(300);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  await ev(`setPanel(false); setView('time'); setDepth('all')`);
  for (const [w, h] of [[2150, 700], [1400, 800], [390, 800]]){
    await send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: w < 500}); await sleep(200); await ev(`fitView()`); await sleep(500); await shot(`${w}-fit`);
    for (const f of [1, 3, .01]){
      await ev(`Object.assign(cam, zoomedAt(viewSize().w / 2, viewSize().h / 2, cam.k * ${f})); flushCam()`); await sleep(250); if (f !== 1) await shot(`${w}-x${f}`);
      await check(`${w} px, ${f}: labels apart, inside the lives`, `(l => l.every((s, i) => +s.textContent >= tlState.y0 && +s.textContent <= tlState.y1 && (!i || s.getBoundingClientRect().left - l[i - 1].getBoundingClientRect().right > 4)))([...tlAxis.children])`);
      await check(`${w} px, ${f}: as wide as the screen`, `(b => b.width > viewSize().w * .75 || b.width)(tlLayer.querySelector('.tl-bg').getBoundingClientRect())`);
    }
  }
  await send('Emulation.setDeviceMetricsOverride', {width: 1400, height: 800, deviceScaleFactor: 1, mobile: false}); await sleep(300); await ev(`fitView()`); await sleep(400);
  await check('all rows in sight', `(b => b.height < viewSize().h)(tlLayer.querySelector('.tl-bars').getBoundingClientRect())`);
  await ev(`showBar(state.home)`); await sleep(400); await shot('found'); await check('a chosen life is brought to where it can be read', `(b => b.left > 0 && b.left < 1000 && b.height > 14)(tlLayer.querySelector('.tlbar[data-pid="' + state.home + '"] .b').getBoundingClientRect())`);
  await ev(`cam.k = .32; cam.x = 20; cam.y = 60; flushCam()`); await sleep(300); await shot('texts'); await check('texts are not stretched', `(t => { const b = t.getBoundingClientRect(), r = b.width / b.height, g = t.getBBox(); return Math.abs(r / (g.width / g.height) - 1) < .05 || [r, g.width / g.height]; })(tlLayer.querySelector('.tlh'))`);
};
