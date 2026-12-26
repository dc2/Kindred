<script setup>
import { useI18n } from 'vue-i18n';
import ShellHeader from './ShellHeader.vue';
import ShellStage from './ShellStage.vue';

// The page itself. It is drawn once; the modules fill, show and hide what is in it. Only texts and titles are bound here,
// so a change of language leaves everything else as it is. What a module writes has no text here.
const { t } = useI18n();
</script>

<template>
  <div class="app no-panel" id="app">
    <ShellHeader />

    <nav class="trail" id="trail" :aria-label="t('shell.trail')" hidden>
      <button class="tb" id="backBtn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>{{ t('pageBar.back') }}</button>
      <button class="tb" id="homeBtn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11l8-7 8 7M6 10v9h12v-9" /></svg>{{ t('shell.overview') }}</button>
      <div class="crumbs" id="crumbs"></div>
      <button class="tb go" id="downBtn" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6" /></svg><span id="downText"></span></button>
    </nav>
    <main class="main">
      <ShellStage />
      <aside class="panel" id="panel" :aria-label="t('shell.panel')">
        <div id="panelBody"></div>
      </aside>
      <article class="page" id="page" tabindex="-1" :aria-label="t('shell.page')" hidden></article>
    </main>
  </div>

  <div class="tip" id="tip" hidden></div>
  <div class="toast" id="toast" role="status" hidden></div>
  <div class="drop" id="drop" hidden><div>{{ t('shell.drop') }}</div></div>
  <div class="busy" id="busy" hidden><div class="spinner"></div><div id="busyText"></div></div>
  <dialog id="dlg"><button class="btn icon x" id="dlgClose" :aria-label="t('shell.close')"><svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg></button><div class="db" id="dlgBody"></div></dialog>
  <input type="file" id="fileIn" accept=".ged,.gedcom,.GED,.txt,text/plain" hidden>
  <input type="file" id="cmpIn" accept=".ged,.gedcom,.GED,.txt,text/plain" hidden>
  <input type="file" id="dirIn" webkitdirectory multiple hidden>
</template>
