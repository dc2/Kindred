<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { P } from '../data/relations.js';
import { branchInfo, ofBranch } from '../pages/browse.js';
import { homeSlots } from '../pages/lines.js';
import { firstName, hub } from '../pages/pages.js';

// How many of these people (ids) belong to each branch of the tree. The bars can tell about some of them only (now) and stress one branch (lit).
const { ids, now, lit } = defineProps({ ids: Array, now: Array, lit: Number });
const { t, n } = useI18n();
const from = hub(), slots = homeSlots().by;
const rows = computed(() => branchInfo().map((b) => ({ ...b, n: ofBranch(ids, b.i).length })).filter((b) => b.n).sort((a, b) => b.n - a.n));
const bars = computed(() => { const l = now || ids; return rows.value.map((b) => { const c = ofBranch(l, b.i).length; return { ...b, n: c, w: `${((c / l.length) * 100).toFixed(1)}%` }; }); });
const summary = computed(() => {
  const near = ids.filter((id) => slots.has(id) && id !== from).length, none = ofBranch(ids, 0).length, direct = t('map.direct', { n: n(near) }, near);
  return none ? t('map.directAnd', { direct, n: n(none) }) : direct;
});
</script>

<template>
  <h3>{{ t('map.treeOf', { name: firstName(P(from)) }) }}</h3>
  <div v-if="bars.length" class="brs">
    <button v-for="b in bars" :key="b.i" :data-branch="b.i" :class="{ on: b.i === lit, off: !b.n }" :style="{ '--c': `var(--b${b.i})`, '--w': b.w }" :title="t('map.inTree')"><i></i><b>{{ b.name }}<template v-if="b.id">{{ ' ' }}<small>{{ b.role }}</small></template></b><span>{{ n(b.n) }}</span><u></u></button>
  </div>
  <p v-if="bars.length" class="hint">{{ summary }}. <button class="link" data-branch="all">{{ t('map.allInTree') }}</button></p>
  <p v-else class="hint">{{ t('map.noBlood') }}</p>
</template>
