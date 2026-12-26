// Godparents on the profile: both ways, linked where the file links, a bare name never matched.
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  await check('the sample has linked and bare godparents', `(g => g.some(x => x.id) && g.some(x => !x.id && x.name))([...D.people.values()].flatMap(p => p.gods))`);
  await check('no godparent is a child, dead or the parent', `[...D.people.values()].every(p => p.gods.every(g => !g.id || (byYear(P(g.id)) + 14 <= byYear(p) && !(deathOf(P(g.id))?.y < g.date?.y) && ![fatherOf(p), motherOf(p)].includes(P(g.id)))))`);
  await ev(`openProfile([...godkids()].sort((a, b) => b[1].length - a[1].length).find(([id]) => P(id).gods.length)[0]); $('#sec-god').scrollIntoView()`); await sleep(300); await shot('1-both-ways');
  await check('every child and its parents are linked', `(p => (godkids().get(p.id)).every(({c}) => [c, fatherOf(c), motherOf(c)].filter(Boolean).every(x => $('#sec-god [data-go="' + x.id + '"]'))))(P(state.page.id))`);
  await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 800, deviceScaleFactor: 1, mobile: true}); await sleep(300); await shot('2-phone'); await check('fits a phone', `pageEl.scrollWidth <= innerWidth`);
  await send('Emulation.setDeviceMetricsOverride', {width: 1440, height: 900, deviceScaleFactor: 1, mobile: false});
  const G = ['0 HEAD','0 @K@ INDI','1 NAME Kid /Elm/','1 ASSO @P@','2 RELA Godparent','2 NOTE Came from Ulm','1 ASSO @P@','2 RELA Neighbour','1 CHR','2 DATE 9 FEB 1763','2 ASSO @VOID@','3 PHRASE Pat <b>Oak</b>','3 ROLE GODP','4 PHRASE avus','2 ASSO @P@','3 ROLE WITN','0 @P@ INDI','1 NAME Pat /Oak/','0 TRLR'];
  await ev(`loadText(${JSON.stringify(G.join('\n'))}, 'god.ged', {save: false})`); await sleep(300); await ev(`openProfile('@K@')`); await sleep(200);
  await check('names, word of the record and note', `(t => ['Pat Oak', 'Pat <b>Oak</b>', 'avus', 'Came from Ulm', 'not linked'].filter(w => !t.includes(w)).join() || true)($('#sec-god').textContent)`);
  await check('only the linked one leads to a person', `$('#sec-god').querySelectorAll('[data-go]').length === 1`);
  await check('no godparent under In the file, other roles stay', `(t => !/GODP|Godparent|avus/.test(t) && t.includes('Neighbour') && t.includes('WITN') || t)($('#sec-record .exd').textContent)`);
  await check('names are searchable', `textHits(['avus']).some(x => x.pid === '@K@')`);
  await ev(`openProfile('@P@')`); await sleep(200); await check('the way back', `(t => t.includes('Godparent to') && t.includes('9 Feb 1763') && t.includes('Kid Elm') || t)($('#sec-god').textContent)`);
};
