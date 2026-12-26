import { D, P } from '../data/relations.js';
import { $, clamp, esc, fanLayer, pageEl, prefs, savePrefs, state } from '../ui/dom.js';
import { animateCam, dragDist } from '../charts/camera.js';
import { ctx } from '../charts/surface.js';
import { branchOf, chainOf, slotTree } from '../charts/slots.js';
import { PED, pedState } from '../charts/pedigree.js';
import { FAN_MAX, FF, fanDepth, fanSegs, polar } from '../charts/fan.js';
import { step } from '../ui/steps.js';
import { copyExp, render, reroot, setView } from '../ui/navigation.js';
import { bloodLabel } from '../data/kinship.js';
import { applyHL, fitPids, openPath } from '../charts/highlights.js';
import { byYear, catColor } from '../charts/lenses.js';
import { genName } from './checks.js';
import { listJoin, numw, plink } from '../data/story.js';
import { rc } from '../charts/minimap.js';
import { homeSlots, pct } from './lines.js';
import { firstName, plural } from './pages.js';
import { fcard } from './profile.js';
import { branchBits, branchInfo } from './browse.js';
import { median } from './patterns.js';
import { pageFrame } from './book.js';

/* =====================================================================
   Where lines meet — ancestors who appear more than once (pedigree collapse), and how the branches are tied together.
   A loop: two lines go up from the parents of one person (m) and arrive at the same couple or ancestor (tops).
   a, b: the slots of the two lines, from the top down to m's parents
   ===================================================================== */
