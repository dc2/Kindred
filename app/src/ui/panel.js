import { createApp } from 'vue';
import PersonPanel from '../components/PersonPanel.vue';
import { i18n, t } from '../i18n.js';
import { ageBetween } from '../data/gedcom.js';
import { D, F, P, fatherOf, lifespan, motherOf, shortPlace, spouseIn } from '../data/relations.js';
import { $, app, esc, panel, panelBody, prefs, savePrefs, state } from './dom.js';
import { avatar } from './photos.js';
import { goTo, reroot } from './navigation.js';
import { kinship } from '../data/kinship.js';
import { openRelate } from './related.js';
import { showPath } from '../charts/highlights.js';
import { quick } from './quick.js';
import { setHome } from '../pages/lines.js';
import { placeKey } from '../pages/pages.js';

/* ---------- details panel ---------- */
export const rowHTML = (p, rel) => `<button class="pr s-${p.sex}" data-go="${esc(p.id)}">${avatar(p, 'sm')}<span class="t"><span class="n">${esc(p.name)}</span><span class="y">${esc(lifespan(p))}</span></span>${rel ? `<span class="rel">${esc(rel)}</span>` : ''}</button>`;
// everything that happened in someone's life, in order, including births and deaths around them
export function lifeItems(p){
  const bd = p.birth?.date || p.birthAlt?.date, dd = p.death?.date || p.deathAlt?.date;
  const items = p.events.map((e, i) => ({...e, i}));
  const inLife = d => d && d.sort != null && (!bd || d.sort >= bd.sort) && (!dd || d.sort <= dd.sort + 10000);
  let i = 1000;
  for (const fid of p.fams){
    const f = F(fid), sp = spouseIn(f, p.id);
    for (const e of f.events) items.push({...e, with: sp, i: i++});
    for (const cid of f.children){
      const c = P(cid), d = c.birth?.date;
      if (inLife(d)) items.push({tag: '_CB', label: t(`life.born.${c.sex}`), who: cid, date: d, place: c.birth.place, minor: true, i: i++});
    }
  }
  for (const [par, w] of [[fatherOf(p), 'M'], [motherOf(p), 'F']]){
    const d = par?.death?.date;
    if (par && inLife(d) && par.death.tag === 'DEAT') items.push({tag: '_PD', label: t(`life.died.${w}`), who: par.id, date: d, place: par.death.place, minor: true, i: i++});
  }
  // undated events inherit the previous dated key so the original order is kept
  let last = -Infinity;
  for (const it of items.filter(x => !x.minor)){ if (it.date?.sort != null) last = it.date.sort; it.k = it.date?.sort ?? (it.tag === 'BIRT' ? -Infinity : last); }
  for (const it of items) if (it.k === undefined) it.k = it.date?.sort ?? Infinity;
  const rank = t => t === 'BIRT' ? 0 : (t === 'CHR' || t === 'BAPM') ? 1 : t === 'DEAT' ? 8 : (t === 'BURI' || t === 'CREM') ? 9 : 5;
  items.sort((a, b) => a.k - b.k || rank(a.tag) - rank(b.tag) || a.i - b.i);
  return items;
}
export const srcsOf = p => [...new Set([...p.sources, ...p.gods.flatMap(g => g.sources), ...p.events.flatMap(e => e.sources), ...p.fams.flatMap(id => F(id).events.flatMap(e => e.sources))])];
export const placeBtn = pl => `<button class="plc" data-place="${esc(placeKey(pl))}" title="Everyone in ${esc(shortPlace(pl))}">${esc(pl)}</button>`;
export const srcBtn = s => `<button class="plc" data-src="${esc(D.cites.get(s)?.id || s)}" title="${esc(s)}">${esc(s)}</button>`;
export function weddingText(f){
  const m = f.marriage, date = m?.date?.text, place = shortPlace(m?.place);
  return [m && t(`family.married${date ? 'On' : ''}${place ? 'In' : ''}`, {date, place}), f.divorced && t('family.divorced')].filter(Boolean).join(' · ');
}
export const alsoNames = p => p.names.slice(1).map(n => n.full + (n.type ? ` (${n.type.toLowerCase()})` : '')).concat(p.nick ? [`“${p.nick}”`] : []).join(', ');
export function ageText(p){ const a = ageBetween(p.birth?.date || p.birthAlt?.date, p.death?.date || p.deathAlt?.date); return a ? t(a.approx ? 'common.aboutYears' : 'common.years', a.y) : ''; }
let panelApp = null;
export function renderPanel(){
  if (!P(state.focus)) return;
  panelApp?.unmount(); panelApp = createApp(PersonPanel, {pid: state.focus}).use(i18n); panelApp.mount(panelBody);
  panel.scrollTop = 0;
}
export function clearPanel(){ panelApp?.unmount(); panelApp = null; } // without a file there is no one to show, in no language

export function zoomImage(e){
  const img = e.target.closest('.gal img');
  if (img){ const lb = document.createElement('div'); lb.className = 'lightbox'; lb.innerHTML = `<img src="${esc(img.src)}" alt="">`; lb.onclick = () => lb.remove(); document.body.appendChild(lb); }
}
export function setPanel(open){
  prefs.panel = open; savePrefs();
  app.classList.toggle('no-panel', !open);
  $('#panelBtn').setAttribute('aria-pressed', open);
}

export function init() {
  panel.addEventListener('click', e => {
    const go = e.target.closest('[data-go]');
    if (go){ goTo(go.dataset.go, {keepPanel: true}); return; }
    if (e.target.closest('[data-reroot]')){ reroot(state.focus); return; }
    if (e.target.closest('[data-home]')){ setHome(state.focus); return; }
    if (e.target.closest('[data-showkin]')){ const k = kinship(state.focus, state.root), p = P(state.focus); if (k && k.path) showPath(k.path, t('common.nameIs', {name: p.given || p.name, kin: k.text})); return; }
    if (e.target.closest('[data-relate]')){ openRelate(state.root, state.focus); return; }
    if (e.target.closest('[data-star]')){ quick.toggle(state.focus); return; }
    zoomImage(e);
  });
  $('#panelBtn').onclick = () => setPanel(!prefs.panel);
}
