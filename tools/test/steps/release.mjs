// The page as delivered: minified, without the eval hook, so only what is on screen can be asked.
export default async ({ev, shot, sleep}) => { await sleep(600);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  await check('the built page opens the sample', `document.querySelector('#fileCount').textContent.includes('951') && document.querySelectorAll('.card, .c').length + document.querySelectorAll('canvas').length > 0`); await shot('1-release');
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', {key: '?', bubbles: true}))`); await sleep(300); await shot('2-keys');
  await check('a Vue dialog opens', `document.querySelector('#dlgBody h2')?.textContent === 'Keyboard shortcuts'`);
};
