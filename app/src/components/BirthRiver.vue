<script setup>
import { useI18n } from 'vue-i18n';
import { riverSVG } from '../pages/stats-pictures.js';

// Births through time, a band for each branch, or only for branch b.
const { people, b } = defineProps({ people: Array, b: { type: Number, default: 0 } });
const { t } = useI18n();
const r = riverSVG(people, b);
</script>

<template>
  <figure v-if="r" class="rv"><svg :viewBox="r.box" role="img" :aria-label="t('stats.river.one')" v-html="r.svg"></svg><figcaption>{{ t(`stats.river.${r.text}`) }}</figcaption></figure>
</template>
