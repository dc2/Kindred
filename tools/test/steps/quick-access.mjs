export default async ({ev: ev0, shot, sleep}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(1500);
  const ids = await ev(`[...cardEls.values()].map(c=>c.el.dataset.pid).filter(id=>id!==state.root).slice(0,5)`);
  for (const id of ids){ await ev(`goTo('${id}')`); await sleep(150); }
  await ev(`document.querySelector('#panel [data-star]').click()`); await sleep(300);
  await ev(`goTo('${ids[1]}')`); await sleep(200);
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'s',bubbles:true}))`); await sleep(300);
  console.log('stars:', await ev(`quick.stars().map(id=>P(id).name).join(', ')`), '| card marks:', await ev(`document.querySelectorAll('.cstar').length`));
  await shot('q-panel');
  await ev(`q.focus(); showResults()`); await sleep(300);
  console.log('quick list:', await ev(`[...results.children].map(e=>e.className==='rh'?'['+e.textContent+']':e.querySelector('.n').textContent).join(' | ')`));
  await shot('q-search');
  await ev(`q.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true})); q.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`); await sleep(400);
  console.log('chose ->', await ev(`P(state.focus).name`));
};
