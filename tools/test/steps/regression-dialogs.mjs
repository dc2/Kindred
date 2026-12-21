export default async ({ev: ev0, shot, sleep}) => {
  const ev = x => ev0(`__ev(${JSON.stringify(x)})`);
  await sleep(1500); console.log("root", await ev("state.root + P(state.root).name"));
  // checks + stats
  await ev(`act('checks')`); await sleep(800); await shot('13-checks');
  await ev(`$('#dlgBody').scrollTop=900`); await sleep(300); await shot('14-checks2');
  await ev(`dlg.close(); act('stats')`); await sleep(1200);
  await ev(`$('#dlgBody').scrollTop=99999`); await sleep(400); await shot('15-stats');
  console.log('otd/sankey:', await ev(`!!document.querySelector('.otd') + ' ' + !!document.querySelector('.sankey')`));
  await ev(`dlg.close()`);
  await ev(`showPath(kinship([...D.people.keys()].find(id=>kinship(id,state.root).label==='2nd cousin'),state.root).path,'x')`); await sleep(500);
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`); await sleep(200);
  console.log('esc cleared hl:', await ev(`!state.hl && $('#hlPill').hidden`));
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'3',bubbles:true}))`); await sleep(600);
  console.log('key 3 view:', await ev(`prefs.view`));
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'1',bubbles:true}))`); await sleep(600);
  // open everyone reachable and check overlaps
  await ev(`globalThis.__overlaps = () => { let o = 0; for (const row of treeRows.values()) for (let i = 1; i < row.length; i++) if (row[i].x - row[i-1].x < LAY.W - 1) o++; return o + ' of ' + cardEls.size + ' cards'; }`);
  await ev(`setDepth('all')`); await sleep(400); console.log('all generations overlaps:', await ev(`__overlaps() + '; ' + $('#shownOut').textContent`)); await shot('16-all');
  await ev(`(()=>{ for (let i = 0; i < 60; i++){ const ex = copyExp(); let n = 0; for (const x of lastNodes) for (const k of ['up','down','sib']) if (x[k]){ ex[k].add(x.pid); n++; } if (!n) break; state.exp = ex; render({instant: true}); } })()`); await sleep(400);
  console.log('overlaps:', await ev(`__overlaps() + '; ' + $('#shownOut').textContent`)); await shot('17-everyone');
};
