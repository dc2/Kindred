#!/bin/sh
# Static checks plus every step file, twenty browsers at a time, the longest (links) first. The two perf runs come last, on their own, so timings are fair.
T=$(cd "$(dirname "$0")" && pwd); mkdir -p "$T/out"
"$T/check.sh" || exit 1
(cd "$T/../.." && node_modules/.bin/vite build --mode test --logLevel error) || exit 1; export PAGE="$T/out/build/index.html"
names=$(ls "$T/steps" | sed 's/\.mjs$//' | grep -vE '^(perf|release|trace)')
{ echo links; echo "$names" | grep -vx links; } | xargs -P 20 -I{} sh -c '"$0/run.sh" {} > "$0/out/{}.txt" 2>&1' "$T"
for n in $names; do echo "== $n"; cat "$T/out/$n.txt"; done
perf=$(ls "$T/steps" | sed 's/\.mjs$//' | grep '^perf')
echo "$perf" | xargs -P 2 -I{} sh -c '"$0/run.sh" {} > "$0/out/{}.txt" 2>&1' "$T"
for n in $perf; do echo "== $n"; cat "$T/out/$n.txt"; done
