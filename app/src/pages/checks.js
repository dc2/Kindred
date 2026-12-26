import { num, t } from '../i18n.js';
import { genName } from '../locales/kin.js';
import ChecksDialog from '../components/ChecksDialog.vue';
import { ageBetween, norm } from '../data/gedcom.js';
import { D, F, P, hasParents, parentFamily } from '../data/relations.js';
import { dlg, state } from '../ui/dom.js';
import { slotTree } from '../charts/slots.js';
import { PED } from '../charts/pedigree.js';
import { goTo } from '../ui/navigation.js';
import { openDialog } from '../ui/dialogs.js';
import { ancestorsDist } from '../data/kinship.js';
import { byYear } from '../charts/lenses.js';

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

export function init() {
  dlg.addEventListener('click', e => {
    const go = e.target.closest('#dlgBody [data-go]'); if (!go) return;
    dlg.close(); goTo(go.dataset.go);
  });
}
