<script setup>
import { useI18n } from 'vue-i18n';

// The main menu. menu.js opens it and names the selected person in #mgWho; the search box finds entries by their first text.
const { t, locale } = useI18n();
</script>

<template>
  <div class="menu" id="menu" role="menu" hidden>
    <div class="mc">
      <div class="mg" role="group" aria-labelledby="mgWho"><h4 id="mgWho"></h4>
        <button data-act="profile" role="menuitem" data-need="file">{{ t('menu.profile') }} <kbd>P</kbd></button>
        <button data-act="day" role="menuitem" data-need="file">{{ t('menu.day') }}</button>
        <button data-act="relate" role="menuitem" data-need="file">{{ t('menu.relate') }}</button>
        <button data-act="crest" role="menuitem" data-need="file">{{ t('menu.crest') }}</button>
        <button data-act="dna" role="menuitem" data-need="file">{{ t('menu.dna') }}</button>
      </div>
      <div class="mg" role="group" aria-labelledby="mgFind"><h4 id="mgFind">{{ t('menu.research') }}</h4>
        <button data-act="clues" role="menuitem" data-need="file">{{ t('menu.clues') }}</button>
        <button data-act="checks" role="menuitem" data-need="file">{{ t('menu.checks') }}</button>
        <button data-act="docs" role="menuitem" data-need="file">{{ t('menu.docs') }}</button>
        <button data-act="notes" role="menuitem" data-need="file">{{ t('menu.notes') }}</button>
      </div>
    </div>
    <div class="mc">
      <div class="mg" role="group" aria-labelledby="mgSee"><h4 id="mgSee">{{ t('menu.family') }}</h4>
        <button data-act="cal" role="menuitem" data-need="file">{{ t('menu.cal') }}</button>
        <button data-act="lines" role="menuitem" data-need="file">{{ t('menu.lines') }} <kbd>L</kbd></button>
        <button data-act="list" role="menuitem" data-need="file">{{ t('menu.list') }} <kbd>A</kbd></button>
        <button data-act="chain" role="menuitem" data-need="file">{{ t('menu.chain') }} <kbd>K</kbd></button>
        <button data-act="horizon" role="menuitem" data-need="file">{{ t('menu.horizon') }}</button>
        <button data-act="meet" role="menuitem" data-need="file">{{ t('menu.meet') }}</button>
        <button data-act="god" role="menuitem" data-need="file">{{ t('menu.god') }}</button>
      </div>
    </div>
    <div class="mc">
      <div class="mg" role="group" aria-labelledby="mgOut"><h4 id="mgOut">{{ t('menu.out') }}</h4>
        <button data-act="book" role="menuitem" data-need="file">{{ t('menu.book') }}</button>
        <button data-act="poster" role="menuitem" data-need="file">{{ t('menu.poster') }}</button>
        <button data-act="export" role="menuitem" data-need="file">{{ t('menu.export') }} <kbd>E</kbd></button>
        <button data-act="share" role="menuitem" data-need="file">{{ t('menu.share') }}</button>
      </div>
      <div class="mg" role="group" aria-labelledby="mgFile"><h4 id="mgFile">{{ t('menu.file') }}</h4>
        <button data-act="open" role="menuitem">{{ t('menu.open') }} <kbd>O</kbd></button>
        <button data-act="compare" role="menuitem" data-need="file">{{ t('menu.compare') }}</button>
        <button data-act="photos" role="menuitem" data-need="file">{{ t('menu.photos') }}</button>
        <button data-act="close" role="menuitem" data-need="file">{{ t('menu.close') }}</button>
      </div>
    </div>
    <div class="mf">
      <button data-act="sample" role="menuitem">{{ t('menu.sample') }}</button>
      <div class="seg" role="group" :aria-label="t('menu.lang')">
        <button v-for="(name, l) in { en: 'English', de: 'Deutsch' }" :key="l" :data-lang="l" :lang="l" role="menuitemradio" :aria-checked="locale === l">{{ name }}</button>
      </div>
      <button data-act="keys" role="menuitem">{{ t('menu.keys') }} <kbd>?</kbd></button>
    </div>
    <!-- one click away elsewhere, listed so that the search box finds them -->
    <div hidden>
      <button data-act="map">{{ t('menu.map') }}</button>
      <button data-act="migration">{{ t('menu.migration') }}</button>
      <button data-act="dive">{{ t('menu.dive') }}</button>
      <button data-act="stats">{{ t('menu.stats') }}</button>
      <button data-act="weak">{{ t('menu.weak') }}</button>
      <button data-act="film">{{ t('menu.film') }}</button>
      <button data-act="leaf">{{ t('menu.leaf') }}</button>
      <button data-act="sky">{{ t('menu.sky') }}</button>
      <button data-act="rings">{{ t('menu.rings') }}</button>
      <button data-act="river">{{ t('menu.river') }}</button>
      <button data-act="patterns">{{ t('menu.patterns') }}</button>
      <button data-act="file">{{ t('menu.about') }}</button>
      <button data-act="lang">{{ t('menu.langOther') }}</button>
    </div>
  </div>
</template>
