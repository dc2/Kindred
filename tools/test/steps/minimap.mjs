export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(1500);
  console.log('initial hidden:', await ev(`mm.hidden`));
  await ev(`zoomBy(2.5)`); await sleep(500);
  console.log('zoomed hidden:', await ev(`mm.hidden + ' ' + mmc.style.width + 'x' + mmc.style.height`));
  await shot('mm-tree');
  // drag on minimap to the right end
  const r = await ev(`(()=>{const r=mmc.getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()`);
  const before = await ev(`cam.x`);
  for (const [t, f] of [['mousePressed', .2], ['mouseMoved', .5], ['mouseMoved', .9], ['mouseReleased', .9]])
    await send('Input.dispatchMouseEvent', {type: t, x: r[0] + r[2] * f, y: r[1] + r[3] * .5, button: 'left', buttons: t === 'mouseReleased' ? 0 : 1, clickCount: 1});
  await sleep(300);
  console.log('cam moved by drag:', before, '->', await ev(`cam.x`), 'dragDist', await ev(`dragDist`));
  await shot('mm-dragged');
  await ev(`$('#lensSel').value='country'; $('#lensSel').dispatchEvent(new Event('change'))`); await sleep(500); await shot('mm-lens');
  await ev(`setView('time')`); await sleep(1000); console.log('time hidden:', await ev(`mm.hidden`)); await shot('mm-time');
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'m',bubbles:true}))`); await sleep(200);
  console.log('M toggled off:', await ev(`mm.hidden && prefs.minimap === false`));
};
