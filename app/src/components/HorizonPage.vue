<script setup>
import { computed, onMounted, onUnmounted, ref, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { hideTip } from '../charts/fan.js';
import { personTip, showTip } from '../charts/surface.js';
import { P } from '../data/relations.js';
import { HZ_INK, horizon, hzAt, hzLine, openHorizon, saveHorizon } from '../pages/horizon.js';
import { firstName, openProfile } from '../pages/pages.js';
import { state } from '../ui/dom.js';
import PageFrame from './PageFrame.vue';

const { only } = defineProps({ only: String });
const { t, n: num } = useI18n();
const h = horizon(only), n = h.rows.length, span = h.y1 - h.y0, line = (i) => hzLine(h.rows[i], i, n, h.y0);
const field = useTemplateRef('field'), high = ref(600), hit = ref(-1), row = computed(() => high.value / n);
const mine = h.rows.findIndex((r) => r.id === state.focus);
const watcher = new ResizeObserver(([e]) => { high.value = e.contentRect.height; });
onMounted(() => field.value && watcher.observe(field.value));
onUnmounted(() => { watcher.disconnect(); hideTip(); });
function move(e) {
  const b = field.value.getBoundingClientRect(), year = h.y0 + (e.clientX - b.left) / b.width * span;
  hit.value = hzAt(h, year, (e.clientY - b.top) / row.value, Math.ceil(8 / row.value), 6 / b.width * span);
  if (hit.value < 0) hideTip(); else showTip(e, personTip(P(h.rows[hit.value].id)));
}
function leave() { hit.value = -1; hideTip(); }
</script>

<template>
  <PageFrame>
    <template #bar>
      <div class="chips">
        <button :aria-current="!only" @click="openHorizon()">{{ t('horizon.all') }}</button>
        <button :aria-current="!!only" :title="t('horizon.lineTip', { name: P(state.home).name })" @click="openHorizon('line')">{{ t('horizon.line', { name: firstName(P(state.home)) }) }}</button>
      </div>
      <button v-if="n" class="tb" @click="saveHorizon(only)">{{ t('common.downloadPng') }}</button>
    </template>
    <div class="hzbox">
      <p v-if="!n" class="wrap hint">{{ t('horizon.empty') }}</p>
      <template v-else>
        <div class="hzh"><h1>{{ h.first }}</h1><p>{{ t('horizon.lead', { n: num(n) }, n) }}</p>
          <ul><li v-for="g in [2, 1, 0]" :key="g"><i :style="{ opacity: HZ_INK[g] }"></i>{{ t(`horizon.grade.${g}`) }} <b>{{ num(h.counts[g]) }}</b></li></ul>
          <p v-if="h.undated" class="hint">{{ t('horizon.undated', { n: num(h.undated) }, h.undated) }}</p></div>
        <div ref="field" class="hzf" @pointerover.stop :class="{ on: hit >= 0 }" :data-pid="h.rows[hit]?.id" @pointermove="move" @pointerleave="leave" @click="(e) => { move(e); if (hit >= 0) openProfile(h.rows[hit].id); }">
          <span v-for="y in h.years" :key="y" class="hzy" :style="{ left: `${(y - h.y0) / span * 100}%` }"><b>{{ y }}</b></span>
          <svg :viewBox="`0 0 ${span} ${n}`" preserveAspectRatio="none" role="img" :aria-label="t('horizon.aria', { n: num(n), y: h.first }, n)" :style="{ '--w': `${Math.min(5, Math.max(.6, row * .62))}px` }">
            <path v-for="l in h.lines" :key="`${l.g}${l.est}`" :d="l.d" :style="{ opacity: HZ_INK[l.g] * (l.est ? .55 : 1) }" />
            <path v-if="mine >= 0" class="me" :d="line(mine)" />
            <path v-if="hit >= 0" class="hit" :d="line(hit)" />
          </svg>
        </div>
      </template>
    </div>
  </PageFrame>
</template>
