#!/usr/bin/env python3
"""Refresh the fonts built into index.html (needs a connection to Google Fonts).

Figtree and Fraunces are both under the SIL Open Font License 1.1. They are embedded so that the
page works offline and exported images use the same letters as the screen."""
import base64, pathlib, re, urllib.request

URL = 'https://fonts.googleapis.com/css2?family=Figtree:wght@400..700&family=Fraunces:opsz,wght@9..144,500..600&display=swap'
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'}), timeout=30).read()
css = get(URL).decode()
css = re.sub(r'https://[^)]+\.woff2', lambda m: 'data:font/woff2;base64,' + base64.b64encode(get(m[0])).decode(), css)
css = re.sub(r'\n\s+', '', css).strip()
assert css.count('data:font/woff2') == css.count('@font-face') > 0, 'Google sent another font format'
page = pathlib.Path(__file__).parent.parent / 'index.html'
s = page.read_text(encoding='utf-8')
new = ('<style id="fonts">\n/* Figtree, copyright The Figtree Project Authors; Fraunces, copyright The Fraunces Project Authors.\n'
       '   SIL Open Font License 1.1, https://openfontlicense.org. Written by tools/embed-fonts.py */\n' + css + '\n</style>')
s, n = re.subn(r'<style id="fonts">.*?</style>', lambda m: new, s, count=1, flags=re.S)
assert n == 1, 'no <style id="fonts"> in index.html'
page.write_text(s, encoding='utf-8')
print(f'{css.count("@font-face")} font files, {len(css) // 1024} KB')
