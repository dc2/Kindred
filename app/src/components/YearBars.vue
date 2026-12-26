<script setup>
import { useI18n } from 'vue-i18n';
import { num } from '../i18n.js';
import { perDecade } from '../pages/pages.js';

const { years } = defineProps({ years: Array, what: String }); // what: birth or event
const { t } = useI18n();
const h = perDecade(years);
</script>

<template>
  <figure v-if="h" class="hist">
    <div><i v-for="(v, i) in h.bars" :key="i" :style="{ height: `${v ? Math.max(4, v / h.max * 100).toFixed(1) : 0}%` }" :data-tip="`${h.from + i * h.step}–${h.from + (i + 1) * h.step - 1}: ${t(`browse.hist.${what}`, { n: num(v) }, v)}`"></i></div>
    <figcaption><span>{{ h.from }}</span><span>{{ t(`browse.hist.${what}${h.step}`, { n: num(h.n) }, h.n) }}</span><span>{{ h.to }}</span></figcaption>
  </figure>
</template>
