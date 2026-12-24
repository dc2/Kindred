// Screenshots for README.md. Copy them over with: cp tools/test/out/readme/*.png docs/
export default async ({ev: ev0, shot, sleep, send}) => {
  await send('Emulation.setDeviceMetricsOverride', {width: 1440, height: 900, deviceScaleFactor: 2, mobile: false}); const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(600);
  await shot('tree');
  await ev(`setView('fan'); prefs.fanGens = 9; prefs.fanFit = true; render({refit: true})`); await sleep(500); await shot('fan');
  await ev(`prefs.fanGens = 7; setView('leaf')`); await sleep(500); await shot('leaf'); for (const v of ['sky', 'rings', 'river']){ await ev(`prefs.fanGens = ${v === 'river' ? 12 : 6}; setView('${v}')`); await sleep(500); await shot(v); }
  await ev(`setView('ped'); setPanel(false); fitView()`); await sleep(500); await shot('pedigree');
  await ev(`globalThis.em = [...D.people.values()].find(p => p.events.some(e => e.tag === 'EMIG') && p.fams.length && childrenOf(p).length > 2 && fatherOf(p) && motherOf(p)); openProfile(em.id)`); await sleep(400); await shot('profile');
  await ev(`$('#sec-lifetimes').scrollIntoView()`); await sleep(200); await shot('lifetimes');
  await ev(`openBrowse()`); await sleep(300); await shot('browse');
  await ev(`openDay(em.id)`); await sleep(300); await shot('day'); await ev(`openPoster(state.home)`); await sleep(700); await shot('poster');  await ev(`openCal(6)`); await sleep(200); await shot('calendar'); await ev(`openDNA(state.home, 'x')`); await sleep(200); await shot('dna');
  await ev(`openBrowse('map')`); await sleep(400); await shot('map');
  await ev(`openMeets()`); await sleep(400); await shot('meet');
  await ev(`closePage(); setPanel(false); setView('film')`); await sleep(400); await ev(`filmYear(1880)`); await sleep(300); await shot('lights');
};
