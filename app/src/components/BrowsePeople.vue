<script setup>
import { computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { filters, listQ, peopleNow, peopleText, restart, setSort, sorts, yearsOf } from '../pages/browse.js';
import { asked, setFound } from '../pages/explorer.js';
import LongList from './LongList.vue';
import PeopleFilters from './PeopleFilters.vue';
import PersonItem from './PersonItem.vue';

const { t } = useI18n();
const list = computed(peopleNow), round = restart(list);
watch(list, setFound, { immediate: true, flush: 'sync' }); // for the chart and the CSV file
const age = (p) => (listQ.sort === 'age' && yearsOf(p) >= 0 ? t('common.years', yearsOf(p)) : undefined);
</script>

<template>
  <div class="lh">
    <input id="listQ" v-model="listQ.people" type="search" :placeholder="t('browse.filter.people')" :aria-label="t('browse.filter.people')" autocomplete="off" spellcheck="false">
    <select id="onlySel" :aria-label="t('browse.show')" :value="listQ.only" @input="listQ.only = $event.target.value"><option v-for="[v, l] in filters()" :key="v" :value="v">{{ l }}</option></select>
    <select id="sortSel" :aria-label="t('browse.sortBy')" :value="listQ.sort" @input="setSort($event.target.value)"><option v-for="[v, l] in sorts()" :key="v" :value="v">{{ l }}</option></select>
    <span id="listN" class="hint">{{ peopleText(list.length) }}</span>
  </div>
  <PeopleFilters />
  <div class="ask-a">
    <button class="btn sm" data-found="show">{{ t('explorer.highlight') }}</button>
    <button class="btn sm" data-found="csv">{{ t('explorer.csv') }}</button>
    <button class="btn sm" data-found="clear" :hidden="!asked() && !listQ.people && !listQ.only">{{ t('explorer.clear') }}</button>
  </div>
  <div id="rows" class="rows">
    <LongList :key="round" v-slot="{ item }" :items="list"><PersonItem :p="item" :right="age(item)" /></LongList>
    <p v-if="!list.length" class="missing">{{ t('browse.none.people') }}</p>
  </div>
</template>
