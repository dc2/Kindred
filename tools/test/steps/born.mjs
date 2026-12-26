// The details panel names the birthplace right under the dates, with a Google Maps link where the place is known.
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  await ev(`setPanel(true); renderPanel()`); await sleep(300);
  await check('birthplace in the head of the panel', `$('.ph .born .plc').textContent === 'Born in ' + P(state.focus).birth.place`); await check('with a plain Google Maps link', `(a => a.href === gmapsURL(placeKey(P(state.focus).birth.place)) && a.target === '_blank')($('.ph .born a'))`); await shot('1-panel');
  await check('everyone with a place has the line', `[...D.people.values()].slice(0, 60).every(p => { goTo(p.id); const b = $('.ph .born'); return !!b === !!bestPlace(p) && !/undefined|null/.test(b?.innerHTML || ''); })`);
  await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 800, deviceScaleFactor: 1, mobile: true}); await sleep(300); await shot('2-phone'); await check('fits a phone', `document.documentElement.scrollWidth <= innerWidth`);
  await send('Emulation.setDeviceMetricsOverride', {width: 1440, height: 900, deviceScaleFactor: 1, mobile: false});
  await ev(`loadText(['0 HEAD','0 @I1@ INDI','1 NAME A /B/','1 BIRT','2 DATE 1700','1 CHR','2 PLAC Hamburg','0 @I2@ INDI','1 NAME C /D/','0 @I3@ INDI','1 NAME E /F/','1 BIRT','2 PLAC Kleinort, Deutschland','0 @I4@ INDI','1 NAME G /H/','1 BIRT','2 PLAC , ,','0 TRLR'].join('\\n'), 'b.ged', {save: false})`); await sleep(300);
  await check('christening stands in', `$('.ph .born').textContent.startsWith('Christened in Hamburg')`); await ev(`goTo('@I2@')`); await check('nothing known, nothing said', `!$('.ph .born')`); await ev(`goTo('@I4@')`); await check('an empty place counts as missing', `!$('.ph .born')`); await ev(`goTo('@I3@')`); await check('no link to a guess', `!$('.ph .born a') && !!$('.ph .born .plc')`);
};
