// Uncertain parents on the map, in the film and on the poster: said where they count, without moving a control, and never handed on.
export default async ({ev: ev0, shot, sleep}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  await ev(`globalThis.kid = fatherOf(fatherOf(P(state.home))).id; globalThis.pa = fatherOf(P(kid)); globalThis.paName = pa.name; globalThis.f = parentFamily(P(kid)); prefs.weak = false;
    loadText(state.text.split(/\\n(?=0 )/).map(r => r.startsWith('0 ' + kid + ' ') ? r.replace('\\n1 FAMC ' + f.id, '') + '\\n1 ASSO ' + pa.id + '\\n2 ROLE FATH\\n3 PHRASE Kandidat' : r.startsWith('0 ' + f.id + ' ') ? r.replace('\\n1 CHIL ' + kid, '') : r).join('\\n'), 'weak.ged', {save: false})`); await sleep(900);
  const spots = `JSON.stringify([...pageEl.querySelectorAll('button,input')].filter(b => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden').map(b => [b.textContent, b.getBoundingClientRect().x, b.getBoundingClientRect().y]))`;
  const same = async (what, a) => { const b = await ev(spots); console.log(a === b ? 'ok  ' : 'FAIL', what, a === b ? '' : `${a}\n${b}`); };
  await ev(`openBrowse('map', null, {id: state.home, wide: false}); mapToggle('mapBranches', true); mp.pin = 3`); await sleep(300); await check('nothing to say while they are off', `!pageEl.querySelector('.weak-n')`); let at = await ev(spots);
  await ev(`setWeak(true)`); await sleep(400); await check('the map says that they count', `pageEl.querySelector('.mapnote .weak-n').textContent === t('weak.page') && mp.pin === 0`); await ev(`mp.pin = 3`); await sleep(200); await same('no control moves', at); await shot('map');
  await ev(`mp.pin = 0`); await sleep(100); const top = `pageEl.querySelector('.weak-n').getBoundingClientRect().y`, y = await ev(top); await ev(`mp.lit = 2`); await sleep(100); await check('nor does the text when a branch is pointed at', `${top} === ${y}`);
  await ev(`openMigration(); playMigration(false)`); await sleep(300); await check('the film says so too', `!!pageEl.querySelector('.migsay .weak-n')`); await shot('film');
  await ev(`openPoster(state.home)`); await sleep(300); await check('never on the poster', `!poster.ex.text.includes(paName) && !pageEl.querySelector('.weak-n')`);
  await ev(`(i => { i.value = 'Another title'; i.dispatchEvent(new Event('input', {bubbles: true})); })($('#psTitle'))`); await sleep(500); await check('not after a new title either', `poster.ex.text.includes('Another title') && !poster.ex.text.includes(paName)`);
};
