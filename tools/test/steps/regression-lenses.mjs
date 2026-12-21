export default async ({ev: ev0, shot, sleep}) => {
  const ev = x => ev0(`__ev(${JSON.stringify(x)})`);
  await sleep(1500); console.log("root", await ev("state.root + P(state.root).name"));
  // lens
  for (const l of ['country','century','complete']){
    await ev(`$('#lensSel').value='${l}'; $('#lensSel').dispatchEvent(new Event('change'))`); await sleep(700);
    await shot('05-lens-' + l);
  }
  await ev(`document.querySelector('#legend .lg').click()`); await sleep(500);
  console.log('legend hl:', await ev(`$('#hlText').textContent + ' / ' + [...cardEls.values()].filter(c=>state.hl.pids.has(c.pid)).length`));
  await shot('06-legend-hl');
  await ev(`clearHL()`);
  // hover lineage
  await ev(`setLineage(state.root)`); await sleep(400);
  console.log('lineage lit:', await ev(`state.hover.pids.size`));
  await shot('07-lineage');
  await ev(`setLineage(null)`);
  // fan with lens
  await ev(`setView('fan')`); await sleep(1200); await shot('08-fan-lens');
};
