# Kindred — single-file GEDCOM viewer

`index.html` is the whole app: no build, no dependencies (Google Fonts with fallbacks). Open it directly, or `index.html#sample` to load the embedded sample family.

## Layout of index.html
- `<style>`: all CSS. Colours are CSS variables using `light-dark()`.
- `<script id="sample-ged" type="text/plain">`: the sample GEDCOM, written by `node tools/make-sample.mjs` (seeded, fictional Lindqvist family, 951 people, 17 generations of ancestors with a few cousin marriages; the deep part is appended last so older ids stay stable; I1 Maja Lindqvist is the home person). Do not hand-edit it; change the generator and rerun it.
- The main `<script>` is wrapped in a block `{ ... }`, so nothing is global. Sections, in order: parsing (encoding detection, ANSEL, dates) → relations helpers → layout engine (`layoutTree`, contour collision avoidance) → camera (+ drawing surface, painted hit tests) → tree view → generation rail → ancestor slots → pedigree view → fan view → details panel → navigation (history, trail) → search → dialogs/statistics → files (IndexedDB, localStorage) → menu & keyboard → feature modules (kinship, highlights, lenses, timeline, research checks, life story, time travel, minimap, stars/recent, export, home person/direct lines/ancestor list) → start.
- New feature modules go just before `/* ---------- start ---------- */`.

## How rendering and navigation work
- `applyCam()` only schedules; `flushCam()` is the single place that draws whatever depends on the camera. Nothing off screen may cost anything: cards (`syncCards`), timeline bars (`syncBars`) and fan segments (`cullFan`) exist or show only while visible.
- `cardEls` holds everyone placed in the tree; `c.el` is null while a card is off screen or below zoom `FAR`, where people are painted on the `#under` canvas. Tree lines are always painted. The pedigree is canvas only.
- Change `state.root/focus/exp/hl` or the view only inside `step(() => …)`: that is what Back returns to. Never mutate `state.exp` sets in place; use `copyExp()`.
- `state.home` is the person Overview and the trail lead back to; `state.root` is where the current view starts; `state.focus` is who is selected. Generation numbers count from home (G1).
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
- `return` covers the way back, `deep` all views at 17 generations, `input` real mouse input and circular ancestry, `regression-*` the older features (card overlaps must be 0), `perf-*` timings on the sample and on 8,205 people.
- In headless Chromium the search box `focus` event does not fire; call `showResults()` directly in tests.
