<script setup>
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { NET_BOX } from '../pages/godnet.js';

const { net, sur } = defineProps({ net: Object, sur: String });
const { t } = useI18n();
const over = ref(null);
const line = (e) => { const a = net.at.get(e.a), b = net.at.get(e.b), bend = 0.12; return `M${a.x},${a.y}Q${(a.x + b.x) / 2 + (b.y - a.y) * bend},${(a.y + b.y) / 2 - (b.x - a.x) * bend} ${b.x},${b.y}`; };
const near = new Map(net.nodes.map((n) => [n.name, new Set([n.name])]));
for (const e of net.edges) { near.get(e.a).add(e.b); near.get(e.b).add(e.a); }
const at = () => over.value || (near.has(sur) ? sur : null);
const dimNode = (n) => at() && !near.get(at()).has(n.name), dimEdge = (e) => at() && e.a !== at() && e.b !== at();
const tipOf = (e) => [e.ab && t('net.tie', { child: e.a, god: e.b, n: e.ab }), e.ba && t('net.tie', { child: e.b, god: e.a, n: e.ba })].filter(Boolean).join(' · ');
</script>

<template>
  <figure class="gn-f">
    <svg :viewBox="NET_BOX" role="group" :aria-label="t('net.title')">
      <path v-for="e in net.edges" :key="e.a + e.b" class="l" :class="{ both: e.ab && e.ba, dim: dimEdge(e) }" :d="line(e)" :stroke-width="1 + 1.1 * Math.sqrt(e.list.length)"><title>{{ tipOf(e) }}</title></path>
      <g v-for="n in net.nodes" :key="n.name" class="n" :class="{ on: n.name === sur, dim: dimNode(n) }" :transform="`translate(${n.x},${n.y})`" :data-godname="n.name" role="button" tabindex="0" :aria-label="n.name" @pointerenter="over = n.name" @pointerleave="over = null" @keydown.enter="$event.currentTarget.dispatchEvent(new MouseEvent('click', { bubbles: true }))">
        <circle :r="n.r" /><text :y="n.r + 13">{{ n.name }}</text>
      </g>
    </svg>
    <figcaption><span><i class="k"></i>{{ t('net.keyLine') }}</span><span><i class="k both"></i>{{ t('net.keyBoth') }}</span></figcaption>
  </figure>
</template>
