import { F, P, lifespan, spouseIn } from '../data/relations.js';
import { $, dlg, esc, state } from './dom.js';
import { avatar } from './photos.js';
import { nav, relink } from './steps.js';
import { search } from './search.js';
import { openDialog } from './dialogs.js';
import { ancestorsDist, kinship, pathDiagram } from '../data/kinship.js';
import { showPath } from '../charts/highlights.js';

/* ---------- relationship dialog ---------- */
const relPair = {a: null, b: null};
export function openRelate(a, b){
  relPair.a = a || state.root; relPair.b = b || state.focus;
  openDialog(`<h2>How are they related?</h2><div class="rpicks"><div class="rpick" data-slot="a"></div><button class="btn icon" data-swap title="Swap" aria-label="Swap people"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h13l-4-4M17 17H4l4 4"/></svg></button><div class="rpick" data-slot="b"></div></div><div id="relOut"></div>`, 'wide', `related\n${relPair.a}\n${relPair.b}`);
  drawRelPick('a'); drawRelPick('b'); drawRelOut();
}
const relNow = () => { state.dlg = `related\n${relPair.a}\n${relPair.b}`; const s = nav.list[nav.i]; if (s?.dlg) s.dlg = state.dlg; relink(); }; // someone else was picked: the same step, another pair
function drawRelPick(slot){
  const el = $(`#dlgBody .rpick[data-slot=${slot}]`), p = P(relPair[slot]);
  el.innerHTML = `<div class="rp-card s-${p.sex}">${avatar(p, 'sm')}<span class="t"><span class="n">${esc(p.name)}</span><span class="y">${esc(lifespan(p))}</span></span></div>` +
    `<input type="search" placeholder="Pick someone else…" aria-label="Pick a person" autocomplete="off" spellcheck="false"><div class="rp-res"></div>`;
  const inp = el.querySelector('input'), res = el.querySelector('.rp-res');
  inp.addEventListener('input', () => {
    const hs = inp.value.trim() ? search(inp.value).slice(0, 6) : [];
    res.innerHTML = hs.map(h => `<button class="res s-${h.sex}" data-pick="${esc(h.id)}">${avatar(h, 'sm')}<span class="t"><span class="n">${esc(h.name)}</span><span class="y">${esc(lifespan(h))}</span></span></button>`).join('');
  });
  res.addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (!b) return; relPair[slot] = b.dataset.pick; drawRelPick(slot); drawRelOut(); relNow(); });
}
function drawRelOut(){
  const out = $('#relOut'); if (!out) return;
  const k = kinship(relPair.b, relPair.a), B = P(relPair.b), A = P(relPair.a);
  if (!k){ out.innerHTML = ''; return; }
  let h = `<p class="kin-big"><b>${esc(B.name)}</b> is ${esc(k.text)}${k.side ? ` <span class="side">${esc(k.side)} side</span>` : ''}.</p>`;
  if (k.kind === 'blood' && k.a && k.b){
    const ca = P(k.ca), sp = ca.fams.map(fid => spouseIn(F(fid), ca.id)).filter(s => s && k.path.length > 2).map(P).find(s => ancestorsDist(relPair.a).has(s.id) && ancestorsDist(relPair.b).has(s.id));
    h += `<p class="missing">Closest common ancestor${sp ? 's' : ''}: <button class="link" data-go="${esc(ca.id)}">${esc(ca.name)}</button>${sp ? ` and <button class="link" data-go="${esc(sp.id)}">${esc(sp.name)}</button>` : ''} — ${k.a} generation${k.a > 1 ? 's' : ''} above ${esc(A.given || A.name)}, ${k.b} above ${esc(B.given || B.name)}.</p>`;
  }
  if (k.path && k.path.length > 1) h += pathDiagram(k.path, out.clientWidth - 20) + `<div class="acts2"><button class="btn primary" data-showpath>Show in tree</button></div>`;
  out.innerHTML = h;
  out.querySelector('[data-showpath]')?.addEventListener('click', () => { dlg.close(); showPath(k.path, `${B.given || B.name} is ${k.text}`); });
}
