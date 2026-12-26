<script setup>
import { useI18n } from 'vue-i18n';
import { lifespan } from '../data/relations.js';
import { firstName } from '../pages/pages.js';

const { rows } = defineProps({ rows: Array }); // from lifetimesOf(); one of them is the person themselves
const { t } = useI18n();
const me = rows.find((r) => r.self), a = Math.min(...rows.map((r) => r.s)), b = Math.max(...rows.map((r) => r.e)), w = Math.max(1, b - a);
const X = (y) => `${((y - a) / w * 100).toFixed(2)}%`;
const step = w > 160 ? 50 : w > 70 ? 20 : 10, ticks = [];
for (let y = Math.ceil(a / step) * step; y <= b; y += step) ticks.push(y);
const guessed = (r) => r.estS || r.estE;
function shared(r) {
  if (r.self) return lifespan(r.p);
  if (guessed(r) || guessed(me)) return '';
  const years = Math.min(r.e, me.e) - Math.max(r.s, me.s);
  return years > 0 ? t('profile.shared', years) : t('profile.noShared');
}
</script>

<template>
  <div class="lt">
    <div class="lt-row ax"><span></span><div class="lt-t"><i v-for="y in ticks" :key="y" :style="{ left: X(y) }">{{ y }}</i></div><span></span></div>
    <button v-for="r in rows" :key="r.p.id" class="lt-row" :class="[`s-${r.p.sex}`, { self: r.self }]" :data-go="r.p.id">
      <span class="lt-n">{{ firstName(r.p) }}<em>{{ r.rel }}</em></span>
      <div class="lt-t"><b :style="{ left: X(me.s), width: X(a + me.e - me.s) }"></b><u :class="{ est: guessed(r) }" :style="{ left: X(r.s), width: `${Math.max(.8, (r.e - r.s) / w * 100).toFixed(2)}%` }"></u></div>
      <span class="lt-o">{{ shared(r) }}</span>
    </button>
  </div>
</template>
