import { createApp } from 'vue';
import AppShell from '../components/AppShell.vue';
import { i18n } from '../i18n.js';

// The page is there before any other module looks for its elements: main.js imports this one first, and it runs while loading.
createApp(AppShell).use(i18n).mount('#shell');
