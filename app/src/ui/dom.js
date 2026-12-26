/* =====================================================================
   UI
   ===================================================================== */
export const $ = s => document.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const NS = 'http://www.w3.org/2000/svg';
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const ease = t => 1 - Math.pow(1 - t, 3);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const ls = {
  get(k, d){ try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
export const IC = {
  up: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7.5 6 4.5l3 3"/></svg>',
  down: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4.5 6 7.5l3-3"/></svg>',
  less: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h6"/></svg>',
};

export const app = $('#app'), stage = $('#stage'), world = $('#world'), cardsEl = $('#cards');
export const fanLayer = $('#fanLayer');
export const panel = $('#panel'), panelBody = $('#panelBody');
export const pageEl = $('#page');
export const q = $('#q'), results = $('#results');
export const tip = $('#tip'), dlg = $('#dlg');

export const f1 = n => +n.toFixed(1), seeded = s => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
export const prefs = Object.assign({view: 'tree', fanGens: 6, fanSpan: 270, panel: innerWidth > 980, lens: 'default', tlGroup: true}, ls.get('kindred.prefs', {}));
export const savePrefs = () => ls.set('kindred.prefs', prefs);
let focusId = null;
export const state = {page: null, tt: null, home: null, get focus(){ return focusId; }, set focus(id){ focusId = id; state.none = false; }, none: false, root: null, exp: {up: new Set(), down: new Set(), sib: new Set()}, fileName: '', fileKey: '', tok: new Map(), untok: new Map()};
// who is selected. With nobody selected state.none is set and state.focus is where the chart starts, so whatever needs a person has one
export const picked = () => state.none ? null : state.focus;
