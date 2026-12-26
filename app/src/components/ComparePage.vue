<script setup>
import { useI18n } from 'vue-i18n';
import { P, lifespan, shortPlace } from '../data/relations.js';
import { branchText, comparison, factsIn } from '../pages/compare.js';
import { setFound } from '../pages/explorer.js';
import { state } from '../ui/dom.js';
import LongList from './LongList.vue';
import PageFrame from './PageFrame.vue';
import PersonAvatar from './PersonAvatar.vue';
import PersonLink from './PersonLink.vue';

const { tab } = defineProps({ tab: String });
const { t, n: num } = useI18n();
const cmp = comparison(), { A, B, n, diffs, only } = cmp || {};
const count = cmp && { b: n.b, diff: diffs.length, a: n.a }, all = cmp && !n.a && !n.b && !diffs.length;
const both = cmp?.pair.size, same = cmp && both - diffs.length;
// a branch and whoever belongs to it, one after the other
const items = !cmp ? [] : tab === 'diff' ? diffs : only[tab].flatMap((o) => [{ branch: branchText(o, tab) }, ...o.ids.map((id) => ({ id }))]);
if (cmp && !all && tab !== 'b') setFound((tab === 'a' ? only.a.flatMap((o) => o.ids) : diffs.map((x) => x.id)).map(P));
const fields = (x) => [...new Set(x.d.map((d) => d.f))].slice(0, 4).join(', ');
</script>

<template>
  <PageFrame>
    <template #bar>
      <div v-if="cmp && !all" class="chips tabs"><button v-for="(c, k) in count" :key="k" :data-cmp="k" :aria-current="k === tab">{{ t(`compare.tab.${k}`) }} <i>{{ num(c) }}</i></button></div>
      <div v-else class="chips"><b class="pt">{{ t('compare.bar') }}</b></div>
    </template>
    <div v-if="!cmp" class="wrap body">
      <h1>{{ t('compare.none') }}</h1>
      <p class="lead">{{ t('compare.noneLead') }}</p>
      <button class="btn primary" data-act="compare">{{ t('compare.choose') }}</button>
    </div>
    <div v-else class="wrap body">
      <h1>{{ t(all ? 'compare.same' : 'compare.title') }}</h1>
      <p class="lead">{{ t('compare.files', { mine: state.fileName, other: cmp.name }) }} {{ both ? t(all ? 'compare.bothSame' : 'compare.both', { n: num(both), same: num(same) }, both) : t('compare.nobody') }}</p>
      <p class="hint">{{ t(cmp.copies ? 'compare.copies' : 'compare.others') }} {{ t('compare.what') }}</p>
      <div class="pa cx-a">
        <button v-if="!all && tab !== 'b' && count[tab]" class="btn sm" data-found="show">{{ t('compare.light') }}</button>
        <button v-if="!all" class="btn sm" data-cmpdo="csv">{{ t('compare.csv') }}</button>
        <button class="btn sm" data-cmpdo="swap">{{ t('compare.swap') }}</button>
        <button class="btn sm" data-cmpdo="new">{{ t('compare.again') }}</button>
      </div>
      <template v-if="!all">
        <p class="hint">{{ t(`compare.hint.${tab}`) }}</p>
        <div class="rows">
          <p v-if="!count[tab]" class="missing">{{ t(`compare.empty.${tab}`) }}</p>
          <LongList v-else v-slot="{ item: x }" :items="items">
            <h3 v-if="x.branch" class="cx-h">
              <i18n-t :keypath="x.branch.key" :plural="x.branch.n" scope="global">
                <template #n>{{ num(x.branch.n) }}</template>
                <template #via>{{ x.branch.via }}</template>
                <template #who><PersonLink :p="P(x.branch.who)" /></template>
                <template #rel><i18n-t :keypath="x.branch.rel" scope="global"><template #who><PersonLink :p="P(x.branch.who)" /></template></i18n-t></template>
              </i18n-t>
              <template v-if="x.branch.years">{{ ' ' }}<span>{{ t('compare.born', { years: x.branch.years }) }}</span></template>
            </h3>
            <button v-else-if="tab === 'a'" class="row" :class="`s-${P(x.id).sex}`" :data-go="x.id">
              <PersonAvatar :p="P(x.id)" /><span class="a"><b>{{ P(x.id).name }}</b><small>{{ lifespan(P(x.id)) || t('common.noDates') }}</small></span><span class="b">{{ shortPlace(P(x.id).birth?.place) }}</span>
            </button>
            <details v-else-if="tab === 'b'" class="cx" :class="`s-${B.get(x.id).sex}`">
              <summary><b>{{ B.get(x.id).name }}</b><span>{{ B.get(x.id).life || t('common.noDates') }}</span></summary>
              <dl v-if="factsIn(B.get(x.id)).length" class="exd"><div v-for="([k, v], i) in factsIn(B.get(x.id))" :key="i"><dt>{{ k }}</dt><dd>{{ v }}</dd></div></dl>
              <p v-else class="missing">{{ t('compare.onlyName') }}</p>
            </details>
            <details v-else class="cx" :class="`s-${A.get(x.id).sex}`">
              <summary><b>{{ A.get(x.id).name }}</b><span>{{ A.get(x.id).life }}</span><em>{{ fields(x) }}</em></summary>
              <table>
                <thead><tr><th></th><th>{{ t('compare.thisFile') }}</th><th>{{ t('compare.otherFile') }}</th></tr></thead>
                <tbody><tr v-for="(d, i) in x.d" :key="i"><th>{{ d.f }}</th><td v-for="s in ['a', 'b']" :key="s"><template v-if="d[s]">{{ d[s] }}</template><span v-else class="missing">–</span></td></tr></tbody>
              </table>
              <button class="btn sm" :data-profile="x.id">{{ t('compare.open') }}</button>
            </details>
          </LongList>
        </div>
      </template>
    </div>
  </PageFrame>
</template>
