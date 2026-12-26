import { both } from '../both.mjs';
// Where lines meet in both languages: the page, what it writes into the charts, and a file without any.
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  await both({ev, shot, sleep}, {page: `openMeets()`, cards: `openMeets(1)`}, 'pageEl');
  await ev(`setLang('de'); meetIn('tree', meetsOf(state.home).loops[0])`); await sleep(500); await check('two lines in the tree', `state.hl.label.startsWith('Zwei Linien zu ') || state.hl.label`);
  await ev(`setView('fan'); prefs.fanGens = 4; render({refit: true})`); await sleep(300); await check('the switch in the fan, too near', `/Generationen zurück/.test($('#genFan [data-meets]').title) || $('#genFan [data-meets]').title`);
  await ev(`prefs.fanGens = 16; render({refit: true})`); await sleep(300); await check('and far enough', `/^Zeigen, wo/.test($('#genFan [data-meets]').title) || $('#genFan [data-meets]').title`);
  await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 800, deviceScaleFactor: 1, mobile: true}); await ev(`openMeets(1)`); await sleep(300); await shot('phone'); await check('fits a phone', `pageEl.scrollWidth <= pageEl.clientWidth`);
  await ev(`setLang('en'); loadText(['0 HEAD','0 @I1@ INDI','1 NAME A /B/','0 TRLR'].join('\\n'), 'x.ged', {save: false})`); await sleep(400);
  await both({ev, shot, sleep}, {none: `openMeets()`}, 'pageEl');
};
