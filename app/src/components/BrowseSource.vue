<script setup>
import { useI18n } from 'vue-i18n';
import { num } from '../i18n.js';
import { byYear } from '../charts/lenses.js';
import { P } from '../data/relations.js';
import { peopleText } from '../pages/browse.js';
import { sourceIndex } from '../pages/pages.js';
import LongList from './LongList.vue';
import PersonItem from './PersonItem.vue';

const { at } = defineProps({ at: String });
const { t } = useI18n();
const s = sourceIndex().get(at), cites = s ? s.cites.slice().sort((a, b) => (byYear(P(a.pid)) || 9e9) - (byYear(P(b.pid)) || 9e9)) : [];
</script>

<template>
  <p class="bc"><button class="link" data-tab="sources">{{ t('browse.tab.sources') }}</button></p>
  <p v-if="!s" class="missing">{{ t('browse.noSource') }}</p>
  <template v-else>
    <h1>{{ s.title }}</h1>
    <p class="lead">{{ [s.author, s.publ].filter(Boolean).join('. ') }}</p>
    <p class="hint">{{ t('browse.cited', { n: num(cites.length), people: peopleText(new Set(cites.map((c) => c.pid)).size) }, cites.length) }}</p>
    <div class="rows"><LongList v-slot="{ item: c }" :items="cites"><PersonItem :p="P(c.pid)" :right="[c.what, c.page].filter(Boolean).join(' · ')" /></LongList></div>
  </template>
</template>
