// Dates, events and the life story in German; everything back in English afterwards.
export default async ({ev: ev0, shot, sleep}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  await ev(`globalThis.plainText = h => h.replace(/<\\/p>/g, ' ').replace(/<[^>]*>/g, ''); globalThis.was = plainText(storyOf(P('@I4@'))); setLang('de')`); await sleep(300);
  await check('dates', `JSON.stringify(['12 MAR 1720', 'ABT 1850', 'BEF 1700', 'BET 1800 AND 1810', 'JAN 1900'].map(d => parseDate(d).text)) === JSON.stringify(['12. März 1720', 'um 1850', 'vor 1700', '1800 – 1810', 'Jan. 1900']) || ['12 MAR 1720', 'ABT 1850', 'BEF 1700', 'BET 1800 AND 1810', 'JAN 1900'].map(d => parseDate(d).text)`);
  await check('events and years', `P(state.home).events[0].label === 'Geburt' && lifespan(P(state.home)).startsWith('* ')`);
  await check('no English in any story', `(bad => bad.length === 0 || bad.slice(0, 3))([...D.people.values()].map(p => plainText(storyOf(p))).filter(s => /\\b(was|born|the|and|married|died|children|undefined|null|NaN)\\b/.test(s)))`);
  console.log(await ev(`[P('@I4@'), ...[...D.people.values()].filter(p => p.events.some(e => e.tag === 'EMIG')).slice(0, 2)].map(p => plainText(storyOf(p))).join('\\n')`));
  await ev(`openProfile('@I4@')`); await sleep(300); await shot('profile'); await ev(`setLang('en')`); await sleep(200); await check('back in English', `plainText(storyOf(P('@I4@'))) === was && document.documentElement.lang === 'en'`);
};
