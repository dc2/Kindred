export default async ({ev: ev0, shot, sleep}) => {
  const ev = x => ev0(`__ev(${JSON.stringify(x)})`);
  await sleep(1500); console.log("root", await ev("state.root + P(state.root).name"));
  // timeline
  await ev(`setView('time')`); await sleep(1600);
  console.log('tl bars:', await ev(`tlState.items.length + ' items, ' + document.querySelectorAll('.tlbar').length + ' drawn, ' + $('#tlOut').textContent`));
  await shot('09-timeline');
  await ev(`$('#lensSel').value='default'; $('#lensSel').dispatchEvent(new Event('change'))`); await sleep(600);
  const r = await ev(`(()=>{const r=stage.getBoundingClientRect(); const x=cam.x+tlState.X(1925)*cam.k; stage.dispatchEvent(new PointerEvent('pointermove',{clientX:r.left+x,clientY:r.top+300,bubbles:true,pointerType:'mouse'})); return x})()`);
  await sleep(300);
  console.log('scrub:', await ev(`$('#tlScrub').textContent`));
  await shot('10-timeline-scrub');
  await ev(`zoomAt(400,300,2.2)`); await sleep(300); await shot('11-timeline-zoom');
  await ev(`$('#tlGroup').click()`); await sleep(900); await shot('12-timeline-ungrouped');
  await ev(`select(document.querySelectorAll('.tlbar')[20].dataset.pid)`); await sleep(500);
  await ev(`setView('tree')`); await sleep(800);
};
