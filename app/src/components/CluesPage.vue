<script setup>
import { onMounted, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { P } from '../data/relations.js';
import { firstName } from '../pages/pages.js';
import { CASES, allCases } from '../pages/questions.js';
import { state } from '../ui/dom.js';
import LongList from './LongList.vue';
import OpenCase from './OpenCase.vue';
import PageFrame from './PageFrame.vue';

const { tab } = defineProps({ tab: { type: String, default: 'parents' } });
const { t, n: num } = useI18n();
const all = allCases(), list = all.filter((c) => c.k === tab), couples = tab === 'parents' ? list.filter((c) => c.cand.length).length : 0;
const tabs = useTemplateRef('tabs');
onMounted(() => tabs.value.querySelector('[aria-current=true]').scrollIntoView({ block: 'nearest', inline: 'center' }));
</script>

<template>
  <PageFrame counts>
    <template #bar><div ref="tabs" class="chips tabs"><button v-for="k in CASES" :key="k" :data-clue="k" :aria-current="k === tab">{{ t(`questions.tab.${k}`) }} <i>{{ num(all.filter((c) => c.k === k).length) }}</i></button></div></template>
    <div class="wrap body">
      <h1>{{ t('questions.title') }}</h1>
      <p class="lead">{{ t('questions.lead', { name: firstName(P(state.home)) }) }}</p>
      <p v-if="couples" class="hint">{{ t('questions.couples', { n: num(couples) }, couples) }}</p>
      <div class="pa cx-a"><button v-if="all.length" class="btn sm" data-clueact="csv">{{ t('questions.csv') }}</button><button class="btn sm" data-act="checks">{{ t('questions.checks') }}</button></div>
      <div class="rows cases"><LongList v-if="list.length" v-slot="{ item }" :items="list"><OpenCase :c="item" full /></LongList><p v-else class="missing">{{ t('questions.none') }}</p></div>
    </div>
  </PageFrame>
</template>
