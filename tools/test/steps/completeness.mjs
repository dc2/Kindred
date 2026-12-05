export default async ({ev: ev0, shot, sleep}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(1500);
  console.log(await ev(`JSON.stringify(pedigreeCompleteness(state.root))`).then(x => x.slice(0, 400)));
  await ev(`act('checks')`); await sleep(800); await shot('pc');
};
