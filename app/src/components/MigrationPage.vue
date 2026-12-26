<script setup>
import { onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { D, P } from '../data/relations.js';
import { mig, migText, migration, mountMigration, playMigration } from '../pages/migration.js';
import { BACK_IC, hub } from '../pages/pages.js';
import { prefs } from '../ui/dom.js';
import MapZoom from './MapZoom.vue';

const { t } = useI18n();
const film = migration(), name = P(hub()).name;
onMounted(mountMigration);
</script>

<template>
  <div class="mapbox night">
    <div class="mapfld">
      <canvas id="mapCv" tabindex="0" role="img" :aria-label="t('migration.aria')"></canvas>
      <div class="ctl mapbar"><button data-navback :aria-label="t('pageBar.back')" v-html="BACK_IC"></button><i></i><b>{{ t('migration.title', { name }) }}</b></div>
      <div class="migsay"><span v-if="prefs.weak && D.weak" class="weak-n">{{ t('weak.page') }}</span><b id="migYear">{{ Math.floor(mig.year) }}</b><span id="migText">{{ migText() }}</span></div>
      <div class="ctl migbar">
        <button id="migPlay" class="tog" :title="t('migration.space')" @click="playMigration(!mig.on)">{{ t(mig.on ? 'migration.pause' : mig.year >= film.y1 ? 'migration.again' : 'migration.play') }}</button>
        <input id="migAt" type="range" :min="Math.floor(film.y0)" :max="Math.ceil(film.y1)" step="1" :value="mig.year" :aria-label="t('migration.year')">
      </div>
      <MapZoom />
    </div>
  </div>
</template>
