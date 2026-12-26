<script setup>
import { onMounted, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { descDist } from '../charts/fan.js';
import { ancestorsDist } from '../data/kinship.js';
import { D, P } from '../data/relations.js';
import { cap } from '../data/story.js';
import { branchInfo } from '../pages/browse.js';
import { connected, directLine, firstName, hub } from '../pages/pages.js';
import { ST_TABLES } from '../pages/stats-tables.js';
import { ST_SECS, hubBtn, nText, statScopes } from '../pages/stats.js';
import { state } from '../ui/dom.js';
import PageFrame from './PageFrame.vue';
import PersonLink from './PersonLink.vue';
import StatsChains from './StatsChains.vue';
import StatsCompare from './StatsCompare.vue';
import StatsLife from './StatsLife.vue';
import StatsOverview from './StatsOverview.vue';
import StatsRecords from './StatsRecords.vue';
import StatsTable from './StatsTable.vue';
import StatsTime from './StatsTime.vue';

const { tab, sec: wanted } = defineProps({ tab: [Number, String], sec: String });
const { t, n } = useI18n();
const got = statScopes(), all = tab === 'all' && got.length > 1, b = got.some((x) => x.i === tab) ? tab : 0; // b: the branch, 0 for everyone
const sec = ST_SECS.includes(wanted) ? wanted : 'overview', table = !all && !!ST_TABLES[sec];
const me = P(hub()), name = firstName(me), near = connected(hub()).size, rest = D.people.size - near;
const Section = { overview: StatsOverview, records: StatsRecords, chains: StatsChains, life: StatsLife, time: StatsTime }[sec];
const color = b ? { '--c': `var(--b${b})` } : null;

const tabs = useTemplateRef('tabs');
onMounted(() => { const box = tabs.value, on = box.querySelector('[aria-current=true]'); if (on) box.scrollLeft = on.offsetLeft - box.offsetLeft - (box.clientWidth - on.offsetWidth) / 2; });
</script>

<template>
  <PageFrame counts>
    <template #bar>
      <div ref="tabs" class="chips tabs"><button v-for="k in ST_SECS" :key="k" :data-stsec="k" :aria-current="!all && k === sec">{{ t(`stats.sec.${k}`) }}</button></div>
    </template>
    <div class="wrap body stp" :class="{ wide: table, stb: b }" :style="color">
      <h1>{{ t('stats.title') }}</h1>
      <div v-if="got.length" class="sttabs">
        <button data-stats="0" :aria-pressed="!b && !all" :title="t('stats.everyoneTip')">{{ t('stats.everyone') }}</button>
        <button v-for="x in got" :key="x.i" :data-stats="x.i" :aria-pressed="x.i === b" :style="{ '--c': `var(--b${x.i})` }" :title="t('stats.branchTip', { role: cap(t(`stats.role.${x.i}`)), name: me.name })"><i></i>{{ x.name }}</button>
        <button v-if="got.length > 1" data-stats="all" :aria-pressed="all" :title="t('stats.compareTip')">{{ t('stats.compare') }}</button>
      </div>
      <div class="stw0">
        <label class="chk"><input type="checkbox" data-kinwide :checked="state.page.wide"><span>{{ t('stats.wide') }} <small>{{ t('stats.wideHint') }}</small></span></label>
        <span style="display: contents" v-html="hubBtn('link')"></span>
      </div>
      <p class="lead">
        <i18n-t v-if="all" keypath="stats.leadAll" scope="global"><template #me><PersonLink :p="me" /></template></i18n-t>
        <i18n-t v-else-if="b" keypath="stats.leadBranch" scope="global"><template #who><PersonLink :p="P(branchInfo()[b - 1].id)" /></template><template #name>{{ name }}</template><template #role>{{ t(`stats.role.${b}`) }}</template></i18n-t>
        <i18n-t v-else keypath="stats.lead" scope="global">
          <template #me><PersonLink :p="me" /></template>
          <template #up>{{ nText('stats.ancestors', ancestorsDist(hub()).size - 1) }}</template>
          <template #down>{{ nText('stats.descendants', descDist(hub()).size - 1) }}</template>
          <template #more>{{ n(near - directLine(hub()).size) }}</template>
        </i18n-t>
      </p>
      <StatsCompare v-if="all" :got="got" />
      <StatsTable v-else-if="table" :k="sec" :b="b" />
      <component :is="Section" v-else :b="b" />
      <p v-if="rest" class="missing">{{ nText('stats.rest', rest, { name }) }}</p>
    </div>
  </PageFrame>
</template>
