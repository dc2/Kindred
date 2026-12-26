<script setup>
import { onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { D, P } from '../data/relations.js';
import { mig, migText, migration, mountMigration, playMigration } from '../pages/migration.js';
import { BACK_IC, hub } from '../pages/pages.js';
import { prefs } from '../ui/dom.js';
import { ancestorsDist } from '../data/kinship.js';
import { hillPath } from '../ui/hills.js';
import MapZoom from './MapZoom.vue';
import YearHills from './YearHills.vue';

const { t } = useI18n();
const film = migration(), name = P(hub()).name;
const lo = Math.floor(film.y0), hi = Math.ceil(film.y1), hills = hillPath(ancestorsDist(hub()).keys(), lo, hi);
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
        <YearHills :d="hills" :at="(mig.year - lo) / (hi - lo || 1) * 100"><input id="migAt" type="range" :min="lo" :max="hi" step="1" :value="mig.year" :aria-label="t('migration.year')"></YearHills>
      </div>
      <MapZoom />
    </div>
  </div>
</template>
