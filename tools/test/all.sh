#!/bin/sh
# Static checks plus every step file, six browsers at a time. The two perf runs come last, on their own, so timings are fair.
T=$(cd "$(dirname "$0")" && pwd); mkdir -p "$T/out"
"$T/check.sh"
names=$(ls "$T/steps" | sed 's/\.mjs$//' | grep -v '^perf')
echo "$names" | xargs -P 6 -I{} sh -c '"$0/run.sh" {} > "$0/out/{}.txt" 2>&1' "$T"
for n in $names; do echo "== $n"; cat "$T/out/$n.txt"; done
perf=$(ls "$T/steps" | sed 's/\.mjs$//' | grep '^perf')
echo "$perf" | xargs -P 2 -I{} sh -c '"$0/run.sh" {} > "$0/out/{}.txt" 2>&1' "$T"
for n in $perf; do echo "== $n"; cat "$T/out/$n.txt"; done
