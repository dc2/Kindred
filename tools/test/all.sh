#!/bin/sh
# Static checks plus every step file, four browsers at a time. perf runs last, alone, so its timings are fair.
T=$(cd "$(dirname "$0")" && pwd); mkdir -p "$T/out"
"$T/check.sh"
names=$(ls "$T/steps" | sed 's/\.mjs$//' | grep -v '^perf$')
echo "$names" | xargs -P 4 -I{} sh -c '"$0/run.sh" {} > "$0/out/{}.txt" 2>&1' "$T"
for n in $names; do echo "== $n"; cat "$T/out/$n.txt"; done
[ -f "$T/steps/perf.mjs" ] && { echo "== perf"; "$T/run.sh" perf; }
true
