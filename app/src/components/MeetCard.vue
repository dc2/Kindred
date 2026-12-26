<script setup>
import { useI18n } from 'vue-i18n';
import { FAN_MAX } from '../charts/fan.js';
import { P } from '../data/relations.js';
import { kin } from '../locales/kin.js';
import { branchInfo } from '../pages/browse.js';
import { meetKin, meetTops } from '../pages/meet.js';
import { firstName } from '../pages/pages.js';
import { state } from '../ui/dom.js';
import BranchDot from './BranchDot.vue';
import FamCard from './FamCard.vue';
import PersonLink from './PersonLink.vue';

const { l } = defineProps({ l: Object }); // a loop from meetsOf()
const { t } = useI18n();
const info = branchInfo(), pa = P(l.a.at(-1).pid), pb = P(l.b.at(-1).pid), m = P(l.m.pid), same = [pa.id, pb.id].includes(l.tops[0]);
const top = l.tops.length > 1 ? t('meet.couple') : firstName(P(l.tops[0]));
const rel = l.m.g ? kin().ancestorOf(l.m.g, m.sex, firstName(P(state.home))) : t('common.homePerson');
</script>

<template>
  <section :id="`meet${l.no}`" class="mt-c" :style="{ '--c': l.c }">
    <h3><b>{{ l.no }}</b>{{ meetTops(l) }}</h3>
    <p>
      <i18n-t v-if="l.cross && l.ba !== l.bb" keypath="meet.meetHere" scope="global"><template #a><BranchDot :b="info[l.ba - 1]" /></template><template #b><BranchDot :b="info[l.bb - 1]" /></template></i18n-t>
      <i18n-t v-else-if="l.ba" keypath="meet.withinBranch" scope="global"><template #branch><BranchDot :b="info[l.ba - 1]" /></template></i18n-t>
      <template v-else>{{ t('meet.withinFamily') }}</template>
      {{ ' ' }}
      <i18n-t v-if="!same" keypath="meet.kin" scope="global"><template #a><PersonLink :p="pa" /></template><template #kin>{{ meetKin(l) }}</template><template #b><PersonLink :p="pb" /></template></i18n-t>
      {{ ' ' }}{{ t('meet.descends', { name: m.name, top }) }}
    </p>
    <div class="mt-g">
      <div class="mt-t"><FamCard v-for="id in l.tops" :key="id" :p="P(id)" /></div><u></u>
      <div v-for="(line, i) in [l.a, l.b]" :key="i"><FamCard v-for="s in line.slice(1)" :key="s.pid" :p="P(s.pid)" /><p v-if="line.length < 2" class="hint">{{ t('meet.directly') }}</p></div>
      <u class="z"></u><div class="mt-t"><FamCard :p="m" :rel="rel" /></div>
    </div>
    <div class="pa"><button v-if="l.deep <= FAN_MAX" class="btn sm" :data-meetin="`fan:${l.no}`">{{ t('meet.inFan') }}</button><button class="btn sm" :data-meetin="`ped:${l.no}`">{{ t('meet.inPed') }}</button><button class="btn sm" :data-meetin="`tree:${l.no}`">{{ t('meet.inTree') }}</button></div>
  </section>
</template>
