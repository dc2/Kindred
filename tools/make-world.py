#!/usr/bin/env python3
"""Write the world map into index.html (<script id="atlas">): outlines, lakes, borders, and the
names of countries, states and larger cities. Data: Natural Earth 1:50m, public domain.
  python3 tools/make-world.py <folder>
The folder needs these files from github.com/nvkelso/natural-earth-vector/tree/master/geojson, saved as .json:
ne_50m_land, ne_50m_lakes, ne_50m_admin_0_boundary_lines_land, ne_50m_admin_0_countries,
ne_50m_admin_1_states_provinces, ne_50m_populated_places"""
import json, os, re, sys

src, page = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
load = lambda n: json.load(open(os.path.join(src, n + '.json'), encoding='utf-8'))['features']
Q = 100  # steps per degree; the reader in index.html uses the same number
LANGS = ['en', 'de', 'fr', 'it', 'es', 'pt', 'nl', 'sv', 'pl', 'hu']

def simplify(pts, tol):  # Douglas-Peucker
    keep, todo = {0, len(pts) - 1}, [(0, len(pts) - 1)]
    while todo:
        a, b = todo.pop()
        (x1, y1), (x2, y2) = pts[a][:2], pts[b][:2]
        dx, dy = x2 - x1, y2 - y1
        n, best, at = dx * dx + dy * dy, tol * tol, None
        for i in range(a + 1, b):
            x, y = pts[i][:2]
            t = max(0, min(1, ((x - x1) * dx + (y - y1) * dy) / n)) if n else 0
            d = (x - x1 - t * dx) ** 2 + (y - y1 - t * dy) ** 2
            if d > best: best, at = d, i
        if at: keep.add(at); todo += [(a, at), (at, b)]
    return [pts[i] for i in sorted(keep)]

def encode(pts):  # differences in steps, five bits a character, as in Google's polyline format
    out, lx, ly = [], 0, 0
    for x, y in pts:
        x, y = round(x * Q), round(y * Q)
        if out and x == lx and y == ly: continue
        for v in (x - lx, y - ly):
            v = ~(v << 1) if v < 0 else v << 1
            while v >= 32: out.append(chr((32 | v & 31) + 63)); v >>= 5
            out.append(chr(v + 63))
        lx, ly = x, y
    return ''.join(out)

area = lambda r: abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:]))) / 2
def shapes(name, tol, least):
    out = []
    for f in load(name):
        g = f['geometry']
        for poly in g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]:
            if max(p[1] for p in poly[0]) < -60 or area(poly[0]) < least: continue
            out.append(' '.join(encode(simplify(r, tol)) for r in poly if area(r) >= least))
    return out
def borders(name, tol):
    out = []
    for f in load(name):
        g = f['geometry']
        out += [encode(simplify(l, tol)) for l in (g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']])]
    return out

def names(p, *more, first='name'):  # the usual name first, then what else it is called
    p = {k.lower(): v for k, v in p.items()}
    all_ = [p[first], p['name']] + [p.get(k) for k in more] + [p.get('name_' + l) for l in LANGS]
    out = []
    for n in all_:
        for x in re.split(r'[|;]', n or ''):
            x = x.strip()
            if x and x not in out: out.append(x)
    return '|'.join(out)
row = lambda lat, lon, tag, n: f'{lat:.2f} {lon:.2f} {tag} {n}'
ALSO = {'US': 'USA|U.S.A.|US|U.S.|United States|Vereinigte Staaten von Amerika|Amerika', 'GB': 'UK|U.K.|Great Britain|Großbritannien', 'NL': 'Holland|The Netherlands|Niederlande', 'CZ': 'Czech Republic|Tschechische Republik', 'DE': 'BRD|DDR', 'RU': 'Russian Federation'}
countries, seen = [], set()
for f in sorted(load('ne_50m_admin_0_countries'), key=lambda f: f['properties']['LABELRANK']):
    p = f['properties']; c = p['ISO_A2_EH'] if p['ISO_A2_EH'] != '-99' else '--'
    n = names(p, first='name_long')
    if c in ALSO and c not in seen: n += '|' + ALSO[c]
    seen.add(c); countries.append(row(p['LABEL_Y'], p['LABEL_X'], f"{c} {p['LABELRANK']}", n))
states = [row(52.6, -1.5, 'GB', 'England|Angleterre|Inghilterra|Inglaterra|Engeland|Anglia'), row(56.8, -4.2, 'GB', 'Scotland|Schottland|Écosse|Scozia|Escocia|Schotland|Skottland|Szkocja'),
          row(52.3, -3.7, 'GB', 'Wales|Pays de Galles|Galles|Gales|Walia'), row(54.6, -6.7, 'GB', 'Northern Ireland|Nordirland|Irlande du Nord|Irlanda del Nord|Noord-Ierland')]
for f in load('ne_50m_admin_1_states_provinces'):
    p = f['properties']
    if p['name']: states.append(row(p['latitude'], p['longitude'], p['iso_a2'], names(p, 'name_alt') + ('|' + p['postal'] if p['iso_a2'] in ('US', 'CA', 'AU') and p['postal'] else '')))
big, cities = lambda f: -(f['properties']['POP_MAX'] or 0), []
for f in sorted(load('ne_50m_populated_places'), key=big):
    p = f['properties']
    cities.append(row(p['LATITUDE'], p['LONGITUDE'], f"{p['ISO_A2'] if p['ISO_A2'] != '-99' else '--'} {max(1, round((p['POP_MAX'] or 0) / 1000))}", names(p, 'namealt', 'nameascii') + ' @ ' + (p['ADM1NAME'] or '')))

parts = {'land': shapes('ne_50m_land', .02, .004), 'lakes': shapes('ne_50m_lakes', .025, .04), 'borders': borders('ne_50m_admin_0_boundary_lines_land', .02), 'countries': countries, 'states': states, 'cities': cities}
text = '\n'.join(f'#{k}\n' + '\n'.join(v) for k, v in parts.items())
assert '<' not in text and '�' not in text
s = open(page, encoding='utf-8').read()
tag = '<script id="atlas" type="text/plain">'
if tag not in s:
    i = s.index('<script id="sample-ged"'); s = s[:i] + tag + '</script>\n' + s[i:]
i = s.index(tag) + len(tag); s = s[:i] + '\n' + text + '\n' + s[s.index('</script>', i):]
open(page, 'w', encoding='utf-8').write(s)
for k, v in parts.items(): print(k, len(v), f"{sum(map(len, v)) / 1024:.0f} KB")
