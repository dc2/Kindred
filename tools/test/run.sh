#!/bin/sh
# Drive the app in headless Chromium.
# usage: tools/test/run.sh <steps-name> [width height]   e.g. tools/test/run.sh regression
# Builds a copy of index.html with an eval hook (globalThis.__ev) in tools/test/out/<name>/,
# loads it with #sample, runs tools/test/steps/<name>.mjs, and leaves screenshots there.
T=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$T/../.." && pwd); OUT="$T/out/$1"
rm -rf "$OUT"; mkdir -p "$OUT"
python3 - "$ROOT/index.html" "$OUT/test.html" <<'PY'
import sys
s=open(sys.argv[1],encoding='utf-8').read(); i=s.rindex('}\n</script>')
open(sys.argv[2],'w',encoding='utf-8').write(s[:i]+'globalThis.__ev = x => eval(x);\n'+s[i:])
PY
cd "$T" && STEPS="./steps/$1.mjs" timeout 200 node cdp.mjs "file://$OUT/test.html#sample" "$OUT" ${2:-1440} ${3:-900} 2>&1 | grep -v '^shot'
pkill chromium; true
