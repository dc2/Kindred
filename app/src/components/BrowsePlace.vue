<script setup>
import { useI18n } from 'vue-i18n';
import { num } from '../i18n.js';
import { P } from '../data/relations.js';
import { peopleText } from '../pages/browse.js';
import { gmapsURL, placeFix } from '../pages/map.js';
import BranchShares from './BranchShares.vue';
import { countBy, placeIndex, placeKey, placeParts, yearsText } from '../pages/pages.js';
import LongList from './LongList.vue';
import YearBars from './YearBars.vue';

const { at } = defineProps({ at: String });
const { t } = useI18n();
const idx = placeIndex(), n = idx.get(at), up = [], kids = n ? [...n.kids].map((k) => idx.get(k)).sort((a, b) => b.pids.size - a.pids.size) : [];
for (let u = n?.up; u; u = idx.get(u).up) up.unshift(idx.get(u));
const surnames = n ? countBy([...n.pids].map((id) => P(id).surname)).slice(0, 10) : [], ys = n ? n.evs.map((x) => x.e.date?.y) : [], years = yearsText(ys);
const evs = n ? n.evs.slice().sort((a, b) => (a.e.date?.sort ?? 9e9) - (b.e.date?.sort ?? 9e9)) : [];
const who = (x) => (x.pid2 ? t('common.and', { a: P(x.pid).name, b: P(x.pid2).name }) : P(x.pid).name);
</script>

<template>
  <p class="bc"><button class="link" data-tab="places">{{ t('browse.tab.places') }}</button><template v-for="u in up" :key="u.key"> › <button class="link" :data-place="u.key">{{ u.name }}</button></template></p>
  <h1>{{ n ? n.name : at }}</h1>
  <p v-if="!n" class="missing">{{ t('browse.nothingHere') }}</p>
  <template v-else>
    <p class="lead">{{ t(years ? 'browse.placeYears' : 'browse.placeLead', { people: peopleText(n.pids.size), events: t('browse.events', { n: num(evs.length) }, evs.length), years }) }}</p>
    <div v-if="evs.some((x) => placeFix().fix.has(placeKey(x.e.place)))" class="pa">
      <button class="btn sm" :data-map="`l:${at}`">{{ t('browse.onMap') }}</button>
      <a v-if="gmapsURL(at)" class="btn sm" :href="gmapsURL(at)" target="_blank" rel="noopener noreferrer">{{ t('browse.gmaps') }}</a>
    </div>
    <YearBars :years="ys" what="event" />
    <div><BranchShares :ids="[...n.pids]" /></div>
    <template v-if="kids.length"><h3>{{ t('browse.within', { name: n.name }) }}</h3><div class="tags"><button v-for="k in kids.slice(0, 40)" :key="k.key" :data-place="k.key">{{ k.name }} <i>{{ k.pids.size }}</i></button></div></template>
    <h3>{{ t('browse.familiesHere') }}</h3>
    <div class="tags"><button v-for="[s, c] in surnames" :key="s" :data-sur="s">{{ s }} <i>{{ c }}</i></button></div>
    <h3>{{ t('browse.happened') }}</h3>
    <div class="rows"><LongList v-slot="{ item: x }" :items="evs"><button class="row ev-row" :class="`s-${P(x.pid).sex}`" :data-go="x.pid"><span class="w">{{ x.e.date?.text || t('browse.undated') }}</span><span class="a"><b>{{ who(x) }}</b><small>{{ x.e.label }}{{ x.e.value ? `: ${x.e.value}` : '' }}</small></span><span class="b">{{ kids.length ? placeParts(x.e.place)[0] : '' }}</span></button></LongList></div>
  </template>
</template>
