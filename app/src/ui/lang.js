import { i18n, lang } from '../i18n.js';
import { D } from '../data/relations.js';
import { rebuild } from '../data/weak.js';
import { prefs, savePrefs } from './dom.js';
import { nameFile } from './files.js';
import { closeMenu, menu } from './menu.js';
import { drawTrail } from './steps.js';

// Dates, names of events and all that is worked out from the file are in the language too, so the file is built again
// and everything the modules wrote is written anew. The texts of components follow by themselves.
export function setLang(l){
  prefs.lang = l; savePrefs(); if (l === lang()) return;
  i18n.global.locale.value = l; if (!D) return;
  rebuild(); nameFile(); drawTrail();
}
export function init(){
  i18n.global.locale.value = prefs.lang || (navigator.language.startsWith('de') ? 'de' : 'en');
  menu.addEventListener('click', e => { const b = e.target.closest('[data-lang]'); if (b){ closeMenu(); setLang(b.dataset.lang); } });
}
