// Where the time of a frame goes while dragging and zooming, painting included: milliseconds per frame and thread. Run it with GPU=1.
export default async ({ev: ev0, send, sleep, on}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`), {GED, PRE, VIEWS = 'tree,fan,time,ped,film,leaf,river'} = process.env;
  await send('Emulation.setDeviceMetricsOverride', {width: 2150, height: 860, deviceScaleFactor: 1.6, mobile: false}); await sleep(300);
  if (GED){ const {result: {root}} = await send('DOM.getDocument'), {result} = await send('DOM.querySelector', {nodeId: root.nodeId, selector: '#fileIn'}); await send('DOM.setFileInputFiles', {nodeId: result.nodeId, files: [GED]}); await sleep(2500); }
  await ev(`setView('ped')`); if (PRE) await ev(PRE);
  const paths = {drag: `cam.x = c.x + 200 * Math.sin(n / 8); cam.y = c.y + 60 * Math.sin(n / 9);`, zoom: `Object.assign(cam, zoomedAt(stage.clientWidth / 2, stage.clientHeight / 2, c.k * (1 + .5 * Math.sin(n / 60 * Math.PI)), c));`};
  for (const v of VIEWS.split(',')) for (const [what, move] of Object.entries(paths)){
    await ev(`setView('${v}')`); await sleep(1200); const all = [], names = new Map(), threads = new Map(); on['Tracing.dataCollected'] = p => all.push(...p.value);
    await send('Tracing.start', {transferMode: 'ReportEvents', categories: 'devtools.timeline,disabled-by-default-devtools.timeline,cc,gpu,viz'});
    const pace = await ev(`(async () => { const c = {...cam}, t = performance.now(); for (let n = 1; n <= 60; n++){ ${move} applyCam(); await new Promise(requestAnimationFrame); } const ms = (performance.now() - t) / 60; Object.assign(cam, c); applyCam(); return ms; })()`);
    const done = new Promise(r => on['Tracing.tracingComplete'] = r); await send('Tracing.end'); await done;
    for (const e of all){ const k = `${e.pid}/${e.tid}`; if (e.name === 'thread_name') names.set(k, e.args.name); if (e.ph === 'X') (threads.get(k) || threads.set(k, []).get(k)).push(e); }
    const sum = n => { let t = 0; for (const [k, l] of threads) if (names.get(k)?.startsWith(n)){ let end = 0; for (const e of l.sort((a, b) => a.ts - b.ts || b.dur - a.dur)) if (e.ts >= end){ t += e.dur; end = e.ts + e.dur; } } return (t / 60000).toFixed(1).padStart(6); };
    console.log(`${v} ${what}`.padEnd(12), 'page', sum('CrRendererMain'), ' painting', sum('ThreadPool'), ' graphics', sum('CrGpuMain'), ' screen', sum('Viz'), ' a frame every', pace.toFixed(1), 'ms'); } };
