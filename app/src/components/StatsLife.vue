<script setup>
import { useI18n } from 'vue-i18n';
import { statLife } from '../pages/stats.js';
import StatsBars from './StatsBars.vue';

const { b } = defineProps({ b: Number });
const { t } = useI18n();
const charts = statLife(b).map((c) => (c.cols ? { ...c, max: Math.max(...c.cols.map((x) => x[1])), few: c.cols.reduce((a, x) => a + x[1], 0) < 5 } : c));
const height = (v, max) => `${v ? Math.max(2, v / max * 100).toFixed(1) : 0}%`;
</script>

<template>
  <div v-if="charts.length" class="stgrid">
    <section v-for="c in charts" :key="c.title">
      <h3>{{ c.title }}</h3><p class="hint">{{ c.few ? t('stats.tooFew') : c.note }}</p>
      <figure v-if="c.cols" class="hist pt-m"><div><i v-for="[l, v, tip] in c.cols" :key="l" :style="{ height: height(v, c.max) }" :data-tip="tip"></i></div><figcaption><span v-for="[l] in c.cols" :key="l">{{ l }}</span></figcaption></figure>
      <StatsBars v-else :rows="c.bars" />
    </section>
  </div>
  <p v-else class="missing">{{ t('stats.noDates') }}</p>
</template>
