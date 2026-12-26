// Opens things in English and in German and reports every text that reads the same in both and is not from the file.
// use in a step: await both({ev, shot, sleep}, {name: 'expression that opens it'}, 'expression for the element', /words that are the same in both/)
export async function both({ev, shot, sleep}, open, where, same = /^$/){
  await ev(`globalThis.textsIn = el => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, n => n.parentNode.closest('style,script,[data-file-text]') ? 2 : 1), out = []; while (w.nextNode()){ const x = w.currentNode.data.trim(); if (x) out.push(x); }
    for (const e of el.querySelectorAll('*:not([data-navback])')) // where Back leads: navigation, checked with the header
      for (const a of ['title', 'aria-label', 'placeholder', 'data-tip', 'alt']) if (e.getAttribute(a)) out.push(e.getAttribute(a)); return [...new Set(out)]; };
    globalThis.fileWords = new Set((state.text + ' Kindred GEDCOM Google Maps DNA PNG SVG PDF CSV').toLowerCase().match(/\\p{L}+/gu)); 0`);
  for (const [name, x] of Object.entries(open)){
    const got = {}; for (const l of ['en', 'de']){ await ev(`dlg.open && dlg.close(); setLang('${l}')`); await sleep(100); await ev(x); await sleep(350); got[l] = await ev(`textsIn(${where})`); await shot(`${name}-${l}`); }
    const odd = await ev(`${JSON.stringify(got.de.filter(w => got.en.includes(w) && !same.test(w)))}.filter(w => (w.toLowerCase().match(/\\p{L}{3,}/gu) || []).some(q => !fileWords.has(q)))`);
    const broken = got.de.concat(got.en).filter(w => /undefined|NaN|\[object|\{\w+\}| \| /.test(w));
    console.log(odd.length || broken.length || !got.de.length ? 'FAIL' : 'ok  ', `${name}: ${got.de.length} texts in both languages`, JSON.stringify(odd.slice(0, 15)), broken.length ? JSON.stringify(broken.slice(0, 5)) : '');
  }
  await ev(`dlg.open && dlg.close(); setLang('en')`);
}
