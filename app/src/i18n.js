import { watch } from 'vue';
import { createI18n } from 'vue-i18n';
import { useWords } from './locales/words.js';

// Every area has a catalogue of its own (locales/<area>/en.json and de.json); its name is the first part of the key.
const files = import.meta.glob('./locales/*/*.json', { eager: true, import: 'default' });
const messages = { en: {}, de: {} };
for (const [path, texts] of Object.entries(files)) { const [, area, lang] = /locales\/(.+)\/(\w+)\.json$/.exec(path); messages[lang][area] = texts; }

// ui/lang.js sets the language chosen, or that of the browser, before anything is drawn from a file.
export const i18n = createI18n({
  legacy: false,
  locale: 'en',
  messages,
  missing: (locale, key) => { throw new Error(`no text for ${key} in ${locale}`); },
});
// for plain functions; components take both from useI18n()
export const { t, n: num } = i18n.global;
export const lang = () => i18n.global.locale.value;
export const dateText = (at, opts) => new Intl.DateTimeFormat({ en: 'en-GB' }[lang()] || lang(), opts).format(at);
export const dayMonth = (d, m) => dateText(Date.UTC(2000, m - 1, d), { day: 'numeric', month: 'long', timeZone: 'UTC' });
// the words of the parser and the page itself follow the language
watch(i18n.global.locale, l => { useWords(l); document.documentElement.lang = l; }, { immediate: true, flush: 'sync' });
