// How are they related: the diagram fits the dialog, whatever the distance, and nobody covers anybody.
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  const fits = `(w => w.scrollWidth <= w.clientWidth || [w.scrollWidth, w.clientWidth])($('.kd-wrap'))`;
  const clear = `(l => l.every((a, i) => l.slice(i + 1).every(b => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)))([...document.querySelectorAll('.kd-n rect')].map(e => e.getBoundingClientRect()))`;
  await ev(`globalThis.far = d => [...ancestorsDist(state.home)].find(([, v]) => v.d === d)[0]; globalThis.show = (a, b) => { dlg.open && dlg.close(); openRelate(a, b); }`);
  for (const [w, h, phone] of [[1440, 900, false], [390, 800, true]]){
    await send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: phone}); await sleep(200);
    for (const d of [2, 5, 9, 16]){ await ev(`globalThis.show(state.home, far(${d}))`); await sleep(300); await shot(`${w}-${d}`); await check(`${w}: ${d} generations fit`, fits); await check('nobody is covered', clear); await ev(`globalThis.show(far(${d}), state.home)`); await sleep(200); await check('and the other way round', fits); await check('nobody is covered', clear); }
    await check('the two pickers are level', `(l => ${phone} || new Set(l.map(e => Math.round(e.getBoundingClientRect().top))).size === 1)([...document.querySelectorAll('.rpick input')])`);
  }
  await send('Emulation.setDeviceMetricsOverride', {width: 1440, height: 900, deviceScaleFactor: 1, mobile: false}); await sleep(200);
  await ev(`globalThis.cou = [...D.people.keys()].map(id => [id, kinship(id, state.home)]).filter(([, k]) => k.kind === 'blood' && k.a > 1 && k.b > 1).sort((a, b) => b[1].path.length - a[1].path.length)[0][0]; globalThis.show(state.home, cou)`); await sleep(300); await shot('cousin'); await check('the most distant cousin fits', fits); await check('nobody is covered', clear);
  await check('nobody is covered, whoever it is', `(bad => !bad.length || bad.slice(0, 3))([...D.people.keys()].filter((_, i) => i % 5 === 0).filter(id => { const k = kinship(id, state.home); if (!k?.path || k.path.length < 2) return false; const h = pathDiagram(k.path), l = [...h.matchAll(/translate\\(([\\d.]+),([\\d.]+)\\)/g)].map(m => [+m[1], +m[2]]); return l.some((a, i) => l.slice(i + 1).some(b => Math.abs(a[0] - b[0]) < 156 && Math.abs(a[1] - b[1]) < 52)); }))`);
};
