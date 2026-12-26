<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { listNow, listQ, restart } from '../pages/browse.js';
import LongList from './LongList.vue';

const { tab } = defineProps({ tab: String }); // surnames, places or sources
const { t } = useI18n();
const list = computed(() => listNow(tab)), round = restart(list);
</script>

<template>
  <div class="lh"><input id="listQ" v-model="listQ[tab]" type="search" :placeholder="t(`browse.filter.${tab}`)" :aria-label="t(`browse.filter.${tab}`)" autocomplete="off" spellcheck="false"></div>
  <div id="rows" class="rows">
    <p v-if="tab === 'places' && !listQ.places" class="hint">{{ t('browse.countries') }}</p>
    <LongList :key="round" v-slot="{ item: x }" :items="list"><button class="row" v-bind="x.to"><span class="av sm" v-html="x.icon"></span><span class="a"><b>{{ x.name }}</b><small>{{ x.sub.filter(Boolean).join(' · ') }}</small></span><span class="b">{{ x.n }}</span></button></LongList>
    <p v-if="!list.length" class="missing">{{ t(`browse.none.${tab}`) }}</p>
  </div>
</template>
