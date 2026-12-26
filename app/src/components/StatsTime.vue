<script setup>
import { useI18n } from 'vue-i18n';
import { statTime, kmPos } from '../pages/stats-time.js';
import { words } from '../locales/words.js';
import StatsDots from './StatsDots.vue';

const { b } = defineProps({ b: Number });
const { t, n: num } = useI18n();
const T = statTime(b), months = words().months.slice(1), pct = (v) => `${Math.round(v * 100)} %`;
const ageTicks = [0, 25, 50, 75, 100].map((v) => [v / 100, String(v)]), kmTicks = [[0, t('stats.time.same')], ...[1, 10, 100, 1000, 10000].map((v) => [kmPos(v), `${num(v)} km`])];
const heat = [['births', T.births], ['weddings', T.weddings]].filter(([, rows]) => rows.length), any = T.ages.length > 9 || T.apart.length > 9 || T.stay.length > 1 || heat.length;
</script>

<template>
  <p v-if="!any" class="missing">{{ t('stats.noDates') }}</p>
  <div v-else class="stime">
    <section v-if="T.ages.length > 9"><h3>{{ t('stats.time.ages') }}</h3><p class="hint"><span class="key"><i class="s-F"></i>{{ t('stats.time.women') }} <i class="s-M"></i>{{ t('stats.time.men') }}</span></p><StatsDots :dots="T.ages" :line="T.ageLine" :ticks="ageTicks" :label="t('stats.time.ages')" /></section>
    <section v-if="T.apart.length > 9"><h3>{{ t('stats.time.apart') }}</h3><StatsDots :dots="T.apart" :line="T.apartLine" :ticks="kmTicks" :label="t('stats.time.apart')" /></section>
    <section v-if="T.stay.length > 1" class="tall"><h3>{{ t('stats.time.stay') }}</h3>
      <div class="stay"><div v-for="r in T.stay" :key="r.name" :data-tip="t('stats.time.stayTip', { n: num(r.same), all: num(r.n) }, r.n)"><span>{{ r.name }}</span><u><i :style="{ width: `${r.share * 100}%` }"></i></u><b>{{ pct(r.share) }}</b><small>{{ t('stats.time.of', { n: num(r.n) }) }}</small></div></div></section>
    <section v-for="[k, rows] in heat" :key="k"><h3>{{ t(`stats.time.${k}`) }}</h3>
      <div class="heat"><div><span></span><span v-for="m in months" :key="m">{{ m }}</span></div><div v-for="r in rows" :key="r.c"><span>{{ r.name }}</span><i v-for="(c, i) in r.cells" :key="i" :style="{ '--v': Math.min(1, c.share * 5) }" :data-tip="c.tip"></i></div></div></section>
  </div>
</template>
