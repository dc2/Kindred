import { isPtr, norm, sub, subNode } from '../data/gedcom.js';
import { D, P } from '../data/relations.js';
import { $, clamp, esc, pageEl, prefs, reduced, savePrefs, state } from '../ui/dom.js';
import { MOVE } from '../charts/camera.js';
import { onPixels } from '../charts/surface.js';
import { branchOf } from '../charts/slots.js';
import { rememberSoon, step, viewMem } from '../ui/steps.js';
import { hubBtn, showStats } from '../ui/dialogs.js';
import { toast } from '../ui/files.js';
import { listJoin } from '../data/story.js';
import { rc } from '../charts/minimap.js';
import { download } from '../charts/export.js';
import { homeSlots } from './lines.js';
import { BACK_IC, allEvents, hub, kinScope, memo, minMax, placeIndex, placeKey, placeParts, plural, yearsText } from './pages.js';
import { branchBits, branchInfo, branchesHTML, ofBranch } from './browse.js';
import { rawIndex } from './explorer.js';
import { filmMapHTML, leaveMigration, mig, migSay, migView, migration, mountMigration, openMigration, paintMigration, playMigration } from './migration.js';

/* =====================================================================
   Places map — where everything happened, drawn without any map service
   ===================================================================== */
const WU = 4096, mercX = lon => (lon + 180) / 360 * WU, mercY = lat => { const s = Math.sin(clamp(lat, -84, 84) * Math.PI / 180); return (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * WU; };
let worldMemo = null;
function atlas(){ // outlines as paths, names as lookups; read on first use
  if (worldMemo) return worldMemo;
  const part = {}; let cur; for (const l of $('#atlas').textContent.split('\n')) if (l[0] === '#' && /^#[a-z]+$/.test(l)) cur = part[l.slice(1)] = []; else if (l) cur?.push(l);
  const trace = (str, o) => { let i = 0, x = 0, y = 0, first = true; const num = () => { let v = 0, sh = 0, b; do { b = str.charCodeAt(i++) - 63; v |= (b & 31) << sh; sh += 5; } while (b >= 32); return v & 1 ? ~(v >> 1) : v >> 1; };
    while (i < str.length){ x += num(); y += num(); const X = mercX(x / 100), Y = mercY(y / 100); first ? o.path.moveTo(X, Y) : o.path.lineTo(X, Y); first = false; if (X < o.x1) o.x1 = X; if (X > o.x2) o.x2 = X; if (Y < o.y1) o.y1 = Y; if (Y > o.y2) o.y2 = Y; } };
  const shape = l => { const o = {path: new Path2D(), x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity}; for (const r of l.split(' ')) trace(r, o); return o; };
  const by = new Map(), put = (n, o) => { const k = norm(n); (by.get(k) || by.set(k, []).get(k)).push(o); };
  const spot = (l, kind) => { const m = l.match(/^(\S+) (\S+) (\S+) (.*)$/), o = {kind, lat: +m[1], lon: +m[2], iso: m[3]}; let t = m[4];
    if (kind === 'city'){ const a = t.match(/^(\d+) (.*) @ (.*)$/); o.pop = +a[1]; t = a[2]; o.state = norm(a[3]); }
    if (kind === 'country'){ o.rank = parseInt(t); t = t.slice(t.indexOf(' ') + 1); }
    const ns = t.split('|'); o.name = ns[0]; o.x = mercX(o.lon); o.y = mercY(o.lat); for (const n of new Set(ns.map(norm))) put(n, o); return o; };
  return worldMemo = {land: part.land.map(shape), lakes: part.lakes.map(shape), borders: part.borders.map(shape), countries: part.countries.map(l => spot(l, 'country')), states: part.states.map(l => spot(l, 'state')), cities: part.cities.map(l => spot(l, 'city')), by};
}
// "N59.61", "-73.5", "59°36'35\"N" → degrees
function degrees(t, neg){
  const n = String(t).replace(/,/g, '.').match(/\d+(\.\d+)?/g); if (!n || n.length > 3) return null;
  const v = +n[0] + (+n[1] || 0) / 60 + (+n[2] || 0) / 3600; return new RegExp(`^\\s*-|[${neg}]`, 'i').test(t) ? -v : v;
}
// coordinates in the file: below a place, or in a record of its own that describes the place
const fileCoords = () => memo('coords', () => {
  const m = new Map(), {all} = rawIndex(), take = (name, map) => { const key = name && placeKey(name); if (!key || !map || m.has(key)) return; const lat = degrees(sub(map, 'LATI'), 'S'), lon = degrees(sub(map, 'LONG'), 'WO'); if (lat != null && lon != null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat || lon)) m.set(key, [lat, lon]); };
  const walk = n => { for (const k of n.kids || []){ if (k.tag === 'PLAC') take(k.value, subNode(k, 'MAP') || (isPtr(sub(k, '_LOC')) && subNode(rawIndex().by.get(sub(k, '_LOC').trim()) || {}, 'MAP'))); if (k.kids) walk(k); } };
  for (const r of all){ walk(r); if (r.tag === '_PLAC') take(r.value, subNode(r, 'MAP')); else if (r.tag === '_LOC') take(sub(r, 'NAME'), subNode(r, 'MAP')); else if (r.tag === '_PLAC_DEFN') take(sub(r, 'PLAC'), subNode(r, 'MAP')); }
  return m;
});
// what the built-in names know about a place: a region or country itself, or a larger town in it
function lookUp(parts){
  const {by} = atlas(), get = (s, kind, iso) => (by.get(norm(s)) || []).filter(o => o.kind === kind && (!iso || o.iso === iso)), last = parts[parts.length - 1], n = parts.length;
  const c = get(last, 'country')[0]; let st = null, at = -1;
  if (c) for (let i = n - 2; i >= 0 && !st; i--){ st = get(parts[i], 'state', c.iso)[0]; at = i; }
  else { st = get(last, 'state').filter(o => last.length > 2 || (o.iso === 'US' && last === last.toUpperCase() && last !== 'DE'))[0]; at = n - 1; }
  if (c && n === 1) return {o: c, area: true}; if (st && at === 0) return {o: st, area: true};
  let cs = get(parts[0], 'city'); const iso = c?.iso || st?.iso;
  if (iso){ cs = cs.filter(o => o.iso === iso); if (st && st.iso !== 'GB'){ cs = cs.filter(o => get(o.state, 'state', iso).includes(st)); } return cs.length === 1 ? {o: cs[0]} : null; }
  cs.sort((a, b) => b.pop - a.pop); return n === 1 && cs.length && cs[0].pop >= 300 && (!cs[1] || cs[0].pop >= cs[1].pop * 5) ? {o: cs[0]} : null; // a bare "Hamburg", but not a bare "Springfield"
}
// Google Maps for a place: its own coordinates, or the name of a known town; null if only the region is known. A plain link, nothing is loaded before the click
export const gmapsURL = key => { const c = fileCoords().get(key), l = c ? null : lookUp(placeParts(key)); return c || (l && !l.area) ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(c ? c.join() : key) : null; };
export const gmapsBtn = key => { const u = gmapsURL(key); return u ? `<a class="btn sm" href="${esc(u)}" target="_blank" rel="noopener noreferrer">Open in Google Maps</a>` : ''; };
// "Testdorf" and "Testdorf, St. Anna" with the same coordinates are one spot, under the shortest spelling. Names without a word in common stay apart, and so do a place and its own region
function sameSpots(keys, own){
  const at = new Map(), main = new Map(), words = k => { const ps = placeParts(k), w = s => norm(s).split(/[^\p{L}\p{N}]+/u).filter(x => x.length > 2); return {k, first: w(ps[0]), all: w(k).sort().join(' '), name: norm(ps[0])}; };
  const alike = (a, b) => !a.k.endsWith(', ' + b.k) && !b.k.endsWith(', ' + a.k) && (a.name === b.name || a.all === b.all || a.first.some(x => b.first.includes(x)));
  for (const o of keys.map(words).sort((a, b) => a.k.length - b.k.length)){ const c = own.get(o.k).join(), l = at.get(c) || at.set(c, []).get(c), g = l.find(g => g.every(x => !o.k.endsWith(', ' + x.k)) && g.some(x => alike(x, o))); if (g) g.push(o); else l.push([o]); main.set(o.k, (g || [o])[0].k); }
  return main;
}
// every place of the file → where it goes on the map; how: 'file' (its own coordinates), 'name' (a town known by name), 'area' (only the region or country is known)
export const placeFix = () => memo('fix', () => {
  const idx = placeIndex(), own = fileCoords(), hit = new Map(), region = new Map(), fix = new Map(), lost = [], spots = new Map();
  for (const k of idx.keys()){ const c = own.get(k); if (c) hit.set(k, {lat: c[0], lon: c[1], how: 'file'}); else { const l = lookUp(placeParts(k)); if (l) hit.set(k, {lat: l.o.lat, lon: l.o.lon, how: l.area ? 'area' : 'name'}); } }
  const below = k => { const out = [], go = x => { for (const c of idx.get(x).kids){ const h = hit.get(c); if (h && h.how !== 'area') out.push(h); else go(c); } }; go(k); return out; };
  const areaOf = k => { if (region.has(k)) return region.get(k); let r = hit.get(k) || null; if (!r){ const b = below(k); if (b.length) r = {lat: b.reduce((s, x) => s + x.lat, 0) / b.length, lon: b.reduce((s, x) => s + x.lon, 0) / b.length}; } region.set(k, r); return r; };
  const used = new Set(allEvents().map(x => x.e.place && placeKey(x.e.place)).filter(Boolean)), same = sameSpots([...used].filter(k => own.has(k)), own);
  for (const k of used){
    let h = hit.get(k), at = k; if (!h){ if (idx.get(k).kids.size) h = areaOf(k); for (let u = idx.get(k).up; !h && u; u = idx.get(u).up){ h = areaOf(u); at = u; } if (h) h = {...h, how: 'area'}; }
    if (!h){ lost.push(k); continue; }
    at = same.get(at) ?? at; let s = spots.get(at); if (!s) spots.set(at, s = {key: at, name: idx.get(at).name, how: h.how, lat: h.lat, lon: h.lon, x: mercX(h.lon), y: mercY(h.lat), places: []});
    s.places.push(k); fix.set(k, s);
  }
  return {fix, lost, spots};
});
// each person's dated events in order, as stops on the map
export const journeys = () => memo('journeys', () => {
  const {fix} = placeFix(), m = new Map(), add = (id, x, s) => (m.get(id) || m.set(id, []).get(id)).push({s, e: x.e, t: x.e.date?.sort ?? null, y: x.e.date?.y || null});
  for (const x of allEvents()){ const s = x.e.place && fix.get(placeKey(x.e.place)); if (!s) continue; add(x.pid, x, s); if (x.pid2) add(x.pid2, x, s); }
  for (const a of m.values()) a.sort((p, q) => (p.t ?? 9e9) - (q.t ?? 9e9)); return m;
});
export const inside = (a, b) => a === b || (a.how === 'area' && b.key.endsWith(', ' + a.key)) || (b.how === 'area' && a.key.endsWith(', ' + b.key));

export const mp = {D: null, key: undefined, cam: {x: WU / 2, y: WU / 3, k: .3}, sel: null, hover: null, yr: null, items: [], moves: [], cl: [], raf: 0, fly: 0, on: false, lit: 0, pin: 0, litSpot: null}, MAP_MIN = .05, MAP_MAX = 60, MAP_SPAN = 15;
export const mapOn = () => state.page?.k === 'browse' && state.page.tab === 'map';
export const mapPerson = key => key?.startsWith('p:') && D.people.has(key.slice(2)) ? key.slice(2) : null;
const mapBranchBtn = () => `<button class="tog" data-mapdo="branches" aria-pressed="${!!prefs.mapBranches}" title="Colour each circle by the branches of the tree its people belong to">Branches</button>`;
const mapLegend = () => `<span class="mapleg" id="mapLeg"${prefs.mapBranches ? '' : ' hidden'}>${branchInfo().map(b => `<button data-lit="${b.i}" aria-pressed="${mp.pin === b.i}" style="--c:var(--b${b.i})" title="Show only this branch; click to keep it"><i></i>${esc(b.name)}</button>`).join('')}<span style="--c:var(--muted)"><i></i>not by blood</span></span>`;
const mapNamesBtn = () => `<button class="tog" data-mapdo="names" aria-pressed="${prefs.mapNames !== false}" title="Names of places and towns (N). Zoomed out, only the main ones are named">Names</button>`;
export const mapZoomHTML = () => `<div class="ctl ctl-zoom">${[['in', 'Zoom in (+)', '<path d="M6 12h12M12 6v12"/>'], ['out', 'Zoom out (−)', '<path d="M6 12h12"/>'], ['fit', 'Show all (F)', '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'], ['png', 'Save as image', '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>']].map(([a, t, p]) => `<button data-mapdo="${a}" title="${t}" aria-label="${t}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">${p}</svg></button>`).join('')}</div>`;
export function mapHTML(key){
  if (state.page.film) return filmMapHTML();
  const pid = mapPerson(key), {spots} = placeFix(), lost = lostHere(), ys = minMax(allEvents().filter(x => x.e.place).map(x => x.e.date?.y));
  if (!spots.size) return `<div class="wrap body"><h1>Map</h1><p class="lead">${lost.length ? 'None of the places in this file could be placed.' : 'No places are recorded in this file.'}</p><p class="hint">${lost.length ? 'Kindred uses the coordinates in the file and knows countries and larger towns by name. Places written as “Town, Region, Country” work best.' : ''}</p></div>`;
  return `<div class="mapbox"><div class="mapfld"><canvas id="mapCv" tabindex="0" role="img" aria-label="Map of the places in this file. The Places tab lists them."></canvas>
    <div class="ctl mapbar"><button data-navback aria-label="Back">${BACK_IC}</button><i></i>${pid ? `<b title="Everywhere recorded in this life, in order">${esc(P(pid).name)}</b><button class="tog" data-tab="map">Family map</button>${mapNamesBtn()}` : `<b title="The map counts from ${esc(P(hub()).name)}${state.page.wide ? '' : ': ancestors and descendants'}">${esc(P(hub()).name)}</b>${hubBtn('tog')}<button class="tog" data-kinwide aria-pressed="${!!state.page.wide}" title="Also count brothers and sisters, cousins, partners and their families">Indirectly related</button>
    <button class="tog" data-mapdo="moves" aria-pressed="${prefs.mapMoves !== false}" title="Lines from one place to the next in each life">Moves</button><button class="tog" data-mapdo="film" title="Watch the ancestors move, generation by generation, until they meet">Film</button>${mapNamesBtn()}${mapBranchBtn()}${ys && ys[1] > ys[0] ? `<label class="mapyr"><input type="range" id="mapYr" min="${ys[0]}" max="${ys[1]}" step="1" value="${mp.yr ?? ys[1]}" aria-label="Year"><output id="mapYrT"></output></label><button class="tog" data-mapdo="all" id="mapAll">All years</button>` : ''}`}</div>
    ${mapZoomHTML()}
    <div class="mapnote"><b id="mapSay" role="status" hidden></b>${mapLegend()}<div>Hollow circles: only the region or country is known. Borders as they are today. Map: Natural Earth${!pid && placeFix().lost.length ? ` · <button class="link" data-mapdo="lost"${lost.length ? '' : ' style="visibility:hidden"'}>${plural(lost.length, 'place')} not on the map</button>` : ''}</div></div><aside class="mapcard" id="mapCard" hidden></aside></div></div>`;
}
export function mountMap(){ // after the page was drawn
  if (mp.D !== D) mp.pin = 0; if (state.page.film){ mountMigration(); return; } mig.on = false;
  const cv = $('#mapCv'), key = state.page.key ?? null, fresh = mp.D !== D || mp.key !== key; if (!cv){ mp.D = null; return; }
  if (mp.D !== D){ mp.yr = null; const r = $('#mapYr'); if (r) r.value = r.max; }
  if (fresh){ mp.sel = mp.hover = null; } mp.D = D; mp.key = key; mp.ro?.disconnect(); mp.ro = new ResizeObserver(() => { mapSoon(); }); mp.ro.observe(cv);
  mapPick();
  if (fresh){
    const old = viewMem.map, at = key?.startsWith('l:') && key.slice(2), its = at ? mp.items.filter(i => i.s.key === at || i.s.key.endsWith(', ' + at) || i.s.places.includes(at) || (i.s.how === 'file' && i.s.places.some(k => k.endsWith(', ' + at)))) : mp.items;
    if (at && its.length === 1) mp.sel = {items: its}; showCard();
    if (key == null && old) mp.cam = {...old}; else mapFit(its.length ? its : mp.items, 0);
  } else showCard();
  drawMap();
}
function mapPick(){ // who and what is shown, before anything is grouped
  const pid = mapPerson(mp.key), js = journeys(), who = pid ? null : kinScope(), at = mp.key?.startsWith('l:') && mp.key.slice(2), atHere = st => [st.s.key, ...st.s.places].some(k => k === at || k.endsWith(', ' + at)), yr = pid ? null : mp.yr, by = new Map(), mv = new Map(), hit = y => yr == null || (y && Math.abs(y - yr) <= MAP_SPAN);
  for (const [id, stops] of pid ? [[pid, js.get(pid) || []]] : js){
    const inn = !who || who.has(id); if (!inn && !at) continue;
    let last = null;
    for (const st of inn ? stops : stops.filter(atHere)){ // asked about one place, the map shows everyone from there
      if (hit(st.y)){ let i = by.get(st.s); if (!i) by.set(st.s, i = {s: st.s, pids: new Map()}); (i.pids.get(id) || i.pids.set(id, []).get(id)).push(st); }
      if (st.t == null) continue;
      if (last && !inside(last.s, st.s) && hit(st.y)){ let a = mv.get(last.s); if (!a) mv.set(last.s, a = new Map()); a.set(st.s, (a.get(st.s) || 0) + 1); }
      if (!last || !inside(last.s, st.s) || last.s.how === 'area') last = st;
    }
  }
  mp.items = [...by.values()].sort((a, b) => b.pids.size - a.pids.size); mp.moves = [...mv].flatMap(([a, m]) => [...m].map(([b, n]) => ({a, b, n}))).sort((x, y) => y.n - x.n); mp.ck = null;
  const keys = mp.sel && new Set(mp.sel.items.map(i => i.s)); if (keys){ const its = mp.items.filter(i => keys.has(i.s)); mp.sel = its.length ? {items: its} : null; }
  const o = $('#mapYrT'); if (o){ o.textContent = yr == null ? 'All years' : `${yr - MAP_SPAN}–${yr + MAP_SPAN}`; $('#mapAll').hidden = yr == null; }
}
const spotR = n => 4 + 2.2 * Math.log2(n + 1);
const regionsOf = s => s.ups ??= (ps => ps.slice(s.how === 'area' ? 0 : 1, -1).map((_, i) => ps.slice(i + (s.how === 'area' ? 0 : 1)).join(', ')))(placeParts(s.key)); // a place's regions, smallest first, without the country
function groupName(g, whole){ // the region they share if all of it is here, or else the largest place
  const its = g.items, first = its.find(i => i.s.how !== 'area') || its[0]; if (its.length === 1) return (first.s.how === 'area' ? 'Somewhere in ' : '') + first.s.name;
  const r = regionsOf(its[0].s).find(r => whole.get(r) === g && its.every(i => regionsOf(i.s).includes(r))); return r ? placeParts(r)[0] : `${first.s.name} +${its.length - 1}`;
}
function mapJoin(out){ // circles grow as they take in others: join them until none overlap, the larger one stays where it is
  const cell = 80; for (let again = true; again;){
    again = false; const grid = new Map(), keep = []; for (const g of out) g.r = spotR(g.pids.size); out.sort((a, b) => b.pids.size - a.pids.size);
    for (const g of out){
      const gx = Math.floor(g.X / cell), gy = Math.floor(g.Y / cell); let to = null;
      for (let dx = -1; dx < 2 && !to; dx++) for (let dy = -1; dy < 2 && !to; dy++) to = grid.get((gx + dx) * 1e6 + gy + dy)?.find(c => Math.hypot(c.X - g.X, c.Y - g.Y) < c.r + g.r + 3);
      if (to){ to.items.push(...g.items); for (const id of g.pids) to.pids.add(id); to.r = spotR(to.pids.size); again = true; }
      else { keep.push(g); const c = gx * 1e6 + gy; (grid.get(c) || grid.set(c, []).get(c)).push(g); }
    }
    out.splice(0, out.length, ...keep);
  }
}
const mapShort = q => q.name.replace(/ \+\d+$/, '').replace(/\s*\(.*?\)/g, '').split(' / ')[0].trim() || q.name; // on the map; pointing at it shows the full name
function mapGroups(k){ // places too close to tell apart become one circle
  if (mp.ck === k) return mp.cl;
  const cell = 60, grid = new Map(), out = [], of = new Map();
  for (const i of mp.items){
    const X = i.s.x * k, Y = i.s.y * k, r = spotR(i.pids.size), gx = Math.floor(X / cell), gy = Math.floor(Y / cell); let g = null;
    for (let dx = -1; dx < 2 && !g; dx++) for (let dy = -1; dy < 2 && !g; dy++) for (const c of grid.get((gx + dx) * 1e6 + gy + dy) || []) if (Math.hypot(c.X - X, c.Y - Y) < (c.r + r) * .62){ g = c; break; }
    if (g){ g.items.push(i); for (const id of i.pids.keys()) g.pids.add(id); }
    else { g = {X, Y, r, x: i.s.x, y: i.s.y, items: [i], pids: new Set(i.pids.keys())}; out.push(g); const c = gx * 1e6 + gy; (grid.get(c) || grid.set(c, []).get(c)).push(g); }
    of.set(i.s, g);
  }
  mapJoin(out); for (const g of out){ g.items.sort((a, b) => b.pids.size - a.pids.size); for (const i of g.items) of.set(i.s, g); }
  const whole = new Map(); for (const g of out) for (const i of g.items) for (const r of regionsOf(i.s)) whole.set(r, whole.has(r) && whole.get(r) !== g ? null : g);
  for (const g of out){ g.r = spotR(g.pids.size); g.name = groupName(g, whole); }
  mp.ck = k; mp.of = of; return mp.cl = out.sort((a, b) => b.pids.size - a.pids.size);
}
// how a branch came down to the home person: from where each ancestor was born to where their child was. Someone without a place is passed over
const descents = () => { const from = hub(); if (descentMemo?.D === D && descentMemo.from === from) return descentMemo.by;
  const js = journeys(), at = id => { const l = js.get(id); return l && (l.find(x => x.e.tag === 'BIRT' || x.e.tag === 'CHR' || x.e.tag === 'BAPM') || l[0]).s; }, by = [0, 1, 2, 3, 4].map(() => new Map());
  for (const s of homeSlots().gens.slice(1).flat()){ const a = at(s.pid); if (!a) continue; let c = s.kid; while (c && !at(c.pid)) c = c.kid; if (!c) continue; const b = at(c.pid); if (!inside(a, b)) for (const i of s.g > 1 ? [branchOf(s)] : s.n === 2 ? [1, 2] : [3, 4]) by[i].set(s.pid + '\n' + c.pid, [a, b]); }
  descentMemo = {D, from, by: by.map(m => [...m.values()])}; return descentMemo.by; };
let descentMemo = null;
function descentLines(i){ // the same between the circles of this zoom
  const t = new Map(); for (const [a, b] of descents()[i]){ const p = mp.of.get(a), q = mp.of.get(b); if (!p || !q || p === q) continue; let m = t.get(p); if (!m) t.set(p, m = new Map()); m.set(q, (m.get(q) || 0) + 1); }
  return [...t].flatMap(([a, m]) => [...m].map(([b, n]) => ({a, b, n}))).sort((x, y) => x.n - y.n).slice(-90);
}
function mapLit(i, spot = null){ // a branch pointed at, or a place in the list: map, card and legend answer together
  const hov = spot && mp.of?.get(spot) || null; if (mp.lit === i && mp.litSpot === spot) return; mp.lit = i; mp.litSpot = spot; mp.hover = hov; litCard(); mapSoon();
}
export function litCard(){
  const i = mp.lit || mp.pin, card = $('#mapCard'), say = $('#mapSay'); if (!card || !say) return; const b = i && branchInfo()[i - 1], its = mp.sel?.items || [], one = its.length > 1 && its.find(x => x.s === mp.litSpot), sel = new Map(its.map(x => [x.s.key, x]));
  card.classList.toggle('lit', !!i); card.style.setProperty('--c', i ? `var(--b${i})` : ''); say.hidden = !i;
  for (const x of card.querySelectorAll('[data-mapsel]')){ const ids = sel.get(x.dataset.mapsel)?.pids; if (!ids) continue; const n = i ? ofBranch(ids.keys(), i).length : ids.size; x.lastElementChild.textContent = n.toLocaleString(); x.classList.toggle('off', !n); }
  for (const x of card.querySelectorAll('.mapl [data-go]')) x.classList.toggle('off', !!i && !(branchBits(x.dataset.go) & 1 << i - 1));
  const all = one ? [...one.pids.keys()] : [...new Set(its.flatMap(x => [...x.pids.keys()]))]; // the bars tell about one place while it is pointed at
  for (const x of card.querySelectorAll('.brs [data-branch]')){ const n = ofBranch(all, +x.dataset.branch).length; x.querySelector('span').textContent = n.toLocaleString(); x.style.setProperty('--w', (n / all.length * 100).toFixed(1) + '%'); x.classList.toggle('on', +x.dataset.branch === i); x.classList.toggle('off', !n); }
  for (const x of document.querySelectorAll('#mapLeg [data-lit]')) x.setAttribute('aria-pressed', mp.pin === +x.dataset.lit);
  if (!i) return; const here = mp.items.map(x => [x, ofBranch(x.pids.keys(), i)]).filter(x => x[1].length), who = new Set(here.flatMap(x => x[1])), ys = yearsText(here.flatMap(([x, l]) => l.flatMap(id => x.pids.get(id).map(e => e.y))));
  say.style.setProperty('--c', `var(--b${i})`); say.innerHTML = `<i></i>${esc(b.name)}’s branch: ${plural(who.size, 'person', 'people')} in ${plural(here.length, 'place')}${ys ? `, ${ys}` : ''}${mp.pin && i === mp.pin ? ` <button class="link" data-branchstats="${i}">Statistics</button> <button class="link" data-unpin>Show all</button>` : ''}`;
}

function mapLines(){ // the busiest moves between circles, worked out once per zoom
  if (mp.lines?.cl === mp.cl) return mp.lines.l;
  const pairs = new Map(); for (const m of mp.moves){ const a = mp.of.get(m.a), b = mp.of.get(m.b); if (!a || !b || a === b) continue; let t = pairs.get(a); if (!t) pairs.set(a, t = new Map()); t.set(b, (t.get(b) || 0) + m.n); }
  const l = [...pairs].flatMap(([a, m]) => [...m].map(([b, n]) => ({a, b, n}))).sort((p, q) => q.n - p.n).slice(0, 90).reverse(); mp.lines = {cl: mp.cl, l}; return l;
}
export const mapSoon = () => { if (!mp.raf) mp.raf = requestAnimationFrame(() => { mp.raf = 0; if (mapOn()) drawMap(); }); };
export function drawMap(){
  const cv = $('#mapCv'); if (!cv || !cv.clientWidth) return; const r = Math.min(devicePixelRatio || 1, 3), [W, H] = onPixels(cv, r), w = W / r, h = H / r;
  if (cv.width !== W || cv.height !== H){ cv.width = W; cv.height = H; }
  paintMap(cv.getContext('2d'), w, h, r); if (mp.key == null && !state.page.film){ viewMem.map = {...mp.cam}; rememberSoon(); }
}
const dotMemo = new Map();
function dotImage(rad, r, fill, ring){
  const key = [rad, r, fill, ring].join(); let c = dotMemo.get(key); if (c) return c; if (dotMemo.size > 60) dotMemo.clear();
  c = document.createElement('canvas'); c.width = c.height = Math.ceil((rad + 2) * 2 * r); const g = c.getContext('2d'); g.scale(r, r); g.beginPath(); g.arc(c.width / 2 / r, c.width / 2 / r, rad, 0, 7); g.fillStyle = fill; g.fill(); g.lineWidth = 1.6; g.strokeStyle = ring; g.stroke(); dotMemo.set(key, c); return c;
}
function paintMap(g, w, h, r){
  const W = atlas(), c = mp.cam, night = !!state.page?.film; c.k = clamp(c.k, MAP_MIN, MAP_MAX); c.x = clamp(c.x, 0, WU); c.y = clamp(c.y, WU * .1, WU * .8);
  const k = c.k, x0 = c.x - w / 2 / k, y0 = c.y - h / 2 / k, x1 = x0 + w / k, y1 = y0 + h / k, vis = o => o.x2 > x0 && o.x1 < x1 && o.y2 > y0 && o.y1 < y1, X = x => (x - x0) * k, Y = y => (y - y0) * k;
  const sea = night ? '#0a1119' : rc('color-mix(in oklab,var(--m) 14%,var(--bg))'), edge = night ? '#2b3b47' : rc('color-mix(in oklab,var(--line) 75%,transparent)'), ink = rc('var(--ink)'), muted = rc('var(--muted)'), halo = night ? '#16212b' : rc('var(--card)'), dot = rc('var(--brand-ink)'), acc = rc('var(--accent)');
  g.setTransform(r, 0, 0, r, 0, 0); g.globalAlpha = 1; g.fillStyle = sea; g.fillRect(0, 0, w, h);
  g.setTransform(r * k, 0, 0, r * k, -x0 * k * r, -y0 * k * r); g.lineJoin = 'round'; g.lineWidth = .8 / k; g.strokeStyle = edge;
  g.fillStyle = halo; for (const o of W.land) if (vis(o)){ g.fill(o.path, 'evenodd'); g.stroke(o.path); }
  g.fillStyle = sea; for (const o of W.lakes) if (vis(o) && (o.x2 - o.x1) * k > 3){ g.fill(o.path, 'evenodd'); g.stroke(o.path); }
  for (const o of W.borders) if (vis(o)) g.stroke(o.path);
  g.setTransform(r, 0, 0, r, 0, 0);
  if (night){ paintMigration(g, X, Y, w, h, k); return; }
  const groups = mapGroups(k), taken = new Map(), cells = (b, f) => { for (let i = b[0] >> 6; i <= b[2] >> 6; i++) for (let j = b[1] >> 6; j <= b[3] >> 6; j++) if (f(i * 1e4 + j)) return true; return false; }, take = b => cells(b, c => { const t = taken.get(c); t ? t.push(b) : taken.set(c, [b]); }), sel = mp.sel && new Set(mp.sel.items), here = groups.filter(q => { const x = X(q.x), y = Y(q.y); return x > -40 && x < w + 40 && y > -40 && y < h + 40; });
  const pid1 = mapPerson(mp.key), lit = mp.lit || mp.pin, tone = lit && rc(`var(--b${lit})`), part = q => (q.bits ??= (l => [1, 2, 3, 4, 0].map(i => ofBranch(l, i).length))([...q.pids]))[lit - 1];
  if (prefs.mapMoves !== false || pid1 || lit){
    const l = lit ? descentLines(lit) : mapLines(), chosen = q => sel && q.items.some(i => sel.has(i));
    g.strokeStyle = g.fillStyle = lit ? tone : acc; g.lineCap = 'round';
    for (const {a, b, n} of l){
      const ax = X(a.x), ay = Y(a.y), bx = X(b.x), by = Y(b.y), d = Math.hypot(bx - ax, by - ay); if (d < a.r + b.r + 6 || Math.max(ax, bx) < 0 || Math.min(ax, bx) > w || Math.max(ay, by) < -d * .2 || Math.min(ay, by) > h + d * .2) continue;
      const cx = (ax + bx) / 2 + (by - ay) * .16, cy = (ay + by) / 2 - (bx - ax) * .16, t = 1 - (b.r + 3) / d, q = (p0, p1, p2, t) => (1 - t) * (1 - t) * p0 + 2 * t * (1 - t) * p1 + t * t * p2, ex = q(ax, cx, bx, t), ey = q(ay, cy, by, t), an = Math.atan2(ey - q(ay, cy, by, t - .04), ex - q(ax, cx, bx, t - .04)), lw = Math.min((pid1 || lit ? 2.2 : 1) + Math.log2(n) * .7, 6);
      g.globalAlpha = lit ? clamp(.5 + n / 12, .5, .95) : sel ? chosen(a) || chosen(b) ? .9 : .12 : pid1 ? .85 : clamp(.25 + n / 30, .3, .75); g.lineWidth = lw; g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(cx, cy, ex, ey); g.stroke();
      const s = 5 + lw * 1.4; g.beginPath(); g.moveTo(ex + Math.cos(an) * 2, ey + Math.sin(an) * 2); g.lineTo(ex - s * Math.cos(an - .45), ey - s * Math.sin(an - .45)); g.lineTo(ex - s * Math.cos(an + .45), ey - s * Math.sin(an + .45)); g.fill();
    }
  }
  const cols = prefs.mapBranches && [...[1, 2, 3, 4].map(i => rc(`var(--b${i})`)), muted];
  for (const q of here.slice().reverse()){
    const x = X(q.x), y = Y(q.y), area = q.items.every(i => i.s.how === 'area'), on = sel && q.items.some(i => sel.has(i)); q.sx = x; q.sy = y;
    if (lit){ // one branch only: how much of each circle it is, the rest a shadow
      const n = part(q), rn = Math.min(spotR(n), q.r); g.globalAlpha = n ? .22 : .12; g.beginPath(); g.arc(x, y, q.r, 0, 7); g.fillStyle = n ? tone : muted; g.fill();
      if (n){ g.globalAlpha = 1; g.beginPath(); g.arc(x, y, rn, 0, 7); g.fillStyle = area ? halo : tone; g.fill(); g.lineWidth = 1.6; g.strokeStyle = area ? tone : halo; if (area) g.setLineDash([3, 3]); g.stroke(); g.setLineDash([]); if (rn > 9){ g.font = '600 11px Figtree,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = area ? ink : '#fff'; g.fillText(n.toLocaleString(), x, y + .5); } }
      if (q === mp.hover){ g.globalAlpha = 1; g.lineWidth = 2.5; g.strokeStyle = acc; g.beginPath(); g.arc(x, y, q.r + 1.5, 0, 7); g.stroke(); } if (n) take([x - q.r, y - q.r, x + q.r, y + q.r]); continue;
    }
    if (cols){ // a ring, shared out among the branches
      const n = q.bits ??= (l => [1, 2, 3, 4, 0].map(i => ofBranch(l, i).length))([...q.pids]), sum = n.reduce((a, b) => a + b, 0), wd = q.r > 11 ? 5 : q.r * .6; let a = -Math.PI / 2; g.globalAlpha = sel && !on ? .45 : 1; g.beginPath(); g.arc(x, y, q.r + (on || q === mp.hover ? 2 : .8), 0, 7); g.fillStyle = on ? acc : halo; g.fill(); g.beginPath(); g.arc(x, y, q.r, 0, 7); g.fillStyle = halo; g.fill(); g.lineWidth = wd; g.lineCap = 'butt';
      n.forEach((c, i) => { if (!c) return; const b = a + c / sum * 2 * Math.PI; g.beginPath(); g.arc(x, y, q.r - wd / 2, a, b); g.strokeStyle = cols[i]; g.stroke(); a = b; });
      if (q.r > 11){ g.font = '600 11px Figtree,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ink; g.fillText(q.pids.size.toLocaleString(), x, y + .5); } take([x - q.r, y - q.r, x + q.r, y + q.r]); continue;
    }
    if (q.r <= 11 && !area && !on && q !== mp.hover){ const im = dotImage(q.r, r, dot, halo), n = im.width / r; g.globalAlpha = sel ? .45 : .88; g.drawImage(im, x - n / 2, y - n / 2, n, n); take([x - q.r, y - q.r, x + q.r, y + q.r]); continue; } // stamping is much faster than drawing
    g.globalAlpha = sel && !on ? .45 : area ? .95 : .88; g.beginPath(); g.arc(x, y, q.r, 0, 7); g.fillStyle = area ? halo : dot; g.fill(); g.lineWidth = on || q === mp.hover ? 3 : 1.6; g.strokeStyle = on ? acc : area ? dot : halo; if (area) g.setLineDash([3, 3]); g.stroke(); g.setLineDash([]); take([x - q.r, y - q.r, x + q.r, y + q.r]);
    if (q.r > 11){ g.globalAlpha = 1; g.font = '600 11px Figtree,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = area ? ink : halo; g.fillText(q.pids.size.toLocaleString(), x, y + .5); }
  }
  // names: places of the family first, then countries and towns to find one's way
  const free = b => !cells(b, c => taken.get(c)?.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])), text = (t, x, y, font, col, al, spots, force, ok) => { g.font = font; const tw = g.measureText(t).width; for (const [dx, dy] of spots){ const lx = x + dx - (dx < 0 ? tw : dx ? 0 : tw / 2), b = [lx - 2, y + dy - 8, lx + tw + 2, y + dy + 8]; if (!force && (!free(b) || b[0] < 0 || b[2] > w)) continue; if (ok && !ok(b)) continue; take(b); g.textAlign = 'left'; g.textBaseline = 'middle'; g.globalAlpha = al; g.lineWidth = 3.5; g.strokeStyle = halo; g.strokeText(t, lx, y + dy); g.fillStyle = col; g.fillText(t, lx, y + dy); return true; } };
  const pid = pid1, own = q => { const c = q.own ??= []; return c[lit] ??= q.items.length < 2 ? q.name : q.items.map(i => [ofBranch(i.pids.keys(), lit).length, i.s]).reduce((a, b) => b[0] > a[0] ? b : a)[1].name; }, // the place that counts most for the branch shown
    lab = (q, n = lit ? own(q) : q.name) => { return n + (pid ? ' ' + yearsText(q.items.flatMap(i => i.pids.get(pid) || []).map(e => e.y)) : ''); }, around = q => [[q.r + 5, 0], [-q.r - 5, 0], [0, q.r + 11], [0, -q.r - 11]];
  if (mp.hover && here.includes(mp.hover)) text(`${lab(mp.hover)} · ${lit ? `${part(mp.hover).toLocaleString()} of ` : ''}${plural(mp.hover.pids.size, 'person', 'people')}`, mp.hover.sx, mp.hover.sy, '600 13.5px Figtree,sans-serif', ink, 1, around(mp.hover), true);
  // the further out, the more room each name needs, so only the places with the most people keep theirs
  const names = prefs.mapNames !== false, chosen = q => !!sel && q.items.some(i => sel.has(i)), air = pid ? 0 : clamp(1.25 - k / 16, 0, 1), named = [], roomy = b => !named.some(t => b[0] - 70 * air < t[2] && b[2] + 70 * air > t[0] && b[1] - 34 * air < t[3] && b[3] + 34 * air > t[1]);
  mp.named = named; for (const q of lit ? here.filter(part).sort((a, b) => part(b) - part(a)).slice(0, 160) : [...here.filter(chosen), ...names ? here.filter(q => !chosen(q)).slice(0, 160) : []]) if (q !== mp.hover) text(lab(q, mapShort(lit ? {name: own(q)} : q)), q.sx, q.sy, '600 13px Figtree,sans-serif', ink, sel && !lit && !chosen(q) ? .55 : 1, around(q), false, b => ((!lit && chosen(q)) || roomy(b)) && named.push(Object.assign(b, {q})));
  if (k > .16 && k < 9) for (const o of W.countries){ if (o.rank > (k < .5 ? 3 : k < 1.5 ? 5 : 9)) break; const x = X(o.x), y = Y(o.y); if (x > 0 && x < w && y > 0 && y < h) text(o.name, x, y, '500 12px Figtree,sans-serif', muted, .75, [[0, 0]]); }
  if (k > 3 && names){ let n = 0; for (const o of W.cities){ if (o.pop < 6000 / k) break; const x = X(o.x), y = Y(o.y); if (x < 0 || x > w || y < 0 || y > h) continue; if (text(o.name, x, y, '400 11.5px Figtree,sans-serif', muted, .85, [[6, 0]])){ g.beginPath(); g.arc(x, y, 1.8, 0, 7); g.fillStyle = muted; g.fill(); } if (++n > 60) break; } }
  g.globalAlpha = 1;
}
function mapGo(to, ms = MOVE){ // both ends in view terms: the middle and the zoom
  cancelAnimationFrame(mp.fly); const a = {...mp.cam}, b = {...a, ...to}; b.k = clamp(b.k, MAP_MIN, MAP_MAX); if (reduced || !ms){ mp.cam = b; drawMap(); return; }
  const t0 = performance.now(), run = t => { const u = clamp((t - t0) / ms, 0, 1), e = 1 - (1 - u) ** 3, k = a.k * (b.k / a.k) ** e, f = Math.abs(b.k - a.k) < 1e-9 ? e : (1 / a.k - 1 / k) / (1 / a.k - 1 / b.k); mp.cam = {x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, k}; if (!mapOn()) return; drawMap(); if (u < 1) mp.fly = requestAnimationFrame(run); }; mp.fly = requestAnimationFrame(run);
}
export function mapFit(items = mp.items, ms, most = 16){
  if (state.page.film){ mig.follow = true; if (!mig.on) mapGo(migView(), ms); return; }
  const cv = $('#mapCv'); if (!cv || !items.length) return; let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity; for (const {s} of items){ x1 = Math.min(x1, s.x); x2 = Math.max(x2, s.x); y1 = Math.min(y1, s.y); y2 = Math.max(y2, s.y); }
  const w = cv.clientWidth, h = cv.clientHeight, card = $('#mapCard'), side = !card.hidden && w > 720 ? 340 : 0, low = !card.hidden && w <= 720 ? h * .45 : 0;
  const k = clamp(Math.min((w - side - Math.min(200, w * .3)) / (x2 - x1 || 1e-6), (h - low - 120) / (y2 - y1 || 1e-6)), MAP_MIN, x2 - x1 + y2 - y1 < .5 ? 10 : most); mapGo({x: (x1 + x2) / 2 + side / 2 / k, y: (y1 + y2) / 2 + low / 2 / k, k}, ms);
}
export function mapZoom(f, px, py, ms = 0){ const cv = $('#mapCv'), c = mp.cam, dx = (px ?? cv.clientWidth / 2) - cv.clientWidth / 2, dy = (py ?? cv.clientHeight / 2) - cv.clientHeight / 2, k = clamp(c.k * f, MAP_MIN, MAP_MAX), to = {x: c.x + dx / c.k - dx / k, y: c.y + dy / c.k - dy / k, k}; if (ms) mapGo(to, ms); else { cancelAnimationFrame(mp.fly); mp.cam = to; mapSoon(); } }
function showCard(){ mp.lit = 0; mp.litSpot = null; drawCard(); litCard(); }
function drawCard(){
  const card = $('#mapCard'); if (!card) return; card.hidden = !mp.sel; if (!mp.sel){ card.innerHTML = ''; return; }
  const close = `<button class="btn icon x" data-mapdo="close" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`;
  if (mp.sel.lost){ card.innerHTML = `${close}<h2>Not on the map</h2><p class="hint">These have no coordinates in the file, and Kindred does not know the town, region or country by name.</p><div class="mapl">${mp.sel.lost.slice(0, 200).map(k => `<button data-place="${esc(k)}"><b>${esc(k)}</b><span>${placeIndex().get(k).pids.size}</span></button>`).join('')}</div>${mp.sel.lost.length > 200 ? `<p class="hint">and ${(mp.sel.lost.length - 200).toLocaleString()} more</p>` : ''}`; return; }
  const its = mp.sel.items;
  if (its.length > 1){ card.innerHTML = `${close}<h2>${plural(its.length, 'place')} close together</h2>${branchesHTML(new Set(its.flatMap(i => [...i.pids.keys()])))}<h3>Places</h3><div class="mapl">${its.map(i => `<button data-mapsel="${esc(i.s.key)}"><b>${i.s.how === 'area' ? 'Somewhere in ' : ''}${esc(i.s.name)}</b><span>${i.pids.size}</span></button>`).join('')}</div>`; return; }
  const {s, pids} = its[0], up = placeParts(s.key).slice(1).join(', '), ppl = [...pids].map(([id, st]) => ({p: P(id), st})).sort((a, b) => (a.st[0].t ?? 9e9) - (b.st[0].t ?? 9e9)), ys = yearsText(ppl.flatMap(x => x.st.map(e => e.y))), only = s.places.length === 1 && s.places[0] === s.key;
  const how = s.how === 'file' ? '' : s.how === 'name' ? 'Found by its name; the file has no coordinates for it.' : only ? 'Only the region or country is recorded.' : `Placed roughly: the file has no coordinates for ${listJoin(s.places.slice(0, 4).map(k => k === s.key ? 'the region itself' : placeParts(k)[0]).concat(s.places.length > 4 ? [`${s.places.length - 4} more`] : []))}.`;
  const also = s.how === 'file' ? s.places.filter(k => k !== s.key) : [];
  card.innerHTML = `${close}<h2>${s.how === 'area' ? 'Somewhere in ' : ''}${esc(s.name)}</h2><p class="hint">${esc([up, plural(pids.size, 'person', 'people'), ys].filter(Boolean).join(' · '))}</p>${how ? `<p class="hint">${esc(how)}</p>` : ''}${also.length ? `<p class="hint">Also recorded as ${also.slice(0, 8).map(k => `<button class="link" data-place="${esc(k)}">${esc(k)}</button>`).join(' · ')}${also.length > 8 ? ` and ${also.length - 8} more` : ''}</p>` : ''}${branchesHTML(pids.keys())}<h3>People</h3><div class="mapl">${ppl.slice(0, 60).map(({p, st}) => `<button data-go="${esc(p.id)}"><b>${esc(p.name)}</b><small>${esc([...new Set(st.map(e => e.e.label + (e.y ? ' ' + e.y : '')))].slice(0, 4).join(', '))}</small></button>`).join('')}</div>${ppl.length > 60 ? `<p class="hint">and ${(ppl.length - 60).toLocaleString()} more</p>` : ''}<div class="pa"><button class="btn sm" data-place="${esc(s.key)}">All about ${esc(s.name)}</button>${s.how === 'area' ? '' : gmapsBtn(s.key)}</div>`;
  card.scrollTop = 0;
}
export const mapOpen = q => step(() => { mp.sel = {items: q.items}; showCard(); mapFit(q.items, undefined, MAP_MAX); }, true);
function mapSelect(q){ // a circle of several places opens up first, if that can separate them
  if (q && q.items.length > 1){ const b = minMaxXY(q.items); if (Math.max(b.w, b.h) * MAP_MAX > 60 && mp.cam.k < MAP_MAX * .7){ mapOpen(q); return; } }
  mapChoose(q ? {items: q.items} : null);
}
const minMaxXY = its => { const xs = its.map(i => i.s.x), ys = its.map(i => i.s.y); return {w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys)}; };
export const mapHit = e => { const b = $('#mapCv').getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = null, bd = 1e9; for (const q of mp.cl){ if (q.sx == null) continue; const d = Math.hypot((q.x - mp.cam.x) * mp.cam.k + b.width / 2 - x, (q.y - mp.cam.y) * mp.cam.k + b.height / 2 - y) - q.r; if (d < 5 && d < bd){ bd = d; best = q; } } return best; };

const mapSel = () => !mp.sel ? '' : mp.sel.lost ? 'lost' : mp.sel.items.map(i => i.s.key).join('\n');
export const mapSpot = () => ({sel: mapSel(), yr: mp.yr, cam: {...mp.cam}});
const lostHere = () => { const who = kinScope(); return placeFix().lost.filter(k => mapPerson(state.page?.key) || [...placeIndex().get(k).pids].some(id => who.has(id))); };
const lostSel = () => ({items: [], lost: lostHere().sort((x, y) => placeIndex().get(y).pids.size - placeIndex().get(x).pids.size)});
export const mapChoose = sel => step(() => { mp.sel = sel; showCard(); mapSoon(); }); // a place chosen, or none: something to come back to
export function mapRestore(m, ms = 0){
  const r = $('#mapYr'), keys = new Set((m.sel || '').split('\n')); if (!$('#mapCv') || state.page.film) return;
  mp.yr = m.yr != null && r ? clamp(m.yr, +r.min, +r.max) : null; if (r) r.value = mp.yr ?? r.max; mp.sel = null; mapPick();
  const its = mp.items.filter(i => keys.has(i.s.key)); mp.sel = m.sel === 'lost' ? lostSel() : its.length ? {items: its} : null; showCard();
  if (m.cam) mapGo(m.cam, ms); else if (its.length) mapGo({x: its[0].s.x, y: its[0].s.y, k: Math.max(mp.cam.k, 8)}, ms); else mapSoon();
}
export function mapNames(){ prefs.mapNames = prefs.mapNames === false; savePrefs(); $('[data-mapdo=names]')?.setAttribute('aria-pressed', prefs.mapNames); mapSoon(); }
export function mapKey(e){
  if (!$('#mapCv')) return false; if (state.page.film){ if (e.key === ' '){ e.preventDefault(); playMigration(!mig.on); return true; } if (e.key === 'Escape'){ leaveMigration(); return true; } } const s = 80 / mp.cam.k, go = {ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s]}[e.key];
  if (go){ e.preventDefault(); mp.cam.x += go[0]; mp.cam.y += go[1]; mapSoon(); return true; }
  if (e.key === '+' || e.key === '='){ mapZoom(1.6, null, null, MOVE); return true; } if (e.key === '-' || e.key === '_'){ mapZoom(1 / 1.6, null, null, MOVE); return true; } if (e.key === 'f' || e.key === 'F'){ mapFit(); return true; } if ((e.key === 'n' || e.key === 'N') && !e.ctrlKey && !e.metaKey && !e.altKey){ mapNames(); return true; }
  if (e.key === 'Escape' && mp.sel){ mapChoose(null); return true; } return false;
}

export function init() {
  {
    const over = t => { if (!mapOn()) return; const b = t.closest?.('#mapCard [data-branch],#mapLeg [data-lit]'), p = t.closest?.('#mapCard [data-mapsel]'); mapLit(b ? +(b.dataset.lit || b.dataset.branch) || 0 : 0, p ? mp.items.find(x => x.s.key === p.dataset.mapsel)?.s || null : null); };
    pageEl.addEventListener('pointerover', e => { if (e.pointerType === 'mouse' && e.target.id !== 'mapCv') over(e.target); else if (mp.lit || mp.litSpot) mapLit(0); });
    pageEl.addEventListener('pointerleave', () => { if (mapOn()) mapLit(0); });
    pageEl.addEventListener('focusin', e => { if (e.target.matches?.(':focus-visible')) over(e.target); }); pageEl.addEventListener('focusout', () => { if (mapOn()) mapLit(0); });
    pageEl.addEventListener('click', e => { const st = e.target.closest('[data-branchstats]'); if (st){ showStats(st.dataset.branchstats); return; } if (e.target.closest('[data-unpin]')){ mp.pin = mp.lit = 0; litCard(); mapSoon(); return; } const b = e.target.closest('#mapLeg [data-lit]'); if (!b) return; mp.pin = mp.pin === +b.dataset.lit ? 0 : +b.dataset.lit; mp.lit = 0; litCard(); mapSoon(); });
  }
  { // moving about: one finger or the mouse pans, two fingers or the wheel zoom
    const pts = new Map(); let moved = 0, from = null; const cv = e => e.target.id === 'mapCv';
    pageEl.addEventListener('wheel', e => { if (!cv(e)) return; e.preventDefault(); const b = e.target.getBoundingClientRect(), d = e.deltaY * (e.deltaMode ? 16 : 1); mapZoom(Math.exp(-clamp(d, -240, 240) * (e.ctrlKey ? .008 : .0018)), e.clientX - b.left, e.clientY - b.top); }, {passive: false});
    pageEl.addEventListener('pointerdown', e => { if (!cv(e) || e.button) return; e.target.setPointerCapture(e.pointerId); if (!pts.size) moved = 0; pts.set(e.pointerId, [e.clientX, e.clientY]); cancelAnimationFrame(mp.fly); });
    pageEl.addEventListener('pointermove', e => {
      if (!cv(e)) return; const p = pts.get(e.pointerId);
      if (!p){ if (e.pointerType === 'mouse'){ const q = mapHit(e); e.target.style.cursor = q ? 'pointer' : ''; if (q !== mp.hover){ mp.hover = q; mapSoon(); } } return; }
      const dx = e.clientX - p[0], dy = e.clientY - p[1], all = [...pts]; moved += Math.abs(dx) + Math.abs(dy); if (moved < 5 && pts.size < 2) return;
      if (pts.size === 2){ const o = all.find(x => x[0] !== e.pointerId)[1], b = e.target.getBoundingClientRect(), was = Math.hypot(p[0] - o[0], p[1] - o[1]), now = Math.hypot(e.clientX - o[0], e.clientY - o[1]); if (was > 10) mapZoom(now / was, (e.clientX + o[0]) / 2 - b.left, (e.clientY + o[1]) / 2 - b.top); }
      const n = pts.size; mp.cam.x -= dx / n / mp.cam.k; mp.cam.y -= dy / n / mp.cam.k; pts.set(e.pointerId, [e.clientX, e.clientY]); mapSoon();
    });
    const up = e => { if (!pts.delete(e.pointerId) || pts.size || e.type !== 'pointerup' || moved >= 5 || !mapOn()) return; if (state.page.film){ playMigration(!mig.on); return; } mapSelect(mapHit(e)); }; for (const t of ['pointerup', 'pointercancel']) pageEl.addEventListener(t, up);
    pageEl.addEventListener('dblclick', e => { if (cv(e) && !mapHit(e)){ const b = e.target.getBoundingClientRect(); mapZoom(2, e.clientX - b.left, e.clientY - b.top, MOVE); } });
    pageEl.addEventListener('pointerout', e => { if (cv(e) && mp.hover){ mp.hover = null; mapSoon(); } });
  }
  pageEl.addEventListener('click', async e => {
    const s = e.target.closest('[data-mapsel]'), b = e.target.closest('[data-mapdo]');
    if (s){ mapChoose({items: mp.items.filter(i => i.s.key === s.dataset.mapsel)}); return; } if (!b) return; const a = b.dataset.mapdo;
    if (a === 'in' || a === 'out') mapZoom(a === 'in' ? 1.6 : 1 / 1.6, null, null, MOVE); else if (a === 'fit') mapFit();
    else if (a === 'close') mapChoose(null);
    else if (a === 'lost') mapChoose(lostSel());
    else if (a === 'moves'){ prefs.mapMoves = prefs.mapMoves === false; savePrefs(); b.setAttribute('aria-pressed', prefs.mapMoves); mapSoon(); }
    else if (a === 'names') mapNames();
    else if (a === 'film') openMigration();
    else if (a === 'branches'){ prefs.mapBranches = !prefs.mapBranches; savePrefs(); b.setAttribute('aria-pressed', prefs.mapBranches); $('#mapLeg').hidden = !prefs.mapBranches; if (!prefs.mapBranches) mp.pin = 0; litCard(); mapSoon(); }
    else if (a === 'all') step(() => { mp.yr = null; $('#mapYr').value = $('#mapYr').max; mapPick(); showCard(); mapSoon(); });
    else if (a === 'png'){
      const on = $('#mapCv'), c = document.createElement('canvas'), w = on.clientWidth, h = on.clientHeight, r = Math.min(4, 8000 / Math.max(w, h)); c.width = Math.round(w * r); c.height = Math.round(h * r); const hv = mp.hover; mp.hover = null; paintMap(c.getContext('2d'), w, h, r); mp.hover = hv;
      const blob = await new Promise(ok => c.toBlob(ok, 'image/png')); if (blob && await download(blob, 'Map.png')) toast('Map saved');
    }
  });
  pageEl.addEventListener('input', e => { if (e.target.id === 'migAt'){ const y = +e.target.value; playMigration(false); mig.year = y; mig.tail = mig.year >= migration().y1 ? 1 : 0; mig.follow = true; if (!reduced) mp.cam = migView(); migSay(); mapSoon(); } if (e.target.id === 'mapYr'){ mp.yr = +e.target.value; mapPick(); showCard(); mapSoon(); } });
  pageEl.addEventListener('change', e => { if (e.target.id === 'mapYr') step(() => {}); }); // letting go of the slider is the step, not every year on the way
}
