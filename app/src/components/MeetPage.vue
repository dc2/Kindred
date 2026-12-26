<script setup>
import { useI18n } from 'vue-i18n';
import { P } from '../data/relations.js';
import { listJoin, numw } from '../data/story.js';
import { genName } from '../locales/kin.js';
import { branchInfo } from '../pages/browse.js';
import { pct } from '../pages/lines.js';
import { meetsOf, tieCouples } from '../pages/meet.js';
import { firstName } from '../pages/pages.js';
import { state } from '../ui/dom.js';
import MeetCard from './MeetCard.vue';
import MeetFigure from './MeetFigure.vue';
import PageFrame from './PageFrame.vue';
import PersonLink from './PersonLink.vue';

const MAX = 60;
const { t, n } = useI18n();
const m = meetsOf(state.home), home = P(state.home), name = firstName(home), ties = tieCouples();
const cross = m.loops.filter((l) => l.cross), inside = m.loops.filter((l) => !l.cross);
const lists = [{ k: 'between', loops: cross }, { k: 'inside', loops: inside }].filter((x) => x.loops.length);
const lead = !m.loops.length ? t('meet.none', { name: home.name }) : t('meet.lead', {
  name, places: n(m.gens.slice(1).flat().length), people: n(m.at.size), cases: t('meet.cases', m.loops.length),
  cross: !cross.length ? '' : cross.length === m.loops.length ? t('meet.crossAll') : t('meet.crossSome', { n: numw(cross.length) }, cross.length),
});
const branches = (bits) => listJoin(branchInfo().filter((b) => bits & 1 << (b.i - 1)).map((b) => b.name));
const gens = m.gens.map((gen, g) => ({ g, n: gen.length, d: new Set(gen.map((s) => s.pid)).size })).filter((r) => r.g && r.n > r.d);
</script>

<template>
  <PageFrame counts>
    <template #bar><div class="chips"><b class="pt">{{ t('meet.title') }}</b></div></template>
    <div class="wrap body">
      <h1>{{ t('meet.title') }}</h1>
      <p class="lead">{{ lead }}</p>
      <MeetFigure v-if="m.loops.length" :m="m" />
      <template v-for="x in lists" :key="x.k">
        <h2>{{ t(`meet.${x.k}`) }}</h2><p class="hint">{{ t(`meet.${x.k}Note`, { name }) }}</p>
        <div class="mt-l"><MeetCard v-for="l in x.loops.slice(0, MAX)" :key="l.no" :l="l" /></div>
        <p v-if="x.loops.length > MAX" class="hint">{{ t('meet.more', { n: n(x.loops.length - MAX) }) }}</p>
      </template>
      <template v-if="ties.length">
        <h2>{{ t('meet.ties') }}</h2><p class="hint">{{ t('meet.tiesNote', { name }) }}</p>
        <div class="rows"><div v-for="{ f, a, b, y } in ties.slice(0, 200)" :key="f.id" class="mt-r"><div v-for="[id, bits] in [[f.husb, a], [f.wife, b]]" :key="id"><PersonLink :p="P(id)" /><small>{{ branches(bits) }}</small></div><span>{{ y }}</span></div></div>
      </template>
      <template v-if="gens.length">
        <h2>{{ t('meet.gens') }}</h2><p class="hint">{{ t('meet.gensNote') }}</p>
        <div class="mt-n"><template v-for="r in gens" :key="r.g"><span>{{ genName(r.g) }}</span><b>{{ t('meet.places', { n: n(r.n) }) }}</b><b>{{ t('meet.people', { n: n(r.d) }) }}</b><span>{{ t('meet.fewer', { share: pct(1 - r.d / r.n) }) }}</span></template></div>
      </template>
    </div>
  </PageFrame>
</template>
