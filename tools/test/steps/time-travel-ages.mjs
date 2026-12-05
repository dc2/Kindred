export default async ({ev: ev0, shot, sleep}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(1500);
  const id = await ev(`[...D.people.values()].find(p=>p.name==='Per Lindqvist').id`);
  await ev(`select('${id}'); setTT(true); state.tt.year=1912; applyTT(); const c=cardEls.get('${id}'); animateCam(camFor(c.tx,c.ty,.9),0)`); await sleep(700); await shot('tt-age');
};
