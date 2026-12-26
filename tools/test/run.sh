#!/bin/sh
# Drive the app in headless Chromium.
# usage: tools/test/run.sh <steps-name> [width height]   e.g. tools/test/run.sh regression
# Builds the page with an eval hook (globalThis.__ev), or takes $PAGE if already built, loads it with
# #sample, runs tools/test/steps/<name>.mjs, and leaves screenshots in tools/test/out/<name>/.
T=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$T/../.." && pwd); OUT="$T/out/$1"
if [ -z "$PAGE" ]; then (cd "$ROOT" && node_modules/.bin/vite build --mode test --logLevel error) || exit 1; PAGE="$T/out/build/index.html"; fi
rm -rf "$OUT"; mkdir -p "$OUT"; cp "$PAGE" "$OUT/test.html"
cd "$T" && { STEPS="./steps/$1.mjs" timeout 200 node cdp.mjs "file://$OUT/test.html#sample" "$OUT" ${2:-1440} ${3:-900} 2>&1 || echo "FAIL $1 stopped before its end"; } | grep -v '^shot'
