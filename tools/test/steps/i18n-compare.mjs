// The comparison of two files in both languages, and that it survives a change of language.
import { both } from '../both.mjs';
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  await ev(`globalThis.cmpWith = (f, name) => { const t = f(state.text); compareWith(buildData(parseTree(t)), name); cmp.text = t; };
    globalThis.edited = t => t.replace('Tomás /Reyes/', 'Tom /Reyes/').replace('1 OCCU Landscape architect', '1 OCCU Gardener').replace('1 SEX M', '1 SEX U').replace(/0 TRLR\\s*$/, '0 @X1@ INDI\\n1 NAME Nova /Reyes/\\n1 SEX F\\n1 BIRT\\n2 DATE 2 FEB 2025\\n1 DEAT\\n2 DATE 3 MAR 2025\\n2 CAUS Reyes\\n1 NOTE Reyes\\n1 FAMC @FX@\\n0 @X3@ INDI\\n1 NAME Juan /Reyes/\\n1 SEX M\\n1 FAMC @FX@\\n1 FAMS @FY@\\n0 @X4@ INDI\\n1 NAME Ana /Reyes/\\n1 SEX F\\n1 FAMS @FY@\\n0 @X2@ INDI\\n1 NAME Stray /Reyes/\\n0 @FY@ FAM\\n1 HUSB @X3@\\n1 WIFE @X4@\\n1 MARR\\n2 DATE 2024\\n0 @FX@ FAM\\n1 HUSB ' + state.home + '\\n1 CHIL @X1@\\n0 TRLR');
    globalThis.fewer = t => { const cut = new Set([...ancestorsDist(motherOf(P(state.home)).id).keys()]); return t.split(/\\n(?=0 )/).filter(r => !cut.has(r.split(' ')[1])).join('\\n'); }; globalThis.opened = () => pageEl.querySelectorAll('.cx').forEach(x => x.open = true); 0`);
  const same = /^(Name|Partner|edited\.ged|Gardener|(Juan|Ana|Nova|Stray|Tom) Reyes)$/, all = {none: `setCmp(null); state.page = {k: 'compare', tab: 'b'}; refreshPage()`, new: `cmpWith(edited, 'edited.ged'); openCompare('b'); opened()`, different: `openCompare('diff'); opened()`, onlyHere: `cmpWith(fewer, 'edited.ged'); openCompare('a')`, noDifference: `cmpWith(t => t, 'edited.ged'); openCompare()`};
  await both({ev, shot, sleep}, all, 'pageEl', same);
  await ev(`cmpWith(edited, 'edited.ged'); openCompare('diff')`); await sleep(200); const n = await ev(`cmp.diffs.length`);
  await ev(`setLang('de')`); await sleep(200); await check('another language keeps the comparison', `cmp.D === D && cmp.diffs.length === ${n} && pageEl.querySelector('h1').textContent === 'Zwei Dateien im Vergleich' && pageEl.textContent.includes('Beruf')`);
  await ev(`openCompare('b')`); console.log(JSON.stringify(await ev(`[...pageEl.querySelectorAll('.cx-h')].map(x => x.textContent.trim())`)));
  await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 800, deviceScaleFactor: 1, mobile: true}); await ev(`openCompare('a'); refreshPage(); 0`); await sleep(300); await shot('phone-de');
  await check('fits a phone, with the open tab in sight', `(b => pageEl.scrollWidth <= innerWidth && b.getBoundingClientRect().left >= 0 && b.getBoundingClientRect().right <= innerWidth)(pageEl.querySelector('.tabs [aria-current=true]'))`);
};
