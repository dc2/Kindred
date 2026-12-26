// What using the page costs, with real mouse input and nothing but the DOM, so that any built index.html can be compared:
// PAGE=/some/index.html tools/test/run.sh perf-use. ms of work per action (script, style, layout), and the longest frame.
export default async ({ev, send, sleep}) => {
  await send('Performance.enable'); await sleep(500);
  const mouse = (type, x, y, more = {}) => send('Input.dispatchMouseEvent', {type, x, y, ...more});
  const metrics = async () => Object.fromEntries((await send('Performance.getMetrics')).result.metrics.map(m => [m.name, m.value]));
  const measure = async (name, n, act) => {
    await ev(`globalThis.fr = []; globalThis.frOn = true; { let last = performance.now(); const f = t => { fr.push(t - last); last = t; if (frOn) requestAnimationFrame(f); }; requestAnimationFrame(f); } 0`);
    const a = await metrics(); await act(); await sleep(400); const b = await metrics(), d = k => ((b[k] - a[k]) * 1000 / n).toFixed(1).padStart(6);
    console.log(name.padEnd(22), 'work', d('TaskDuration'), ' script', d('ScriptDuration'), ' style', d('RecalcStyleDuration'), ' layout', d('LayoutDuration'), ' longest frame', (await ev(`frOn = false; Math.max(...fr.slice(2)).toFixed(0)`)).padStart(5));
  };
  const drag = async () => { await mouse('mousePressed', 600, 450, {button: 'left', clickCount: 1}); for (let i = 1; i <= 40; i++) await mouse('mouseMoved', 600 + 6 * i, 450 + 3 * i, {button: 'left', buttons: 1}); await mouse('mouseReleased', 840, 570, {button: 'left', clickCount: 1}); };
  const wheel = async () => { for (let i = 0; i < 30; i++) await mouse('mouseWheel', 600, 450, {deltaX: 0, deltaY: i < 15 ? -60 : 60}); };
  const point = async () => { for (let i = 0; i < 60; i++) await mouse('mouseMoved', 250 + 12 * i, 300 + 60 * Math.sin(i / 3)); };
  const click = sel => ev(`document.querySelector(${JSON.stringify(sel)}).dispatchEvent(new MouseEvent('click', {bubbles: true}))`);
  await measure('nothing, 1 s', 1, () => sleep(1000));
  for (const v of ['tree', 'fan', 'time', 'ped', 'film']){
    await measure(`${v}: open`, 1, async () => { await click(`[data-view="${v}"]`); await sleep(500); });
    await measure(`${v}: drag`, 40, drag); await measure(`${v}: zoom`, 30, wheel); await measure(`${v}: point`, 60, point);
  }
  await click('[data-view="tree"]'); await sleep(600);
  await measure('panel: next person', 6, async () => { for (let i = 0; i < 6; i++){ await ev(`(l => l[${i} % l.length].dispatchEvent(new MouseEvent('click', {bubbles: true})))([...document.querySelectorAll('#panel [data-go]')])`); await sleep(400); } });
};
