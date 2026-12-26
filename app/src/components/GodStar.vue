<script setup>
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { lifespan } from '../data/relations.js';
import { firstName } from '../pages/pages.js';

const { net, p } = defineProps({ net: Object, p: Object });
const { t } = useI18n();
const over = ref(null);
const line = ({ from: a, to: b }) => `M${a.x},${a.y}Q${(a.x + b.x) * 0.36},${(a.y + b.y) * 0.36} ${b.x},${b.y}`;
const deg = (n) => (n.t * 180) / Math.PI, flip = (n) => Math.cos(n.t) < 0;
const label = (n, d) => `rotate(${deg(n)}) translate(${d},0) rotate(${flip(n) ? 180 : 0})`;
const both = (n) => n.ways.has('in') && n.ways.has('out');
const dim = (l) => over.value && l.from !== over.value && l.to !== over.value;
const short = (s) => (s.length > 27 ? s.slice(0, 26) + '…' : s);
</script>

<template>
  <figure class="gn-f star">
    <div class="gn-s">
      <svg :viewBox="net.box.join(' ')" :style="{ maxWidth: net.box[2] * 1.25 + 'px' }" role="group" :aria-label="t('net.titleOf', { name: p.name })">
        <path v-for="c in net.inner" :key="c.k" class="l in" :class="{ out: !c.ours, maybe: !c.sure }" :d="`M0,0L${c.x},${c.y}`" />
        <path v-for="(l, i) in net.lines" :key="i" class="l" :class="{ both: both(l.to), out: !l.x, maybe: l.x && !l.x.sure, dim: dim(l) }" :d="line(l)" />
        <g v-for="c in net.inner" :key="c.k" class="n kid" :class="{ out: !c.ours }" :data-go="c.p?.id" :transform="`translate(${c.x},${c.y})`" @pointerenter="over = c" @pointerleave="over = null">
          <circle r="6" /><text y="-11">{{ (c.p ? firstName(c.p) : c.name.split(/[ ,]/)[0]) || '?' }}</text><title>{{ [c.name, c.p && lifespan(c.p)].filter(Boolean).join(', ') }}</title>
        </g>
        <g v-for="n in net.outer" :key="n.k" class="n leaf" :class="{ bare: !n.who, both: both(n) }" :data-godnet="n.who?.id" :role="n.who ? 'button' : null" :tabindex="n.who ? 0 : null" @pointerenter="over = n" @pointerleave="over = null" @keydown.enter="$event.currentTarget.dispatchEvent(new MouseEvent('click', { bubbles: true }))">
          <circle :cx="n.x" :cy="n.y" r="6" /><text :transform="label(n, net.R + 12)" :text-anchor="flip(n) ? 'end' : 'start'" dy=".35em">{{ short(n.name) }}</text><title>{{ [n.name, n.who ? lifespan(n.who) : t('god.bare')].filter(Boolean).join(', ') }}</title>
        </g>
        <template v-for="(l, i) in net.lines" :key="i"><text v-if="l.x?.g.as" class="as" :transform="label(l.to, net.R - 12)" :text-anchor="flip(l.to) ? 'start' : 'end'" dy="-.35em">{{ l.x.g.as }}</text></template>
        <g class="n me" :data-go="p.id"><circle r="30" /><text dy=".35em">{{ firstName(p) }}</text></g>
      </svg>
    </div>
    <figcaption>
      <span><i class="k"></i>{{ t('net.keyIn') }}</span><span><i class="k out"></i>{{ t('net.keyOut') }}</span><span v-if="net.both.length"><i class="k both"></i>{{ t('net.keyBoth') }}</span><span v-if="net.list.some((x) => !x.sure)"><i class="k maybe"></i>{{ t('net.keyMaybe') }}</span><span><i class="ring"></i>{{ t('net.keyBare') }}</span>
    </figcaption>
  </figure>
</template>
