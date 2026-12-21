// Phone width: the trail, controls and pedigree must still fit. Run by run.sh at 390 x 800.
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`);
  await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 800, deviceScaleFactor: 1, mobile: true}); await sleep(500);
  await ev(`goTo(slotTree(state.home, 50).gens[11][0].pid)`); await sleep(500); await shot('1-tree');
  await ev(`setView('ped')`); await sleep(400); await shot('2-ped'); await ev(`setView('fan')`); await sleep(400); await shot('3-fan');
  console.log('page wider than screen:', await ev(`document.documentElement.scrollWidth > innerWidth`));
};
