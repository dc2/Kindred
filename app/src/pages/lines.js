import AncestorsDialog from '../components/AncestorsDialog.vue';
import LinesDialog from '../components/LinesDialog.vue';
import { t } from '../i18n.js';
import { bloodLabel } from '../locales/kin.js';
import { ageBetween } from '../data/gedcom.js';
import { P, childrenOf, surnameOf } from '../data/relations.js';
import { ls, prefs, state } from '../ui/dom.js';
import { applyCam } from '../charts/camera.js';
import { buildRail, genOf } from '../charts/tree.js';
import { chainOf, slotTree } from '../charts/slots.js';
import { PED, renderPed } from '../charts/pedigree.js';
import { renderPanel } from '../ui/panel.js';
import { drawTrail } from '../ui/steps.js';
import { openDialog } from '../ui/dialogs.js';
import { toast } from '../ui/files.js';
import { byYear } from '../charts/lenses.js';
import { download } from '../charts/export.js';
import { hub, memo, refreshPage } from './pages.js';

/* =====================================================================
   Home person, direct lines and the ancestor list
   ===================================================================== */
export function setHome(pid){
  state.home = pid; ls.set('kindred.home.' + state.fileKey, pid);
  buildRail(); if (prefs.view === 'ped') renderPed(); renderPanel(); refreshPage(); drawTrail(); applyCam();
  toast(`${P(pid).name} is now the home person — Overview returns here`);
}
// every ancestor of the home person: their numbers and how much of the ancestry they make up
export const homeSlots = (id = hub()) => memo('slots:' + id, () => {
  const {gens} = slotTree(id, PED.max), by = new Map();
  for (const gen of gens) for (const s of gen){ const o = by.get(s.pid); if (o){ o.share += 2 ** -s.g; o.slots.push(s); } else by.set(s.pid, {share: 2 ** -s.g, slots: [s]}); }
  return {gens, by};
});
export const pct = v => v >= .01 ? `${+(v * 100).toFixed(1)}%` : `${+(v * 100).toPrecision(1)}%`;
export function placeLine(pid){ // "Generation 9 · ancestor no. 312 · about 0.4% of Maja's ancestry"
  const g = genOf(pid), o = homeSlots(state.home).by.get(pid), hp = P(state.home), bits = [g >= 1 ? `Generation ${g}` : `${1 - g} generation${g < 0 ? 's' : ''} after ${hp.given || hp.name}`];
  if (o && pid !== state.home){ bits.push(`ancestor no. ${o.slots[0].n.toLocaleString()}`, `about ${pct(o.share)} of ${hp.given || hp.name}’s ancestry`); if (o.slots.length > 1) bits.push(`appears ${o.slots.length} times`); }
  return bits.join(' · ');
}
export function directLines(root){
  const {gens} = slotTree(root, PED.max), slots = gens.slice(1).flat(), out = [];
  if (!slots.length) return out;
  const add = (what, s, count) => { if (s && s.g) out.push({what, slot: s, path: chainOf(s), count}); };
  const follow = side => { let s = gens[0][0]; while (s[side]) s = s[side]; return s; };
  add('father', follow('fa')); add('mother', follow('mo')); add('longest', gens[gens.length - 1][0], gens.length);
  const best = (score, dir = 1) => slots.reduce((m, s) => { const v = score(P(s.pid)); return v != null && (!m || (v - m.v) * dir > 0) ? {s, v} : m; }, null);
  const old = best(byYear, -1); if (old) add('earliest', old.s, old.v);
  const age = best(p => ageBetween(p.birth?.date, p.death?.date)?.y); if (age) add('oldest', age.s, age.v);
  const kids = best(p => childrenOf(p).length); if (kids) add('children', kids.s, kids.v);
  return out;
}
export const showLines = () => openDialog(LinesDialog, 'wide', 'lines');
export const showAncestors = () => openDialog(AncestorsDialog, 'wide', 'list');
export async function saveAncestors(gens, base, name){
  const cell = v => { let x = String(v ?? ''); if (/^[=+\-@]/.test(x)) x = "'" + x; return /[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
  const out = [['number', 'generation', 'relationship', 'given', 'surname', 'born', 'birthplace', 'died', 'deathplace'].map(k => t(`ancestors.col.${k}`))];
  for (const gen of gens) for (const s of gen){ const p = P(s.pid); out.push([s.n, base + s.g, s.g ? bloodLabel(s.g, 0, p.sex) : '', p.given, surnameOf(p), (p.birth?.date || p.birthAlt?.date)?.text, p.birth?.place, (p.death?.date || p.deathAlt?.date)?.text, p.death?.place]); }
  if (await download(new Blob(['\ufeff' + out.map(r => r.map(cell).join(',')).join('\r\n')], {type: 'text/csv'}), `${t('ancestors.title', {name})}.csv`)) toast(t('ancestors.saved', out.length - 1));
}
