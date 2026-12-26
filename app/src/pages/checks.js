import { words } from '../locales/words.js';
import { num, t } from '../i18n.js';
import { genName } from '../locales/kin.js';
import ChecksDialog from '../components/ChecksDialog.vue';
import { ageBetween, norm } from '../data/gedcom.js';
import { D, F, P, hasParents, parentFamily } from '../data/relations.js';
import { listJoin } from '../data/story.js';
import { dlg, esc, state } from '../ui/dom.js';
import { avatar } from '../ui/photos.js';
import { slotTree } from '../charts/slots.js';
import { PED } from '../charts/pedigree.js';
import { goTo } from '../ui/navigation.js';
import { openDialog } from '../ui/dialogs.js';
import { ancestorsDist } from '../data/kinship.js';
import { byYear, catColor, countryOf } from '../charts/lenses.js';

/* =====================================================================
   Research checks
   ===================================================================== */
export function researchChecks(){
  const NOW = new Date().getFullYear(), odd = [];
  const push = (p, what, about) => odd.push({p, what, with: about});
  for (const p of D.people.values()){
    const bd = p.birth?.date || p.birthAlt?.date, dd = p.death?.date || p.deathAlt?.date;
    if (bd && dd && bd.sort != null && dd.sort != null && bd.qual !== 'before' && dd.qual !== 'after' && dd.sort < bd.sort) push(p, 'deathFirst');
    const age = ageBetween(bd, dd); if (age && age.y > 110) push(p, 'old', {n: age.y});
    if (bd?.y && bd.y > NOW) push(p, 'future');
    const f = parentFamily(p);
    if (f && bd?.y) for (const [pid, w] of [[f.husb, 'Father'], [f.wife, 'Mother']]){
      if (!pid) continue;
      const par = P(pid), pb = byYear(par);
      if (pb){
        const d = bd.y - pb;
        if (d < 0) push(p, `before${w}`, {name: par.name});
        else if (d < 13 || d > (w === 'Mother' ? 55 : 80)) push(p, `when${w}`, {name: par.name, n: d});
      }
      const pd = par.death?.tag === 'DEAT' ? par.death.date : null;
      if (pd && pd.y && !pd.qual && !bd.qual){
        if (w === 'Mother' && pd.m && bd.m && bd.sort > pd.sort) push(p, 'afterMother', {name: par.name});
        if (w === 'Father' && bd.y > pd.y + 1) push(p, 'afterFather', {name: par.name});
      }
    }
    for (const fid of p.fams){ const a = ageBetween(bd, F(fid).marriage?.date); if (a && a.y < 14) push(p, 'marriedAt', {n: a.y}); }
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
  const miss = {
    birth: ppl.filter(p => !(p.birth?.date || p.birthAlt?.date)).length,
    place: ppl.filter(p => !p.birth?.place).length,
    parents: ppl.filter(p => !hasParents(p)).length,
    sources: ppl.filter(p => !p.sources.length && !p.events.some(e => e.sources.length)).length,
    sex: ppl.filter(p => p.sex === 'U').length,
  };
  return {odd, ends, dups, miss, n};
}
// how much of each generation of ancestors is known (Ahnentafel slots), and who appears twice
export function pedigreeCompleteness(root, G = PED.max){
  const {gens} = slotTree(root, G), seen = new Map();
  const rows = gens.slice(1).map((gen, i) => ({g: i + 1, known: gen.length, total: 2 ** (i + 1)}));
  for (const s of gens.slice(1).flat()) seen.set(s.pid, (seen.get(s.pid) || 0) + 1);
  const twice = [...seen].filter(([, n]) => n > 1).map(([id, n]) => ({p: P(id), n}));
  return {rows, twice, distinct: seen.size};
}
export function completenessHTML(pc){ // also on the statistics page
  if (!pc.rows.length) return `<p class="missing">${t('checks.noAncestors')}</p>`;
  return `<div class="bars pc">${pc.rows.map(r => { const v = r.known / r.total;
    return `<div class="barrow"><span class="lb">${genName(r.g)}</span><span class="tr"><i style="width:${(v * 100).toFixed(1)}%;--t:${v.toFixed(3)}"></i></span><span class="v"><b>${v > 0 && v < .01 ? '&lt;1' : Math.round(v * 100)}%</b> ${t('checks.knownOf', {known: num(r.known), total: num(r.total)})}</span></div>`; }).join('')}</div>`;
}
export const showChecks = () => openDialog(ChecksDialog, '', 'checks');

/* ---------- statistics extras: migration and anniversaries ---------- */
export function migrationSVG(ppl){
  const flows = new Map(), lt = new Map(), rt = new Map();
  for (const p of ppl){
    const a = countryOf(p.birth?.place), b = countryOf(p.death?.place);
    if (!a || !b) continue;
    lt.set(a, (lt.get(a) || 0) + 1); rt.set(b, (rt.get(b) || 0) + 1);
  }
  const topL = [...lt].sort((x, y) => y[1] - x[1]).slice(0, 6).map(x => x[0]), topR = [...rt].sort((x, y) => y[1] - x[1]).slice(0, 6).map(x => x[0]);
  const kl = c => topL.includes(c) ? c : '', kr = c => topR.includes(c) ? c : '', said = c => esc(c || t('checks.elsewhere')); // '' is everywhere else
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
  const LP = place(L), RP = place(R), color = new Map(L.map(([k], i) => [k, !k ? 'var(--u)' : catColor(i)]));
  let rib = '';
  const fl = [...flows].sort((a, b) => b[1] - a[1]);
  fl.forEach(([k, v], i) => {
    const [a, b] = k.split('\u0000'), A = LP.get(a), B = RP.get(b), w = v * scale;
    const ya = A.y + A.off, yb = B.y + B.off; A.off += w; B.off += w;
    const mx = (x0 + nw + x1) / 2;
    rib += `<path class="rib" style="fill:${color.get(a)};--i:${i}" d="M${x0 + nw},${ya}C${mx},${ya} ${mx},${yb} ${x1},${yb}V${yb + w}C${mx},${yb + w} ${mx},${ya + w} ${x0 + nw},${ya + w}Z"><title>${said(a)} → ${said(b)}: ${v}</title></path>`;
  });
  let nodes = '';
  for (const [k, v] of L){ const n = LP.get(k); nodes += `<rect x="${x0}" y="${n.y}" width="${nw}" height="${Math.max(2, n.h)}" rx="3" style="fill:${color.get(k)}"/><text class="sk-l" x="${x0 - 8}" y="${n.y + n.h / 2 + 4}" text-anchor="end">${said(k)} <tspan class="sk-n">${v}</tspan></text>`; }
  for (const [k, v] of R){ const n = RP.get(k); nodes += `<rect x="${x1}" y="${n.y}" width="${nw}" height="${Math.max(2, n.h)}" rx="3" class="sk-r"/><text class="sk-l" x="${x1 + nw + 8}" y="${n.y + n.h / 2 + 4}">${said(k)} <tspan class="sk-n">${v}</tspan></text>`; }
  return `<h3>${t('checks.moved')} <span class="missing">· ${t('checks.bothPlaces', {n: num(total)})}</span></h3><div class="scroll"><svg class="sankey" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${rib}${nodes}</svg></div>`;
}
export function onThisDay(who){
  const now = new Date(), m = now.getMonth() + 1, d = now.getDate(), out = [];
  for (const p of [...who].map(P)) for (const e of p.events){
    if (!['BIRT', 'DEAT', 'CHR', 'BAPM', 'BURI'].includes(e.tag) || !e.date || e.date.qual || e.date.m !== m || e.date.d !== d) continue;
    out.push({y: e.date.y, p, text: t('checks.dayOf', {what: e.label, name: p.name})});
  }
  for (const f of D.families.values()){
    const md = f.marriage?.date;
    if (md && !md.qual && md.m === m && md.d === d && (who.has(f.husb) || who.has(f.wife))){ const a = f.husb && P(f.husb), b = f.wife && P(f.wife); if (a || b) out.push({y: md.y, p: a || b, text: t('checks.dayOf', {what: f.marriage.label, name: listJoin([a, b].filter(Boolean).map(x => x.name))})}); }
  }
  out.sort((a, b) => a.y - b.y);
  if (!out.length) return '';
  return `<h3>${t('checks.today', {day: t('checks.dayMonth', {d, m: words().months[m]})})}</h3><div class="otd">${out.slice(0, 10).map(o => `<button class="pr s-${o.p.sex}" data-go="${esc(o.p.id)}">${avatar(o.p, 'sm')}<span class="t"><span class="n">${o.y}</span><span class="y">${esc(o.text)}</span></span></button>`).join('')}</div>`;
}

export function init() {
  dlg.addEventListener('click', e => {
    const go = e.target.closest('#dlgBody [data-go]'); if (!go) return;
    dlg.close(); goTo(go.dataset.go);
  });
}
