import { both } from '../both.mjs';
// Map, migration film and poster in both languages, in every state.
export default async ({ev: ev0, shot, sleep}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  const map = (more = '') => `prefs.kinWide = true; openBrowse('map', null, {id: state.home, wide: true}); ${more}`, place = how => `mapChoose({items: [mp.items.find(i => i.s.how === '${how}')]})`;
  await both({ev, shot, sleep}, {
    map: map(), direct: `openBrowse('map', null, {id: fatherOf(P(state.home)).id, wide: false})`, place: map(`mapChoose({items: [mp.items.find(i => i.s.name === 'Lyon')]})`), area: map(place('area')), several: map(`mapChoose({items: mp.items.slice(0, 9)})`),
    branch: map(`prefs.mapBranches = false; mapToggle('mapBranches', true); mp.pin = 2; mapSoon()`), years: map(`mp.yr = 1850; mapPick(); mapSoon()`), life: `mapToggle('mapBranches', false); openBrowse('map', 'p:' + state.home)`,
    film: `openMigration(); playMigration(false); mig.year = 1800; mapSoon()`, 'film-end': `openMigration(); playMigration(false); mig.year = migration().y1; mapSoon()`,
    tree: `poster.style = 'tree'; openPoster(state.home)`, sky: `poster.style = 'sky'; closePage(); openPoster(state.home)`, rings: `poster.style = 'rings'; closePage(); openPoster(state.home)`, 'no-poster': `openPoster(allCases()[0].p.id)`,
  }, 'pageEl', /^(Poster|Film)$/);
  await ev(`setLang('de'); poster.style = 'rings'; openPoster(state.home)`); await sleep(300);
  await check('the words in the poster are German', `(x => x.includes('Die Familie von ' + P(state.home).name) && / Vorfahren in \\d+ Generationen/.test(x) && x.includes('Jahresringe eines Baums') && !/ancestor|generation /.test(x))(poster.ex.text.replace(/<style>[\\s\\S]*?<\\/style>/, ''))`);
  await check('countries on the map are German', `countryName({iso: 'DE', name: 'Germany'}) === 'Deutschland' && atlas().countries.every(o => countryName(o))`);
  await check('the styles in the menu follow the language', `Object.values(POSTERS).join() === 'Botanisch,Nachthimmel,Jahresringe'`);
  // places that are not on the map, one of them alone and more than one
  await ev(`setLang('en'); loadText(['0 HEAD', '0 @I1@ INDI', '1 NAME Maja /Lindqvist/', '1 BIRT', '2 DATE 1800', '2 PLAC Nowhere', '1 DEAT', '2 PLAC Hamburg', '1 RESI', '2 PLAC Elsewhere', '0 TRLR'].join('\\n'), 'lost.ged', {save: false})`); await sleep(300);
  await both({ev, shot, sleep}, {lost: `openBrowse('map'); $('[data-mapdo=lost]').click()`, 'by-name': `openBrowse('map'); mapChoose({items: [mp.items[0]]})`}, 'pageEl', /^Film$/);
  await ev(`loadText(['0 HEAD', '0 @I1@ INDI', '1 NAME Maja /Lindqvist/', '1 BIRT', '2 PLAC Nowhere', '0 TRLR'].join('\\n'), 'none.ged', {save: false})`); await sleep(300); await both({ev, shot, sleep}, {'none-placed': `openBrowse('map')`}, 'pageEl');
  await ev(`loadText(['0 HEAD', '0 @I1@ INDI', '1 NAME Maja /Lindqvist/', '0 TRLR'].join('\\n'), 'empty.ged', {save: false})`); await sleep(300); await both({ev, shot, sleep}, {'no-places': `openBrowse('map')`}, 'pageEl');
};
