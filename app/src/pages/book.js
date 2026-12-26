import { dateText, lang, num, t } from '../i18n.js';
import { genName } from '../locales/kin.js';
import { withPlain } from '../data/weak.js';
import { D, P, lifespan } from '../data/relations.js';
import { $, clamp, esc, pageEl, prefs, savePrefs, state } from '../ui/dom.js';
import { slotTree } from '../charts/slots.js';
import { PED } from '../charts/pedigree.js';
import { srcsOf } from '../ui/panel.js';
import { step } from '../ui/steps.js';
import { toast } from '../ui/files.js';
import { byYear } from '../charts/lenses.js';
import { storyOf } from '../data/story.js';
import { download } from '../charts/export.js';
import { refreshPage, sourceIndex, yearsText } from './pages.js';
import { livingPeople, namesIn } from './share.js';

/* =====================================================================
   Family book — the ancestors, chapter by chapter, ready to print
   ===================================================================== */
const book = {gens: prefs.bookGens || 6, hide: true, src: prefs.bookSrc !== false}, BOOK_MAX = 2000;
export function openBook(id = state.focus){ if (D) step(() => { state.page = {k: 'book', id}; }); }
const elderWord = g => g ? genName(g) : t('book.begin');
const LIVING = '\u0002'; // stands for someone living until the sentence is tidied up
function bookOf(id){
  const living = book.hide ? livingPeople() : new Set(), {gens} = slotTree(id, (book.use || book.gens) - 1), no = new Map(), srcs = new Map(), root = P(id);
  for (const gen of gens) for (const s of gen) if (!no.has(s.pid)) no.set(s.pid, s.n);
  const text = html => tidy(html.replace(/<button class="link" data-go="([^"]*)">([^<]*)<\/button>/g, (_, i, n) => { const pid = [i, i.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"')].find(x => D.people.has(x)); return living.has(pid) ? LIVING : no.has(pid) && pid !== id ? `${n}<sup>${no.get(pid)}</sup>` : n; }));
  const tidy = s => s.replace(/(: |, )\u0002((, | and | und )\u0002)*\./g, '.').replaceAll(LIVING, t('book.someone')); // nothing but living children: the number says enough
  const named = book.hide ? namesIn(living) : () => false;
  const cite = p => { if (!book.src) return ''; const l = [...new Set(srcsOf(p).map(x => sourceIndex().get(D.cites.get(x)?.id)?.title || x))].filter(x => !named(x)); for (const x of l) if (!srcs.has(x)) srcs.set(x, srcs.size + 1); return l.length ? `<p class="bk-s">${t('book.cited', {list: l.map(x => srcs.get(x)).sort((a, b) => a - b).join(', ')})}</p>` : ''; };
  let count = 0, hidden = 0;
  const chapters = gens.map((gen, g) => {
    const known = gen.length, yrs = yearsText(gen.filter(s => !living.has(s.pid)).map(s => byYear(P(s.pid))));
    const body = gen.map(s => {
      const p = P(s.pid), first = no.get(s.pid) === s.n;
      if (living.has(s.pid)){ hidden++; return `<section class="bk-p"><h3><i>${s.n}</i>${t('book.living')}</h3></section>`; }
      if (!first) return `<section class="bk-p"><h3><i>${s.n}</i>${esc(p.name)}</h3><p class="bk-s">${t('book.twice', {n: no.get(s.pid)})}</p></section>`;
      count++;
      const notes = book.hide ? '' : p.notes.map(n => `<p class="bk-n">${esc(n)}</p>`).join('');
      return `<section class="bk-p"><h3><i>${s.n}</i>${esc(p.name)}<span>${esc(lifespan(p))}</span></h3>${text(storyOf(p, living))}${notes}${cite(p)}</section>`;
    }).join('');
    return {g, title: elderWord(g), known, yrs, html: `<div class="bk-c" id="bk-${g}"><header><p>${g ? t('book.generation', {n: g + 1}) : ''}</p><h2>${elderWord(g)}</h2><p>${g ? t(yrs ? 'book.knownBorn' : 'book.known', {n: num(known), all: num(2 ** g), years: yrs}) : ''}</p></header>${body}</div>`};
  });
  const told = chapters.filter(c => !gens[c.g].every(s => living.has(s.pid)));
  const idx = [...no].filter(([pid]) => !living.has(pid)).map(([pid, n]) => ({p: P(pid), n})).sort((a, b) => (a.p.surname || '~').localeCompare(b.p.surname || '~') || a.p.given.localeCompare(b.p.given));
  const by = new Map(); for (const x of idx){ const k = x.p.surname || t('book.noSurname'); (by.get(k) || by.set(k, []).get(k)).push(x); }
  const title = t('book.title', {name: root.name}), all = yearsText(idx.map(x => byYear(x.p)));
  const html = `<div class="bk-cover"><p>${t('book.kind')}</p><h1>${esc(title)}</h1><p>${t('book.generations', {n: gens.length}, gens.length)}${all ? `, ${all}` : ''}</p><p class="bk-s">${dateText(Date.now(), {day: 'numeric', month: 'long', year: 'numeric'})}</p></div>
    <div class="bk-toc"><h2>${t('book.contents')}</h2><ol>${told.map(c => `<li><a href="#bk-${c.g}">${c.title}</a><span>${c.g ? `${t('book.people', {n: num(c.known)}, c.known)}${c.yrs ? ', ' + c.yrs : ''}` : ''}</span></li>`).join('')}<li><a href="#bk-idx">${t('book.names')}</a></li>${book.src && srcs.size ? `<li><a href="#bk-src">${t('book.sources')}</a></li>` : ''}</ol>
      <p class="bk-s">${t('book.numbers')}${hidden ? ` ${t('book.leftOut')}` : ''}</p></div>
    ${told.map(c => c.html).join('')}
    <div class="bk-c bk-i" id="bk-idx"><header><h2>${t('book.names')}</h2></header><div>${[...by].map(([s, xs]) => `<p><b>${esc(s)}</b>${xs.map(x => `<span>${esc(x.p.given || x.p.name)} <em>${esc(lifespan(x.p))}</em> ${x.n}</span>`).join('')}</p>`).join('')}</div></div>
    ${book.src && srcs.size ? `<div class="bk-c" id="bk-src"><header><h2>${t('book.sources')}</h2></header><ol class="bk-src">${[...srcs.keys()].map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>` : ''}`;
  return {html, title, count, hidden};
}
// the book and the choices around it; nobody uncertain is ever in it
export const bookPage = id => withPlain(() => {
  let max = 1, n = 1; for (const gen of slotTree(id, PED.max).gens.slice(1)){ n += gen.length; if (n > BOOK_MAX) break; max++; }
  book.use = clamp(book.gens, 1, Math.max(1, max)); return {...bookOf(id), ...book, max, p: P(id), alive: livingPeople().has(id)};
});
function bookDoc(id){ const b = withPlain(() => bookOf(id)); return {name: b.title.replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, '-') + '.html', text: `<!DOCTYPE html><html lang="${lang()}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(b.title)}</title><style>${$('#fonts').textContent}</style><style>:root{--serif:${getComputedStyle(document.documentElement).getPropertyValue('--serif')};--sans:${getComputedStyle(document.documentElement).getPropertyValue('--sans')}}body{margin:0;background:#e9ece8}${$('#bookcss').textContent}</style></head><body><article class="book">${b.html}</article></body></html>`}; }

export function init() {
  pageEl.addEventListener('click', async e => {
    const a = e.target.closest('.book a'); if (a){ e.preventDefault(); pageEl.querySelector(a.getAttribute('href')).scrollIntoView(); return; }
    const b = e.target.closest('[data-book]'); if (!b) return;
    if (b.dataset.book === 'print'){ window.print(); return; }
    const d = bookDoc(state.page.id); if (await download(new Blob([d.text], {type: 'text/html'}), d.name)) toast(t('common.saved', {name: d.name}));
  });
  pageEl.addEventListener('change', e => {
    if (e.target.id === 'bkGens') book.gens = +e.target.value; else if (e.target.id === 'bkHide') book.hide = e.target.checked; else if (e.target.id === 'bkSrc') book.src = e.target.checked; else return;
    prefs.bookGens = book.gens; prefs.bookSrc = book.src; savePrefs(); // hiding living people is always on to begin with
    const id = e.target.id; refreshPage(); $('#' + id).focus();
  });
}
