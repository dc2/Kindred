<script setup>
import { useI18n } from 'vue-i18n';

// room: how many rows there is always room for, so that nothing moves when who counts changes
const { rows, room } = defineProps({ rows: Array, room: { type: Number, default: 0 } });
const { n } = useI18n();
const max = Math.max(1, ...rows.map((r) => r[1])), pad = Math.max(0, room - rows.length);
</script>

<template>
  <div class="bars">
    <div v-for="[l, v] in rows" :key="l" class="barrow"><span class="lb">{{ l }}</span><span class="tr"><i :style="{ width: `${(v / max * 100).toFixed(1)}%` }"></i></span><span class="v">{{ n(v) }}</span></div>
    <div v-for="i in pad" :key="i" class="barrow nil" aria-hidden="true"><span class="lb">–</span><span class="tr"></span><span class="v">0</span></div>
  </div>
</template>
