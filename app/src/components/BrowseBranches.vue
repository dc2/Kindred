<script setup>
import { useI18n } from 'vue-i18n';
import { P } from '../data/relations.js';
import { branchList } from '../pages/branches.js';
import { firstName, minMax, openBrowse, stayPut } from '../pages/pages.js';
import { state } from '../ui/dom.js';
import BranchLine from './BranchLine.vue';
import LongList from './LongList.vue';

const { at } = defineProps({ at: String }); // 'names': by surname, else by grandparent
const { t } = useI18n();
const list = branchList(at), all = minMax(list.flatMap((g) => g.span || [])) || [0, 1], to = (key) => stayPut(() => openBrowse('branches', key));
</script>

<template>
  <h1>{{ t('branches.title') }}</h1>
  <p class="lead">{{ t('branches.lead') }}</p>
  <div class="seg brseg" role="group"><button :aria-pressed="!at" @click="to(null)">{{ t('branches.byBranch', { name: firstName(P(state.home)) }) }}</button><button :aria-pressed="!!at" @click="to('names')">{{ t('branches.byName') }}</button></div>
  <div class="brlist"><LongList :key="at" v-slot="{ item }" :items="list"><BranchLine :key="item.key" :g="item" :all="all" /></LongList></div>
</template>
