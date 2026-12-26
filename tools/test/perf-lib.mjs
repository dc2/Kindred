// Timings on the sample (17 generations) and on a synthetic full pedigree (13 generations, 8,191 people, plus one line to G20).
// Frame cost = script + style + layout for one camera move, forced synchronously; paint shows up in the rAF pace.
export const run = async (what, {ev: ev0, shot, sleep}) => {
  const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(300);
  await ev(`globalThis.__stress = () => { const L = ['0 HEAD', '1 CHAR UTF-8'], N = 13, seg = []; const S = ['Berg','Holm','Lund','Dahl','Ekman','Moreau','Ricci','Lange'];
    const ind = (n, g, par) => { L.push('0 @I' + n + '@ INDI', '1 NAME ' + (n % 2 ? 'Anna' : 'Johan') + ' Nr' + n + ' /' + S[(n >> Math.max(0, g - 3)) % 8] + '/', '1 SEX ' + (n % 2 ? 'F' : 'M'), '1 BIRT', '2 DATE ' + (1990 - 30 * (g - 1)), '2 PLAC Sala, Sweden', '1 DEAT', '2 DATE ' + (2050 - 30 * (g - 1))); if (par) L.push('1 FAMC @F' + n + '@'); if (n > 1) L.push('1 FAMS @F' + (n >> 1) + '@'); };
    for (let n = 1; n < 2 ** N; n++) ind(n, Math.floor(Math.log2(n)) + 1, n < 2 ** (N - 1) || n === 2 ** (N - 1));
    let n = 2 ** N; for (let g = N + 1; g <= 20; g++){ ind(n, g, g < 20); ind(n + 1, g, false); n *= 2; }
    for (let n = 1; n < 2 ** (N - 1); n++) L.push('0 @F' + n + '@ FAM', '1 HUSB @I' + 2 * n + '@', '1 WIFE @I' + (2 * n + 1) + '@', '1 CHIL @I' + n + '@');
    n = 2 ** (N - 1); for (let g = N + 1; g <= 20; g++){ L.push('0 @F' + n + '@ FAM', '1 HUSB @I' + 2 * n + '@', '1 WIFE @I' + (2 * n + 1) + '@', '1 CHIL @I' + n + '@'); n *= 2; }
    L.push('0 TRLR'); return L.join('\\n'); }`);
  await ev(`globalThis.__all = () => { for (const id of D.people.keys()){ state.exp.up.add(id); state.exp.down.add(id); } }`);
  await ev(`globalThis.__pan = async () => { const flush = typeof flushCam === 'function' ? flushCam : () => {}; let worst = 0, sum = 0; const N = 40;
    for (let i = 0; i < N; i++){ const t = performance.now(); cam.x -= 37; cam.y += i % 2 ? 9 : -9; applyCam(); flush(); stage.getBoundingClientRect(); const d = performance.now() - t; sum += d; worst = Math.max(worst, d); }
    let frames = 0; const t0 = performance.now(); while (performance.now() - t0 < 700){ cam.x += 11; applyCam(); await new Promise(requestAnimationFrame); frames++; }
    return (sum / N).toFixed(2) + ' ms avg, ' + worst.toFixed(1) + ' ms worst, ' + Math.round(frames / .7) + ' fps'; }`);
  const go = async (name, views) => {
    for (const v of views){
      if (await ev(`prefs.view`) !== v) await ev(`setView('${v}')`);
      if (v === 'tree') await ev(`__all()`);
      if (['fan', 'leaf', 'sky', 'rings'].includes(v)) await ev(`prefs.fanGens = typeof FAN_MAX === 'number' ? FAN_MAX : 8`);
      const t = await ev(`(() => { const t = performance.now(); render({initial: true, instant: true}); stage.getBoundingClientRect(); return Math.round(performance.now() - t); })()`);
      const n = await ev(`document.querySelectorAll('#cards .card, .fseg[data-pid], .tlbar').length`);
      console.log(`${name} ${v}: render ${t} ms, ${n} elements`);
      for (const [z, k] of [['fit', null], ['reading size', .9]]){
        await ev(k ? `Object.assign(cam, camFor(0, 0, ${k})); applyCam()` : `Object.assign(cam, fitBounds(lastBounds)); applyCam()`); await sleep(150);
        console.log(`   pan at ${z}:`, await ev(`__pan()`));
        await shot(`${name}-${v}-${z.split(' ')[0]}`);
      }
    }
  };
  const views = await ev(`[...document.querySelectorAll('#viewSeg button')].flatMap(b => b.dataset.view === 'fan' ? ['fan', 'leaf', 'sky', 'rings'] : b.dataset.view || [])`);
  if (what === 'sample') return go('sample', views);
  console.log('load stress ms:', await ev(`(async () => { const s = __stress(); prefs.view = 'tree'; clearLayers(); const t = performance.now(); await loadText(s, 'stress.ged', {save: false}); return Math.round(performance.now() - t) + ' for ' + D.people.size; })()`));
  await go('stress', views);
  await ev(`prefs.places = true`); await go('stress with places', ['tree', 'fan']); await ev(`prefs.places = false`);
  // pages: first visit builds the lists, later ones reuse them
  for (const [n, x] of [['highlights', `openBrowse()`], ['people', `openBrowse('people')`], ['places', `openBrowse('places')`], ['places again', `openBrowse('surnames'); openBrowse('places')`], ['stats records', `showStats(0, 'records')`], ['stats chains', `showStats(0, 'chains')`], ['stats table', `showStats(0, 'people')`], ['profile', `openProfile(D.home)`], ['search', `q.value = 'an'; showResults()`]])
    console.log(`stress page ${n}:`, await ev(`(() => { const t = performance.now(); ${x}; pageEl.getBoundingClientRect(); return Math.round(performance.now() - t) + ' ms'; })()`));
  await ev(`setView('film')`); await sleep(400);
  console.log('stress lights:', await ev(`(async () => { const fps = async f => { let n = 0; const s = performance.now(); while (performance.now() - s < 1000){ await new Promise(requestAnimationFrame); f(n++); } return n; };
    const pan = await fps(n => { cam.x += n % 20 < 10 ? 6 : -6; applyCam(); }); zoomBy(3); await new Promise(r => setTimeout(r, 400)); const close = await fps(n => { cam.x += n % 20 < 10 ? 6 : -6; applyCam(); });
    film.year = 1700; playFilm(true); const play = await fps(() => {}); playFilm(false); return filmData().ps.length + ' lights; everyone ' + pan + ' fps, close ' + close + ' fps, playing ' + play + ' fps'; })()`));
  await ev(`setView('leaf'); prefs.fanGens = 20; render({refit: true})`); await sleep(600);
  console.log('stress botanical:', await ev(`(async () => { const fps = async f => { let n = 0; const s = performance.now(); while (performance.now() - s < 1000){ await new Promise(requestAnimationFrame); f(n++); } return n; }, px = () => ctx.getImageData(0, 0, 1, 1);
    const pan = await fps(n => { cam.x += n % 40 < 20 ? 9 : -9; flushCam(); px(); }), zoom = await fps(n => { cam.k *= n % 40 < 20 ? 1.02 : 1 / 1.02; flushCam(); px(); }), t = performance.now(); leafPic = null; flushCam(); leafPic.cv.getContext('2d').getImageData(0, 0, 1, 1); return leafNow.items.length + ' people; panning ' + pan + ' fps, zooming ' + zoom + ' fps, one picture ' + Math.round(performance.now() - t) + ' ms'; })()`));
  console.log('stress chain:', await ev(`(() => { const t = performance.now(); openChain(); return Math.round(performance.now() - t) + ' ms'; })()`), ' safe copy:', await ev(`(() => { const t = performance.now(); safeCopy({notes: true}); return Math.round(performance.now() - t) + ' ms'; })()`));
  console.log('stress explorer:', await ev(`(() => { const ms = f => { const t = performance.now(); f(); return Math.round(performance.now() - t); }; openProfile(state.home); return 'first text search ' + ms(() => textIndex()) + ' ms, next ' + ms(() => textHits(['farm'])) + ' ms, file page ' + ms(() => openBrowse('file')) + ' ms, patterns ' + ms(() => openBrowse('patterns')) + ' ms, filters ' + ms(() => { openBrowse('people'); ask.rel = 'blood'; ask.place = 'a'; drawPeople(); }) + ' ms'; })()`));
  console.log('stress compare:', await ev(`(() => { const t = performance.now(), B = buildData(parseTree(state.text)), r = performance.now(); compareWith(B, 'x'); const c = performance.now(); openCompare(); return 'read ' + Math.round(r - t) + ' ms, compare ' + Math.round(c - r) + ' ms, page ' + Math.round(performance.now() - c) + ' ms, ' + cmp.pair.size + ' in both'; })()`));
  console.log('stress compare without numbers:', await ev(`(() => { const B = buildData(parseTree(state.text.replace(/@([A-Z]+)(\\d+)@/g, (m, a, n) => '@Z' + a + (99999 - n) + '@').replace(/^1 _UID.*\\n/gm, ''))), r = performance.now(); compareWith(B, 'x'); return Math.round(performance.now() - r) + ' ms, ' + cmp.pair.size + ' in both'; })()`));
  console.log('stress map:', await ev(`(() => { const ms = f => { const t = performance.now(); f(); return Math.round(performance.now() - t); }; const a = ms(() => openBrowse('map')); const b = ms(() => { for (let i = 0; i < 20; i++){ mp.cam.k *= 1.01; drawMap(); $('#mapCv').getContext('2d').getImageData(0, 0, 1, 1); } }); return 'open ' + a + ' ms, ' + (b / 20).toFixed(1) + ' ms a frame, ' + mp.items.length + ' places'; })()`));
  console.log('stress day, clues, poster:', await ev(`(() => { const ms = f => { const t = performance.now(); f(); pageEl.getBoundingClientRect(); return Math.round(performance.now() - t) + ' ms'; }; const p = fatherOf(fatherOf(P(state.home))) || P(state.home); return 'day ' + ms(() => openDay(p.id)) + ', questions ' + ms(() => openClues()) + ' for ' + allCases().length + ', again ' + ms(() => openClues('death')) + ', poster ' + ms(() => { poster.gens = 12; openPoster(state.home); }); })()`));
  console.log('stress DNA, notebook:', await ev(`(() => { const ms = f => { const t = performance.now(); f(); pageEl.getBoundingClientRect(); return Math.round(performance.now() - t) + ' ms'; }; return 'DNA ' + ['all', 'y', 'mt', 'x'].map(k => ms(() => openDNA(state.home, k))).join(' / ') + ', copy with notes ' + ms(() => gedWithNotes()); })()`));
  console.log('stress calendar with full dates:', await ev(`(async () => { const old = state.text; let i = 0; await loadText(old.replace(/^2 DATE (\\d{4})$/gm, (m, y) => '2 DATE ' + (1 + i++ % 28) + ' ' + words().months[1 + i % 12].toUpperCase() + ' ' + y), 'dates.ged', {save: false}); const ms = f => { const t = performance.now(); f(); pageEl.getBoundingClientRect(); return Math.round(performance.now() - t) + ' ms'; }; const r = 'open ' + ms(() => openCal(5)) + ', next month ' + ms(() => openCal(6)) + ', ics ' + ms(() => icsOf(calList())) + ' for ' + calList().length; await loadText(old, 's.ged', {save: false}); return r; })()`));
  console.log('stress map, 3,000 places:', await ev(`(async () => { let i = 0; const t = state.text.replace(/^2 PLAC .*$/gm, () => { const n = i++ % 3000; return '2 PLAC Town' + n + ', Region' + n % 90 + ', Land' + n % 9 + '\\n3 MAP\\n4 LATI N' + (36 + (n * 37 % 2900) / 100) + '\\n4 LONG E' + (n * 53 % 3900) / 100; }); await loadText(t, 'places.ged', {save: false}); const ms = f => { const t = performance.now(); f(); return Math.round(performance.now() - t); }; const a = ms(() => openBrowse('map')); const b = ms(() => { for (let i = 0; i < 20; i++){ mp.cam.k *= 1.01; drawMap(); $('#mapCv').getContext('2d').getImageData(0, 0, 1, 1); } }); return 'open ' + a + ' ms, ' + (b / 20).toFixed(1) + ' ms a frame, ' + mp.items.length + ' places in ' + mp.cl.length + ' circles'; })()`));
};
