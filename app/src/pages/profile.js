import { bloodLabel } from '../locales/kin.js';
import { ageBetween, norm } from '../data/gedcom.js';
import { D, F, P, childrenOf, fatherOf, lifespan, motherOf, shortPlace, siblingsOf, spouseIn, word } from '../data/relations.js';
import { esc, prefs, state } from '../ui/dom.js';
import { avatar, isImage, mediaURL, picHint } from '../ui/photos.js';
import { reach } from '../charts/tree.js';
import { lifeItems, placeBtn, srcBtn, srcsOf, timeline } from '../ui/panel.js';
import { VIEW_NAMES } from '../ui/navigation.js';
import { ancestorsDist, kinship } from '../data/kinship.js';
import { lifeRange } from '../charts/timeline.js';
import { MONTH_FULL, cap, listJoin, numw, plink, storyOf } from '../data/story.js';
import { quick } from '../ui/quick.js';
import { placeLine } from './lines.js';
import { birthOf, deathOf, firstName, memo, placeKey, placeParts, plural, ringsSVG, yearsText } from './pages.js';
import { handsFromHome } from './chain.js';
import { recordHTML } from './explorer.js';
import { journeys } from './map.js';
import { caseHTML, casesOf } from './questions.js';
import { mineHTML } from './notebook.js';
import { docsHTML, docsOf } from './documents.js';

