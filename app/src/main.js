import './ui/shell.js'; // first: the page has to be there before the others look for its elements
import { D } from './data/relations.js';
import { $, stage } from './ui/dom.js';
import { applyCam, cam, fitBounds, onFan } from './charts/camera.js';
import { lastBounds } from './charts/tree.js';
import { fanSVG } from './charts/fan.js';
import { idb, loadSample, loadText } from './ui/files.js';
import { init as initCamera } from './charts/camera.js';
import { init as initSurface } from './charts/surface.js';
import { init as initTree } from './charts/tree.js';
import { init as initFan } from './charts/fan.js';
import { init as initPanel } from './ui/panel.js';
import { init as initSteps } from './ui/steps.js';
import { init as initNavigation } from './ui/navigation.js';
import { init as initSearch } from './ui/search.js';
import { init as initDialogs } from './ui/dialogs.js';
import { init as initFiles } from './ui/files.js';
import { init as initMenu } from './ui/menu.js';
import { init as initHighlights } from './charts/highlights.js';
import { init as initLenses } from './charts/lenses.js';
import { init as initPlaces } from './charts/places.js';
import { init as initProof } from './charts/proof.js';
import { init as initTimeline } from './charts/timeline.js';
import { init as initChecks } from './pages/checks.js';
import { init as initTimetravel } from './charts/timetravel.js';
import { init as initMinimap } from './charts/minimap.js';
import { init as initPages } from './pages/pages.js';
import { init as initBrowse } from './pages/browse.js';
import { init as initDiscover } from './pages/discover.js';
import { init as initLights } from './charts/lights.js';
import { init as initBook } from './pages/book.js';
import { init as initExplorer } from './pages/explorer.js';
import { init as initCompare } from './pages/compare.js';
import { init as initMap } from './pages/map.js';
import { init as initDay } from './pages/day.js';
import { init as initQuestions } from './pages/questions.js';
import { init as initContext } from './ui/context.js';
import { init as initCalendar } from './pages/calendar.js';
import { init as initDna } from './pages/dna.js';
import { init as initNotebook } from './pages/notebook.js';
import { init as initMeet } from './pages/meet.js';
import { init as initStats } from './pages/stats.js';
import { init as initDocuments } from './pages/documents.js';
import { init as initCrest } from './pages/crest.js';
import { init as initLang } from './ui/lang.js';
import { init as initWeak } from './data/weak.js';
import { init as initGodnet } from './pages/godnet.js';
import { init as initDouble } from './ui/double.js';

/* ---------- start ---------- */

let resizeRaf = 0;

// The modules only declare; their handlers are attached here, in this order, because several listen on the same element.
for (const init of [initLang, initCamera, initSurface, initTree, initFan, initPanel, initSteps, initNavigation, initSearch, initDialogs, initStats, initFiles, initMenu, initHighlights, initLenses, initPlaces, initTimeline, initChecks, initTimetravel, initMinimap, initPages, initBrowse, initDiscover, initLights, initBook, initExplorer, initCompare, initMap, initDay, initQuestions, initContext, initCalendar, initDna, initNotebook, initMeet, initDocuments, initCrest, initGodnet, initWeak, initProof, initDouble]) init();

{
  // decorative fan on the welcome screen: a believable, partly-known pedigree
  const known = (n, g) => n >= 1 && (g < 3 || ((n * 2654435761) >>> 0) % 100 > (g - 2) * 13);
  $('#deco').innerHTML = `${fanSVG(null, 5, 250, known).html}`;
}
applyCam();
new ResizeObserver(() => { cancelAnimationFrame(resizeRaf); resizeRaf = requestAnimationFrame(() => { if (D && onFan() && lastBounds) Object.assign(cam, fitBounds(lastBounds, 1.2)); applyCam(); }); }).observe(stage);
(async () => {
  // text is measured while drawing, so the fonts come first
  try { await Promise.all(['500 14px Figtree', '600 17px Fraunces'].map(f => document.fonts.load(f, 'aå'))); } catch (e) {}
  if (location.hash === '#sample'){ loadSample(); return; }
  const last = await idb.get();
  if (last && last.text){ await loadText(last.text, last.name, {save: false}); }
})();
