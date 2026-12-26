import { words } from '../locales/words.js';
import { ageBetween, norm } from '../data/gedcom.js';
import { D, P, childrenOf, lifespan } from '../data/relations.js';
import { $, esc, pageEl, panel, prefs, reduced, savePrefs, state } from '../ui/dom.js';
import { personTip, showTip } from '../charts/surface.js';
import { avatar } from '../ui/photos.js';
import { hideTip } from '../charts/fan.js';
import { zoomImage } from '../ui/panel.js';
import { step } from '../ui/steps.js';
import { goTo, reroot, setView } from '../ui/navigation.js';
import { toast } from '../ui/files.js';
import { act, menu } from '../ui/menu.js';
import { ancestorsDist, kinship } from '../data/kinship.js';
import { showPath } from '../charts/highlights.js';
import { byYear } from '../charts/lenses.js';
import { cap, storyOf } from '../data/story.js';
import { quick } from '../ui/quick.js';
import { setHome } from './lines.js';
import {
  allEvents, birthOf, closePage, deathOf, firstName, histogram, memo, minMax, moreRows, openBrowse, openProfile, placeIndex, plural, refreshPage,
  surnameIndex, watchMore,
} from './pages.js';
import { PIN, TAG } from './profile.js';
import { drawPeople, listQ, listRows, personRow } from './browse.js';
import { openChain } from './chain.js';

