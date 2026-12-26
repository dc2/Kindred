<script setup>
import { onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { D, P } from '../data/relations.js';
import { lostHere, mapPerson, mountMap, mp, placeFix, startMap, yearsAround } from '../pages/map.js';
import { BACK_IC, allEvents, firstName, hub, kinScope, minMax } from '../pages/pages.js';
import { prefs, state } from '../ui/dom.js';
import { num } from '../i18n.js';
import { hillPath, livingBy } from '../ui/hills.js';
import MapCard from './MapCard.vue';
import MapNote from './MapNote.vue';
import MapZoom from './MapZoom.vue';
import YearHills from './YearHills.vue';

// The places map. The canvas and what is chosen on it (mp) belong to pages/map.js; here is what lies around it.
const { at } = defineProps({ at: String }); // p:<person> for one life, l:<place>, or nothing
const { t } = useI18n();
const { spots, lost } = placeFix(), here = lostHere().length, pid = mapPerson(at), from = P(hub()), wide = !!state.page.wide;
const years = pid ? null : minMax(allEvents().filter((x) => x.e.place).map((x) => x.e.date?.y));
const counted = years ? [...kinScope()] : [], living = years && livingBy(counted, ...years), hills = years && hillPath(counted, ...years);
startMap(at ?? null);
onMounted(mountMap);
</script>

<template>
  <div v-if="!spots.size" class="wrap body">
    <p v-if="prefs.weak && D.weak" class="hint weak-n">{{ t('weak.page') }}</p>
    <h1>{{ t('map.title') }}</h1>
    <p class="lead">{{ t(here ? 'map.nonePlaced' : 'map.noPlaces') }}</p>
    <p v-if="here" class="hint">{{ t('map.howNamed') }}</p>
  </div>
  <div v-else class="mapbox">
    <div class="mapfld">
      <canvas id="mapCv" tabindex="0" role="img" :aria-label="t('map.aria')"></canvas>
      <div class="ctl mapbar">
        <button data-navback :aria-label="t('pageBar.back')" v-html="BACK_IC"></button><i></i>
        <template v-if="pid"><b :title="t('map.life')">{{ P(pid).name }}</b><button class="tog" data-tab="map">{{ t('map.family') }}</button></template>
        <template v-else>
          <b :title="t(wide ? 'map.countsWide' : 'map.counts', { name: from.name })">{{ from.name }}</b>
          <button v-if="from.id !== state.home" class="tog" data-hubhome :title="t('map.fromTip')">{{ t('map.from', { name: firstName(P(state.home)) }) }}</button>
          <button class="tog" data-kinwide :aria-pressed="wide" :title="t('map.wideTip')">{{ t('map.wide') }}</button>
          <button class="tog" data-mapdo="moves" :aria-pressed="mp.shows.moves" :title="t('map.movesTip')">{{ t('map.moves') }}</button>
          <button class="tog" data-mapdo="film" :title="t('map.filmTip')">{{ t('map.film') }}</button>
        </template>
        <button class="tog" data-mapdo="names" :aria-pressed="mp.shows.names" :title="t('map.namesTip')">{{ t('map.names') }}</button>
        <template v-if="!pid">
          <button class="tog" data-mapdo="branches" :aria-pressed="mp.shows.branches" :title="t('map.branchesTip')">{{ t('map.branches') }}</button>
          <template v-if="years && years[1] > years[0]">
            <label class="mapyr"><YearHills :d="hills" :at="mp.yr == null ? 100 : (mp.yr - years[0]) / (years[1] - years[0]) * 100"><input id="mapYr" type="range" :min="years[0]" :max="years[1]" step="1" :value="mp.yr ?? years[1]" :aria-label="t('map.year')"></YearHills><output id="mapYrT"><b>{{ mp.yr == null ? t('map.allYears') : yearsAround(mp.yr) }}</b><small>{{ mp.yr == null ? t('map.people', { n: num(counted.length) }, counted.length) : t('chart.alive', { n: num(living[mp.yr - years[0]]) }) }}</small></output></label>
            <button id="mapAll" class="tog" data-mapdo="all" :hidden="mp.yr == null">{{ t('map.allYears') }}</button>
          </template>
        </template>
      </div>
      <MapZoom />
      <MapNote :lost="!pid && lost.length ? here : null" :family="!pid" />
      <MapCard />
    </div>
  </div>
</template>