let meetMemo = null, meetSel = null;
export function meetsOf(root){
  if (meetMemo?.D === D && meetMemo.root === root) return meetMemo;
  const {gens} = slotTree(root, PED.max), at = new Map(), found = new Map();
  for (const s of gens.slice(1).flat()) at.has(s.pid) ? at.get(s.pid).push(s) : at.set(s.pid, [s]);
  for (const [pid, all] of at){
    if (all.length < 2 || new Set(all.map(s => s.kid.pid)).size < 2) continue; // only where two lines arrive, not everyone above
    const l = all.slice(0, 24);
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length && found.size < 400; j++){
      if (l[i].kid.pid === l[j].kid.pid) continue;
      const a = [], b = []; let x = l[i], y = l[j]; while (x !== y){ if (x.g >= y.g){ a.push(x); x = x.kid; } else { b.push(y); y = y.kid; } }
      if (!a.length || !b.length) continue; // someone recorded as their own ancestor
      const on = new Set(a.slice(1).map(s => s.pid)); if (b.slice(1).some(s => on.has(s.pid))) continue; // they had met before
      const key = [x.pid, ...a.slice(1).map(s => s.pid), '', ...b.slice(1).map(s => s.pid)].join('|'), had = found.get(key);
      if (had){ if (!had.tops.includes(pid)){ had.tops.push(pid); had.ta.push(l[i]); had.tb.push(l[j]); } } else found.set(key, {key, m: x, tops: [pid], ta: [l[i]], tb: [l[j]], a, b, deep: Math.max(l[i].g, l[j].g), ba: branchOf(a[0]), bb: branchOf(b[0])});
    }
  }
  const loops = [...found.values()].sort((x, y) => (x.m.g > 1) - (y.m.g > 1) || x.deep - y.deep || x.m.g - y.m.g); loops.forEach((l, i) => { l.no = i + 1; l.c = catColor(i); l.cross = l.m.g < 2; });
  return meetMemo = {D, root, loops, gens, at};
}
const meetKin = l => bloodLabel(l.a.length, l.b.length, P(l.a.at(-1).pid).sex, l.tops.length < 2); // what one parent was to the other through this loop
export const meetTops = l => listJoin(l.tops.map(id => P(id).name));
/* The loops as curves. pos(slot, top): where someone is, or null; bend(p, q): the curve between two such places; tie(p, q): the two places of the same couple */
function meetPaths(loops, pos, bend, tie){
  const out = []; for (const l of loops){
    const pa = pos(l.ta), pb = pos(l.tb), m = pos([l.m]); if (!pa || !pb || !m) continue;
    const run = (line, top) => { let p = top, d = ''; for (const s of [...line.slice(1), l.m]){ const q = s === l.m ? m : pos([s]); if (!q) return null; d += bend(p, q); p = q; } return d; }, a = run(l.a, pa), b = run(l.b, pb);
    if (a != null && b != null) out.push({l, d: a + b, tie: tie(pa, pb), ends: [pa, pb]});
  } return out;
}
export const meetSVG = (paths, xy, size = 1) => paths.map(({l, d, tie, ends}) => `<g class="mt${meetSel ? meetSel === l.key ? ' on' : ' off' : ''}" data-meetgo="${l.no}" style="--c:${l.c}"><path class="h" d="${d}"/><path d="${d}"/><path class="t" d="${tie}"/>${ends.map(p => { const [x, y] = xy(p); return `<circle cx="${x}" cy="${y}" r="${11 * size}"/><text x="${x}" y="${y + 4 * size}" text-anchor="middle" style="font-size:${12 * size}px">${l.no}</text>`; }).join('')}</g>`).join('');
// round charts: places are [radius, angle]
const roundBend = (p, q) => { const rm = (p[0] + q[0]) / 2; return `M${polar(...p)}C${polar(rm, p[1])} ${polar(rm, q[1])} ${polar(...q)}`; };
const roundTie = out => (p, q) => { let d = ''; const n = 40; for (let i = 0; i <= n; i++) d += (i ? 'L' : 'M') + polar(p[0] + (q[0] - p[0]) * i / n + (i && i < n ? out : 0), p[1] + (q[1] - p[1]) * i / n); return d; };
const roundPos = (by, R) => ss => { const l = ss.map(s => s.g ? by.get(s.n) : {t1: 0, t2: 0, g: 0}); if (l.some(x => !x)) return null; const g = l[0].g, r = g ? (R[g - 1] + R[g]) / 2 : 0; return [r, l.length > 1 ? (Math.min(...l.map(x => x.t1)) + Math.max(...l.map(x => x.t2))) / 2 : (l[0].t1 + l[0].t2) / 2]; };
export function fanMeets(root, segs, R){ // drawn over the fan chart
  const loops = meetsOf(root).loops; if (prefs.fanMeet === false || !loops.length) return '';
  const by = new Map(segs.filter(s => s.pid && !s.down).map(s => [s.n, s])); return meetSVG(meetPaths(loops.slice(0, 40), roundPos(by, R), roundBend, roundTie(44)), p => polar(...p), 1.3);
}
export function pedMeets(X, Y){ // the same for the pedigree: along the left edge of each block, a little below the name
  const loops = meetsOf(state.root).loops; if (prefs.fanMeet === false || !loops.length) return [];
  const by = pedState.nos ??= new Map(pedState.gens.flat().map(s => [s.n, s]));
  const pos = ss => { const l = ss.map(s => by.get(s.n)); if (l.some(x => !x)) return null; const y1 = Math.min(...l.map(s => Y(s.y))), y2 = Math.max(...l.map(s => Y(s.y + s.rows))); return [X(l[0].g), (y1 + y2) / 2 + (l.length > 1 ? 0 : Math.min((y2 - y1) / 2 - 2, 16))]; };
  return meetPaths(loops.slice(0, 40), pos, (p, q) => { const x = (p[0] + q[0]) / 2; return `M${p}C${x},${p[1]} ${x},${q[1]} ${q}`; }, (p, q) => { const x = Math.max(p[0], q[0]) + X(1) - X(0); return `M${p}H${x - 24}C${x + 26},${p[1]} ${x + 26},${q[1]} ${x - 24},${q[1]}H${q[0]}`; });
}
export function drawPedMeets(X, Y, w, h){
  for (const {l, d, tie, ends} of pedMeets(X, Y)){
    const ys = [...l.a, ...l.b, l.m].map(s => Y(pedState.nos.get(s.n).y)); if (Math.max(...ys) < -400 || Math.min(...ys) > h + 400) continue;
    const c = rc(l.c), off = meetSel && meetSel !== l.key, path = new Path2D(d); ctx.globalAlpha = off ? .25 : 1; ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = rc('var(--card)'); ctx.lineWidth = 6; ctx.stroke(path); ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.stroke(path);
    ctx.setLineDash([5, 5]); ctx.lineWidth = 2; ctx.stroke(new Path2D(tie)); ctx.setLineDash([]);
    for (const [x, y] of ends){ ctx.beginPath(); ctx.arc(x, y, 10, 0, 7); ctx.fillStyle = c; ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = `700 11px ${FF}`; ctx.textAlign = 'center'; ctx.fillText(l.no, x, y + .5); } ctx.textAlign = 'left';
  } ctx.globalAlpha = 1;
}
const meetSeen = () => { const all = meetsOf(state.root).loops, G = prefs.view === 'fan' ? fanDepth() : PED.max; return {all: all.length, now: all.filter(l => l.deep <= G).length, first: Math.min(...all.map(l => l.deep))}; };
export function showMeetBtn(){ // the switch in the bars of fan chart and pedigree; hidden where no lines meet
  if (prefs.view !== 'fan' && prefs.view !== 'ped') return; const m = meetSeen();
  for (const b of document.querySelectorAll('[data-meets]')){ b.hidden = !m.all; b.setAttribute('aria-pressed', prefs.fanMeet !== false && m.now > 0); b.querySelector('i').textContent = m.now < m.all ? `${m.now}/${m.all}` : m.all; b.title = m.now ? 'Show where two lines arrive at the same ancestors' : `The nearest is ${m.first} generations back: press to open the chart that far`; }
}

