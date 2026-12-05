# Kindred — single-file GEDCOM viewer

`index.html` is the whole app: no build, no dependencies (Google Fonts with fallbacks). Open it directly, or `index.html#sample` to load the embedded sample family.

## Layout of index.html
- `<style>`: all CSS. Colours are CSS variables using `light-dark()`.
- `<script id="sample-ged" type="text/plain">`: the sample GEDCOM, written by `node tools/make-sample.mjs` (seeded, fictional Lindqvist family, ~407 people; I1 Maja Lindqvist is the home person). Do not hand-edit it; change the generator and rerun it.
- The main `<script>` is wrapped in a block `{ ... }`, so nothing is global. Sections, in order: parsing (encoding detection, ANSEL, dates) → relations helpers → layout engine (`layoutTree`, contour collision avoidance) → camera → tree view → fan view → details panel → navigation → search → dialogs/statistics → files (IndexedDB, localStorage) → menu & keyboard → feature modules (kinship, highlights, lenses, timeline, research checks, life story, time travel, minimap, stars/recent, export) → start.
- New feature modules go just before `/* ---------- start ---------- */`.

## Rules
- Keep it a single HTML file.
- Never put a literal U+FFFD character in the file (publishing rejects it); write `'�'` escaped.
- One commit per finished step.
- The published artifact is slug `b96fdd22-8408-4cf4-902e-9a1589be4c82` ("Kindred — GEDCOM viewer"). Publish with `publish_files` (index.html only). It declares the `downloads` capability; exports save through `claude.use('downloads')` and fall back to a plain link when opened locally.

## Testing
- `tools/test/check.sh`: JS syntax, U+FFFD check, 24 parser tests (`ptest.mjs`).
- `tools/test/run.sh <name> [w h]`: runs `tools/test/steps/<name>.mjs` in headless Chromium against a copy of the page with an eval hook; screenshots land in `tools/test/out/<name>/`. Steps call `ev(expr)` to evaluate inside the app scope. `regression` covers kinship, path highlight, lenses, lineage, fan, timeline, research checks, statistics, keyboard, and a full-expansion card overlap check (must be 0).
- `run.sh` ends with `pkill chromium`; do not use `pkill -f` with a pattern that appears in your own command line.
- In headless Chromium the search box `focus` event does not fire; call `showResults()` directly in tests.
