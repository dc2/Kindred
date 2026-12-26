import { t } from '../i18n.js';
import { ageBetween, norm } from '../data/gedcom.js';
import { D, P, childrenOf } from '../data/relations.js';
import { $, esc, pageEl, panel, prefs, reduced, state } from '../ui/dom.js';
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
import { cap } from '../data/story.js';
import { quick } from '../ui/quick.js';
import { setHome } from './lines.js';
import { allEvents, birthOf, closePage, deathOf, firstName, memo, openBrowse, openProfile, placeIndex, refreshPage, surnameIndex } from './pages.js';
import { PIN, TAG } from './profile.js';
import { peopleText } from './browse.js';
import { openChain } from './chain.js';

/* ---------- highlights ---------- */
let meetAt = 0;
export function meetToday(){ // someone new every day, from the home person's ancestors if possible
  const pool = memo('meet', () => { const a = [...ancestorsDist(state.home).keys()].map(P); const f = l => l.filter(p => p.deceased && birthOf(p) && p.events.length > 3); const x = f(a); return x.length ? x : f([...D.people.values()]); });
  return pool.length ? pool[(Math.floor(Date.now() / 864e5) * 7919 + meetAt * 104729) % pool.length] : null;
}
export function anniversaries(){ // births, deaths and weddings that come round within a month
  const now = new Date(), NOW = now.getFullYear(), today = Date.UTC(NOW, now.getMonth(), now.getDate());
  return memo('days', () => { const out = []; for (const x of allEvents()){ const d = x.e.date; if (['BIRT', 'DEAT', 'MARR'].includes(x.e.tag) && d && d.m && d.d && !d.qual) out.push({...x, d}); } return out; })
    .map(x => { let at = Date.UTC(NOW, x.d.m - 1, x.d.d) - today, y = NOW; if (at < 0){ y++; at = Date.UTC(y, x.d.m - 1, x.d.d) - today; } return {...x, in: at / 864e5, n: y - x.d.y}; })
    .filter(x => x.in <= 30 && x.n > 0).sort((a, b) => a.in - b.in || (b.n % 50 === 0) - (a.n % 50 === 0) || a.n - b.n).slice(0, 8);
}
export const records = () => memo('records', () => { // k: which record, p and q: who holds it, v: the number, what: what is counted
  const out = [], ps = [...D.people.values()], best = (k, arr, score, what, dir = 1) => { let m = null; for (const x of arr){ const v = score(x); if (v != null && (!m || (v - m.v) * dir > 0)) m = {x, v}; } if (m) out.push({k, what, v: m.v, p: m.x.husb !== undefined ? P(m.x.husb || m.x.wife) : m.x, q: m.x.husb && m.x.wife ? P(m.x.wife) : null}); };
  best('earliest', ps, byYear, null, -1);
  best('longest', ps, p => { const a = ageBetween(p.birth?.date, p.death?.date); return a && !a.approx ? a.y : null; }, 'common.years');
  best('family', ps, p => childrenOf(p).length || null, 'browse.children');
  best('marriage', [...D.families.values()], f => {
    const a = f.marriage?.date; if (!f.husb || !f.wife || !a?.y || a.qual || f.divorced) return null;
    const ends = [P(f.husb), P(f.wife)].map(deathOf).filter(Boolean); if (!ends.length || ends.some(d => d.qual || d.y == null) || [P(f.husb), P(f.wife)].some(p => p.deceased && !deathOf(p))) return null;
    const v = Math.min(...ends.map(d => d.y)) - a.y; return v > 0 && v < 90 ? v : null; }, 'common.years');
  best('places', ps, p => { const n = new Set(p.events.map(e => e.place).filter(Boolean)).size; return n > 1 ? n : null; }, 'browse.places');
  best('marriages', ps, p => p.fams.length > 1 ? p.fams.length : null, 'browse.partners');
  return out;
});
// places and surnames offered under the search box
const GO_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
// what else an entry of the menu is found by, in both languages whatever the page is in
const ACT_WORDS = {
  photos: 'photos images documents scans media pictures bilder fotos dokumente bilderordner', meet: 'pedigree collapse ahnenschwund implex cousins shared common ancestors branches interconnected gemeinsame vorfahren verwandtenehe zweige', map: 'world karte welt orte landkarte',
  docs: 'scans images records sources wall list belege urkunden scans bilder quellen dokumente liste', horizon: 'lives lines birth death sources how far back lebenslinien leben quellen belege wie weit zurück', weak: 'probable possible candidates unproven weak hypothesis unsicher möglich vielleicht unbewiesen vermutet', god: 'baptism christening witnesses pate paten patennetz taufe taufzeugen patenschaft', cal: 'family birthdays anniversaries dates kalender geburtstage jahrestage termine',
  dna: 'genetics test chromosome genetik gene chromosomen vererbung', notes: 'todo tasks my notes notizbuch notizen aufgaben merkzettel', clues: 'missing offene fragen fehlende lücken', checks: 'errors duplicates mistakes fehler prüfung prüfen doppelte dubletten',
  export: 'png svg save picture bild herunterladen speichern exportieren', share: 'privacy living datenschutz lebende weitergeben teilen', book: 'print pdf report familienbuch drucken bericht', poster: 'print drucken plakat wandbild', lines: 'paternal maternal direkte linien vaterlinie mutterlinie stammlinie',
  list: 'ahnentafel csv ahnenliste vorfahrenliste', keys: 'help hilfe tastenkürzel tastatur', relate: 'relationship cousin verwandt verwandtschaft cousine',
  migration: 'map journey emigration animation moves play wanderung auswanderung umzug reise film', dive: 'fly flight camera tour ancestors play flug tauchen eintauchen kamera', crest: 'coat of arms shield heraldry seal avatar wappen familienwappen siegel schild', film: 'animation lights lichter familienfilm',
  leaf: 'leaves roots branches botanischer baum blätter wurzeln', sky: 'stars constellations nightsky nachthimmel sterne sternbilder', rings: 'wood years jahresringe holz', river: 'flow regions sources documented sourced fluss strom regionen quellen', stats: 'numbers branches compare grandparents records oldest longest chain table sort filter statistik zahlen rekorde älteste tabelle',
  compare: 'merge difference vergleichen abgleich unterschiede zusammenführen', chain: 'kette hände', day: 'tag leben', profile: 'profil', patterns: 'muster zwillinge', open: 'datei öffnen', close: 'datei schließen', sample: 'beispiel beispielfamilie',
};
export function searchLists(toks){
  const all = x => { const n = norm(x); return toks.every(w => n.includes(w)); }, out = [];
  if (!toks.length || toks.join('').length < 2) return out;
  for (const [s, ps] of surnameIndex()) if (all(s)) out.push({w: ps.length, name: s, sub: t('search.surname', {people: peopleText(ps.length)}), icon: TAG, open: () => openBrowse('surnames', s)});
  const acts = toks.join('').length < 3 ? [] : [...menu.querySelectorAll('[data-act]')].filter(b => toks.every(k => norm(b.firstChild.textContent + ' ' + (ACT_WORDS[b.dataset.act] || '')).split(/[^a-z0-9]+/).some(w => w.startsWith(k)))).slice(0, 3).map(b => ({name: b.firstChild.textContent.trim(), sub: t('search.goTo'), icon: GO_IC, open: () => act(b.dataset.act)}));
  const sur = out.sort((a, b) => b.w - a.w).slice(0, 2), pl = [];
  for (const n of placeIndex().values()) if (all(n.name)) pl.push({w: n.pids.size, name: n.name, sub: t(n.up ? 'search.placeIn' : 'search.place', {up: n.up, people: peopleText(n.pids.size)}), icon: PIN, open: () => openBrowse('places', n.key)});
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
    else if (d.conn != null){ const k = kinship(pid, state.home); if (k?.path) showPath(k.path, t('common.nameIs', {name: firstName(P(pid)), kin: k.text})); }
    else if (d.sethome != null) setHome(pid);
    else if (d.meet != null){ meetAt++; refreshPage(); }
    else if (d.copy != null) navigator.clipboard.writeText([P(pid).name, ...[...pageEl.querySelectorAll('#sec-story .prose p')].map(x => x.textContent)].join('\n\n')).then(() => toast(t('browse.copied')), () => toast(t('browse.noCopy')));
  });
  for (const el of [panel, pageEl]){
    el.addEventListener('pointerover', e => {
      clearTimeout(peekTimer);
      const h = e.target.closest('[data-tip]'); if (h){ showTip(e, `<b>${esc(h.dataset.tip)}</b>`); return; }
      const b = e.target.closest('.link[data-go],.lt-row[data-go]'); if (!b || e.pointerType !== 'mouse'){ hideTip(); return; }
      peekTimer = setTimeout(() => { const p = P(b.dataset.go); if (!p || !b.isConnected) return; const k = p.id !== state.home && kinship(p.id, state.home), n = childrenOf(p).length;
        showTip(e, `<div class="peek s-${p.sex}">${avatar(p, 'sm')}<div>${personTip(p, k ? cap(k.text) : '')}${n ? `<span>${t('browse.children', n)}</span>` : ''}</div></div>`); }, 220);
    });
    el.addEventListener('pointerleave', () => { clearTimeout(peekTimer); hideTip(); });
  }
}
