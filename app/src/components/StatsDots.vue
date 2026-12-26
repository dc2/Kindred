<script setup>
import { onUnmounted, ref, useTemplateRef } from 'vue';
import { hideTip } from '../charts/fan.js';
import { showTip } from '../charts/surface.js';
import { P } from '../data/relations.js';
import { openProfile } from '../pages/pages.js';
import { esc } from '../ui/dom.js';

// Everyone a dot over the years, with a line through them. y runs from 0 to 1; ticks: [y, text].
const { dots, line, ticks, label } = defineProps({ dots: Array, line: Array, ticks: Array, label: String });
const x0 = Math.floor(Math.min(...dots.map((d) => d.x)) / 10) * 10 - 5, x1 = Math.ceil(Math.max(...dots.map((d) => d.x)) / 10) * 10 + 5, px = (x) => (x - x0) / (x1 - x0) * 1000, py = (y) => (1 - y) * 100;
const groups = ['M', 'F', 'U'].map((s) => [s, dots.filter((d) => (d.sex === s) || (s === 'U' && !'MF'.includes(d.sex))).map((d) => `M${px(d.x).toFixed(1)} ${py(d.y).toFixed(1)}h0`).join('')]).filter((g) => g[1]);
const way = line.map((p, i) => (p ? `${line[i - 1] ? 'L' : 'M'}${px(p[0]).toFixed(1)} ${py(p[1]).toFixed(1)}` : '')).join('');
const step = x1 - x0 > 400 ? 100 : 50, years = []; for (let y = Math.ceil(x0 / step) * step; y <= x1; y += step) years.push(y);
const box = useTemplateRef('box'), hit = ref(null);
function move(e) {
  const b = box.value.getBoundingClientRect(); let best = null, bd = 16;
  for (const d of dots) { const m = Math.hypot(px(d.x) / 1000 * b.width - (e.clientX - b.left), py(d.y) / 100 * b.height - (e.clientY - b.top)); if (m < bd) { bd = m; best = d; } }
  hit.value = best; if (best) showTip(e, `<b>${esc(best.name || P(best.id).name)}</b><span>${esc(String(best.x))}</span><span>${esc(best.tip)}</span>`); else hideTip();
}
function leave() { hit.value = null; hideTip(); }
onUnmounted(hideTip);
</script>

<template>
  <figure class="sdots">
    <div ref="box" :class="{ on: hit }" :data-pid="hit?.id" role="img" :aria-label="label" @pointerover.stop @pointermove="move" @pointerleave="leave" @click="(e) => { move(e); if (hit) openProfile(hit.id); }">
      <span v-for="[y, text] in ticks" :key="text" class="ty" :style="{ top: `${py(y)}%` }"><b>{{ text }}</b></span>
      <span v-for="y in years" :key="y" class="tx" :style="{ left: `${px(y) / 10}%` }"><b>{{ y }}</b></span>
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path v-for="[s, d] in groups" :key="s" class="d" :class="`s-${s}`" :d="d" /><path class="l" :d="way" /><path v-if="hit" class="h" :d="`M${px(hit.x)} ${py(hit.y)}h0`" /></svg>
    </div>
  </figure>
</template>