/* ---------- profile ---------- */
export const fcard = (p, rel, cls = '') => `<button class="fc s-${p.sex} ${cls}" data-go="${esc(p.id)}">${avatar(p, 'sm')}<span class="t"><span class="n">${esc(p.name)}</span><span class="y">${esc(lifespan(p))}</span>${rel ? `<span class="r">${esc(rel)}</span>` : ''}</span></button>`;
function familyHTML(p){
  const fa = fatherOf(p), mo = motherOf(p), gp = [fa, mo].flatMap(x => x ? [fatherOf(x), motherOf(x)] : [null, null]);
  const cell = (x, rel) => x ? fcard(x, rel) : `<span class="fc none">${rel} not recorded</span>`;
  const brk = on => `<span class="brk${on ? '' : ' off'}"></span>`;
  let h = '';
  if (fa || mo){
    if (gp.some(Boolean)) h += `<div class="fr g4">${gp.map((x, i) => (i < 2 ? fa : mo) ? cell(x, i % 2 ? 'Grandmother' : 'Grandfather') : '<span></span>').join('')}</div><div class="fr g2">${brk(gp[0] || gp[1])}${brk(gp[2] || gp[3])}</div>`;
    h += `<div class="fr g2">${cell(fa, 'Father')}${cell(mo, 'Mother')}</div><div class="fr g1">${brk(true)}</div>`;
  }
  h += `<div class="fr me">${fcard(p, '', 'self')}</div>`;
  for (const fid of p.fams){
    const f = F(fid), sp = spouseIn(f, p.id) && P(spouseIn(f, p.id)), m = f.marriage;
    const note = [m ? `Married${m.date ? ' ' + m.date.text : ''}${m.place ? ' in ' + shortPlace(m.place) : ''}` : '', f.divorced ? 'divorced' : ''].filter(Boolean).join(' · ');
    h += `<div class="union"><div class="uh">${sp ? fcard(sp, word(sp, 'Husband', 'Wife', 'Partner')) : '<span class="fc none">Partner not recorded</span>'}${note ? `<span class="un">${esc(note)}</span>` : ''}</div>${f.children.length ? `<div class="uk">${f.children.map(c => fcard(P(c), word(P(c), 'Son', 'Daughter', 'Child'))).join('')}</div>` : ''}</div>`;
  }
  const sib = siblingsOf(p);
  if (sib.length) h += `<h3>${plural(sib.length, 'sibling')}</h3><div class="uk">${sib.map(s => fcard(s, word(s, 'Brother', 'Sister', 'Sibling'))).join('')}</div>`;
  return fa || mo || p.fams.length ? h : '';
}
// the lives around this one on a shared scale
function lifetimesHTML(p){
  const me = lifeRange(p); if (!me) return '';
  const rows = [], seen = new Set([p.id]), add = (x, rel) => { if (x && !seen.has(x.id)){ seen.add(x.id); const r = lifeRange(x); if (r) rows.push({x, rel, ...r}); } };
  add(fatherOf(p), 'Father'); add(motherOf(p), 'Mother');
  for (const s of siblingsOf(p)) add(s, word(s, 'Brother', 'Sister', 'Sibling'));
  rows.sort((a, b) => a.s - b.s); const k = rows.length; rows.push({x: p, rel: '', ...me, self: true});
  for (const fid of p.fams){ const sp = spouseIn(F(fid), p.id); if (sp) add(P(sp), word(P(sp), 'Husband', 'Wife', 'Partner')); for (const c of F(fid).children) add(P(c), word(P(c), 'Son', 'Daughter', 'Child')); }
  if (rows.length < 2) return '';
  const a = Math.min(...rows.map(r => r.s)), b = Math.max(...rows.map(r => r.e)), w = Math.max(1, b - a), X = y => ((y - a) / w * 100).toFixed(2);
  const st = w > 160 ? 50 : w > 70 ? 20 : 10, ticks = []; for (let y = Math.ceil(a / st) * st; y <= b; y += st) ticks.push(y);
  return `<div class="lt"><div class="lt-row ax"><span></span><div class="lt-t">${ticks.map(y => `<i style="left:${X(y)}%">${y}</i>`).join('')}</div><span></span></div>` + rows.map(r => {
    const o = Math.min(r.e, me.e) - Math.max(r.s, me.s), sure = !r.estS && !r.estE && !me.estS && !me.estE;
    return `<button class="lt-row s-${r.x.sex}${r.self ? ' self' : ''}" data-go="${esc(r.x.id)}"><span class="lt-n">${esc(firstName(r.x))}<em>${esc(r.rel)}</em></span><div class="lt-t"><b style="left:${X(me.s)}%;width:${X(a + me.e - me.s)}%"></b><u class="${r.estS || r.estE ? 'est' : ''}" style="left:${X(r.s)}%;width:${Math.max(.8, (r.e - r.s) / w * 100).toFixed(2)}%"></u></div><span class="lt-o">${r.self ? esc(lifespan(p)) : sure ? (o > 0 ? `${plural(o, 'shared year')}` : 'no shared years') : ''}</span></button>`;
  }).join('') + '</div>';
}
// who stood godparent to whom; a bare name is never matched to anyone
const godkids = () => memo('godkids', () => { const m = new Map(); for (const c of D.people.values()) for (const g of c.gods) if (g.id) (m.get(g.id) || m.set(g.id, []).get(g.id)).push({c, g}); return m; });
function godHTML(p){
  const row = (l, h) => `<div><dt>${l}</dt><dd>${h}</dd></div>`;
  const more = g => `${g.as ? ` <small>recorded as “${esc(g.as)}”</small>` : ''}${g.note ? `<br>${esc(g.note)}` : ''}${g.sources.map(t => `<br>${srcBtn(t)}`).join('')}`;
  const mine = p.gods.map(g => { const x = g.id && P(g.id); return row(x ? word(x, 'Godfather', 'Godmother', 'Godparent') : 'Godparent', (x ? `${plink(x)} <small>${esc([lifespan(x), g.name && `“${g.name}”`].filter(Boolean).join(' · '))}</small>` : `${esc(g.name || 'Name not recorded')} <small>not linked to anyone in the file</small>`) + more(g)); });
  const year = ({c, g}) => (g.date || birthOf(c))?.y ?? Infinity;
  const to = (godkids().get(p.id) || []).slice().sort((a, b) => year(a) < year(b) ? -1 : year(a) > year(b) ? 1 : 0).map(({c, g}) => { const pa = [fatherOf(c), motherOf(c)].filter(Boolean); return row(g.date ? esc(g.date.text) : birthOf(c) ? `born ${esc(birthOf(c).text)}` : 'date not recorded', `${plink(c)}${pa.length ? `, child of ${listJoin(pa.map(plink))}` : ''}${more(g)}`); });
  return (mine.length ? `<dl class="exd">${mine.join('')}</dl>` : '') + (to.length ? `<h3>Godparent to</h3><dl class="exd">${to.join('')}</dl>` : '');
}
function journeyHTML(p){
  const stops = [];
  for (const e of lifeItems(p)){
    if (!e.place || e.minor) continue;
    const key = placeKey(e.place), last = stops[stops.length - 1], x = {l: e.label, y: e.date?.y};
    if (last && last.key === key) last.ev.push(x); else stops.push({key, ev: [x]});
  }
  if (new Set(stops.map(s => s.key)).size < 2) return '';
  return `<ol class="jy">${stops.map(s => { const pp = placeParts(s.key); return `<li><button data-place="${esc(s.key)}"><b>${esc(pp[0])}</b><span>${esc(pp.slice(1).join(', '))}</span><em>${esc([yearsText(s.ev.map(e => e.y)), [...new Set(s.ev.map(e => e.l))].join(', ')].filter(Boolean).join(' · '))}</em></button></li>`; }).join('')}</ol>`;
}
// things worth knowing that no single record says
function factsOf(p){
  const out = [], bd = birthOf(p), dd = deathOf(p), nm = esc(firstName(p)), fa = fatherOf(p), mo = motherOf(p), me = lifeRange(p);
  const ageThen = x => { const a = x && ageBetween(birthOf(x), bd); return a && a.y >= 12 ? a.y : null; };
  const af = ageThen(fa), am = ageThen(mo);
  if (af || am) out.push(`${[af && `Father ${plink(fa)} was ${af}`, am && `mother ${plink(mo)} was ${am}`].filter(Boolean).join(' and ').replace(/^m/, 'M')} when ${nm} was born.`);
  const gps = [fa, mo].filter(Boolean).flatMap(x => [fatherOf(x), motherOf(x)]).filter(Boolean).map(x => ({x, r: lifeRange(x)})).filter(o => o.r && !o.r.estS && !o.r.estE);
  if (bd?.y && gps.length > 1){ const n = gps.filter(o => o.r.e > bd.y).length; out.push(`${n === gps.length ? (n === 2 ? 'Both' : `All ${numw(n)}`) : cap(numw(n)) + ' of the ' + numw(gps.length)} grandparents with known dates ${n === 1 ? 'was' : 'were'} alive when ${nm} was born.`); }
  if (me && !me.estS && !me.estE && !me.open){
    const sib = siblingsOf(p).map(s => ({s, r: lifeRange(s)})).filter(o => o.r && !o.r.estS && !o.r.estE && !o.r.open), age = me.e - me.s;
    if (sib.length > 1 && sib.every(o => o.r.e - o.r.s < age)) out.push(`Lived the longest of ${numw(sib.length + 1)} brothers and sisters with known dates.`);
  }
  for (const fid of p.fams){ const sp = spouseIn(F(fid), p.id) && P(spouseIn(F(fid), p.id)), a = sp && !F(fid).divorced && deathOf(sp); if (a && dd && !a.qual && !dd.qual && dd.y - a.y > 1) out.push(`Outlived ${plink(sp)} by ${dd.y - a.y} years.`); }
  let gen = [p.id], g = 0, n = 0; const seen = new Set(gen);
  while (gen.length){ const next = []; for (const id of gen) for (const c of childrenOf(P(id))) if (!seen.has(c.id)){ seen.add(c.id); next.push(c.id); } if (next.length){ g++; n += next.length; } gen = next; }
  if (g > 1) out.push(`Has ${plural(n, 'descendant')} over ${numw(g)} generations in this file.`);
  const r = reach(p.id); if (r.g > 1) out.push(`${plural(r.n, 'ancestor')} known, going back ${plural(r.g, 'generation')}.`);
  let nk = null; const f1 = p.given && norm(firstName(p));
  if (f1) for (const [id, v] of ancestorsDist(p.id)) if (v.d > 1 && P(id).given && norm(firstName(P(id))) === f1 && (!nk || v.d < nk.d)) nk = {id, d: v.d};
  if (nk) out.push(`Shares a first name with ${plink(P(nk.id))}, ${nm}’s ${esc(bloodLabel(nk.d, 0, P(nk.id).sex))}.`);
  if (bd && bd.m && bd.d && !bd.qual){
    const same = (memo('birthdays', () => { const m = new Map(); for (const x of D.people.values()){ const d = x.birth?.date; if (d && d.m && d.d && !d.qual){ const k = d.m * 100 + d.d; m.has(k) ? m.get(k).push(x) : m.set(k, [x]); } } return m; }).get(bd.m * 100 + bd.d) || []).filter(x => x.id !== p.id);
    if (same.length) out.push(`Shares a birthday, ${bd.d} ${MONTH_FULL[bd.m]}, with ${listJoin(same.slice(0, 2).map(plink))}${same.length > 2 ? ` and ${same.length - 2} more` : ''}.`);
  }
  return out;
}
export const PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 21s7-6.2 7-11.500A7 7 0 0 0 5 9.500C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/></svg>';
export const TAG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M3 19c.6-3.5 3-5 6-5s5.4 1.5 6 5M16 5a3.5 3.5 0 0 1 0 6M18 14.500c1.6.7 2.6 2.2 3 4.5"/></svg>';
const XIC = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';
export const closeBtn = () => `<button class="btn icon" data-close title="Back to the ${VIEW_NAMES[prefs.view]} (Esc)" aria-label="Close this page">${XIC}</button>`;
export function profileHTML(p){
  const bd = birthOf(p), dd = deathOf(p), age = ageBetween(bd, dd), star = quick.isStar(p.id), occ = [...new Set(p.events.filter(e => e.tag === 'OCCU' && e.value).map(e => e.value))];
  const aka = p.names.slice(1).map(n => n.full + (n.type ? ` (${n.type.toLowerCase()})` : '')).concat(p.nick ? [`“${p.nick}”`] : []);
  const k = p.id !== state.home ? kinship(p.id, state.home) : null;
  const vital = [['Born', bd?.text, p.birth?.place || p.birthAlt?.place], ['Died', dd ? dd.text + (age ? `, ${age.approx ? 'about ' : ''}${age.y} years old` : '') : p.deceased ? 'date not recorded' : '', p.death?.place || p.deathAlt?.place], ['Occupation', occ.join(', '), '']].filter(v => v[1] || v[2]);
  const secs = [], add = (id, title, html, extra = '') => { if (html) secs.push({id, title, html: `<section class="sec" id="sec-${id}"><div class="sh"><h2>${title}</h2>${extra}</div>${html}</section>`}); };
  const facts = factsOf(p), story = storyOf(p), srcs = srcsOf(p), notes = p.notes.concat(p.fams.flatMap(id => F(id).notes));
  const side = facts.length ? `<aside class="facts"><h3>Worth knowing</h3><ul>${facts.map(f => `<li>${f}</li>`).join('')}</ul></aside>` : '';
  add('story', 'Story', story || side ? `<div class="two"><div class="prose">${story || '<p class="missing">Too little is recorded to tell a story yet.</p>'}</div>${side}</div>` : '', story ? '<button class="btn sm" data-copy>Copy text</button>' : '');
  add('family', 'Family', familyHTML(p));
  add('god', 'Godparents', godHTML(p), '<span class="hint">Often relatives, but not always</span>');
  const tl = timeline(p);
  add('life', 'Life', tl ? `<ol class="tl big">${tl}</ol>` : '');
  add('lifetimes', 'Lives around ' + esc(firstName(p)), lifetimesHTML(p), '<span class="hint">The shaded band is this life</span>');
  add('places', 'Journey', journeyHTML(p), journeys().has(p.id) ? `<button class="btn sm" data-map="p:${esc(p.id)}">Show on the map</button>` : '');
  if (p.media.length){ const im = p.media.map(m => ({u: isImage(m) ? mediaURL(m.file) : null, t: m.title})).filter(m => m.u);
    add('photos', 'Photos', im.length ? `<div class="gal wide">${im.map(m => `<img src="${esc(m.u)}" alt="${esc(m.t || '')}" title="${esc(m.t || '')}" loading="lazy">`).join('')}</div>` : picHint(p.media.length)); }
  const docs = docsOf(p); add('docs', 'Documents', docs.length ? docsHTML(p, docs) : '');
  add('notes', 'Notes', notes.length ? `<div class="prose nt">${notes.map(n => `<p>${esc(n)}</p>`).join('')}</div>` : '');
  add('sources', 'Sources', srcs.length ? `<ol class="srcs">${srcs.map(t => `<li>${srcBtn(t)}</li>`).join('')}</ol>` : '');
  add('mine', 'My notes', mineHTML(p), '<span class="hint">Only in this browser</span>');
  const open = casesOf(p); add('open', 'Still to find', open.map(c => caseHTML(c)).join(''));
  add('record', 'In the file', recordHTML(p));
  return `<header class="hero-p s-${p.sex}"><div class="wrap">
      ${avatar(p, 'xxl')}
      <div class="who"><h1>${esc(p.name)}</h1>${aka.length ? `<p class="aka">also ${esc(aka.join(', '))}</p>` : ''}
        <p class="rel">${p.id === state.home ? 'Home person' : k ? esc(cap(k.text)) + (k.side ? ` <span class="side">${esc(k.side)}</span>` : '') : ''}${p.id !== state.home ? `<small>${esc(placeLine(p.id))}</small>` : ''}</p>
        <dl>${vital.map(([l, a, b]) => `<div><dt>${l}</dt><dd>${esc(a || '')}${b ? `${a ? ' <span class="hint">·</span> ' : ''}${placeBtn(b)}` : ''}</dd></div>`).join('')}</dl>
        <div class="pa"><button class="btn sm primary" data-show>Show in ${VIEW_NAMES[prefs.view]}</button><button class="btn sm" data-pstar aria-pressed="${star}">${star ? 'Starred' : 'Star'}</button>${k && k.path ? '<button class="btn sm" data-conn>Show the connection</button>' : ''}${handsFromHome().get(p.id)?.d ? `<button class="btn sm" data-chain="${esc(p.id)}">Chain of hands</button>` : ''}${lifeRange(p) ? `<button class="btn sm" data-day="0" data-who="${esc(p.id)}">A day in this life</button>` : ''}<button class="btn sm" data-dnaof="${esc(p.id)}">DNA</button><button class="btn sm" data-crest="${esc(p.id)}">Family crest</button>${p.id !== state.home ? '<button class="btn sm" data-sethome>Set as home person</button>' : ''}</div></div>
      ${ringsSVG(p.id)}
    </div></header>
    <nav class="pnav"><div class="wrap"><div class="chips">${secs.map(x => `<button data-sec="${x.id}">${x.title}</button>`).join('')}</div>${closeBtn()}</div></nav>
    <div class="wrap body">${secs.map(x => x.html).join('')}<p class="pfoot">${esc(p.id.replace(/@/g, ''))}${p.uid ? ' · ' + esc(p.uid) : ''}</p></div>`;
}
