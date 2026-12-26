<script setup>
import { useI18n } from 'vue-i18n';
import { byYear } from '../charts/lenses.js';
import { P } from '../data/relations.js';
import { chainStart, handSteps } from '../pages/chain.js';
import { hub, kinScope, yearsText } from '../pages/pages.js';
import { statChains } from '../pages/stats.js';
import { state } from '../ui/dom.js';
import ChainStrip from './ChainStrip.vue';
import PersonLink from './PersonLink.vue';

const { b } = defineProps({ b: Number });
const { t } = useI18n();
const far = !b && hub() === state.home && handSteps().at(-1), hand = far && kinScope().has(far.id) ? far : null;
const chains = statChains(b).map((c, i) => ({ ...c, runs: c.runs.map((ids, k) => ({
  ids, path: `${i}:${k}`, tag: c.tags ? `, ${c.tags[k]}` : '', size: t(c.k === 'names' ? 'stats.times' : 'stats.generations', ids.length), years: yearsText(ids.map((id) => byYear(P(id)))),
  ends: t('stats.to', { a: P(ids[0]).name, b: P(ids.at(-1)).name }),
})) }));
</script>

<template>
  <section v-if="hand" class="chn">
    <h2>{{ t('stats.hands.title') }}</h2><p class="hint">{{ t('stats.hands.note') }}</p>
    <p class="big">
      <i18n-t keypath="stats.hands.text" scope="global"><template #hands><b>{{ t('stats.hands.n', hand.d) }}</b></template><template #a><PersonLink :p="P(chainStart())" /></template><template #b><PersonLink :p="P(hand.id)" /></template><template #y>{{ hand.y }}</template></i18n-t>
      {{ ' ' }}<button class="link" :data-chain="hand.id">{{ t('stats.hands.see') }}</button>
    </p>
  </section>
  <section v-for="c in chains" :key="c.k" class="chn">
    <h2>{{ c.title }}</h2><p class="hint">{{ c.note }}</p>
    <template v-for="(r, k) in c.runs" :key="k">
      <template v-if="!k"><p class="big"><b>{{ r.size }}</b>{{ r.tag }}<template v-if="r.years">, {{ t('stats.bornYears', { years: r.years }) }}</template>{{ ' ' }}<button class="link" :data-stpath="r.path">{{ t('stats.inTree') }}</button></p><ChainStrip :ids="r.ids" /></template>
      <details v-else>
        <summary>{{ k + 1 }}. {{ t('stats.generations', r.ids.length) }}{{ r.tag }}: {{ r.ends }}</summary>
        <p><b>{{ r.size }}</b>{{ r.tag }}<template v-if="r.years">, {{ t('stats.bornYears', { years: r.years }) }}</template>{{ ' ' }}<button class="link" :data-stpath="r.path">{{ t('stats.inTree') }}</button></p><ChainStrip :ids="r.ids" />
      </details>
    </template>
  </section>
  <p v-if="!chains.length && !hand" class="missing">{{ t('stats.noChain') }}</p>
</template>
