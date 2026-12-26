// The page around the charts in both languages: header, menu, controls, welcome screen, right-click menus, trail; and the choice itself.
import {both} from '../both.mjs';
export default async ({ev: ev0, shot, sleep, send}) => { const ev = x => ev0(`__ev(${JSON.stringify(x)})`); await sleep(400);
  const check = async (what, expr) => { const v = await ev(expr); console.log(v === true ? 'ok  ' : 'FAIL', what, v === true ? '' : JSON.stringify(v)); };
  // without what the charts, pages and the panel write into it: they have steps of their own
  const shell = `(() => { const c = $('#shell').cloneNode(true); for (const x of c.querySelectorAll('#legend,#rail,#genHead,#tlAxis,#tlScrub,#world,#tlOut,#pedOut,#ttOut,#filmHud,#fmPlay,#hlText,#panelBody,#page>*,#dlgBody,#results,#toast,#busyText,#tip')) x.remove(); for (const x of c.querySelectorAll('[data-meets]')) x.removeAttribute('title'); for (const x of c.querySelectorAll('#ttPlay')) x.removeAttribute('aria-label'); return c; })()`;
  const same = /^(Lindqvist sample family\.ged|English|Deutsch|Poster…?|Name|[A-Z⌫?]|Esc|G\d+)$/;
  await check('an English browser stays English', `lang() === 'en' && !prefs.lang && document.documentElement.lang === 'en'`);
  await ev(`globalThis.kid = childrenOf(P(state.home))[0]?.id || state.home; globalThis.old = fatherOf(fatherOf(P(state.home))).id; 0`);
  await both({ev, shot, sleep}, Object.fromEntries(['tree', 'leaf', 'fan', 'river', 'time', 'ped', 'film'].map(v => [v, `state.page = null; syncPage(); setView('${v}'); goTo(old)`])), shell, same);
  await both({ev, shot, sleep}, {menu: `closeMenu(); menuBtn.click()`}, `menu`, same); await ev(`closeMenu()`);
  const cxs = {
    'cx-card': [`setView('tree'); goTo(old); setHome(state.home)`, `ctxPerson(old)`], 'cx-person-fan': [`setView('fan')`, `ctxPerson(kid)`], 'cx-place': [``, `ctxPlace('Lyon, Rhône, France')`], 'cx-surname': [``, `ctxSurname('Lindqvist')`], 'cx-source': [``, `ctxSource([...sourceIndex().keys()][0])`],
    'cx-branch': [``, `(m => ({...m, sub: ''}))(ctxBranch(1))`], 'cx-field': [``, `ctxField(q)`], ...Object.fromEntries(['tree', 'fan', 'film'].map(v => [`cx-chart-${v}`, [`setView('${v}')`, `ctxChart({clientX: 500, clientY: 400})`]])),
    'cx-page': [`openProfile(old)`, `ctxPage()`], 'cx-header': [`closePage()`, `ctxFor({}, $('#brand'))`], 'cx-dialog': [`showKeys()`, `ctxFor({}, $('#dlgBody'))`],
  };
  for (const [n, [pre, m]] of Object.entries(cxs)) await both({ev, shot, sleep}, {[n]: `closeCtx(); ${pre}; openCtx(${m}, 300, 200)`}, `cx`, same);
  await ev(`closeCtx(); openBrowse('map')`); await sleep(500); await both({ev, shot, sleep}, {'cx-map': `closeCtx(); openCtx(ctxMap({target: $('#mapCv'), clientX: 2, clientY: 300}), 300, 200)`}, `cx`, same); await ev(`closeCtx(); closePage()`);
  // the search box before typing, stars, the trail with a way back
  await both({ev, shot, sleep}, {quick: `ls.set('kindred.stars.' + state.fileKey, []); ls.set('kindred.recent.' + state.fileKey, []); quick._k = null; showQuick()`, stars: `quick.isStar(kid) || quick.toggle(kid); ls.set('kindred.recent.' + state.fileKey, [old]); state.focus === old && goTo(kid); showQuick()`}, `$('#results')`, same); await ev(`results.hidden = true; quick.toggle(kid)`);
  await both({ev, shot, sleep}, {toast: `quick.toggle(old)`}, `$('#toast')`, same);
  await both({ev, shot, sleep}, {trail: `overview(); setView('tree'); goTo(old); setView('fan')`, 'trail-dialog': `goTo(old); showChecks(); dlg.close(); goTo(kid)`}, `$('#trail')`, same);
  // the choice in the menu: everything is written anew, nothing else changes
  await ev(`setView('tree'); goTo(old); setView('leaf'); prefs.fanGrid || $('#fanGrid').click(); 0`); const kept = `[...document.querySelectorAll('#shell :is(button,div,span,nav,aside,article):not(#toast)')].filter(b => b.id || b.dataset.shape || b.dataset.view).map(b => [b.id || b.dataset.shape || b.dataset.view, b.hidden, b.getAttribute('aria-pressed'), b.getAttribute('aria-selected'), b.disabled, b.className].join(' '))`, before = await ev(kept), hist = await ev(`nav.i`);
  const click = async l => { await ev(`menuBtn.click()`); const [x, y] = await ev(`(b => [b.left + b.width / 2, b.top + b.height / 2])($('[data-lang=${l}]').getBoundingClientRect())`); for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1}); await sleep(400); };
  await click('de'); await shot('chosen');
  await check('German by a click', `lang() === 'de' && prefs.lang === 'de' && ls.get('kindred.prefs').lang === 'de' && document.documentElement.lang === 'de' && menu.hidden && $('[data-lang=de]').getAttribute('aria-checked') === 'true'`);
  await check('view, count, trail and Back follow', `$('#viewSeg [data-view=tree]').textContent === 'Baum' && $('#fileCount').textContent === '951 Personen' && /^Zurück zu .*\\(Baum\\)/.test($('#backBtn').title) && /^H/.test($('#downText').textContent) || [$('#fileCount').textContent, $('#backBtn').title, $('#downText').textContent]`);
  const other = `(a => a.length ? a : nav.i === ${hist})(${kept}.filter((x, i) => x !== ${JSON.stringify(before)}[i]))`; await check('nothing else changed', other);
  await click('en'); await check('and back to English', `lang() === 'en' && $('#fileCount').textContent === '951 people'`); await check('still nothing else', other);
  await check('the search box finds the other language', `q.value = 'german', showResults(), hits.some(h => h.name === 'Language: German')`); await ev(`q.value = ''; results.hidden = true`);
  // what the browser speaks counts until someone chooses
  await ev(`delete prefs.lang; savePrefs()`); await send('Emulation.setUserAgentOverride', {userAgent: await ev(`navigator.userAgent`), acceptLanguage: 'de-AT,de'}); await send('Page.reload'); await sleep(1800); await check('a German browser starts in German', `navigator.language === 'de-AT' && lang() === 'de' && $('#viewSeg [data-view=tree]').textContent === 'Baum' && $('#fileCount').textContent === '951 Personen'`);
  await ev(`setLang('en')`); await send('Page.reload'); await sleep(1800); await check('a choice stays', `lang() === 'en' && $('#fileCount').textContent === '951 people'`);
  await ev(`closeFile()`); await both({ev, shot, sleep}, {welcome: `0`, 'menu-no-file': `closeMenu(); menuBtn.click()`}, `(c => { for (const x of c.querySelectorAll('#trail,#fileChip,#mgWho')) x.remove(); return c; })(${shell})`, same); await both({ev, shot, sleep}, {'cx-no-file': `closeMenu(); openCtx(ctxFor({}, document.body), 300, 200)`}, `cx`, same);
};
