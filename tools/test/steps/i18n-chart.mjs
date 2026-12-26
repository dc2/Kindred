// Every word the charts show, drawn on a canvas or not, in both languages.
import { both } from '../both.mjs';
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  // what is painted is noted down; chartWords() is that, the elements of the chart, a tooltip and the picture it exports
  await ev(`globalThis.painted = new Set(); { const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function(s, ...a){ painted.add(String(s)); return f.call(this, s, ...a); }; }
    globalThis.chartWords = () => { const box = document.createElement('div'), add = s => { const e = document.createElement('p'); e.textContent = s; box.append(e); };
      painted.clear(); setLeafPic(null); do flushCam(); while (shaped() && leafBusy); painted.forEach(add);
      for (const s of ['#legend', '#rail', '#genHead', '#cards', '#fanLayer', '#tlLayer', '#hlText', '#diveCard', '#tip', '#tlScrub']) if ($(s) && !$(s).hidden) box.append($(s).cloneNode(true));
      for (const s of ['#ttOut', '#tlOut', '#pedOut', '#fmYear', '#fmAlive', '#fmSay', '#fmPlay']) if ($(s) && $(s).offsetParent) add($(s).textContent);
      const x = document.createElement('div'); x.innerHTML = exportSVG().text.replace(/<style>[\\s\\S]*?<\\/style>/, ''); box.append(x); add(exportSVG().name.replaceAll('-', ' ')); return box; };
    globalThis.show = (view, lens = 'default', more = '') => { state.page = null; state.hl = null; if (dive.on) endDive(true); state.focus = state.root = state.home; prefs.lens = lens; prefs.places = false; prefs.fanGrid = true; prefs.fanGens = 5; state.tt = null; hideTip(); setView(view); render({refit: true}); if (more) eval(more); };
    globalThis.tipOf = id => showTip({clientX: 400, clientY: 300}, personTip(P(id), id === state.root ? '' : relation(5)) + '<span>' + descTip(id) + '</span>'); setPanel(false); 0`);
  const open = {}; for (const v of ['tree', 'leaf', 'sky', 'rings', 'river', 'fan', 'time', 'ped', 'film']) open[v] = `globalThis.show('${v}')`;
  for (const l of ['century', 'country', 'surname', 'lifespan', 'complete']) open[`lens-${l}`] = `globalThis.show('fan', '${l}')`;
  Object.assign(open, {'places-tree': `globalThis.show('tree'); $('#placesBtn').click()`, 'places-fan': `globalThis.show('fan'); $('#placesBtn').click()`, group: `globalThis.show('river'); $('#legend [data-lk="ln:1"], #legend .lg').click()`, 'group-lens': `globalThis.show('fan', 'lifespan'); $('#legend .lg').click()`,
    year: `globalThis.show('tree'); state.tt = {year: 1916}; applyTT()`, film1900: `globalThis.show('film'); filmYear(1900)`, without: `globalThis.show('river'); showWithout([...ancestorsDist(state.home)].find(([, v]) => v.d === 3)[0]); state.hl.at = Infinity; applyHL()`,
    dive: `globalThis.show('river'); openDive()`, tip: `globalThis.show('fan'); tipOf(fatherOf(P(state.home)).id)`});
  await both({ev, shot, sleep}, open, 'chartWords()', /* Generations: the label of the rail, checked with the header */ /^(G\d+|\+\d+|Region: .*|Generations|Pause|Esc)$/);
  await ev(`setLang('de'); ${open.year}; 0`); await sleep(200); await check('ages on cards', `(c => !!c && / Jahre$/.test(c.dataset.age))($('.card[data-age]'))`);
  // cards say what their small buttons do, also to a screen reader
  const cards = l => ev(`setLang('${l}'); globalThis.show('tree'); [...document.querySelectorAll('#cards .more')].map(b => b.title).join(' | ')`), en = await cards('en'), de = await cards('de');
  console.log(/Show ancestors: \d+ over \d+ gen/.test(en) && /Vorfahren zeigen: \d+ in \d+ Gen/.test(de) && !/Show|Hide/.test(de) ? 'ok  ' : 'FAIL', 'buttons on cards', de.slice(0, 200));
  await check('kinship of generations', `[[0, 'Maja'], [1, 'Maja'], [3, 'Maja'], [-1, 'Maja'], [-2, 'Maja']].map(a => kin().generation(...a)).join() === 'Generation von Maja,Generation der Eltern von Maja,Generation der Urgroßeltern von Maja,Generation der Kinder von Maja,Generation der Enkel von Maja'`);
  await ev(`setLang('en')`); await check('the same in English', `[[0, 'Maja'], [1, 'Maja'], [4, 'Maja'], [-1, 'Maja'], [-3, 'Maja']].map(a => kin().generation(...a)).join() === 'Maja’s generation,Maja’s parents’ generation,Maja’s 2× great-grandparents’ generation,Maja’s children’s generation,Maja’s great-grandchildren’s generation'`);
  await check('relationship by number', `[2, 5, 6, 9, 16].map(relation).join() === 'Father,Grandmother · paternal,Grandfather · maternal,Great-grandmother · paternal,2× great-grandfather · paternal'`);
  // switching the language draws the open chart anew
  await ev(`globalThis.show('river'); 0`); await sleep(400); await ev(`painted.clear(); setLang('de'); 0`); await sleep(500); await check('the river follows the language', `[...painted].some(x => x.startsWith('um ')) && ![...painted].some(x => x.startsWith('c. ')) && $('#legend').textContent.includes('Vaterlinie')`);
  await ev(`globalThis.show('ped'); 0`); await sleep(300); await check('so does the pedigree', `$('#pedOut').textContent.includes('Vorfahren')`);
  await ev(`globalThis.show('river'); openDive(); 0`); await sleep(300); await ev(`setLang('en')`); await check('a dive ends', `!dive.on && !$('#diveCard')`);
  // German is longer: nothing is cut off, on a phone neither
  const cut = `[...document.querySelectorAll('#legend .lg span, #legend h4, #hlText, #ttOut, #diveCard button')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.textContent)`;
  await ev(`setLang('de')`);
  for (const [w, h] of [[1440, 900], [390, 800]]){ await send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: w < 500}); await sleep(200);
    for (const k of ['river', 'lens-lifespan', 'lens-complete', 'places-fan', 'ped', 'year', 'dive', 'film']){ await ev(open[k]); await sleep(300); const l = await ev(cut), out = await ev(`[...document.querySelectorAll('.ctl')].filter(e => e.offsetParent && (e.getBoundingClientRect().right > innerWidth + 1 || e.getBoundingClientRect().left < -1)).map(e => e.id || e.className)`); await shot(`${k}-fit-${w}`); console.log(l.length || out.length ? 'FAIL' : 'ok  ', `${k} fits at ${w}`, JSON.stringify([l, out])); } }
};
