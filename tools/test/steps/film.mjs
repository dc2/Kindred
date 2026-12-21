// Family film: plays, pauses, scrubs, keeps its place, and stays smooth.
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  const key = k => ev(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'${k}',bubbles:true}))`), at = y => ev(`playFilm(false); film.year = ${y}; drawFilm()`);
  await key('v'); await sleep(300); await check('opens paused at the beginning', `state.page.k === 'film' && !film.on && film.year === filmData().y0`);
  console.log('people in the film:', await ev(`filmData().ps.length + ' of ' + D.people.size`));
  await key(' '); await sleep(1200); await check('space plays', `film.on && film.year > filmData().y0 + 3`); await key(' '); const y = await ev(`film.year`); await sleep(200); await check('and pauses', `!film.on && film.year === ${y}`);
  for (const t of [1600, 1750, 1880, 2026]){ await at(t); await sleep(80); await shot('y' + t); }
  await check('living count agrees with the dates', `(() => { film.year = 1880; drawFilm(); return parseInt($('#fmAlive').textContent) === filmData().ps.filter(o => o.s <= 1880 && o.e >= 1880).length; })()`);
  await ev(`(() => { const v = filmView(), o = filmData().ps.find(o => o.s > 1840 && o.anc), r = v.c.getBoundingClientRect(); globalThis.hit = o; const e = {clientX: r.left + v.X(o), clientY: r.top + v.Y(o.s)}; globalThis.got = filmAt(e); v.c.onclick(e); })()`); await sleep(250);
  await check('a light opens a profile', `state.page.k === 'person' && state.page.id === got.pid`); await ev(`goBack()`); await sleep(400); await check('Back returns to the same year', `state.page.k === 'film' && film.year === 1880`);
  await ev(`playFilm(true)`); await ev(`closePage()`); await sleep(200); await check('leaving stops it', `!film.on`);
  await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 800, deviceScaleFactor: 2, mobile: true}); await ev(`openFilm()`); await sleep(300); await at(1890); await sleep(80); await shot('phone');
  await check('fits a phone', `pageEl.scrollWidth <= innerWidth`);
  await ev(`loadText(['0 HEAD','0 @I1@ INDI','1 NAME Alone //','0 TRLR'].join('\\n'), 'bare.ged', {save: false})`); await sleep(300); await ev(`openFilm(); playFilm(true)`); await sleep(200); await check('works with nobody dated', `$('#fmAlive').textContent.startsWith('0')`);
};
