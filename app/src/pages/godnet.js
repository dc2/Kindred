import { D, F, P, fatherOf, motherOf, spouseIn } from '../data/relations.js';
import { clamp, state } from '../ui/dom.js';
import { step } from '../ui/steps.js';
import { birthOf, memo, stayPut } from './pages.js';

/* =====================================================================
   Godparent network: who was asked to stand godparent for whom
   Two pictures: the whole file by surname, and one person with everyone around them.
   A name without a link stays a name: it is never matched to a person or family.
   ===================================================================== */
const surOf = (name) => { const w = name.replace(/\(.*?\)|[/"“”„]/g, ' ').replace(/,.*| (geb|née|nee)\b.*/i, '').trim().split(/\s+/); return w.length > 1 && /^\p{Lu}[\p{L}'-]{2,}$/u.test(w.at(-1)) ? w.at(-1) : ''; };
// every contact at a christening: child (or only its name), its parents, godparent (or only the name)
export const contacts = () => memo('contacts', () => {
  const out = [], add = (g, child, name, parents, sur) => { const who = g.id ? P(g.id) : null, sure = !g.maybe; out.push({ g, child, name, parents: parents.filter(Boolean), sur, who, god: who?.name || g.name, gsur: who ? who.surname : surOf(g.name), date: g.date || (child && birthOf(child)) || null, sure }); };
  for (const p of D.people.values()){
    for (const g of p.gods) add(g, p, p.name, [fatherOf(p), motherOf(p)], p.surname);
    for (const e of p.events) for (const g of e.gods) add(g, null, e.value, [p], p.surname);
  }
  for (const f of D.families.values()) for (const e of f.events) for (const g of e.gods) add(g, null, e.value, [f.husb, f.wife].map(id => id && P(id)), f.husb ? P(f.husb).surname : '');
  return out.sort((a, b) => (a.date?.y ?? 9999) - (b.date?.y ?? 9999));
});
export const contactsOf = id => { const home = new Set([id, ...P(id).fams.map(f => spouseIn(F(f), id))]); return contacts().filter(x => x.child?.id === id || home.has(x.who?.id) || x.parents.some(p => p.id === id)); };

// Two surnames are joined only by two contacts or by a godparent who is linked: one shared name says nothing.
const SHOWN = 70;
export const nameNet = () => memo('nameNet', () => {
  const ties = new Map();
  for (const x of contacts()){
    if (!x.sure || !x.sur || !x.gsur || x.sur === x.gsur) continue;
    const [a, b] = [x.sur, x.gsur].sort(), k = a + '\n' + b, e = ties.get(k) || ties.set(k, { a, b, ab: 0, ba: 0, linked: false, list: [] }).get(k);
    e[x.sur === a ? 'ab' : 'ba']++; e.linked ||= !!x.who; e.list.push(x);
  }
  let edges = [...ties.values()].filter(e => e.list.length > 1 || e.linked); const sum = new Map();
  for (const e of edges) for (const s of [e.a, e.b]) sum.set(s, (sum.get(s) || 0) + e.list.length);
  const names = [...sum].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)), keep = new Set(names.slice(0, SHOWN).map(n => n[0]));
  edges = edges.filter(e => keep.has(e.a) && keep.has(e.b));
  const tied = new Set(edges.flatMap(e => [e.a, e.b])), nodes = names.filter(n => tied.has(n[0])).map(([name, n]) => ({ name, n, r: 5 + 2.2 * Math.sqrt(n) })), at = new Map(nodes.map(n => [n.name, n]));
  settle(nodes, edges.map(e => [at.get(e.a), at.get(e.b)]));
  return { nodes, edges, at, left: names.length - nodes.length };
});
// places are worked out once, always the same, before anything is drawn: nothing moves on the page
const W = 1000, H = 640;
function settle(nodes, links){
  nodes.forEach((n, i) => { const t = i * 2.4, d = 26 * Math.sqrt(i); n.x = d * Math.cos(t) * 1.5; n.y = d * Math.sin(t); });
  for (let k = 0; k < 400; k++){
    const heat = 14 * (1 - k / 400) + .5; for (const n of nodes) n.fx = -n.x * .012, n.fy = -n.y * .03;
    for (let i = 0; i < nodes.length; i++) for (let j = 0; j < i; j++){ const a = nodes[i], b = nodes[j], dx = (a.x - b.x) / 1.4, dy = a.y - b.y, d2 = dx * dx + dy * dy + .01, f = 9000 / d2; a.fx += dx * f; a.fy += dy * f; b.fx -= dx * f; b.fy -= dy * f; }
    for (const [a, b] of links){ const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, f = .09 * (d - 60) / d; a.fx += dx * f; a.fy += dy * f; b.fx -= dx * f; b.fy -= dy * f; }
    for (const n of nodes){ const d = Math.hypot(n.fx, n.fy) || 1, m = Math.min(heat, d) / d; n.x += n.fx * m; n.y += n.fy * m; }
  }
  const box = (v, pad, size) => { const lo = Math.min(...nodes.map(n => n[v])), hi = Math.max(...nodes.map(n => n[v])), s = Math.min(1.6, (size - 2 * pad) / (hi - lo || 1)); for (const n of nodes) n[v] = size / 2 + (n[v] - (lo + hi) / 2) * s; };
  if (!nodes.length) return; box('x', 70, W); box('y', 36, H);
  // names lie under the circles and need their width
  for (let k = 0; k < 200; k++) for (let i = 0; i < nodes.length; i++) for (let j = 0; j < i; j++){
    const a = nodes[i], b = nodes[j], ox = (a.name.length + b.name.length) * 3.6 + 8 - Math.abs(a.x - b.x), oy = a.r + b.r + 20 - Math.abs(a.y - b.y); if (ox <= 0 || oy <= 0) continue;
    if (ox < oy){ const s = Math.sign(a.x - b.x || 1) * ox / 2; a.x += s; b.x -= s; } else { const s = Math.sign(a.y - b.y || 1) * oy / 2; a.y += s; b.y -= s; }
    for (const n of [a, b]){ n.x = clamp(n.x, 60, W - 60); n.y = clamp(n.y, 24, H - 34); }
  }
}
export const NET_BOX = `0 0 ${W} ${H}`;

/* One person in the middle, the children christened on the inner ring, whoever they are tied to on the outer one.
   Everyone linked appears once, however many lines lead there; whoever is tied both ways is marked. */
export function starNet(id){
  const list = contactsOf(id), ring = new Map(), outer = new Map(), lines = [];
  const kid = x => { const k = x.child?.id || `${x.name}\n${x.date?.text}`; return ring.get(k) || ring.set(k, { k, name: x.name, p: x.child, sure: x.sure, leaves: [], x: 0, y: 0 }).get(k); };
  const leaf = (who, name, from) => { const k = who?.id || `${name}\n${outer.size}`; let n = outer.get(k); if (!n){ outer.set(k, n = { k, who, name: who?.name || name, ways: new Set() }); from.leaves.push(n); } return n; };
  const self = { k: 'self', leaves: [] }, mine = [], own = [], stood = [];
  for (const x of list) (x.child?.id === id ? own : x.parents.some(p => p.id === id) ? mine : stood).push(x);
  for (const x of mine){ const c = kid(x), n = leaf(x.who, x.god, c); n.ways.add('in'); c.ours = true; lines.push({ from: c, to: n, x }); }
  for (const x of own){ const n = leaf(x.who, x.god, self); n.ways.add('own'); lines.push({ from: self, to: n, x }); }
  for (const x of stood){ const c = kid(x); c.by = x.who.id === id ? null : x.who; c.x0 = x; for (const p of x.parents){ const n = leaf(p, '', c); n.ways.add('out'); if (!lines.some(l => l.from === c && l.to === n)) lines.push({ from: c, to: n }); } }
  const inner = [...ring.values()], groups = [...inner.filter(c => c.ours), ...own.length ? [self] : [], ...inner.filter(c => !c.ours)], slots = groups.reduce((s, c) => s + Math.max(1, c.leaves.length) + .6, 0);
  const R = Math.max(190, slots * 23 / (2 * Math.PI)), r = R * .52; let a = -Math.PI / 2 - (groups[0]?.ours ? Math.PI * .5 : 0);
  const put = (n, t, d) => { n.t = t; n.x = d * Math.cos(t); n.y = d * Math.sin(t); };
  for (const c of groups){
    c.leaves.sort((p, q) => surOf(p.name) < surOf(q.name) ? -1 : 1); const n = Math.max(1, c.leaves.length), one = 2 * Math.PI / slots;
    c.leaves.forEach((l, i) => put(l, a + one * (i + .8), R)); if (c !== self) put(c, a + one * (n / 2 + .3), r); else put(c, 0, 0); a += one * (n + .6);
  }
  const back = new Map(); for (const x of [...mine, ...own]) if (x.gsur) back.set(x.gsur, (back.get(x.gsur) || 0) + 1);
  // the picture is as large as what is in it
  const pts = [[-40, -40], [40, 40], ...inner.map(c => [c.x, c.y - 24]), ...[...outer.values()].flatMap(n => { const l = Math.min(27, n.name.length) * 6.6 + 16; return [[n.x, n.y], [n.x + l * Math.cos(n.t), n.y + l * Math.sin(n.t)]]; })];
  const [x1, x2, y1, y2] = [0, 1].flatMap(i => [Math.min(...pts.map(p => p[i])) - 14, Math.max(...pts.map(p => p[i])) + 14]);
  return { box: [x1, y1, x2 - x1, y2 - y1], list, inner, outer: [...outer.values()], lines, R, both: [...outer.values()].filter(n => n.ways.has('in') && n.ways.has('out')), back: [...back].filter(b => b[1] > 1).sort((p, q) => q[1] - p[1]) };
}
export const busiest = () => memo('godBusy', () => { const n = new Map(); for (const x of contacts()) for (const p of [x.who, ...x.parents]) if (p) n.set(p, (n.get(p) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1]).slice(0, 12); });

export function openGodNet(id = null, key = null){ if (!D) return; const page = { k: 'god', id, key }; if (state.page?.k === 'god') stayPut(() => { state.page = page; }); else step(() => { state.page = page; }); }

export function init(){
  document.addEventListener('click', e => {
    const n = e.target.closest('[data-godnet]'); if (n){ openGodNet(n.dataset.godnet || null); return; }
    const s = e.target.closest('[data-godname]'); if (s) openGodNet(null, s.dataset.godname === state.page?.key ? null : s.dataset.godname);
  });
}
