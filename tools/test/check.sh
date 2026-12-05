#!/bin/sh
# Quick static checks: JS syntax, no literal U+FFFD (breaks publishing), parser tests.
T=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$T/../.." && pwd); mkdir -p "$T/out"
python3 -c "
import re,sys;s=open('$ROOT/index.html').read()
open('$T/out/app.js','w').write(max(re.findall(r'<script>(.*?)</script>',s,re.S),key=len))" && node --check "$T/out/app.js" && echo "syntax ok"
echo "U+FFFD: $(grep -c $'\xef\xbf\xbd' "$ROOT/index.html") (must be 0)"
echo "parser: $(node "$T/ptest.mjs" "$ROOT/index.html" | grep -c '^ok')/24 ok"