function meetIn(view, l){ // one loop in a chart, the others faint
  step(() => {
    state.page = null; if (prefs.view !== view) setView(view); if (state.root !== state.home) reroot(state.home); prefs.fanMeet = true; meetSel = l.key;
    if (view === 'fan'){ prefs.fanGens = Math.max(prefs.fanGens, Math.min(FAN_MAX, l.deep)); savePrefs(); render({refit: true}); return; }
    savePrefs(); if (view === 'ped'){ render({fit: true}); return; }
    const A = [...chainOf(l.m), ...l.a.map(s => s.pid).reverse()], B = [...chainOf(l.m), ...l.b.map(s => s.pid).reverse()], pairs = p => p.slice(1).map((v, i) => [p[i], v]); state.exp = openPath(B, openPath(A, copyExp())); render({anchor: state.root});
    const pids = new Set([...A, ...B, ...l.tops]); state.hl = {pids, pairs: [...pairs(A), ...pairs(B)], label: `Two lines to ${meetTops(l)}`}; applyHL(); const to = fitPids([...pids]); if (to) animateCam(to);
  });
}
export const meetNo = id => meetsOf(state.home).loops.find(l => l.tops.includes(id) || [...l.a, ...l.b].some(s => s.pid === id))?.no || 0;
export function openMeets(no){ if (!D) return; step(() => { state.page = {k: 'meet'}; }); if (no) $('#meet' + no)?.scrollIntoView({block: 'start'}); }

