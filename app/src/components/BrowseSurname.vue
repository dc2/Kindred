<script setup>
import { useI18n } from 'vue-i18n';
import { num } from '../i18n.js';
import { byYear } from '../charts/lenses.js';
import { ancestorsDist } from '../data/kinship.js';
import { P, lifespan, shortPlace } from '../data/relations.js';
import { peopleText } from '../pages/browse.js';
import { countBy, firstName, placeKey, surnameIndex } from '../pages/pages.js';
import { state } from '../ui/dom.js';
import LongList from './LongList.vue';
import PersonItem from './PersonItem.vue';
import PersonLink from './PersonLink.vue';
import YearBars from './YearBars.vue';

const { at } = defineProps({ at: String });
const { t } = useI18n();
const ps = (surnameIndex().get(at) || []).slice().sort((a, b) => (byYear(a) || 9e9) - (byYear(b) || 9e9)), first = ps.find(byYear), people = peopleText(ps.length);
const places = countBy(ps.map((p) => p.birth?.place && placeKey(p.birth.place))).slice(0, 8), given = countBy(ps.map((p) => p.given && firstName(p))).slice(0, 8);
const anc = ancestorsDist(state.home), mine = ps.filter((p) => anc.has(p.id) && p.id !== state.home).length;
</script>

<template>
  <p class="bc"><button class="link" data-tab="surnames">{{ t('browse.tab.surnames') }}</button></p>
  <h1>{{ at }}</h1>
  <p class="lead">
    <i18n-t v-if="first" keypath="browse.surnameFrom" scope="global"><template #people>{{ people }}</template><template #who><PersonLink :p="first" /></template><template #life>{{ lifespan(first) }}</template></i18n-t>
    <template v-else>{{ t('browse.surnameLead', { people }) }}</template>
    {{ mine ? t('browse.surnameMine', { n: num(mine), name: firstName(P(state.home)) }, mine) : '' }}
  </p>
  <YearBars :years="ps.map(byYear)" what="birth" />
  <div class="two even">
    <div><h3>{{ t('browse.birthplaces') }}</h3><div class="tags"><button v-for="[k, n] in places" :key="k" :data-place="k">{{ shortPlace(k) }} <i>{{ n }}</i></button><span v-if="!places.length" class="missing">{{ t('browse.noPlaces') }}</span></div></div>
    <div><h3>{{ t('browse.givenNames') }}</h3><div class="tags"><span v-for="[k, n] in given" :key="k">{{ k }} <i>{{ n }}</i></span></div></div>
  </div>
  <h3>{{ t('browse.oldest') }}</h3>
  <div class="rows"><LongList v-slot="{ item }" :items="ps"><PersonItem :p="item" /></LongList></div>
</template>
