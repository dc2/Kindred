<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { cap } from '../data/story.js';
import { lifespan, shortPlace } from '../data/relations.js';
import { brOpen, nameGroups } from '../pages/branches.js';
import { showStats } from '../pages/stats.js';
import LongList from './LongList.vue';

// One line of the branch list. A branch opens to its surnames, a surname to its people.
const { g, all } = defineProps({ g: Object, all: Array }); // all: first and last year of the whole list
const { t, n: num } = useI18n();
const open = computed(() => brOpen.has(g.key)), names = computed(() => (open.value && g.branch != null ? nameGroups(g.ps, g.key) : null));
const pct = (y) => `${(y - all[0]) / (all[1] - all[0] || 1) * 100}%`, toggle = () => { brOpen.has(g.key) ? brOpen.delete(g.key) : brOpen.add(g.key); };
</script>

<template>
  <div class="brl" :class="{ open }">
    <button class="brh" :aria-expanded="open" @click="toggle">
      <svg class="brc" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
      <span class="brn"><i v-if="g.branch" :style="{ background: `var(--b${g.branch})` }"></i><b>{{ g.name }}</b><small v-if="g.role">{{ cap(g.role) }}</small></span>
      <span class="brx"><b>{{ num(g.n) }}</b> {{ t('branches.people', g.n) }}</span>
      <span class="brx"><b>{{ g.gens }}</b> {{ t('branches.gens', g.gens) }}</span>
      <span class="brt" :title="g.years"><i v-if="g.span" :style="{ left: pct(g.span[0]), right: `calc(100% - ${pct(g.span[1])})`, background: g.branch ? `var(--b${g.branch})` : null }"></i><small>{{ g.years }}</small></span>
      <span class="brw">{{ g.way.join(' → ') }}</span>
    </button>
    <div v-if="open" class="brb">
      <p class="brlinks"><button v-if="g.sur" class="link" :data-sur="g.sur">{{ t('branches.name', { name: g.sur }) }}</button><button v-if="g.branch" class="link" @click="showStats(g.branch)">{{ t('branches.stats') }}</button></p>
      <template v-if="names"><BranchLine v-for="x in names" :key="x.key" :g="x" :all="all" /></template>
      <LongList v-else v-slot="{ item: p }" :items="g.ps"><button class="brp" :class="`s-${p.sex}`" :data-go="p.id"><i></i><span>{{ p.name }}</span><small>{{ lifespan(p) }}</small><small>{{ p.birth?.place ? shortPlace(p.birth.place) : '' }}</small></button></LongList>
    </div>
  </div>
</template>
