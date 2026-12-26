import { createI18n } from 'vue-i18n';
import de from './locales/de.json';
import en from './locales/en.json';

// Stays English until every text is in the catalogues: a page in two languages helps nobody.
export const i18n = createI18n({
  legacy: false,
  locale: 'en',
  messages: { de, en },
  missing: (locale, key) => { throw new Error(`no text for ${key} in ${locale}`); },
});
// for plain functions; components take both from useI18n()
export const { t, n: num } = i18n.global;
