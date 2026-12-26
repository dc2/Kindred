import { lang } from '../i18n.js';
import { setLang } from './lang.js';
import { D, P, childrenOf, fatherOf, motherOf, parentFamily } from '../data/relations.js';
import { $, dlg, prefs, q, savePrefs, state } from './dom.js';
import { shaped, zoomBy } from '../charts/camera.js';
import { setPanel } from './panel.js';
import { goBack, overview, towardHome } from './steps.js';
import { bothWays, fitView, goTo, openTree, reroot, resetTree, setView } from './navigation.js';
import { showKeys } from './dialogs.js';
import { showStats } from '../pages/stats.js';
import { allowPics, choosePics, closeFile, loadSample } from './files.js';
import { openRelate } from './related.js';
import { clearHL } from '../charts/highlights.js';
import { showChecks } from '../pages/checks.js';
import { setTT } from '../charts/timetravel.js';
import { toggleMinimap } from '../charts/minimap.js';
import { quick } from './quick.js';
import { openExport } from '../charts/export.js';
import { showAncestors, showLines } from '../pages/lines.js';
import { closePage, openBrowse, openProfile } from '../pages/pages.js';
import { openChain } from '../pages/chain.js';
import { openShare } from '../pages/share.js';
import { film, playFilm, startFilm } from '../charts/lights.js';
import { openBook } from '../pages/book.js';
import { openCompare } from '../pages/compare.js';
import { mapKey, mapOn } from '../pages/map.js';
import { openMigration } from '../pages/migration.js';
import { openDay } from '../pages/day.js';
import { openClues } from '../pages/questions.js';
import { openPoster } from '../pages/poster.js';
import { openCal } from '../pages/calendar.js';
import { openDNA } from '../pages/dna.js';
import { openNotes } from '../pages/notebook.js';
import { setWeak } from '../data/weak.js';
import { openGodNet } from '../pages/godnet.js';
import { openMeets } from '../pages/meet.js';
import { openDocs } from '../pages/docwall.js';
import { openHorizon } from '../pages/horizon.js';
import { openCrest } from '../pages/crest.js';
import { dive, diveKey, endDive, openDive } from '../charts/dive.js';

/* ---------- menu & actions ---------- */
export const menu = $('#menu'), menuBtn = $('#menuBtn');
export function closeMenu(){ menu.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); }

export function act(a){
  closeMenu();
  if (a === 'open') $('#fileIn').click();
  else if (a === 'photos' && D) choosePics();
  else if (a === 'pics' && D) allowPics();
  else if (a === 'stats' && D) showStats();
  else if (a === 'relate' && D) openRelate();
  else if (a === 'dive' && D) openDive();
  else if (a === 'crest' && D) openCrest(state.page?.k === 'person' ? state.page.id : state.focus);
  else if (a === 'chain' && D) openChain();
  else if (a === 'meet' && D) openMeets();
  else if (a === 'horizon' && D) openHorizon();
  else if (a === 'docs' && D) openDocs();
  else if (a === 'god' && D) openGodNet();
  else if (a === 'lang') setLang(lang() === 'de' ? 'en' : 'de');
  else if (a === 'weak' && D) setWeak(!prefs.weak);
  else if (a === 'file' && D) openBrowse('file');
  else if (a === 'compare' && D) openCompare();
  else if (a === 'map' && D) openBrowse('map');
  else if (a === 'migration' && D) openMigration();
  else if (a === 'day' && D) openDay(state.page?.k === 'person' ? state.page.id : state.focus);
  else if (a === 'clues' && D) openClues();
  else if (a === 'poster' && D) openPoster();
  else if (a === 'cal' && D) openCal();
  else if (a === 'dna' && D) openDNA(state.page?.k === 'person' ? state.page.id : state.focus);
  else if (a === 'notes' && D) openNotes();
  else if (a === 'patterns' && D) openBrowse('patterns');
  else if (a === 'book' && D) openBook();
  else if (a === 'film' && D) startFilm();
  else if (shaped(a) && D){ prefs.shape = a; savePrefs(); setView(a); }
  else if (a === 'checks' && D) showChecks();
  else if (a === 'lines' && D) showLines();
  else if (a === 'browse' && D) openBrowse();
  else if (a === 'profile' && D) openProfile(state.focus);
  else if (a === 'list' && D) showAncestors();
  else if (a === 'export' && D) openExport();
  else if (a === 'share' && D) openShare();
  else if (a === 'sample') loadSample();
  else if (a === 'keys') showKeys();
  else if (a === 'close') closeFile();
}

/* ---------- keyboard ---------- */