/* ---------- highlights ---------- */
let meetAt = 0;
export function startPage(){
  const now = new Date(), day = Math.floor(now / 864e5), recs = memo('records', recordsOf), NOW = now.getFullYear();
  const pool = memo('meet', () => { const a = [...ancestorsDist(state.home).keys()].map(P); const f = l => l.filter(p => p.deceased && birthOf(p) && p.events.length > 3); const x = f(a); return x.length ? x : f([...D.people.values()]); });
  const m = pool.length ? pool[(day * 7919 + meetAt * 104729) % pool.length] : null, ps = [...D.people.values()], span = minMax(ps.flatMap(p => [byYear(p), deathOf(p)?.y]));
  const soon = memo('days', () => { const out = []; for (const x of allEvents()){ const d = x.e.date; if (['BIRT', 'DEAT', 'MARR'].includes(x.e.tag) && d && d.m && d.d && !d.qual) out.push({...x, d}); } return out; })
    .map(x => { let t = Date.UTC(NOW, x.d.m - 1, x.d.d) - Date.UTC(NOW, now.getMonth(), now.getDate()), y = NOW; if (t < 0){ y++; t = Date.UTC(y, x.d.m - 1, x.d.d) - Date.UTC(NOW, now.getMonth(), now.getDate()); } return {...x, in: t / 864e5, n: y - x.d.y}; })
    .filter(x => x.in <= 30 && x.n > 0).sort((a, b) => a.in - b.in || (b.n % 50 === 0) - (a.n % 50 === 0) || a.n - b.n).slice(0, 8);
  const evName = {BIRT: 'born', DEAT: 'died', MARR: 'married'}, st = quick.stars().map(P), rc = quick.recent().map(P).slice(0, 6), k = m && m.id !== state.home ? kinship(m.id, state.home) : null;
  return `<h1>${esc(state.fileName.replace(/\.(ged|gedcom|txt)$/i, ''))}</h1><p class="lead">${plural(D.people.size, 'person', 'people')} in ${plural(D.families.size, 'family', 'families')}${span ? ` over ${span[1] - span[0]} years, ${span[0]} to ${span[1]}` : ''}.</p>${histogram(ps.map(byYear), 'birth')}
    <div class="pa" style="margin:0 0 26px"><button class="btn" data-act="film">Watch the family film</button><button class="btn" data-act="chain">Follow the chain of hands</button></div>
    ${m ? `<section class="meet s-${m.sex}">${avatar(m, 'xl')}<div><h3>Someone to meet</h3><h2>${esc(m.name)}</h2><p class="hint">${esc([lifespan(m), k ? k.text : ''].filter(Boolean).join(' · '))}</p><div class="prose">${storyOf(m).split('</p>')[0]}</p></div><div class="pa"><button class="btn primary" data-profile="${esc(m.id)}">Read the whole story</button><button class="btn" data-meet>Someone else</button></div></div></section>` : ''}
    <div class="two even">${recs.length ? `<div><h2>Records</h2><div class="rows">${recs.map(r => `<button class="row s-${r.p.sex}" data-go="${esc(r.p.id)}">${avatar(r.p, 'sm')}<span class="a"><small>${esc(r.t)}</small><b>${esc(r.p.name)}${r.q ? ` and ${esc(r.q.name)}` : ''}</b></span><span class="b">${esc(r.v)}</span></button>`).join('')}</div></div>` : ''}
    <div>${soon.length ? `<h2>Coming anniversaries</h2><div class="rows">${soon.map(x => `<button class="row s-${P(x.pid).sex}" data-go="${esc(x.pid)}"><span class="w">${x.in === 0 ? 'Today' : `${x.d.d} ${words().months[x.d.m]}`}</span><span class="a"><b>${esc(P(x.pid).name)}${x.pid2 ? ` and ${esc(P(x.pid2).name)}` : ''}</b><small>${evName[x.e.tag]} ${x.d.y}</small></span><span class="b">${plural(x.n, 'year')} ago</span></button>`).join('')}</div>` : ''}
      ${st.length ? `<h2>Starred</h2><div class="rows">${st.map(p => personRow(p)).join('')}</div>` : ''}${rc.length ? `<h2>Recently viewed</h2><div class="rows">${rc.map(p => personRow(p)).join('')}</div>` : ''}</div></div>`;
}
function recordsOf(){
  const out = [], ps = [...D.people.values()], best = (t, arr, score, txt, dir = 1) => { let m = null; for (const x of arr){ const v = score(x); if (v != null && (!m || (v - m.v) * dir > 0)) m = {x, v}; } if (m) out.push({t, p: m.x.husb !== undefined ? P(m.x.husb || m.x.wife) : m.x, q: m.x.husb && m.x.wife ? P(m.x.wife) : null, v: txt(m.v)}); };
  best('Earliest birth', ps, byYear, v => String(v), -1);
  best('Longest life', ps, p => { const a = ageBetween(p.birth?.date, p.death?.date); return a && !a.approx ? a.y : null; }, v => `${v} years`);
  best('Largest family', ps, p => childrenOf(p).length || null, v => plural(v, 'child', 'children'));
  best('Longest marriage', [...D.families.values()], f => {
    const a = f.marriage?.date; if (!f.husb || !f.wife || !a?.y || a.qual || f.divorced) return null;
    const ends = [P(f.husb), P(f.wife)].map(deathOf).filter(Boolean); if (!ends.length || ends.some(d => d.qual || d.y == null) || [P(f.husb), P(f.wife)].some(p => p.deceased && !deathOf(p))) return null;
    const v = Math.min(...ends.map(d => d.y)) - a.y; return v > 0 && v < 90 ? v : null; }, v => `${v} years`);
  best('Most places in one life', ps, p => { const n = new Set(p.events.map(e => e.place).filter(Boolean)).size; return n > 1 ? n : null; }, v => plural(v, 'place'));
  best('Most marriages', ps, p => p.fams.length > 1 ? p.fams.length : null, v => plural(v, 'partner'));
  return out;
}
// places and surnames offered under the search box
const GO_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const ACT_WORDS = {photos: 'photos images documents scans media', meet: 'pedigree collapse ahnenschwund implex cousins shared common ancestors branches interconnected', map: 'world', weak: 'probable possible candidates unproven weak hypothesis', god: 'baptism christening witnesses pate paten patennetz taufe', cal: 'family birthdays anniversaries dates', dna: 'genetics test chromosome', notes: 'todo tasks my notes', clues: 'missing', checks: 'errors duplicates mistakes', export: 'png svg save picture', share: 'privacy living', book: 'print pdf report', poster: 'print', lines: 'paternal maternal', list: 'ahnentafel csv', keys: 'help', relate: 'relationship cousin', without: 'what if never born missing history', migration: 'map journey emigration animation moves play', dive: 'fly flight camera tour ancestors play', crest: 'coat of arms shield heraldry seal avatar', film: 'animation lights', leaf: 'leaves roots branches', sky: 'stars constellations nightsky', rings: 'wood years', river: 'flow regions sources documented sourced', stats: 'numbers branches compare grandparents records oldest longest chain table sort filter', compare: 'merge difference', photos: 'pictures images'};
export function searchLists(toks){
  const all = x => { const n = norm(x); return toks.every(t => n.includes(t)); }, out = [];
  if (!toks.length || toks.join('').length < 2) return out;
  for (const [s, ps] of surnameIndex()) if (all(s)) out.push({w: ps.length, name: s, sub: `Surname · ${plural(ps.length, 'person', 'people')}`, icon: TAG, open: () => openBrowse('surnames', s)});
  const acts = toks.join('').length < 3 ? [] : [...menu.querySelectorAll('[data-act]')].filter(b => toks.every(t => norm(b.firstChild.textContent + ' ' + (ACT_WORDS[b.dataset.act] || '')).split(/[^a-z0-9]+/).some(w => w.startsWith(t)))).slice(0, 3).map(b => ({name: b.firstChild.textContent.trim(), sub: 'Go to', icon: GO_IC, open: () => act(b.dataset.act)}));
  const sur = out.sort((a, b) => b.w - a.w).slice(0, 2), pl = [];
  for (const n of placeIndex().values()) if (all(n.name)) pl.push({w: n.pids.size, name: n.name, sub: `Place${n.up ? ' in ' + n.up : ''} · ${plural(n.pids.size, 'person', 'people')}`, icon: PIN, open: () => openBrowse('places', n.key)});
  return acts.concat(sur, pl.sort((a, b) => b.w - a.w).slice(0, 3));
}

