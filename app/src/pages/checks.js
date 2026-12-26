import { MN, ageBetween, norm } from '../data/gedcom.js';
import { D, F, P, hasParents, lifespan, parentFamily, shortPlace } from '../data/relations.js';
import { dlg, esc, state } from '../ui/dom.js';
import { avatar } from '../ui/photos.js';
import { slotTree } from '../charts/slots.js';
import { PED } from '../charts/pedigree.js';
import { goTo } from '../ui/navigation.js';
import { bars, openDialog } from '../ui/dialogs.js';
import { ancestorsDist, bloodLabel } from '../data/kinship.js';
import { byYear, catColor, countryOf } from '../charts/lenses.js';

/* =====================================================================
   Research checks
   ===================================================================== */
function researchChecks(){
  const NOW = new Date().getFullYear(), odd = [];
  const push = (p, msg) => odd.push({p, msg});
  for (const p of D.people.values()){
    const bd = p.birth?.date || p.birthAlt?.date, dd = p.death?.date || p.deathAlt?.date;
    if (bd && dd && bd.sort != null && dd.sort != null && bd.qual !== 'before' && dd.qual !== 'after' && dd.sort < bd.sort) push(p, 'Death date is before the birth date');
    const age = ageBetween(bd, dd); if (age && age.y > 110) push(p, `Lived ${age.y} years`);
    if (bd?.y && bd.y > NOW) push(p, 'Birth date is in the future');
    const f = parentFamily(p);
    if (f && bd?.y) for (const [pid, w] of [[f.husb, 'father'], [f.wife, 'mother']]){
      if (!pid) continue;
      const par = P(pid), pb = byYear(par);
      if (pb){
        const d = bd.y - pb;
        if (d < 0) push(p, `Born before ${w} ${par.name} was born`);
        else if (d < 13) push(p, `Born when ${w} ${par.name} was ${d}`);
        else if (w === 'mother' && d > 55) push(p, `Born when mother ${par.name} was ${d}`);
        else if (w === 'father' && d > 80) push(p, `Born when father ${par.name} was ${d}`);
      }
      const pd = par.death?.tag === 'DEAT' ? par.death.date : null;
      if (pd && pd.y && !pd.qual && !bd.qual){
        if (w === 'mother' && pd.m && bd.m && bd.sort > pd.sort) push(p, `Born after mother ${par.name} died`);
        if (w === 'father' && bd.y > pd.y + 1) push(p, `Born more than a year after father ${par.name} died`);
      }
    }
    for (const fid of p.fams){ const a = ageBetween(bd, F(fid).marriage?.date); if (a && a.y < 14) push(p, `Married at ${a.y}`); }
  }
  const A = ancestorsDist(state.root), ends = [];
  for (const [id, v] of A) if (v.d > 0 && !hasParents(P(id))) ends.push({p: P(id), d: v.d});
  ends.sort((a, b) => a.d - b.d || a.p.name.localeCompare(b.p.name));
  const groups = new Map();
  for (const p of D.people.values()){
    if (!p.given || !p.surname) continue;
    const k = norm(p.given.split(' ')[0] + ' ' + p.surname);
    (groups.get(k) || groups.set(k, []).get(k)).push(p);
  }
  const dups = [];
  for (const arr of groups.values()) for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++){
    const a = byYear(arr[i]), b = byYear(arr[j]);
    if (a && b && Math.abs(a - b) <= 2 && arr[i].sex === arr[j].sex) dups.push([arr[i], arr[j]]);
  }
  const ppl = [...D.people.values()], n = ppl.length;
  const miss = [
    ['No birth date', ppl.filter(p => !(p.birth?.date || p.birthAlt?.date)).length],
    ['No birthplace', ppl.filter(p => !p.birth?.place).length],
    ['No parents recorded', ppl.filter(p => !hasParents(p)).length],
    ['No sources cited', ppl.filter(p => !p.sources.length && !p.events.some(e => e.sources.length)).length],
    ['Sex unknown', ppl.filter(p => p.sex === 'U').length],
  ];
  return {odd, ends, dups, miss, n};
}
// how much of each generation of ancestors is known (Ahnentafel slots), and who appears twice
function pedigreeCompleteness(root, G = PED.max){
  const {gens} = slotTree(root, G), seen = new Map();
  const rows = gens.slice(1).map((gen, i) => ({g: i + 1, known: gen.length, total: 2 ** (i + 1)}));
  for (const s of gens.slice(1).flat()) seen.set(s.pid, (seen.get(s.pid) || 0) + 1);
  const twice = [...seen].filter(([, n]) => n > 1).map(([id, n]) => ({p: P(id), n}));
  return {rows, twice, distinct: seen.size};
}
export const genName = g => g === 1 ? 'Parents' : g === 2 ? 'Grandparents' : g === 3 ? 'Great-grandparents' : `${g - 2}× great-grandparents`;
export function completenessHTML(pc){
  if (!pc.rows.length) return '<p class="missing">No ancestors recorded yet.</p>';
  return `<div class="bars pc">${pc.rows.map(r => { const t = r.known / r.total;
    return `<div class="barrow"><span class="lb">${genName(r.g)}</span><span class="tr"><i style="width:${(t * 100).toFixed(1)}%;--t:${t.toFixed(3)}"></i></span><span class="v"><b>${t > 0 && t < .01 ? '&lt;1' : Math.round(t * 100)}%</b> ${r.known.toLocaleString()} of ${r.total.toLocaleString()}</span></div>`; }).join('')}</div>`;
}
export function showChecks(){
  const r = researchChecks(), rp = P(state.root), pc = pedigreeCompleteness(state.root);
  const row = (p, msg) => `<button class="pr s-${p.sex}" data-go="${esc(p.id)}">${avatar(p, 'sm')}<span class="t"><span class="n">${esc(p.name)}</span><span class="y">${esc(msg)}</span></span></button>`;
  const list = (arr, fn, max = 60) => arr.slice(0, max).map(fn).join('') + (arr.length > max ? `<p class="missing">and ${arr.length - max} more</p>` : '');
  openDialog(`<h2>Research checks</h2>
    <p class="missing" style="margin-top:-8px">Things in this file worth a second look. Click anyone to go to them.</p>
    <div class="kpis">
      <div class="kpi"><b>${pc.distinct}</b><span>ancestors known</span></div>
      <div class="kpi"><b>${r.odd.length}</b><span>possible errors</span></div>
      <div class="kpi"><b>${r.ends.length}</b><span>end-of-line ancestors</span></div>
      <div class="kpi"><b>${r.dups.length}</b><span>possible duplicates</span></div>
    </div>
    <h3>How far back ${esc(rp.name)}’s ancestry is known</h3>${completenessHTML(pc)}
    ${pc.twice.length ? `<p class="missing" style="margin-top:-12px">${pc.twice.length} ancestor${pc.twice.length > 1 ? 's appear' : ' appears'} more than once, a sign of cousin marriage: ${pc.twice.slice(0, 6).map(t => `<button class="link" data-go="${esc(t.p.id)}">${esc(t.p.name)}</button> (${t.n}×)`).join(', ')}.</p>` : ''}
    <h3>Possible errors</h3>${r.odd.length ? list(r.odd, o => row(o.p, o.msg)) : '<p class="missing">No impossible dates or ages found.</p>'}
    <h3 style="margin-top:20px">End-of-line ancestors of ${esc(rp.name)}</h3>
    <p class="missing" style="margin-top:-4px">The next people to research: their parents are not in the file yet.</p>
    ${r.ends.length ? list(r.ends, e => row(e.p, `${bloodLabel(e.d, 0, e.p.sex)} · ${lifespan(e.p) || 'no dates'}`)) : '<p class="missing">None — every ancestor shown has parents recorded.</p>'}
    <h3 style="margin-top:20px">Possible duplicates</h3>
    ${r.dups.length ? r.dups.slice(0, 40).map(([a, b]) => `<div class="duprow">${row(a, lifespan(a) + (a.birth?.place ? ' · ' + shortPlace(a.birth.place) : ''))}${row(b, lifespan(b) + (b.birth?.place ? ' · ' + shortPlace(b.birth.place) : ''))}</div>`).join('') : '<p class="missing">No people share a name and birth year.</p>'}
    <h3 style="margin-top:20px">Missing details</h3>${bars(r.miss, r.n)}`, '', 'checks');
}

