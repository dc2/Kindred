import { ageBetween } from '../data/gedcom.js';
import { P, childrenOf, lifespan, shortPlace, surnameOf } from '../data/relations.js';
import { $, dlg, esc, ls, prefs, state } from '../ui/dom.js';
import { applyCam } from '../charts/camera.js';
import { buildRail, genOf, genTag, yearSpan } from '../charts/tree.js';
import { chainOf, slotTree } from '../charts/slots.js';
import { PED, renderPed } from '../charts/pedigree.js';
import { renderPanel } from '../ui/panel.js';
import { drawTrail } from '../ui/steps.js';
import { openDialog } from '../ui/dialogs.js';
import { toast } from '../ui/files.js';
import { bloodLabel } from '../data/kinship.js';
import { showPath } from '../charts/highlights.js';
import { byYear } from '../charts/lenses.js';
import { genName } from './checks.js';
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
function directLines(root){
  const {gens} = slotTree(root, PED.max), slots = gens.slice(1).flat(), out = [];
  if (!slots.length) return out;
  const add = (title, s, note) => { if (s && s.g) out.push({title, slot: s, path: chainOf(s), note}); };
  const follow = side => { let s = gens[0][0]; while (s[side]) s = s[side]; return s; };
  add('Father’s line', follow('fa'), 'father to father'); add('Mother’s line', follow('mo'), 'mother to mother');
  add('Longest line', gens[gens.length - 1][0], `${gens.length} generations`);
  const best = (score, dir = 1) => slots.reduce((m, s) => { const v = score(P(s.pid)); return v != null && (!m || (v - m.v) * dir > 0) ? {s, v} : m; }, null);
  const old = best(byYear, -1); if (old) add('Earliest birth', old.s, `born ${old.v}`);
  const age = best(p => ageBetween(p.birth?.date, p.death?.date)?.y); if (age) add('Longest life', age.s, `reached ${age.v}`);
  const kids = best(p => childrenOf(p).length); if (kids) add('Most children', kids.s, `${kids.v} children`);
  return out;
}
export function showLines(){
  const rp = P(state.root), L = directLines(state.root);
  openDialog(`<h2>Direct lines of ${esc(rp.name)}</h2>${L.length ? `<p class="missing" style="margin-top:-8px">Follow one line through the generations, with everyone else out of the way. Back returns to where you were.</p>
    <div class="dlines">${L.map((l, i) => { const p = P(l.slot.pid), names = [...new Set(l.path.map(id => P(id).surname).filter(Boolean))];
      return `<button data-line="${i}"><b>${l.title}</b><span class="t">${esc(p.name)} <em>${esc(lifespan(p))}</em></span><span class="y">${esc(l.note)} · ${esc(bloodLabel(l.slot.g, 0, p.sex))} · ${esc(names.slice(0, 5).join(', '))}${names.length > 5 ? '…' : ''}</span></button>`; }).join('')}</div>` : '<p class="missing">No ancestors recorded for this person yet.</p>'}`, 'wide', 'lines');
  $('#dlgBody .dlines')?.addEventListener('click', e => { const b = e.target.closest('[data-line]'); if (!b) return; const l = L[b.dataset.line]; dlg.close(); showPath(l.path, `${l.title}: ${rp.given || rp.name} to ${P(l.slot.pid).name}`, {only: true}); });
}
export function showAncestors(){
  const rp = P(state.root), {gens} = slotTree(state.root, PED.max), base = genOf(state.root);
  const total = new Set(gens.slice(1).flat().map(s => s.pid)).size;
  const rows = gen => gen.map(s => { const p = P(s.pid); return `<button class="pr s-${p.sex}" data-go="${esc(s.pid)}"><span class="no">${s.n.toLocaleString()}</span><span class="t"><span class="n">${esc(p.name)}</span><span class="y">${esc([lifespan(p), shortPlace(p.birth?.place)].filter(Boolean).join(' · '))}</span></span></button>`; }).join('');
  openDialog(`<h2>Ancestors of ${esc(rp.name)}</h2><div class="alhead"><p class="missing">${total.toLocaleString()} people in ${gens.length - 1} generation${gens.length === 2 ? '' : 's'}, by Ahnentafel number: a father has twice his child’s number, a mother one more.</p><button class="btn" data-csv>Download CSV</button></div>
    ${gens.slice(1).map((gen, i) => `<details data-gen="${i + 1}"><summary><b>${genTag(base + i + 1)}</b> ${genName(i + 1)}<span>${gen.length.toLocaleString()} of ${(2 ** (i + 1)).toLocaleString()} · ${yearSpan(gen.map(s => s.pid)) || 'no dates'}</span></summary><div></div></details>`).join('')}`, 'wide', 'list');
  // a generation is only written out when it is opened
  for (const d of document.querySelectorAll('#dlgBody details')) d.addEventListener('toggle', () => { const box = d.lastElementChild; if (d.open && !box.childNodes.length) box.innerHTML = rows(gens[d.dataset.gen]); });
  $('#dlgBody [data-csv]').onclick = async () => {
    const cell = v => { let t = String(v ?? ''); if (/^[=+\-@]/.test(t)) t = "'" + t; return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const out = [['Number', 'Generation', 'Relationship', 'Given name', 'Surname', 'Born', 'Birthplace', 'Died', 'Place of death']];
    for (const gen of gens) for (const s of gen){ const p = P(s.pid); out.push([s.n, base + s.g, s.g ? bloodLabel(s.g, 0, p.sex) : '', p.given, surnameOf(p), (p.birth?.date || p.birthAlt?.date)?.text, p.birth?.place, (p.death?.date || p.deathAlt?.date)?.text, p.death?.place]); }
    if (await download(new Blob(['\ufeff' + out.map(r => r.map(cell).join(',')).join('\r\n')], {type: 'text/csv'}), `Ancestors of ${rp.name}.csv`)) toast(`Saved ${out.length - 1} people`);
  };
}
