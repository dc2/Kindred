// The menu: every entry works, fits the window, follows the keyboard, and is short without a file.
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  const fits = `(b => b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight && b.right <= innerWidth || [b.left, b.top, b.right, b.bottom])(menu.getBoundingClientRect())`;
  await ev(`menuBtn.click()`); await sleep(100); await shot('desktop'); await check('fits without scrolling', `${fits} === true && menu.scrollHeight <= menu.clientHeight + 1`); await check('names the selected person', `$('#mgWho').textContent === P(state.focus).name`);
  await check('no entry twice', `(a => new Set(a).size === a.length)([...menu.querySelectorAll('[data-act]')].map(b => b.dataset.act))`);
  await check('Map is always in sight', `(b => b.offsetParent && b.textContent === 'Map')($('#viewSeg [data-act=map]'))`);
  const key = async k => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', {type, key: k, code: k}); await sleep(60); };
  await ev(`closeMenu(); menuBtn.focus()`); await key('ArrowDown'); await key('ArrowDown'); await check('arrow keys', `document.activeElement.dataset.act === 'day' && !menu.hidden`); await key('Escape'); await check('Escape closes it', `menu.hidden && document.activeElement === menuBtn`);
  for (const a of ['compare', 'file', 'profile', 'day', 'relate', 'dna', 'clues', 'checks', 'notes', 'map', 'cal', 'patterns', 'film', 'chain', 'lines', 'list', 'stats', 'book', 'poster', 'export', 'share', 'keys']){
    await ev(`dlg.open && dlg.close(); film.on && playFilm(false); state.page = null; syncPage(); clearHL(); prefs.view !== 'tree' && setView('tree'); globalThis.clicked = 0; $('#cmpIn').click = () => { clicked = 1; }; menuBtn.click(); menu.querySelector('[data-act=${a}]').click()`); await sleep(120);
    await check(`${a} opens`, `menu.hidden && (!!state.page || dlg.open || !!state.hl || prefs.view === 'film' || clicked === 1)`);
  }
  await ev(`dlg.open && dlg.close(); state.page = null; syncPage()`);
  await send('Emulation.setDeviceMetricsOverride', {width: 1000, height: 420, deviceScaleFactor: 1, mobile: false}); await ev(`menuBtn.click()`); await sleep(100); await check('fits a low window', fits); await ev(`closeMenu()`);
  await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 800, deviceScaleFactor: 1, mobile: true}); await sleep(100); await ev(`menuBtn.click()`); await sleep(100); await shot('phone'); await check('Map in sight on a phone too', `(b => b.left >= 0 && b.right <= $('#viewSeg').getBoundingClientRect().right + 1)($('#viewSeg [data-act=map]').getBoundingClientRect())`); await check('fits a phone', fits); await ev(`closeMenu()`);
  await send('Emulation.setDeviceMetricsOverride', {width: 1440, height: 900, deviceScaleFactor: 1, mobile: false}); await send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-color-scheme', value: 'dark'}]}); await ev(`setView('tree'); menuBtn.click()`); await sleep(200); await shot('dark'); await ev(`closeMenu(); closeFile(); menuBtn.click()`); await sleep(100); await shot('nofile'); await check('without a file only what works', `[...menu.querySelectorAll('button')].filter(b => b.offsetParent).map(b => b.dataset.act).join() === 'open,sample,keys' && [...menu.querySelectorAll('h4')].filter(b => b.offsetParent).length === 1`);
};
