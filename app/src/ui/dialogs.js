import { createApp } from 'vue';
import KeysDialog from '../components/KeysDialog.vue';
import { i18n } from '../i18n.js';
import { D } from '../data/relations.js';
import { $, dlg, state } from './dom.js';
import { drawTrail, nav, relink, sameStep, step } from './steps.js';

/* ---------- dialogs ---------- */
let dlgApp = null;
export function openDialog(component, cls, key, props){ step(() => { dlgApp?.unmount(); state.dlg = key; dlg.className = cls || ''; dlgApp = createApp(component, props).use(i18n); dlgApp.mount('#dlgBody'); if (!dlg.open) dlg.showModal(); $('#dlgBody').scrollTop = 0; }); }
export const showKeys = () => openDialog(KeysDialog, '', 'keys');

export function init() {
  dlg.addEventListener('close', () => { // closed by hand: go back to the step before it, rather than adding one
    const cur = nav.list[nav.i], prev = nav.list[nav.i - 1], st = history.state; if (dlg.open || !D || !cur?.dlg) return;
    if (!prev || !sameStep({...cur, dlg: null}, prev)){ step(() => {}); return; }
    nav.i--; drawTrail(); if (st && st.kn === nav.id && st.i === nav.i + 1){ nav.closing = true; history.back(); } else relink();
  });
  $('#dlgClose').onclick = () => dlg.close();
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
}
