# Kindred — single-file GEDCOM viewer

User-facing overview: `README.md` (keep it in step with features and shortcuts). `index.html` is the whole app: no build, no dependencies, no network requests. Open it directly, or `index.html#sample` to load the embedded sample family.

## Layout of index.html
- `<style id="fonts">`: Figtree and Fraunces as data URIs, written by `tools/embed-fonts.py`; do not edit or read it. Exports copy every `<style>`, which is how images get their fonts.
- `<style>`: all CSS. Colours are CSS variables using `light-dark()`.
- `<script id="sample-ged" type="text/plain">`: the sample GEDCOM, written by `node tools/make-sample.mjs` (seeded, fictional Lindqvist family, 951 people, 17 generations of ancestors with a few cousin marriages; the deep part is appended last so older ids stay stable; I1 Maja Lindqvist is the home person). Do not hand-edit it; change the generator and rerun it.
- `<script id="atlas" type="text/plain">`: world outlines and place names (Natural Earth 1:50m, public domain), written by `tools/make-world.py`; do not edit or read it.
- The main `<script>` is wrapped in a block `{ ... }`, so nothing is global. Sections, in order: parsing (encoding detection, ANSEL, dates) → relations helpers → layout engine (`layoutTree`, contour collision avoidance) → camera (+ drawing surface, painted hit tests) → tree view → generation rail → ancestor slots → pedigree view → fan view → details panel → navigation (history, trail) → search → dialogs/statistics → files (IndexedDB, localStorage) → menu & keyboard → feature modules (kinship, highlights, lenses, timeline, research checks, life story, time travel, minimap, stars/recent, export, home person/direct lines/ancestor list, chain of hands, safe sharing, lights, patterns, family book, explorer, compare, places map, day and open questions, poster) → pages (profile, browse) → start.
- New feature modules go just before `/* ---------- start ---------- */`.

