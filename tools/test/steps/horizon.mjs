// The horizon of lives: one line for everyone with a date, pointing, opening, the picture and both languages.
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(300);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  await ev(`openHorizon()`); await sleep(300); await shot('1-all');
  await check('one line for everyone with dates', `horizon().rows.length === [...D.people.values()].filter(lifeRange).length && horizon().lines.reduce((n, l) => n + l.d.split('M').length - 1, 0) === horizon().rows.length`);
  await check('oldest at the bottom', `horizon().rows.every((r, i, l) => !i || l[i - 1].s <= r.s)`); await check('no scrolling', `pageEl.scrollHeight <= pageEl.clientHeight || [pageEl.scrollHeight, pageEl.clientHeight]`);
  const at = await ev(`(() => { const h = horizon(), i = h.rows.length >> 1, r = h.rows[i], b = document.querySelector('.hzf').getBoundingClientRect(); globalThis.who = r.id; return [b.left + ((r.s + r.e) / 2 - h.y0) / (h.y1 - h.y0) * b.width, b.top + (h.rows.length - i - .5) / h.rows.length * b.height]; })()`);
  await send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: at[0], y: at[1]}); await sleep(150); await check('pointing names them', `!tip.hidden && tip.textContent.startsWith(P(who).name)`); await shot('2-pointed');
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', {type, x: at[0], y: at[1], button: 'left', clickCount: 1}); await sleep(250); await check('a click opens them', `state.page.k === 'person' && state.page.id === who && tip.hidden`);
  await ev(`goBack()`); await sleep(300); await check('and Back', `state.page.k === 'horizon'`);
  await ev(`openHorizon('line')`); await sleep(250); await shot('3-line'); await check('only the direct line', `horizon('line').rows.every(r => directLine(state.home).has(r.id))`);
  await check('the picture stands alone', `(s => new DOMParser().parseFromString(s, 'image/svg+xml').querySelector('parsererror') === null && !/var\\(|NaN|undefined/.test(s) && !s.includes(P(state.home).name))(horizonSVG())`);
  await ev(`setLang('de')`); await sleep(500); await shot('4-de'); await ev(`setLang('en')`); await sleep(400); await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 800, deviceScaleFactor: 1, mobile: true}); await ev(`openHorizon()`); await sleep(400); await shot('5-phone'); await check('fits a phone', `pageEl.scrollWidth <= pageEl.clientWidth`);
};
