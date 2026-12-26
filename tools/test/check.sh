#!/bin/sh
# Quick checks: the build works, the page is one file without U+FFFD (breaks publishing), parser tests.
T=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$T/../.." && pwd); mkdir -p "$T/out"
(cd "$ROOT" && node_modules/.bin/vite build --logLevel error) || exit 1; echo "build ok"
echo "U+FFFD: $(grep -c $'\xef\xbf\xbd' "$ROOT/index.html") (must be 0)"
echo "outside files: $(grep -cE '<(script|link)[^>]*(src|href)="[^d#]' "$ROOT/index.html") (must be 0)"
echo "parser: $(node "$T/ptest.mjs" "$ROOT/app/src/kindred.js" "$ROOT/sample/kindred-sample.ged" | grep -c '^ok')/26 ok"
PAGE="$ROOT/index.html" "$T/run.sh" release