// couples of two blood relatives of the home person who are not both ancestors: brothers, sisters and cousins who married across
const tieCouples = () => { const by = homeSlots().by; return [...D.families.values()].filter(f => f.husb && f.wife && !(by.has(f.husb) && by.has(f.wife)) && branchBits(f.husb) && branchBits(f.wife)).map(f => ({f, a: branchBits(f.husb), b: branchBits(f.wife), y: f.marriage?.date?.y || null})).sort((x, y) => !!(x.a & x.b) - !!(y.a & y.b) || (x.y || 9999) - (y.y || 9999)); };
function meetFigure(m){ // every known ancestor as a tree seen from above, the loops on top
  const G = Math.min(FAN_MAX, m.gens.length - 1), R = [14]; for (let g = 1; g <= G; g++) R[g] = R[g - 1] + 34; const span = 300 * Math.PI / 180, segs = fanSegs(m.root, G, -span / 2, span, true).filter(s => s.pid), by = new Map(segs.map(s => [s.n, s])), pos = roundPos(by, R), thin = new Map(), info = branchInfo(), mid = g => (R[g - 1] + R[g]) / 2;
  for (const s of segs) if ((s.t2 - s.t1) * R[s.g] > .4){ const k = `${branchOf(s)} ${s.g}`; thin.set(k, (thin.get(k) || '') + roundBend(pos([s]), pos([s.kid]))); }
  const shown = m.loops.slice(0, 40), xr = R[G] + 34, yb = Math.max(40, -R[G] * Math.cos(span / 2) + 30), was = meetSel; meetSel = null; const html = meetSVG(meetPaths(shown, pos, roundBend, roundTie(20)), p => polar(...p), 1.25); meetSel = was;
  // rings with the middle year of birth, in the gap at the bottom
  const rings = m.gens.slice(1, G + 1).map((gen, k) => { const g = k + 1, ys = gen.map(s => byYear(P(s.pid))).filter(Boolean), [x1, y1] = polar(mid(g), -span / 2), [x2, y2] = polar(mid(g), span / 2), y = ys.length ? median(ys) : 0; return `<path d="M${x1},${y1}A${mid(g)},${mid(g)} 0 1 1 ${x2},${y2}"/>${y && g > 1 && (g % 2 === 0 || G < 9) ? `<text x="0" y="${mid(g) + 5}" text-anchor="middle">${y}</text>` : ''}`; }).join('');
  const names = segs.filter(s => s.g === 2).map(s => { const t = (s.t1 + s.t2) / 2, [x, y] = polar(R[G] + 8, t), c = Math.sin(t); return `<text x="${clamp(x, -xr + 6, xr - 6)}" y="${y}" text-anchor="${c < -.35 ? 'start' : c > .35 ? 'end' : 'middle'}" style="fill:var(--b${branchOf(s)})">${esc(info[branchOf(s) - 1].name)}</text>`; }).join('');
  return `<figure class="mt-f"><svg viewBox="${-xr} ${-xr} ${2 * xr} ${xr + Math.max(yb, mid(G) + 24)}" role="img" aria-label="All known ancestors as lines, with the lines that meet drawn thick"><g class="rings">${rings}</g><g class="thin">${[...thin].map(([k, d]) => { const [b, g] = k.split(' '); return `<path d="${d}" style="stroke:var(--b${b});stroke-width:${Math.max(1, 5.5 - g * .55).toFixed(1)}"/>`; }).join('')}</g><g class="who">${names}</g>${html}<circle class="me" r="17"/><text class="me" y="5" text-anchor="middle">${esc(firstName(P(m.root))[0])}</text></svg>
    <div class="mt-k">${shown.map(l => `<button data-meetgo="${l.no}" style="--c:${l.c}"><b>${l.no}</b><span>${esc(meetTops(l))}<small>${l.cross && l.ba !== l.bb ? [l.ba, l.bb].map(i => `<i style="--c:var(--b${i})"></i>${esc(info[i - 1].name.split(' ').pop())}`).join(' and ') : l.ba ? `<i style="--c:var(--b${l.ba})"></i>within ${esc(info[l.ba - 1].name.split(' ').pop())}` : ''}, ${plural(l.deep, 'generation')} back</small></span></button>`).join('')}</div>
    <figcaption>${esc(P(m.root).name)} is in the middle, each ring is a generation with its usual year of birth. Branches are the known ancestors; a thick loop leads up two ways to the same ancestors, and the dashed line joins the two places where they stand. Point at a loop to see it alone, click it to read about it.</figcaption></figure>`;
}

