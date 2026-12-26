// A click on empty ground selects nobody, in every view; Back selects again. The tooltip goes when nothing is under the pointer. Real mouse input.
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(300);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  const mouse = (type, p, more = {}) => send('Input.dispatchMouseEvent', {type, x: p[0], y: p[1], ...more}), click = async p => { for (const type of ['mousePressed', 'mouseReleased']) await mouse(type, p, {button: 'left', clickCount: 1}); await sleep(450); };
  // a spot with nothing on it, well away from anything
  const empty = `(() => { const r = stage.getBoundingClientRect(); for (let y = r.height - 130; y > 60; y -= 20) for (let x = 330; x < r.width - 90; x += 20){ let ok = true; for (const [a, b] of [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]]){ const e = {clientX: r.left + x + a, clientY: r.top + y + b}, el = document.elementFromPoint(e.clientX, e.clientY); e.target = el; if (!el || !stage.contains(el) || el.closest('.card,.fseg,.tlbar,.mt,.ctl,.rail,.genhead,.hlpill,button') || hitAt(e) || lineAt(e)){ ok = false; break; } } if (ok) return [r.left + x, r.top + y]; } return null; })()`;
  await ev(`setPanel(true); globalThis.fa = fatherOf(P(state.home)).id; 0`); const width = await ev(`stage.clientWidth`);
  for (const v of ['tree', 'fan', 'leaf', 'sky', 'rings', 'river', 'time', 'ped', 'film']){
    await ev(`setView('${v}'); fitView()`); await sleep(500); await ev(`select(fa)`); await sleep(700); await ev(`fitView()`); await sleep(700); const p = await ev(empty); if (!p){ console.log('FAIL', v, 'no empty spot'); continue; }
    await click(p); await check(`${v}: nobody is selected`, `state.none && picked() === null && !$('.sel[data-pid]') && !(shaped() && leafSel) && !(prefs.view === 'ped' && pedState.sel) && /Nobody/.test(panel.textContent) || [state.none, !!$('.sel[data-pid]'), !!leafSel, panel.textContent]`);
    if (v === 'tree' || v === 'river' || v === 'fan') await shot(`1-${v}`);
    await check(`${v}: a second click changes nothing`, `(() => { const i = nav.i; selectNone(); return nav.i === i; })()`);
    await ev(`goBack()`); await sleep(500); await check(`${v}: Back selects again`, `picked() === fa && panel.textContent.includes(P(fa).name)`);
  }
  await check('the chart keeps its room', `stage.clientWidth === ${width}`);
  await ev(`setView('fan'); selectNone()`); await sleep(400); await ev(`select(state.root)`); await check('the person in the middle can be selected from there', `picked() === state.root`);
  await ev(`setView('fan'); fitView()`); await sleep(500); const seg = await ev(`(b => [b.left + b.width / 2, b.top + b.height / 2])(fanLayer.querySelector('[data-n="5"] path.f').getBoundingClientRect())`), off = await ev(empty);
  await mouse('mouseMoved', seg); await sleep(100); await check('fan: pointing shows who it is', `!tip.hidden`); await mouse('mouseMoved', off); await sleep(100); await check('and nothing on empty ground', `tip.hidden`);
  await mouse('mouseMoved', seg); await sleep(100); await ev(`cam.x += 4000; applyCam()`); await sleep(400); await check('nor when the fan moves away from under the pointer', `tip.hidden`);
};