export function init() {
  menuBtn.onclick = e => {
    e.stopPropagation();
    const open = menu.hidden;
    for (const b of menu.querySelectorAll('[data-need=file]')) b.hidden = !D;
    for (const g of menu.querySelectorAll('.mg')) g.hidden = !g.querySelector('button:not([hidden])');
    menu.classList.toggle('bare', !D); if (D) $('#mgWho').textContent = P(state.focus).name;
    menu.hidden = !open; menuBtn.setAttribute('aria-expanded', open);
    menu.style.maxHeight = innerHeight - menuBtn.getBoundingClientRect().bottom - 14 + 'px';
  };
  menu.addEventListener('keydown', e => { // arrows walk through the entries, Escape leaves
    const all = [...menu.querySelectorAll('button')].filter(b => b.offsetParent), i = all.indexOf(document.activeElement), to = {ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: all.length - 1}[e.key];
    if (to != null){ e.preventDefault(); e.stopPropagation(); all[(to + all.length) % all.length].focus(); } else if (e.key === 'Escape'){ e.stopPropagation(); closeMenu(); menuBtn.focus(); }
  });
  menuBtn.addEventListener('keydown', e => { if (e.key !== 'ArrowDown') return; e.preventDefault(); e.stopPropagation(); if (menu.hidden) menuBtn.click(); [...menu.querySelectorAll('button')].find(b => b.offsetParent).focus(); });
  document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) act(b.dataset.act); });
  $('#fileChip').onclick = () => showStats();
  $('#brand').onclick = e => { e.preventDefault(); overview(); };
  document.addEventListener('keydown', e => {
    const typing = e.target.closest && e.target.closest('input,textarea,select,[contenteditable]');
    if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)){ if (D){ e.preventDefault(); q.focus(); q.select(); } return; }
    if (typing || dlg.open || e.metaKey || e.ctrlKey) return;
    if (e.key === 'Escape'){ closeMenu(); if (dive.on){ endDive(); return; } if (mapOn() && mapKey(e)) return; if (closePage()) return; if (clearHL()) return; if (state.tt){ setTT(false); return; } if (innerWidth <= 980 && prefs.panel) setPanel(false); return; }
    if (e.key === 'o' || e.key === 'O'){ $('#fileIn').click(); return; }
    if (e.key === '?'){ showKeys(); return; }
    if (!D || e.altKey) return;
    if (mapOn() && mapKey(e)) return; if (dive.on && diveKey(e)) return;
    // on a page the arrows scroll, and keys that only steer the chart do nothing
    if (state.page && (/^Arrow/.test(e.key) || e.key === 'Enter' || 'fFcCmMtTrRiIeE+=-_'.includes(e.key))) return;
    const p = P(state.focus);
    const go = x => { if (x){ e.preventDefault(); goTo(x.id); } };
    switch (e.key){
      case 'ArrowUp': e.preventDefault(); go(e.shiftKey ? (motherOf(p) || fatherOf(p)) : (fatherOf(p) || motherOf(p))); break;
      case 'ArrowDown': e.preventDefault(); { const n = towardHome(); go(n && childrenOf(p).some(c => c.id === n) ? P(n) : childrenOf(p)[0]); } break;
      case 'ArrowLeft': case 'ArrowRight': {
        e.preventDefault();
        const f = parentFamily(p); if (!f) break;
        const i = f.children.indexOf(p.id) + (e.key === 'ArrowLeft' ? -1 : 1);
        if (i >= 0 && i < f.children.length) go(P(f.children[i]));
        break;
      }
      case '+': case '=': zoomBy(1.3); break;
      case '-': case '_': zoomBy(1 / 1.3); break;
      case 'f': case 'F': fitView(); break;
      case 'Backspace': e.preventDefault(); goBack(); break;
      case 'h': case 'H': overview(); break;
      case 'l': case 'L': showLines(); break;
      case 'p': case 'P': state.page?.k === 'person' ? closePage() : openProfile(state.focus); break;
      case ' ': if (prefs.view === 'film' && !state.page && document.activeElement?.tagName !== 'BUTTON'){ e.preventDefault(); playFilm(!film.on); } break;
      case 'k': case 'K': state.page?.k === 'chain' ? closePage() : openChain(); break;
      case 'b': case 'B': state.page?.k === 'browse' && !mapOn() ? closePage() : openBrowse(); break;
      case 'a': case 'A': showAncestors(); break;
      case 'c': case 'C': $('[data-zoom=focus]').click(); break;
      case 'm': case 'M': toggleMinimap(); break;
      case 'i': case 'I': setPanel(!prefs.panel); break;
      case 's': case 'S': if (!state.none) quick.toggle(state.focus); break;
      case 'e': case 'E': openExport(); break;
      case '1': openTree(); break;
      case 'Enter': if (state.focus !== state.root && !e.target.closest('button,a')) reroot(state.focus); break;
      case 'v': case 'V': bothWays(); break;
      case 'r': case 'R': if (prefs.view === 'tree') resetTree(); break;
      case '2': setView('fan'); break;
      case '3': setView('time'); break;
      case '4': setView('ped'); break;
      case '5': setView('film'); break;
      case '6': if (!mapOn()) openBrowse('map'); break;
      case '7': state.page?.k === 'stats' ? closePage() : showStats(); break;
      case 't': case 'T': if (prefs.view !== 'time' && prefs.view !== 'film') setTT(!state.tt); break;
    }
  });
}
