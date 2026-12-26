// The buttons for generations in the tree and the timeline: one step per click, nothing moves.
export default async ({ev: ev0, shot, sleep}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  for (const [view, bar] of [['tree', '#genTree'], ['time', '#genTime']]){
    await ev(`prefs.depth = {up: 3, down: 0}; step(() => { const far = [...ancestorsDist(state.home)].sort((a, b) => b[1].d - a[1].d).find(([id]) => treeDepth(id).up >= 5 && treeDepth(id).down >= 3)[0]; state.root = state.focus = far; state.exp = autoExpansion(far); render({fit: true}); }); setView('${view}')`); await sleep(400);
    const now = () => ev(`['up', 'down'].map(k => parseInt($('${bar} [data-depth-out=' + k + ']').textContent)).join()`), at = () => ev(`Math.round($('${bar} [data-depth="up:1"]').getBoundingClientRect().x - $('${bar} [data-depth="up:-1"]').getBoundingClientRect().x)`);
    const x = await at();
    for (const [b, want] of [['up:1', '4,0'], ['up:1', '5,0'], ['down:1', '5,1'], ['down:1', '5,2'], ['up:-1', '4,2'], ['down:-1', '4,1']]){
      await ev(`$('${bar} [data-depth="${b}"]').click()`); await sleep(250); const got = await now(), moved = await at() - x;
      console.log(got === want && !moved ? 'ok  ' : 'FAIL', view, b, got, moved || '');
    }
    await shot(view);
  }
};
