// Both languages have the same texts, and a Vue dialog follows the language.
import { readFileSync } from 'node:fs';
const flat = (o, at = '') => Object.entries(o).flatMap(([k, v]) => typeof v === 'string' ? [at + k] : flat(v, `${at}${k}.`));
export default async ({ev: ev0, shot, sleep}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  const [de, en] = ['de', 'en'].map(l => flat(JSON.parse(readFileSync(new URL(`../../../app/src/locales/${l}.json`, import.meta.url), 'utf8'))));
  const odd = [...de.filter(k => !en.includes(k)), ...en.filter(k => !de.includes(k))]; console.log(odd.length ? 'FAIL' : 'ok  ', 'same texts in both languages', odd.join());
  await ev(`showKeys()`); await sleep(200); await shot('1-en'); await check('English', `$('#dlgBody h2').textContent === 'Keyboard shortcuts' && $('#dlgBody').querySelectorAll('.keys > div').length === 58`);
  await ev(`i18n.global.locale.value = 'de'`); await sleep(100); await shot('2-de'); await check('German, without reopening', `$('#dlgBody h2').textContent === 'Tastenkürzel' && $('#dlgBody').textContent.includes('Rücktaste')`);
  await ev(`openShare()`); await sleep(200); await check('an older dialog takes its place', `$('#dlgBody h2').textContent === 'Share safely' && dlgApp === null`);
};