/* ---------- statistics extras: migration and anniversaries ---------- */
export function migrationSVG(ppl){
  const flows = new Map(), lt = new Map(), rt = new Map();
  for (const p of ppl){
    const a = countryOf(p.birth?.place), b = countryOf(p.death?.place);
    if (!a || !b) continue;
    lt.set(a, (lt.get(a) || 0) + 1); rt.set(b, (rt.get(b) || 0) + 1);
  }
  const topL = [...lt].sort((x, y) => y[1] - x[1]).slice(0, 6).map(x => x[0]), topR = [...rt].sort((x, y) => y[1] - x[1]).slice(0, 6).map(x => x[0]);
  const kl = c => topL.includes(c) ? c : 'Other', kr = c => topR.includes(c) ? c : 'Other';
  let total = 0;
  for (const p of ppl){
    const a = countryOf(p.birth?.place), b = countryOf(p.death?.place);
    if (!a || !b) continue;
    const k = kl(a) + '\u0000' + kr(b); flows.set(k, (flows.get(k) || 0) + 1); total++;
  }
  if (total < 3 || flows.size < 2) return '';
  const sum = (side) => { const m = new Map(); for (const [k, v] of flows){ const s = k.split('\u0000')[side]; m.set(s, (m.get(s) || 0) + v); } return [...m].sort((x, y) => y[1] - x[1]); };
  const L = sum(0), R = sum(1), gap = 8, H = Math.max(180, Math.max(L.length, R.length) * 34), W = 600, x0 = 150, x1 = W - 150, nw = 10;
  const scale = (H - gap * (Math.max(L.length, R.length) - 1)) / total;
  const place = arr => { let y = 0; const m = new Map(); for (const [k, v] of arr){ m.set(k, {y, h: v * scale, off: 0}); y += v * scale + gap; } return m; };
  const LP = place(L), RP = place(R), color = new Map(L.map(([k], i) => [k, k === 'Other' ? 'var(--u)' : catColor(i)]));
  let rib = '';
  const fl = [...flows].sort((a, b) => b[1] - a[1]);
  fl.forEach(([k, v], i) => {
    const [a, b] = k.split('\u0000'), A = LP.get(a), B = RP.get(b), t = v * scale;
    const ya = A.y + A.off, yb = B.y + B.off; A.off += t; B.off += t;
    const mx = (x0 + nw + x1) / 2;
    rib += `<path class="rib" style="fill:${color.get(a)};--i:${i}" d="M${x0 + nw},${ya}C${mx},${ya} ${mx},${yb} ${x1},${yb}V${yb + t}C${mx},${yb + t} ${mx},${ya + t} ${x0 + nw},${ya + t}Z"><title>${esc(a)} → ${esc(b)}: ${v}</title></path>`;
  });
  let nodes = '';
  for (const [k, v] of L){ const n = LP.get(k); nodes += `<rect x="${x0}" y="${n.y}" width="${nw}" height="${Math.max(2, n.h)}" rx="3" style="fill:${color.get(k)}"/><text class="sk-l" x="${x0 - 8}" y="${n.y + n.h / 2 + 4}" text-anchor="end">${esc(k)} <tspan class="sk-n">${v}</tspan></text>`; }
  for (const [k, v] of R){ const n = RP.get(k); nodes += `<rect x="${x1}" y="${n.y}" width="${nw}" height="${Math.max(2, n.h)}" rx="3" class="sk-r"/><text class="sk-l" x="${x1 + nw + 8}" y="${n.y + n.h / 2 + 4}">${esc(k)} <tspan class="sk-n">${v}</tspan></text>`; }
  return `<h3>Born → died <span class="missing">· ${total} people with both places</span></h3><div class="scroll"><svg class="sankey" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${rib}${nodes}</svg></div>`;
}
export function onThisDay(who){
  const t = new Date(), m = t.getMonth() + 1, d = t.getDate(), out = [];
  for (const p of [...who].map(P)) for (const e of p.events){
    if (!['BIRT', 'DEAT', 'CHR', 'BAPM', 'BURI'].includes(e.tag) || !e.date || e.date.qual || e.date.m !== m || e.date.d !== d) continue;
    out.push({y: e.date.y, p, what: `${e.label} of`});
  }
  for (const f of D.families.values()){
    const md = f.marriage?.date;
    if (md && !md.qual && md.m === m && md.d === d && (who.has(f.husb) || who.has(f.wife))){ const a = f.husb && P(f.husb), b = f.wife && P(f.wife); if (a || b) out.push({y: md.y, p: a || b, what: 'Marriage of', extra: a && b ? ` and ${b.name}` : ''}); }
  }
  out.sort((a, b) => a.y - b.y);
  if (!out.length) return '';
  return `<h3>On this day, ${t.getDate()} ${MN[m]}</h3><div class="otd">${out.slice(0, 10).map(o => `<button class="pr s-${o.p.sex}" data-go="${esc(o.p.id)}">${avatar(o.p, 'sm')}<span class="t"><span class="n">${o.y}</span><span class="y">${esc(o.what)} ${esc(o.p.name)}${esc(o.extra || '')}</span></span></button>`).join('')}</div>`;
}

export function init() {
  dlg.addEventListener('click', e => {
    const go = e.target.closest('#dlgBody [data-go]'); if (!go) return;
    dlg.close(); goTo(go.dataset.go);
  });
}
