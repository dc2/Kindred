export default async ({ev: ev0, shot, sleep}) => {
  const ev = x => ev0(`__ev(${JSON.stringify(x)})`);
  await sleep(1500); console.log("root", await ev("state.root + P(state.root).name"));
  // kinship labels
  console.log(await ev(`JSON.stringify([...D.people.keys()].filter((_, i) => i % 9 === 0).slice(0, 26).map(id => D.people.has(id) ? id + ' ' + P(id).name + ': ' + kinship(id,state.root).text : null))`));
  // select a distant person and check panel kin line
  await ev(`goTo([...cardEls.keys()].map(k=>cardEls.get(k).el.dataset.pid).filter(id=>id!==state.root && kinship(id,state.root).a>=4)[0])`);
  await sleep(900);
  console.log('kin line:', await ev(`document.querySelector('.kin')?.textContent`));
  await shot('01-panel-kin');
  await ev(`document.querySelector('[data-showkin]').click()`); await sleep(1400);
  console.log('pill:', await ev(`$('#hlText').textContent`), 'hl cards:', await ev(`document.querySelectorAll('.card.hl').length`), 'hlln:', await ev(`[...document.querySelectorAll('.hlln')].filter(e=>e.getAttribute('d')).length`));
  await shot('02-path');
  await ev(`clearHL()`);
  // relate dialog
  await ev(`act('relate')`); await sleep(1200);
  await shot('03-relate'); await ev(`relPair.b=[...D.people.keys()].find(id=>{const k=kinship(id,state.root);return k.kind==='blood'&&k.label.includes('cousin')}); drawRelPick('b'); drawRelOut()`); await sleep(1300); console.log('cousin:', await ev(`$('.kin-big').textContent + ' | ' + $('#relOut .missing')?.textContent`)); await shot('03b-relate-cousin');
  await ev(`relPair.b = [...D.people.keys()].find(id => kinship(id,state.root).kind==='marriage' && kinship(id,state.root).path.length>3) ; drawRelPick('b'); drawRelOut()`); await sleep(1200);
  console.log('relate in-law:', await ev(`$('.kin-big').textContent`));
  await shot('04-relate-inlaw');
  await ev(`dlg.close()`);
  // lens
  for (const l of ['country','century','complete']){
    await ev(`$('#lensSel').value='${l}'; $('#lensSel').dispatchEvent(new Event('change'))`); await sleep(700);
    await shot('05-lens-' + l);
  }
  await ev(`document.querySelector('#legend .lg').click()`); await sleep(500);
  console.log('legend hl:', await ev(`$('#hlText').textContent + ' / ' + document.querySelectorAll('.card.hl').length`));
  await shot('06-legend-hl');
  await ev(`clearHL()`);
  // hover lineage
  await ev(`setLineage(state.root)`); await sleep(400);
  console.log('lineage lit:', await ev(`document.querySelectorAll('.card.lin').length`));
  await shot('07-lineage');
  await ev(`setLineage(null)`);
  // fan with lens
  await ev(`setView('fan')`); await sleep(1200); await shot('08-fan-lens');
  // timeline
  await ev(`setView('time')`); await sleep(1600);
  console.log('tl bars:', await ev(`document.querySelectorAll('.tlbar').length + ' ' + $('#tlOut').textContent`));
  await shot('09-timeline');
  await ev(`$('#lensSel').value='default'; $('#lensSel').dispatchEvent(new Event('change'))`); await sleep(600);
  const r = await ev(`(()=>{const r=stage.getBoundingClientRect(); const x=cam.x+tlState.X(1925)*cam.k; stage.dispatchEvent(new PointerEvent('pointermove',{clientX:r.left+x,clientY:r.top+300,bubbles:true,pointerType:'mouse'})); return x})()`);
  await sleep(300);
  console.log('scrub:', await ev(`$('#tlScrub').textContent`));
  await shot('10-timeline-scrub');
  await ev(`zoomAt(400,300,2.2)`); await sleep(300); await shot('11-timeline-zoom');
  await ev(`$('#tlGroup').click()`); await sleep(900); await shot('12-timeline-ungrouped');
  await ev(`select(document.querySelectorAll('.tlbar')[20].dataset.pid)`); await sleep(500);
  await ev(`setView('tree')`); await sleep(800);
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
  // expand everything and check overlaps
  for (let i = 0; i < 80; i++){ const n = await ev(`(()=>{const b=document.querySelector('#cards .more'); if(!b) return 0; b.click(); return 1})()`); if (!n) break; await sleep(60); }
  await sleep(900);
  console.log('overlaps:', await ev(`(()=>{const a=[...cardEls.values()];let o=0;for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++)if(Math.abs(a[i].tx-a[j].tx)<LAY.W-1&&Math.abs(a[i].ty-a[j].ty)<LAY.H-1)o++;return o+' of '+a.length+' cards; '+$('#shownOut').textContent})()`));
};
