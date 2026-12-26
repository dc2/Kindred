import { ageBetween } from '../data/gedcom.js';
import { D, F, P, fatherOf, lifespan, motherOf, parentFamily, shortPlace, siblingsOf, spouseIn, word } from '../data/relations.js';
import { $, app, esc, panel, panelBody, prefs, savePrefs, state } from './dom.js';
import { avatar, isImage, mediaURL, picHint } from './photos.js';
import { goTo, reroot } from './navigation.js';
import { kinship } from '../data/kinship.js';
import { openRelate } from './related.js';
import { showPath } from '../charts/highlights.js';
import { bestPlace } from '../charts/places.js';
import { storyOf } from '../data/story.js';
import { STAR_IC, quick } from './quick.js';
import { homeSlots, placeLine, setHome } from '../pages/lines.js';
import { placeKey } from '../pages/pages.js';
import { gmapsURL } from '../pages/map.js';
import { meetNo } from '../pages/meet.js';
import { docBtn, docsHTML, docsOf } from '../pages/documents.js';

/* ---------- details panel ---------- */
export const rowHTML = (p, rel) => `<button class="pr s-${p.sex}" data-go="${esc(p.id)}">${avatar(p, 'sm')}<span class="t"><span class="n">${esc(p.name)}</span><span class="y">${esc(lifespan(p))}</span></span>${rel ? `<span class="rel">${esc(rel)}</span>` : ''}</button>`;
// everything that happened in someone's life, in order, including births and deaths around them
export function lifeItems(p){
  const bd = p.birth?.date || p.birthAlt?.date, dd = p.death?.date || p.deathAlt?.date;
  const items = p.events.map((e, i) => ({...e, i}));
  const inLife = d => d && d.sort != null && (!bd || d.sort >= bd.sort) && (!dd || d.sort <= dd.sort + 10000);
  let i = 1000;
  for (const fid of p.fams){
    const f = F(fid), sp = spouseIn(f, p.id);
    for (const e of f.events) items.push({...e, with: sp, i: i++});
    for (const cid of f.children){
      const c = P(cid), d = c.birth?.date;
      if (inLife(d)) items.push({tag: '_CB', label: `Birth of ${word(c, 'son', 'daughter', 'child')}`, who: cid, date: d, place: c.birth.place, minor: true, i: i++});
    }
  }
  for (const [par, w] of [[fatherOf(p), 'father'], [motherOf(p), 'mother']]){
    const d = par?.death?.date;
    if (par && inLife(d) && par.death.tag === 'DEAT') items.push({tag: '_PD', label: `Death of ${w}`, who: par.id, date: d, place: par.death.place, minor: true, i: i++});
  }
  // undated events inherit the previous dated key so the original order is kept
  let last = -Infinity;
  for (const it of items.filter(x => !x.minor)){ if (it.date?.sort != null) last = it.date.sort; it.k = it.date?.sort ?? (it.tag === 'BIRT' ? -Infinity : last); }
  for (const it of items) if (it.k === undefined) it.k = it.date?.sort ?? Infinity;
  const rank = t => t === 'BIRT' ? 0 : (t === 'CHR' || t === 'BAPM') ? 1 : t === 'DEAT' ? 8 : (t === 'BURI' || t === 'CREM') ? 9 : 5;
  items.sort((a, b) => a.k - b.k || rank(a.tag) - rank(b.tag) || a.i - b.i);
  return items;
}
export const srcsOf = p => [...new Set([...p.sources, ...p.gods.flatMap(g => g.sources), ...p.events.flatMap(e => e.sources), ...p.fams.flatMap(id => F(id).events.flatMap(e => e.sources))])];
export const placeBtn = pl => `<button class="plc" data-place="${esc(placeKey(pl))}" title="Everyone in ${esc(shortPlace(pl))}">${esc(pl)}</button>`;
export const srcBtn = (t, label) => `<button class="${label ? 'cite' : 'plc'}" data-src="${esc(D.cites.get(t)?.id || t)}" title="${esc(t)}">${esc(label || t)}</button>`;
export function timeline(p){
  const bd = p.birth?.date || p.birthAlt?.date, items = lifeItems(p), srcs = srcsOf(p);
  return items.map(e => {
    const age = bd && e.date && e.tag !== 'BIRT' ? ageBetween(bd, e.date) : null;
    const who = e.who ? P(e.who) : e.with ? P(e.with) : null;
    const whoTxt = who ? `${e.with ? ' with ' : ' '}<button class="link" data-go="${esc(who.id)}">${esc(who.name)}</button>` : '';
    return `<li class="ev${e.minor ? ' minor' : ''}"><div class="when">${e.date ? esc(e.date.text) : ''}</div><div class="what">` +
      `<b>${esc(e.label)}</b>${e.value ? `<span class="val">: ${esc(e.value)}</span>` : ''}${whoTxt}` +
      `${age && age.y >= 0 ? `<span class="age">${age.approx ? 'c. ' : ''}age ${age.y}</span>` : ''}` +
      `${(e.sources || []).map(t => srcBtn(t, String(srcs.indexOf(t) + 1))).join('')}${e.docs?.length ? docBtn(p, e.docs) : ''}` +
      `${e.place ? `<div class="where">${placeBtn(e.place)}</div>` : ''}${e.cause ? `<div class="where">Cause: ${esc(e.cause)}</div>` : ''}` +
      `${e.note ? `<div class="note">${esc(e.note)}</div>` : ''}</div></li>`;
  }).join('');
}
const HINT_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray="3.2 3.4" aria-hidden="true"><path d="M12 21.5C7 16 5 13 5 9.5a7 7 0 0 1 14 0c0 3.5-2 6.5-7 12z"/><circle cx="12" cy="9.5" r="1.6" fill="currentColor" stroke="none"/></svg>'; // a dashed pin: near, not certain
function bornHTML(p){ // the birthplace, else the place that says most about it: marked by the icon, which says on pointing what it is
  const b = bestPlace(p); if (!b) return '';
  const g = gmapsURL(b.key);
  return `<div class="born"><button class="plc" data-place="${esc(b.key)}" ${b.sure ? `title="Everyone in ${esc(shortPlace(b.place))}">${esc(b.how)}` : `title="${esc(b.how)}" aria-label="${esc(b.how)}">${HINT_IC}${esc(b.place)}`}</button>${g ? ` <a href="${esc(g)}" target="_blank" rel="noopener noreferrer" title="Open ${esc(shortPlace(b.place))} in Google Maps">Google Maps</a>` : ''}</div>`;
}
export function renderPanel(){
  const p = P(state.focus); if (!p) return;
  const bd = p.birth?.date || p.birthAlt?.date, dd = p.death?.date || p.deathAlt?.date;
  const age = ageBetween(bd, dd);
  const sub = [lifespan(p), age ? `${age.approx ? 'about ' : ''}${age.y} years` : ''].filter(Boolean).join(' · ');
  const aka = p.names.slice(1).map(n => n.full + (n.type ? ` (${n.type.toLowerCase()})` : '')).concat(p.nick ? [`“${p.nick}”`] : []);
  const starred = quick.isStar(p.id);
  let h = `<button class="btn icon star" data-star aria-pressed="${starred}" title="${starred ? 'Unstar' : 'Star'} (S)" aria-label="${starred ? 'Unstar' : 'Star'} ${esc(p.name)}">${STAR_IC}</button><div class="ph s-${p.sex}">${avatar(p, 'xl')}<div><h2>${esc(p.name)}</h2><div class="sub">${esc(sub)}</div>${bornHTML(p)}${aka.length ? `<div class="aka">also ${esc(aka.join(', '))}</div>` : ''}</div></div>`;
  if (state.root && state.focus !== state.root){
    const k = kinship(state.focus, state.root);
    if (k) h += `<div class="kin"><b>${esc(k.text[0].toUpperCase() + k.text.slice(1))}${k.side ? ` <span class="side">${esc(k.side)}</span>` : ''}</b>` +
      (k.path ? `<button class="link" data-showkin>Show the connection</button>` : '') + `<button class="link" data-relate>Compare with someone…</button></div>`;
  }
  h += `<p class="place">${esc(placeLine(p.id))}${homeSlots(state.home).by.get(p.id)?.slots.length > 1 ? ' · <button class="link" data-meetgo="' + meetNo(p.id) + '">Where these lines meet</button>' : ''}</p>`;
  const acts = `<button class="btn primary" data-profile="${esc(p.id)}" title="Open the full profile (P)">Open profile</button>` + (state.focus !== state.root ? `<button class="btn" data-reroot><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>Start from here</button>` : '') + (state.focus !== state.home ? `<button class="btn" data-home>Set as home person</button>` : '');
  h += `<div class="pact">${acts}</div>`;
  const story = storyOf(p);
  if (story) h += `<section class="psec story"><h3>Story</h3>${story}</section>`;
  const tl = timeline(p);
  if (tl) h += `<section class="psec"><h3>Life</h3><ol class="tl">${tl}</ol></section>`;
  // parents
  const par = [];
  for (const fc of p.famc){
    const f = F(fc.id), pre = fc.pedi && fc.pedi !== 'birth' ? fc.pedi[0].toUpperCase() + fc.pedi.slice(1) + ' ' : '';
    if (f.husb) par.push(rowHTML(P(f.husb), pre + (pre ? 'father' : 'Father')));
    if (f.wife) par.push(rowHTML(P(f.wife), pre + (pre ? 'mother' : 'Mother')));
  }
  if (par.length) h += `<section class="psec"><h3>Parents</h3>${par.join('')}</section>`;
  // siblings incl. half-siblings
  const full = siblingsOf(p), fullIds = new Set(full.map(s => s.id));
  const half = [];
  const pf = parentFamily(p);
  for (const par2 of [fatherOf(p), motherOf(p)]) if (par2) for (const fid of par2.fams){
    if (pf && fid === pf.id) continue;
    for (const cid of F(fid).children) if (cid !== p.id && !fullIds.has(cid) && !half.some(x => x.id === cid)) half.push(P(cid));
  }
  if (full.length || half.length){
    h += `<section class="psec"><h3>Siblings <span>${full.length + half.length}</span></h3>` +
      full.map(s => rowHTML(s, word(s, 'Brother', 'Sister', 'Sibling'))).join('') +
      half.map(s => rowHTML(s, word(s, 'Half-brother', 'Half-sister', 'Half-sibling'))).join('') + '</section>';
  }
  // families
  if (p.fams.length){
    h += `<section class="psec"><h3>${p.fams.length > 1 ? 'Partners & children' : 'Partner & children'}</h3>`;
    for (const fid of p.fams){
      const f = F(fid), sid = spouseIn(f, p.id), sp = sid && P(sid);
      const m = f.marriage;
      const meta = [m ? `Married${m.date ? ' ' + m.date.text : ''}${m.place ? ' in ' + shortPlace(m.place) : ''}` : '', f.divorced ? 'divorced' : ''].filter(Boolean).join(' · ');
      h += `<div class="fam">${meta ? `<div class="fh">${esc(meta)}</div>` : ''}` +
        (sp ? rowHTML(sp, (f.divorced ? 'Former ' : '') + (f.divorced ? word(sp, 'husband', 'wife', 'partner') : word(sp, 'Husband', 'Wife', 'Partner'))) : '<div class="fh">Unknown partner</div>') +
        (f.children.length ? `<div class="kids">${f.children.map(c => { const cp = P(c); return rowHTML(cp, word(cp, 'Son', 'Daughter', 'Child')); }).join('')}</div>` : '') + '</div>';
    }
    h += '</section>';
  }
  const notes = p.notes.concat(p.fams.flatMap(fid => F(fid).notes));
  if (notes.length) h += `<section class="psec notes"><h3>Notes</h3>${notes.map(n => `<p>${esc(n)}</p>`).join('')}</section>`;
  const srcs = srcsOf(p);
  if (srcs.length) h += `<section class="psec"><h3>Sources <span>${srcs.length}</span></h3><ol class="srcs">${srcs.map(s => `<li>${srcBtn(s)}</li>`).join('')}</ol></section>`;
  if (p.media.length){
    const shown = p.media.map(m => ({u: isImage(m) ? mediaURL(m.file) : null, t: m.title})).filter(m => m.u), miss = p.media.length - shown.length;
    h += `<section class="psec"><h3>Photos <span>${p.media.length}</span></h3>` +
      (shown.length ? `<div class="gal">${shown.map(s => `<img src="${esc(s.u)}" alt="${esc(s.t || '')}" title="${esc(s.t || '')}" loading="lazy">`).join('')}</div>` : '') + (miss ? picHint(miss) : '') + '</section>';
  }
  const docs = docsOf(p);
  if (docs.length) h += `<section class="psec"><h3>Documents <span>${docs.length}</span></h3>${docsHTML(p, docs)}</section>`;
  h += `<div class="pfoot">${esc(p.id.replace(/@/g, ''))}${p.uid ? ' · ' + esc(p.uid) : ''}</div>`;
  panelBody.innerHTML = h;
  panel.scrollTop = 0;
}

