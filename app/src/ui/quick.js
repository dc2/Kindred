import { D, P, lifespan } from '../data/relations.js';
import { esc, ls, results, state } from './dom.js';
import { applyCam } from '../charts/camera.js';
import { avatar } from './photos.js';
import { cardHTML, live } from '../charts/tree.js';
import { pedState } from '../charts/pedigree.js';
import { renderPanel } from './panel.js';
import { setHits, setSel } from './search.js';
import { toast } from './files.js';
import { kinship } from '../data/kinship.js';
import { refreshPage } from '../pages/pages.js';

/* =====================================================================
   Quick access — starred and recently viewed people
   ===================================================================== */
export const STAR_IC = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>';
export const quick = {
  _k: null, _s: [],
  stars(){
    if (!D) return [];
    if (this._k !== state.fileKey){ this._k = state.fileKey; this._s = ls.get('kindred.stars.' + state.fileKey, []).filter(id => D.people.has(id)); }
    return this._s;
  },
  recent(){ return D ? ls.get('kindred.recent.' + state.fileKey, []).filter(id => D.people.has(id)) : []; },
  isStar(id){ return this.stars().includes(id); },
  toggle(id){
    const s = this.stars(), on = !s.includes(id);
    this._s = on ? [id, ...s] : s.filter(x => x !== id);
    ls.set('kindred.stars.' + state.fileKey, this._s);
    for (const c of live.values()) if (c.pid === id) c.el.innerHTML = cardHTML(c.n, P(id));
    if (pedState) for (const s of pedState.gens.flat()) if (s.pid === id) s.wk = 0;
    applyCam();
    renderPanel(); refreshPage();
    toast(on ? `Starred ${P(id).name} — find them under search` : `Removed ${P(id).name} from starred`);
  },
  visit(id){
    if (!D) return;
    const r = this.recent().filter(x => x !== id);
    ls.set('kindred.recent.' + state.fileKey, [id, ...r].slice(0, 12));
  },
};
export function showQuick(){
  const st = quick.stars(), rc = quick.recent().filter(id => !st.includes(id) && id !== state.focus).slice(0, 8);
  if (!st.length && !rc.length){ results.innerHTML = `<div class="empty">Type a name, place or year. People you star or visit will show up here.</div>`; results.hidden = false; setHits([]); return; }
  setHits([...st, ...rc].map(P)); setSel(0);
  const row = (p, i) => `<button class="res s-${p.sex}" role="option" data-i="${i}" aria-selected="${i === 0}">${avatar(p, 'sm')}<span class="t"><span class="n">${esc(p.name)}</span><span class="y">${esc([lifespan(p), kinship(p.id, state.root)?.label].filter(x => x && x !== 'same person').join(' · '))}</span></span></button>`;
  results.innerHTML = (st.length ? `<div class="rh">Starred</div>` + st.map((id, i) => row(P(id), i)).join('') : '') +
    (rc.length ? `<div class="rh">Recently viewed</div>` + rc.map((id, i) => row(P(id), st.length + i)).join('') : '');
  results.hidden = false;
}
