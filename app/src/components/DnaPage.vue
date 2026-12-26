<script setup>
import { useI18n } from 'vue-i18n';
import { P, lifespan } from '../data/relations.js';
import { bloodLabel, genName } from '../locales/kin.js';
import { DNA_TABS, dnaFan, dnaOf, dnaPct } from '../pages/dna.js';
import { firstName } from '../pages/pages.js';
import { prefs } from '../ui/dom.js';
import LongList from './LongList.vue';
import PageFrame from './PageFrame.vue';
import PersonLink from './PersonLink.vue';
import RowButton from './RowButton.vue';

const { pid, tab } = defineProps({ pid: String, tab: String });
const { t, n: num } = useI18n();
const p = P(pid), name = firstName(p), it = dnaOf(pid, tab);
</script>

<template>
  <PageFrame counts>
    <template #bar><div class="chips"><b class="pt">{{ t('dna.title') }}</b></div></template>
    <div class="wrap body">
      <h1>{{ t('dna.of', { name: p.name }) }}</h1>
      <div class="seg dna-k" role="group" :aria-label="t('dna.kind')"><button v-for="k in DNA_TABS" :key="k" :data-dna="k" :aria-selected="k === tab">{{ t(`dna.tab.${k}`) }}</button></div>
      <div class="dna">
        <div>
          <template v-if="tab === 'all'">
            <h2>{{ t('dna.living') }}</h2>
            <p class="lead">{{ it.list.length ? t('dna.relatives', { n: num(it.list.length), name }, it.list.length) : t('dna.noRelatives', { name }) }}</p>
            <div class="rows"><LongList v-slot="{ item: x }" :items="it.list"><RowButton :p="x.q" :note="x.note"><template #end>{{ x.pct }}<br>{{ x.cm }}</template></RowButton></LongList></div>
          </template>
          <p v-else-if="tab === 'x' && p.sex === 'U'" class="lead">{{ t('dna.x.unknown', { name }) }}</p>
          <template v-else-if="tab === 'x'">
            <h2>{{ t('dna.x.from') }}</h2>
            <p class="lead">{{ t(`dna.x.${p.sex}`, { name }) }} {{ t('dna.x.rule') }}</p>
            <template v-for="{ g, list } in it.gens" :key="g">
              <h3>{{ genName(g) }}</h3>
              <p class="hint">{{ t('dna.x.places', { n: list.length, all: 2 ** g }) }}</p>
              <ol><li v-for="s in list.slice(0, 12)" :key="s.n"><PersonLink :p="s.p" /> <small>{{ t('dna.x.share', { pct: dnaPct(s.x) }) }}</small></li><li v-if="list.length > 12"><small>{{ t('dna.x.more', { n: list.length - 12 }) }}</small></li></ol>
            </template>
          </template>
          <p v-else-if="!it.line" class="lead">{{ t(p.sex === 'F' ? 'dna.y.noFather' : 'dna.y.unknown', { name }) }}</p>
          <template v-else>
            <h2>{{ t('dna.line') }}</h2>
            <p class="lead">{{ t(tab === 'mt' ? 'dna.mt.lead' : p.sex === 'M' ? 'dna.y.lead' : 'dna.y.leadFather', { name }) }}</p>
            <ol><li v-for="(q, i) in it.line" :key="q.id"><PersonLink :p="q" /> <small>{{ [lifespan(q), i ? bloodLabel(i, 0, q.sex) : ''].filter(Boolean).join(' · ') }}</small></li></ol>
            <h2>{{ t('dna.carriers') }}</h2>
            <p>
              <template v-if="it.set.length < 2">{{ t('dna.noCarriers') }}</template>
              <i18n-t v-else keypath="dna.people" :plural="it.set.length" scope="global"><template #n>{{ num(it.set.length) }}</template><template #top><PersonLink :p="it.line.at(-1)" /></template></i18n-t>
              {{ it.others.length ? t('dna.testers', { n: num(it.others.length), name }, it.others.length) : t('dna.noTesters') }}
            </p>
            <div class="rows"><LongList v-slot="{ item: x }" :items="it.others"><RowButton :p="x.q" :note="lifespan(x.q) || t('common.noDates')" :end="x.rel" /></LongList></div>
          </template>
          <div v-if="it.set.length > 1" class="pa" style="margin-top: 18px"><button class="btn" data-dnahl>{{ t('dna.highlight', { n: num(it.set.length), where: t(`dna.in.${prefs.view}`) }, it.set.length) }}</button></div>
        </div>
        <figure><div v-html="dnaFan(p, tab)"></div><figcaption>{{ t(`dna.caption.${tab}`, { name }) }}</figcaption></figure>
      </div>
      <p class="hint">{{ t('dna.hint') }}</p>
    </div>
  </PageFrame>
</template>
