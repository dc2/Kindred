<script setup>
import { useI18n } from 'vue-i18n';
import ShellMenu from './ShellMenu.vue';

// The end of a view's name (class lf) is left out on a phone.
const { t } = useI18n();
</script>

<template>
  <header class="bar">
    <a class="brand" href="#" id="brand" :aria-label="t('shell.brand')">
      <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 27V17M16 17l-7-6M16 17l7-6" stroke="var(--line)" stroke-width="2.2" fill="none" stroke-linecap="round" /><circle cx="16" cy="27" r="4" fill="var(--brand)" /><circle cx="8" cy="9" r="4.2" fill="var(--b1)" /><circle cx="24" cy="9" r="4.2" fill="var(--b3)" /><circle cx="16" cy="17" r="2.6" fill="var(--line)" /></svg>
      <span>Kindred</span>
    </a>
    <button class="file-chip" id="fileChip" hidden :title="t('shell.fileTip')"><b id="fileName"></b><span id="fileCount"></span></button>
    <div class="spacer"></div>
    <div class="search" id="searchBox" hidden>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input id="q" type="search" :placeholder="t('shell.search')" autocomplete="off" spellcheck="false" :aria-label="t('shell.searchLabel')" aria-controls="results">
      <kbd>/</kbd>
      <div class="results" id="results" role="listbox" hidden></div>
    </div>
    <button class="btn" id="browseBtn" data-act="browse" :title="t('shell.browseTip')" aria-pressed="false" hidden>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5V20" /></svg><span>{{ t('shell.browse') }}</span>
    </button>
    <button class="btn" id="statsBtn" data-act="stats" :title="t('shell.statsTip')" aria-pressed="false" hidden>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 20v-7M12 20V4M19 20v-11" /></svg><span>{{ t('menu.stats') }}</span>
    </button>
    <div class="seg" id="viewSeg" role="tablist" hidden>
      <button role="tab" data-view="tree" aria-selected="true">{{ t('shell.view.tree') }}</button>
      <button role="tab" data-view="fan" aria-selected="false">{{ t('shell.view.fan') }}<span class="lf">{{ t('shell.view.fanMore') }}</span></button>
      <button role="tab" data-view="time" aria-selected="false">{{ t('shell.view.time') }}<span class="lf">{{ t('shell.view.timeMore') }}</span></button>
      <button role="tab" data-view="ped" aria-selected="false">{{ t('shell.view.ped') }}<span class="lf">{{ t('shell.view.pedMore') }}</span></button>
      <button role="tab" data-view="film" aria-selected="false">{{ t('shell.view.film') }}</button>
      <button role="tab" data-act="map" aria-selected="false" :title="t('shell.mapTip')">{{ t('shell.view.map') }}</button>
    </div>
    <button class="btn icon" id="panelBtn" :title="t('shell.panelTip')" aria-pressed="false" hidden>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M15 4v16" /></svg>
    </button>
    <div class="menu-wrap">
      <button class="btn icon" id="menuBtn" :title="t('shell.menu')" aria-haspopup="menu" aria-expanded="false">
        <svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
      </button>
      <ShellMenu />
    </div>
  </header>
</template>
