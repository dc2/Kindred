<script setup>
import { useI18n } from 'vue-i18n';
import { kinship } from '../data/kinship.js';
import { P, lifespan } from '../data/relations.js';
import { cap, numw } from '../data/story.js';
import { KNOWN_AGE, chainOf, chainStart, handSteps } from '../pages/chain.js';
import { firstName } from '../pages/pages.js';
import { state } from '../ui/dom.js';
import ChainSteps from './ChainSteps.vue';
import FamCard from './FamCard.vue';
import PageFrame from './PageFrame.vue';
import PersonLink from './PersonLink.vue';

const { pid } = defineProps({ pid: String });
const { t } = useI18n();
const start = P(chainStart()), me = P(state.home), to = P(pid), found = handSteps().length > 0;
const { path, links, ticks, from } = chainOf(pid), n = path.length - 1;
</script>

<template>
  <PageFrame counts>
    <template #bar><div class="chips"><b class="pt">{{ t('chain.title') }}</b></div></template>
    <div class="wrap body">
      <template v-if="!found">
        <h1>{{ t('chain.none') }}</h1>
        <p class="lead">{{ t('chain.what') }} <i18n-t keypath="chain.noYears" scope="global"><template #name><PersonLink :p="me" /></template></i18n-t></p>
      </template>
      <template v-else-if="n < 1">
        <h1>{{ to === start ? t('chain.starts', { name: firstName(start) }) : t('chain.noWay', { name: to.name }) }}</h1>
        <p class="lead">{{ to === start ? t('chain.pick') : t('chain.gap', { a: firstName(start), b: firstName(to) }) }}</p>
        <ChainSteps :pid="pid" />
      </template>
      <template v-else>
        <h1>{{ t('chain.length', { n, year: from }, n) }}</h1>
        <p class="lead">{{ t('chain.what') }}</p>
        <p class="lead">
          <i18n-t keypath="chain.fromTo" scope="global"><template #a><PersonLink :p="start" /></template><template #b><PersonLink :p="to" /></template><template #life>{{ lifespan(to) }}</template></i18n-t>
          {{ start === me ? '' : `${t('chain.other', { kin: kinship(start.id, me.id).text, name: firstName(me) })} ` }}{{ t('chain.how', { n: numw(KNOWN_AGE) }) }}
        </p>
        <div class="prose">
          <p>
            <i18n-t :keypath="`chain.say.${n > 3 ? 'more' : n}`" scope="global">
              <template #a>{{ firstName(path[0]) }}</template>
              <template #b><PersonLink :p="path[1]" /></template>
              <template #c><PersonLink v-if="n > 1" :p="path[2]" /></template>
              <template #middle><template v-for="(p, i) in path.slice(3, -1)" :key="p.id">{{ i ? t('chain.then') : '' }}<PersonLink :p="p" /></template></template>
              <template #z><PersonLink :p="path[n]" /></template>
            </i18n-t>
          </p>
        </div>
        <div class="ch-ax"><div class="ch-t"><i v-for="x in ticks" :key="x.y" :style="{ left: x.left }">{{ x.y }}</i></div></div>
        <ol class="ch">
          <li v-for="({ p, life, band, rel, note }, i) in links" :key="p.id" :class="`s-${p.sex}`">
            <FamCard :p="p" :class="{ self: !i }" :rel="i ? '' : p === me ? t('common.homePerson') : cap(kinship(p.id, me.id).label)" />
            <div class="ch-t"><s v-if="band" :style="band"></s><u :style="life"></u></div>
            <p v-if="note" class="ch-n"><b>{{ rel }}.</b> {{ note }}</p>
          </li>
        </ol>
        <ChainSteps :pid="pid" />
        <p class="hint">{{ t('chain.hint') }}</p>
      </template>
    </div>
  </PageFrame>
</template>
