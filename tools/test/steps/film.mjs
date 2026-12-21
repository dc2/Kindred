// Lights: a view like the others (pan, zoom, select, Back, export) that can also play the family's history.
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  const key = k => ev(`document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'${k}',bubbles:true}))`);
  const at = `(o => ({x: cam.x + o.x * filmData().W * kxOf(cam.k), y: cam.y + (o.s - filmData().y0) * FILM_Y * cam.k}))`;
  await key('5'); await sleep(400); await shot('1-everyone');
  await check('opens with everyone lit and in view', `prefs.view === 'film' && film.year === null && filmData().ps.length === D.people.size && filmData().ps.every(o => { const q = ${at}(o), v = viewSize(); return q.x > 0 && q.x < v.w && q.y > 0 && q.y < v.h; })`);
  await check('tab is selected', `document.querySelector('#viewSeg [data-view=film]').getAttribute('aria-selected') === 'true'`);
  await check('every light can be picked', `(() => { let bad = 0; for (const o of filmData().ps){ const q = ${at}(o), hit = hitFilm(q.x, q.y); if (!hit) bad++; } return bad === 0; })()`);
  await ev(`globalThis.who = filmData().ps.find(o => o.s > 1840 && o.anc).pid; select(who)`); await sleep(400); await shot('2-selected'); await check('select keeps the view', `state.focus === who && prefs.view === 'film'`);
  await ev(`document.querySelector('[data-zoom=focus]').click()`); await sleep(400); await ev(`zoomBy(1.6)`); await sleep(400); await shot('3-close');
  await check('centred on them', `(() => { const q = ${at}(filmData().by.get(who)), v = viewSize(); return Math.hypot(q.x - v.w / 2, q.y - v.h / 2) < 3; })()`);
  await ev(`goBack()`); await sleep(400); await check('Back', `state.focus === state.home && prefs.view === 'film'`);
  await ev(`goTo([...D.people.keys()].at(-1))`); await sleep(400); await check('go to anyone', `state.focus === [...D.people.keys()].at(-1) && prefs.view === 'film'`);
  await ev(`overview()`); await sleep(400); await ev(`prefs.lens = 'century'; render({fit: true})`); await sleep(400); await shot('4-lens'); await ev(`prefs.lens = 'default'; render({fit: true})`); await sleep(300);
  await key(' '); await sleep(1500); await check('space plays, camera follows', `film.on && film.follow && film.year > filmData().y0 + 3 && Math.abs(cam.y - filmFollow().y) < 40`);
  await ev(`Object.assign(cam, {x: cam.x + 60})`); await sleep(200); await check('moving by hand frees the camera', `film.on && !film.follow`);
  await key(' '); const y = await ev(`film.year`); await sleep(200); await check('and pauses', `!film.on && film.year === ${y}`);
  for (const t of [1750, 1880]){ await ev(`filmYear(${t})`); await sleep(120); await shot('y' + t); }
  await check('living count agrees with the dates', `parseInt($('#fmAlive').textContent) === filmData().ps.filter(o => o.s <= 1880 && o.e >= 1880).length`);
  await ev(`openProfile(who)`); await sleep(300); await ev(`goBack()`); await sleep(400); await check('profile and back keep the year', `!state.page && prefs.view === 'film' && film.year === 1880`);
  await check('export', `(() => { const x = exportSVG(), d = new DOMParser().parseFromString(x.text, 'image/svg+xml'); return !d.querySelector('parsererror') && d.querySelectorAll('radialGradient').length > 0; })()`);
  await ev(`$('#fmAll').click(); openExport()`); await sleep(1200); await shot('5-export'); await ev(`dlg.close()`);
  await ev(`playFilm(true); setView('tree')`); await sleep(300); await check('leaving stops it, the tree is back', `!film.on && cardEls.size > 0 && cam.k > 0 && !$('#genTree').hidden && $('#genFilm').hidden`);
  await ev(`goBack()`); await sleep(300); await ev(`act('film')`); await sleep(300); await check('menu starts the film', `film.on`); await ev(`playFilm(false)`);
  await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 800, deviceScaleFactor: 2, mobile: true}); await ev(`setPanel(false); $('#fmAll').click()`); await sleep(500); await shot('phone-all'); await ev(`filmYear(1890)`); await sleep(200); await shot('phone');
  await check('fits a phone', `document.documentElement.scrollWidth <= innerWidth`);
  await ev(`loadText(['0 HEAD','0 @I1@ INDI','1 NAME Alone //','0 TRLR'].join('\\n'), 'bare.ged', {save: false})`); await sleep(300); await ev(`playFilm(true)`); await sleep(200); await check('works with nobody dated', `$('#fmAlive').textContent.startsWith('0')`);
};
