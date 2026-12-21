export default async ({ev: ev0, shot, sleep}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(300);
  await ev(`document.documentElement.dataset.theme = 'dark'`); await ev(`setDepth('all')`); await sleep(500); await ev(`zoomBy(3)`); await sleep(400); await shot('1-tree');
  await ev(`setView('ped')`); await sleep(400); await shot('2-ped'); await ev(`setView('fan')`); await sleep(400); await shot('3-fan');
  await ev(`openChain()`); await sleep(300); await shot('4-chain'); await ev(`closePage(); openShare()`); await sleep(300); await shot('5-share'); };