## How rendering and navigation work
- `applyCam()` only schedules; `flushCam()` is the single place that draws whatever depends on the camera. Nothing off screen may cost anything: cards (`syncCards`), timeline bars (`syncBars`) and fan segments (`cullFan`) exist or show only while visible.
- `cardEls` holds everyone placed in the tree; `c.el` is null while a card is off screen or below zoom `FAR`, where people are painted on the `#under` canvas. Tree lines are always painted. The pedigree is canvas only.
- Change `state.root/focus/exp/hl` or the view only inside `step(() => …)`: that is what Back returns to. Never mutate `state.exp` sets in place; use `copyExp()`.
- `state.home` is the person Overview and the trail lead back to; `state.root` is where the current view starts; `state.focus` is who is selected. Generation numbers count from home (G1).
- Lights (`prefs.view === 'film'`) is canvas only. x and y scale differently: `cam.ax` is the ratio, set by `fitFilm()`/`filmFollow()`. `film.year` null shows everyone; while playing, the camera follows until someone moves it.
- Family book: `<style id="bookcss">` must stand alone, because the downloaded book uses only that and the fonts. Printing hides everything outside `.book`; the `book` step reads the PDF to check. Anything meant to be shared (book, safe copy) decides who is living with `livingPeople()`.
- Places map: page `{k: 'browse', tab: 'map', key}` with key null, `p:<person id>` or `l:<place key>`. `placeFix()` puts each place on the map: `file` (own coordinates), `name` (known town) or `area` (only the region or country). A town must match its country, and its state where states are known; when unsure use the area, never guess. Canvas only: `mapPick()` chooses, `mapGroups()` merges per zoom, `paintMap()` draws. `mp.cam` is kept in `viewMem.map`.
- Day: `onDay(p, dayD(yyyymmdd))` says whether someone was alive then; month and day 0 mean unknown. Open questions: `casesOf(p)`; suggested parents (`couldBeParents`) are always worded as something to check, never as a finding. The `day` step hides known parents and counts how often they are suggested again.
- Poster: `posterSVG(id)` is a standalone SVG with literal colours; it must not show anything about living people while `poster.hide` is on, not even through positions or sizes.
- Compare: `cmp` holds the second file and the result. `withData(d, fn)` runs the helpers on another file; never leave `D` swapped. `matchPeople()` must rather leave someone unmatched than match them wrongly; the `compare` step counts wrong matches (must be 0).
- Remembered settings: what applies everywhere goes in `prefs` (`prefs.depth` is the tree depth, 99 meaning all). What belongs to a file goes in `kindred.view.<fileKey>` through `rememberView()`: open branches, camera per view, Lights year; kept for the last 12 files. `recallFile()` hands it to a newer copy with the same file name if ids still mean the same people. Leaving out living people is never remembered as off.
- Explorer: `rawIndex()` holds the parsed records by id, built from `state.text` on first use. `SHOWN` lists the tags the parser and pages use; when Kindred starts using a new tag, add it there, or it also appears under “In the file”. `textIndex()` feeds the full-text search, `ask` holds the People filters.
- Safe sharing (`safeCopy`) works on the parsed records of `state.text`, not on `D`. Any new free-text or identifying tag must go through `clean()`; the `share` step checks for leaks.
- Pages: `state.page` is null (chart), `{k: 'person', id}`, `{k: 'chain', id}`, `{k: 'book', id}`, `{k: 'compare', tab}`, `{k: 'day', id, key: yyyymmdd}`, `{k: 'clues', tab}`, `{k: 'poster', id}`, `{k: 'cal', key: month}`, `{k: 'dna', id, tab}`, `{k: 'notes'}` or `{k: 'browse', tab, key}`; `syncPage()` draws it at the end of each `step()`. While a page is open `goTo()` leads to the person's profile; pass `{chart: true}` to leave for the chart. After changing something a page shows, call `refreshPage()`.
- `data-go`, `data-profile`, `data-place`, `data-sur` and `data-src` attributes make anything a link to a person, profile, place, surname or source. Indexes for pages are built once per file with `memo()`; long lists go through `rowsHTML()`.
- `WORLD` lists the historical events in the life timeline. Only add well-established dates, with the countries they concern.
- PNG export (`svgToPNG`) draws the SVG in strips and writes the PNG itself, so size is limited by `PNG_SIDE` and `PNG_AREA`, not by the canvas. `export-large` checks that strips join without seams.
- Calendar: `calList()` applies the choices, `calDay()` moves 29 February to the 28th in other years, `icsOf()` writes the file (lines of at most 75 bytes, yearly from the next occurrence).
- DNA: always use `bioOf()`/`bioKids()`, not `parentFamily()`: adoption passes on no DNA. `dnaShares(id)` works out everyone at once and ignores inbreeding of the ancestors; `dnaSlots()` holds the rules for X, Y and mitochondrial DNA.
- Notebook: notes live in `kindred.notes.<fileKey>`; change them only through `changeNotes()`. `loadNotes()` takes them along to a newer copy and must never lose one: whoever is not found again keeps the note with `id: null`. Own notes never go into a safe copy.
- `gedText(records, v7)` is the one place that writes GEDCOM. The search box finds menu entries by label and `ACT_WORDS`.
- Main menu: entries sit in groups (`.mg`) by purpose; a new one goes in the group it belongs to and into the `menu` step. Groups without usable entries hide themselves.
- Context menus: `ctxFor(e, target)` decides what a right click offers (`ctxPerson`, `ctxPlace`, `ctxSurname`, `ctxSource`, `ctxMap`, `ctxChart`, `ctxPage`, `ctxField`). Anything with a `data-go`, `data-place`, … attribute gets one by itself; other new clickable things need a line there. Shift and right click leaves the browser's menu.
- Motion: camera moves of at most `MOVE` ms and a short fade for newly opened cards. No looping, bouncing or staggered animation.

## Rules
- Keep it a single HTML file.
- Never put a literal U+FFFD character in the file (publishing rejects it); write `'�'` escaped.
- One commit per finished step.
- The published artifact is slug `b96fdd22-8408-4cf4-902e-9a1589be4c82` ("Kindred — GEDCOM viewer"). Publish with `publish_files` (index.html only). It declares the `downloads` capability; exports save through `claude.use('downloads')` and fall back to a plain link when opened locally.

## Testing
- `tools/test/check.sh`: JS syntax, U+FFFD check, 24 parser tests (`ptest.mjs`).
- `tools/test/all.sh`: everything, in parallel (about 40 s). Look for `FAIL`, `EXCEPTION` or `EVAL ERR`.
- `tools/test/run.sh <name> [w h]`: runs `tools/test/steps/<name>.mjs` in headless Chromium against a copy of the page with an eval hook; screenshots land in `tools/test/out/<name>/`. Steps call `ev(expr)` to evaluate inside the app scope; the result must be serialisable. Each run has its own port and stops only its own browser.
- `calendar`, `dna` and `notes` cover their pages, `menu` covers the main menu, `context` the right-click menus, `film` covers Lights, `settings` what is remembered, `compare` two files, `map` the places map, `day` days and open questions, `poster` the posters, `chain` the chain of hands, `share` safe sharing, `explore` the file page, search and filters, `patterns` and `book` (needs `pdftotext`) their pages, `pages` covers profile and browse, `readme` takes the README screenshots (copy them to `docs/`), `return` covers the way back, `deep` all views at 17 generations, `input` real mouse input and circular ancestry, `regression-*` the older features (card overlaps must be 0), `perf-*` timings on the sample and on 8,205 people.
- In headless Chromium the search box `focus` event does not fire; call `showResults()` directly in tests.
