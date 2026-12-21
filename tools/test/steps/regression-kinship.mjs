export default async ({ev: ev0, shot, sleep}) => {
  const ev = x => ev0(`__ev(${JSON.stringify(x)})`);
  await sleep(1500); console.log("root", await ev("state.root + P(state.root).name"));
  // kinship labels
  console.log(await ev(`JSON.stringify([...D.people.keys()].filter((_, i) => i % 9 === 0).slice(0, 26).map(id => D.people.has(id) ? id + ' ' + P(id).name + ': ' + kinship(id,state.root).text : null))`));
  // select a distant person and check panel kin line
  await ev(`goTo([...cardEls.values()].map(c=>c.pid).filter(id=>id!==state.root && kinship(id,state.root).a>=4)[0])`);
  await sleep(900);
  console.log('kin line:', await ev(`document.querySelector('.kin')?.textContent`));
  await shot('01-panel-kin');
  await ev(`document.querySelector('[data-showkin]').click()`); await sleep(1400);
  console.log('pill:', await ev(`$('#hlText').textContent`), 'hl cards:', await ev(`[...cardEls.values()].filter(c=>state.hl.pids.has(c.pid)).length`), 'pairs:', await ev(`state.hl.pairs.length`));
  await shot('02-path');
  await ev(`clearHL()`);
  // relate dialog
  await ev(`act('relate')`); await sleep(1200);
  await shot('03-relate'); await ev(`relPair.b=[...D.people.keys()].find(id=>{const k=kinship(id,state.root);return k.kind==='blood'&&k.label.includes('cousin')}); drawRelPick('b'); drawRelOut()`); await sleep(1300); console.log('cousin:', await ev(`$('.kin-big').textContent + ' | ' + $('#relOut .missing')?.textContent`)); await shot('03b-relate-cousin');
  await ev(`relPair.b = [...D.people.keys()].find(id => kinship(id,state.root).kind==='marriage' && kinship(id,state.root).path.length>3) ; drawRelPick('b'); drawRelOut()`); await sleep(1200);
  console.log('relate in-law:', await ev(`$('.kin-big').textContent`));
  await shot('04-relate-inlaw');
  await ev(`dlg.close()`);
};
