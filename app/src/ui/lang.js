import { i18n } from '../i18n.js';
import { rebuild } from '../data/weak.js';
import { prefs, savePrefs } from './dom.js';

// Dates, names of events and all that is worked out from the file are in the language too, so the file is built again.
export function setLang(l){ prefs.lang = l; savePrefs(); i18n.global.locale.value = l; rebuild(); }
export function init(){ if (prefs.lang) i18n.global.locale.value = prefs.lang; }
