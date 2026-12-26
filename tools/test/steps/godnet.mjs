// Godparent network: whole file by surname, and around one person.
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  const picture = () => ev(`pageEl.querySelector('.gn-f svg').outerHTML.replace(/ class="[^"]*"/g, '')`);
  await ev(`act('god')`); await sleep(300); await shot('1-whole');
  await check('names do not overlap', `(r => { let n = 0; r.forEach((a, i) => r.slice(0, i).forEach(b => { if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) n++; })); return n || true; })([...pageEl.querySelectorAll('.gn-f .n text')].map(x => x.getBoundingClientRect()))`);
  await check('one shared surname makes no line', `nameNet().edges.every(e => e.list.length > 1 || e.linked)`); await check('no name stands alone', `nameNet().nodes.every(n => nameNet().edges.some(e => e.a === n.name || e.b === n.name))`);
  const a = await picture(); await ev(`globalThis.sur0 = nameNet().nodes[0].name; pageEl.querySelector('.gn-f [data-godname="' + sur0 + '"]').dispatchEvent(new MouseEvent('click', {bubbles: true}))`); await sleep(300); await shot('2-name');
  console.log(a === await picture() ? 'ok  ' : 'FAIL', 'choosing a name moves nothing'); await check('contacts of the name', `state.page.key === sur0 && pageEl.querySelectorAll('.gn-l > div').length > 1`);
  await ev(`goBack()`); await sleep(100); await check('Back', `state.page.k === 'god' && !state.page.key`);
  await ev(`openGodNet(busiest()[0][0].id)`); await sleep(300); const b = await picture(); await shot('3-around'); await ev(`globalThis.first = state.page.id; globalThis.link0 = location.hash.slice(1)`);
  await ev(`pageEl.querySelector('.gn-f .leaf[data-godnet]').dispatchEvent(new MouseEvent('click', {bubbles: true}))`); await sleep(200); await check('someone else in the middle', `state.page.k === 'god' && state.page.id !== first`);
  await ev(`goBack()`); await sleep(200); console.log(b === await picture() ? 'ok  ' : 'FAIL', 'Back shows the same picture'); await ev(`closePage(); followLink(readLink(link0))`); await sleep(200); console.log(b === await picture() ? 'ok  ' : 'FAIL', 'the link shows the same picture');
  await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 800, deviceScaleFactor: 1, mobile: true}); await sleep(300); await shot('4-phone'); await check('fits a phone', `pageEl.scrollWidth <= innerWidth`);
  await send('Emulation.setDeviceMetricsOverride', {width: 1440, height: 900, deviceScaleFactor: 1, mobile: false});
  const kid = (id, name, f, gods) => [`0 @${id}@ INDI`, `1 NAME ${name}`, `1 FAMC @${f}@`, '1 CHR', '2 DATE 1700', ...gods.flatMap(([p, n, w]) => [`2 ASSO ${p}`, `3 PHRASE ${n}`, '3 ROLE GODP', ...w ? [`4 PHRASE ${w}`] : []])];
  const G = ['0 HEAD', '0 @A@ INDI', '1 NAME Hans /Elm/', '1 SEX M', '1 FAMS @F1@', '1 EVEN Lost child', '2 TYPE Mögliche Taufe', '2 ASSO @VOID@', '3 PHRASE Eva Lind', '3 ROLE OTHER', '4 PHRASE Patin bei der möglichen Taufe', '0 @B@ INDI', '1 NAME Karl /Oak/', '1 SEX M', '1 FAMS @F2@',
    ...kid('C', 'Anna /Elm/', 'F1', [['@B@', 'Karl Oak', 'patruus'], ['@VOID@', 'Jost Birk'], ['@VOID@', 'Eva Lind']]), ...kid('D', 'Jost /Oak/', 'F2', [['@A@', 'Hans Elm'], ['@VOID@', 'Peter Birk'], ['@VOID@', 'Maria Birk']]),
    '0 @F1@ FAM', '1 HUSB @A@', '1 CHIL @C@', '1 EVEN Greta', '2 TYPE Taufe eines Kindes', '2 DATE 1704', '2 ASSO @VOID@', '3 PHRASE Till Esche', '3 ROLE OTHER', '4 PHRASE Pate des Kindes, avus', '2 ASSO @VOID@', '3 PHRASE Not A Godparent', '3 ROLE OTHER', '4 PHRASE Zeuge', '0 @F2@ FAM', '1 HUSB @B@', '1 CHIL @D@', '0 TRLR'];
  await ev(`loadText(${JSON.stringify(G.join('\n'))}, 'net.ged', {save: false})`); await sleep(300);
  await check('lines by surname: linked once, bare only twice', `(l => l === 'Birk-Oak 2,Elm-Oak 2' || l)(nameNet().edges.map(e => e.a + '-' + e.b + ' ' + e.list.length).sort().join())`); await check('asked both ways', `(e => e.ab === 1 && e.ba === 1)(nameNet().edges.find(e => e.a === 'Elm'))`);
  await ev(`openGodNet('@A@')`); await sleep(200); await shot('5-both-ways'); await check('mutual, uncertain, children not in the file', `(s => s.both.length === 1 && s.both[0].k === '@B@' && s.inner.length === 4 && s.list.filter(x => !x.sure).length === 1 && s.list.length === 6 || [s.both.length, s.inner.length, s.list.length])(starNet('@A@'))`);
  await check('words of the record, bare names lead nowhere', `(t => ['patruus', 'avus'].every(w => t.includes(w)) && !t.includes('Zeuge') && pageEl.querySelectorAll('.gn-f .bare[data-godnet]').length === 0 && pageEl.querySelectorAll('.gn-f .bare').length === 4)(pageEl.textContent)`);
  await ev(`i18n.global.locale.value = 'de'`); await sleep(100); await shot('6-german');
};
