<script setup>
import { useI18n } from 'vue-i18n';
import { D } from '../data/relations.js';
import { allDocs, docFamilies, lost, openDocs } from '../pages/docwall.js';
import DocTable from './DocTable.vue';
import DocWall from './DocWall.vue';
import PageFrame from './PageFrame.vue';
import PicHint from './PicHint.vue';

const { tab } = defineProps({ tab: String }); // 'list', or the wall
const { t, n: num } = useI18n();
const docs = allDocs(), missing = docs.filter(lost).length, sourced = docFamilies().reduce((n, f) => n + f.sourced, 0);
</script>

<template>
  <PageFrame>
    <template #bar>
      <div class="chips"><button :aria-current="!tab" @click="openDocs()">{{ t('docwall.wall') }}</button><button :aria-current="!!tab" @click="openDocs('list')">{{ t('docwall.list') }}</button></div>
    </template>
    <div class="wrap body dwp">
      <h1>{{ t('docwall.title') }}</h1>
      <p v-if="!docs.length" class="lead">{{ t('docwall.empty') }}</p>
      <template v-else>
        <p class="lead">{{ t('docwall.lead', { n: num(docs.length), some: num(sourced), all: num(D.people.size) }, docs.length) }}</p>
        <PicHint v-if="missing" :n="missing" />
        <DocTable v-if="tab" /><DocWall v-else />
      </template>
    </div>
  </PageFrame>
</template>