/* ---------- what clicks on pages do ---------- */

// rest the pointer on a name to see who it is
let peekTimer = 0;

export function init() {
  document.addEventListener('click', e => {
    if (!D) return;
    const b = e.target.closest('[data-map],[data-place],[data-sur],[data-src],[data-profile]'); if (!b) return;
    hideTip(); const d = b.dataset;
    if (d.map != null) openBrowse('map', d.map); else if (d.place != null) openBrowse('places', d.place); else if (d.sur != null) openBrowse('surnames', d.sur); else if (d.src != null) openBrowse('sources', d.src); else openProfile(d.profile);
  });
  pageEl.addEventListener('click', e => {
    const b = e.target.closest('button'); zoomImage(e); if (!b || !state.page) return;
    const d = b.dataset, pid = state.page.id;
    if (d.go){ hideTip(); if (d.go !== pid) goTo(d.go, {keepPanel: true}); }
    else if (d.chain) openChain(d.chain);
    else if (d.tab) openBrowse(d.tab);
    else if (d.close != null) closePage();
    else if (d.sec) $('#sec-' + d.sec).scrollIntoView({behavior: reduced ? 'auto' : 'smooth'});
    else if (d.show != null) goTo(pid, {chart: true});
    else if (d.fan != null){ if (prefs.view === 'fan' && state.root === pid) closePage(); else step(() => { reroot(pid); setView('fan'); }); }
    else if (d.pstar != null) quick.toggle(pid);
    else if (d.conn != null){ const k = kinship(pid, state.home); if (k?.path) showPath(k.path, `${firstName(P(pid))} is ${k.text}`); }
    else if (d.sethome != null) setHome(pid);
    else if (d.meet != null){ meetAt++; refreshPage(); }
    else if (d.more != null) moreRows();
    else if (d.copy != null) navigator.clipboard.writeText([P(pid).name, ...[...pageEl.querySelectorAll('#sec-story .prose p')].map(x => x.textContent)].join('\n\n')).then(() => toast('Story copied'), () => toast('The browser did not allow copying'));
  });
  pageEl.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'sortSel'){ listQ.sort = prefs.sort = t.value; savePrefs(); } else if (t.id === 'onlySel') listQ.only = t.value; else if (t.id === 'listQ') listQ[t.dataset.tab] = t.value; else return;
    if (state.page.tab === 'people') drawPeople(); else { $('#rows').innerHTML = listRows(state.page.tab); watchMore(); }
  });
  for (const el of [panel, pageEl]){
    el.addEventListener('pointerover', e => {
      clearTimeout(peekTimer);
      const h = e.target.closest('[data-tip]'); if (h){ showTip(e, `<b>${esc(h.dataset.tip)}</b>`); return; }
      const b = e.target.closest('.link[data-go],.lt-row[data-go]'); if (!b || e.pointerType !== 'mouse'){ hideTip(); return; }
      peekTimer = setTimeout(() => { const p = P(b.dataset.go); if (!p || !b.isConnected) return; const k = p.id !== state.home && kinship(p.id, state.home), n = childrenOf(p).length;
        showTip(e, `<div class="peek s-${p.sex}">${avatar(p, 'sm')}<div>${personTip(p, k ? cap(k.text) : '')}${n ? `<span>${plural(n, 'child', 'children')}</span>` : ''}</div></div>`); }, 220);
    });
    el.addEventListener('pointerleave', () => { clearTimeout(peekTimer); hideTip(); });
  }
}