export function zoomImage(e){
  const img = e.target.closest('.gal img');
  if (img){ const lb = document.createElement('div'); lb.className = 'lightbox'; lb.innerHTML = `<img src="${esc(img.src)}" alt="">`; lb.onclick = () => lb.remove(); document.body.appendChild(lb); }
}
export function setPanel(open){
  prefs.panel = open; savePrefs();
  app.classList.toggle('no-panel', !open);
  $('#panelBtn').setAttribute('aria-pressed', open);
}

export function init() {
  panel.addEventListener('click', e => {
    const go = e.target.closest('[data-go]');
    if (go){ goTo(go.dataset.go, {keepPanel: true}); return; }
    if (e.target.closest('[data-reroot]')){ reroot(state.focus); return; }
    if (e.target.closest('[data-home]')){ setHome(state.focus); return; }
    if (e.target.closest('[data-showkin]')){ const k = kinship(state.focus, state.root), p = P(state.focus); if (k && k.path) showPath(k.path, `${p.given || p.name} is ${k.text}`); return; }
    if (e.target.closest('[data-relate]')){ openRelate(state.root, state.focus); return; }
    if (e.target.closest('[data-star]')){ quick.toggle(state.focus); return; }
    zoomImage(e);
  });
  $('#panelClose').onclick = () => setPanel(false);
  $('#panelBtn').onclick = () => setPanel(!prefs.panel);
}
