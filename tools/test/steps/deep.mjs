// Seventeen generations in every view, plus direct lines and the ancestor list.
export default async ({ev: ev0, shot, sleep}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(500);
  await shot('0-start');
  await ev(`setDepth('all')`); await sleep(500); await shot('1-tree-all');
  console.log('depth:', await ev(`[...document.querySelectorAll('#genTree output')].map(o => o.textContent).join(' ')`), '| rows', await ev(`treeRows.size`), '| elements', await ev(`live.size`));
  await ev(`(()=>{ const c = [...cardEls.values()].filter(c => c.n.y < -10 * ROWH)[3]; Object.assign(cam, camFor(c.x, c.y, .3)); applyCam(); })()`); await sleep(300); await shot('2-tree-far');
  await ev(`zoomBy(3)`); await sleep(500); await shot('3-tree-near');
  await ev(`setView('ped')`); await sleep(500); await shot('4-ped');
  await ev(`fitView()`); await sleep(400); await shot('5-ped-fit');
  await ev(`select(slotTree(state.home, 50).gens.at(-1)[0].pid)`); await sleep(400); await ev(`$('[data-zoom=focus]').click()`); await sleep(400); await shot('6-ped-deep');
  const hit = await ev(`(()=>{ const s = pedState.sel, k = kxOf(cam.k); const h = hitPed(cam.x + (s.g + .5) * PED.col * k, cam.y + (s.y + .5) * PED.row * cam.k); return h && h.pid === s.pid })()`); console.log('pedigree hit test:', hit);
  await ev(`setView('fan')`); await sleep(600); await shot('7-fan'); console.log('fan rings:', await ev(`$('#fanOut').textContent`), 'segments', await ev(`document.querySelectorAll('.fseg').length`));
  await ev(`showLines()`); await sleep(300); await shot('8-lines');
  await ev(`document.querySelector('.dlines button:nth-child(3)').click()`); await sleep(500); await shot('9-longest-line');
  console.log('line:', await ev(`$('#hlText').textContent + ' | ' + cardEls.size + ' cards | zoom ' + cam.k.toFixed(2)`));
  await ev(`showAncestors(); $('#dlgBody details:nth-of-type(9)').open = true`); await sleep(400); await shot('10-list'); await ev(`dlg.close()`);
  await ev(`setTT(true); setView('ped'); state.tt.year = 1650; applyTT()`); await sleep(400); await shot('11-ped-1650');
  await ev(`setTT(false); prefs.lens = 'country'; lensCache = null; setView('time')`); await sleep(500); await shot('12-time');
};