function meetCard(l){
  const info = branchInfo(), pa = P(l.a.at(-1).pid), pb = P(l.b.at(-1).pid), m = P(l.m.pid), kin = meetKin(l), dot = i => `<span class="mt-d" style="--c:var(--b${i})"><i></i>${esc(info[i - 1].name)}</span>`;
  const col = line => { const ids = line.slice(1).map(s => s.pid); return `<div>${ids.length ? ids.map(id => fcard(P(id))).join('') : '<p class="hint">directly</p>'}</div>`; }, same = pa.id === l.tops[0] || pb.id === l.tops[0];
  return `<section class="mt-c" id="meet${l.no}" style="--c:${l.c}"><h3><b>${l.no}</b>${esc(meetTops(l))}</h3><p>${l.cross && l.ba !== l.bb ? `${dot(l.ba)} and ${dot(l.bb)} meet here. ` : `Within ${l.ba ? dot(l.ba) : 'the family'}. `}${same ? '' : `${plink(pa)} was the ${esc(kin)} of ${plink(pb)}; `}${esc(m.name)} descends from ${l.tops.length > 1 ? 'this couple' : esc(firstName(P(l.tops[0])))} on both sides.</p>
    <div class="mt-g"><div class="mt-t">${l.tops.map(id => fcard(P(id))).join('')}</div><u></u>${col(l.a)}${col(l.b)}<u class="z"></u><div class="mt-t">${fcard(m, l.m.g ? `${genName(l.m.g).toLowerCase().replace(/s$/, '')} of ${firstName(P(state.home))}` : 'Home person')}</div></div>
    <div class="pa">${l.deep <= FAN_MAX ? `<button class="btn sm" data-meetin="fan:${l.no}">In the fan chart</button>` : ''}<button class="btn sm" data-meetin="ped:${l.no}">In the pedigree</button><button class="btn sm" data-meetin="tree:${l.no}">In the tree</button></div></section>`;
}
export function meetHTML(){
  const m = meetsOf(state.home), hp = P(state.home), nm = esc(firstName(hp)), places = m.gens.slice(1).flat().length, ties = tieCouples(), info = branchInfo(), bn = bits => listJoin(info.filter(b => bits & 1 << b.i - 1).map(b => b.name)), cross = m.loops.filter(l => l.cross), inner = m.loops.filter(l => !l.cross), max = 60;
  const rows = m.gens.map((gen, g) => ({g, n: gen.length, d: new Set(gen.map(s => s.pid)).size})).filter(r => r.g && r.n > r.d), list = (title, hint, l) => l.length ? `<h2>${title}</h2><p class="hint">${hint}</p><div class="mt-l">${l.slice(0, max).map(meetCard).join('')}</div>${l.length > max ? `<p class="hint">and ${(l.length - max).toLocaleString()} more</p>` : ''}` : '';
  return pageFrame('Where lines meet', `<div class="wrap body"><h1>Where lines meet</h1><p class="lead">${m.loops.length ? `${nm}’s known ancestors fill ${places.toLocaleString()} places in the tree, but they are only ${m.at.size.toLocaleString()} different people: in ${plural(m.loops.length, 'case')}, two lines lead to the same ancestors${cross.length ? `, ${cross.length === m.loops.length ? 'always' : `${numw(cross.length)} of them`} linking different branches` : ''}.` : `No ancestor of ${esc(hp.name)} appears twice in this file: the known lines never meet.`}</p>
    ${m.loops.length ? meetFigure(m) : ''}${list('Between branches', `Ancestors shared by two of ${nm}’s four grandparents.`, cross)}${list('Within a branch', 'Relatives who married, usually without knowing it when it was this far back.', inner)}
    ${ties.length ? `<h2>Marriages that tie branches together</h2><p class="hint">Couples in which both were relatives of ${nm} by blood, though not both ancestors.</p><div class="rows">${ties.slice(0, 200).map(({f, a, b, y}) => { const h = P(f.husb), w = P(f.wife); return `<div class="mt-r"><div>${plink(h)}<small>${esc(bn(a))}</small></div><div>${plink(w)}<small>${esc(bn(b))}</small></div><span>${y || ''}</span></div>`; }).join('')}</div>` : ''}
    ${rows.length ? `<h2>Generation by generation</h2><p class="hint">Where the number of different people is smaller than the number of places they fill. This is called pedigree collapse (German: Ahnenschwund).</p><div class="mt-n">${rows.map(r => `<span>${genName(r.g)}</span><b>${r.n.toLocaleString()} places</b><b>${r.d.toLocaleString()} people</b><span>${pct(1 - r.d / r.n)} fewer</span>`).join('')}</div>` : ''}</div>`);
}

export function init() {
  for (const b of document.querySelectorAll('[data-meets]')) b.onclick = () => {
    const m = meetSeen(), on = b.getAttribute('aria-pressed') !== 'true'; prefs.fanMeet = on; meetSel = null; if (on && prefs.view === 'fan' && !m.now) prefs.fanGens = Math.min(FAN_MAX, m.first); savePrefs(); render(on && !m.now ? {refit: true} : {});
  };
  document.addEventListener('click', e => { const g = e.target.closest('[data-meetgo]'); if (g && !(fanLayer.contains(g) && dragDist > 5)) openMeets(+g.dataset.meetgo || 0); });
  pageEl.addEventListener('pointerover', e => { const f = pageEl.querySelector('.mt-f'); if (!f) return; const no = e.target.closest('.mt-f [data-meetgo]')?.dataset.meetgo; f.classList.toggle('one', !!no); for (const g of f.querySelectorAll('[data-meetgo]')) g.classList.toggle('lit', g.dataset.meetgo === no); });
  pageEl.addEventListener('click', e => { const b = e.target.closest('[data-meetin]'); if (!b) return; const [v, no] = b.dataset.meetin.split(':'); meetIn(v, meetsOf(state.home).loops[no - 1]); });
}
