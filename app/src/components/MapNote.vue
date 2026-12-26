<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { D } from '../data/relations.js';
import { branchInfo, ofBranch } from '../pages/browse.js';
import { mp } from '../pages/map.js';
import { yearsText } from '../pages/pages.js';
import { prefs } from '../ui/dom.js';

// What the map shows, in its lower corner: the branch pointed at, the colours, and what is not on it.
const { lost, family } = defineProps({ lost: Number, family: Boolean }); // lost: places of these people that could not be placed; null if the file has none
const { t, n } = useI18n();
const branches = branchInfo();
const lit = computed(() => mp.lit || mp.pin);
const said = computed(() => {
  if (!lit.value) return '';
  const here = mp.items.map((x) => [x, ofBranch(x.pids.keys(), lit.value)]).filter((x) => x[1].length), who = new Set(here.flatMap((x) => x[1])).size;
  const years = yearsText(here.flatMap(([x, l]) => l.flatMap((id) => x.pids.get(id).map((e) => e.y))));
  const text = t('map.branch', { name: branches[lit.value - 1].name, people: t('map.people', { n: n(who) }, who), places: t('map.inPlaces', { n: n(here.length) }, here.length) });
  return years ? `${text}, ${years}` : text;
});
</script>

<template>
  <div class="mapnote">
    <div v-if="family && prefs.weak && D.weak" class="weak-n">{{ t('weak.page') }}</div>
    <b id="mapSay" role="status" :hidden="!lit" :style="{ '--c': lit ? `var(--b${lit})` : null }"><template v-if="lit"><i></i>{{ said }}<template v-if="mp.pin && lit === mp.pin">{{ ' ' }}<button class="link" :data-branchstats="lit">{{ t('map.statistics') }}</button>{{ ' ' }}<button class="link" data-unpin>{{ t('map.showAll') }}</button></template></template></b>
    <span id="mapLeg" class="mapleg" :hidden="!mp.shows.branches"><button v-for="b in branches" :key="b.i" :data-lit="b.i" :aria-pressed="mp.pin === b.i" :style="{ '--c': `var(--b${b.i})` }" :title="t('map.legendTip')"><i></i>{{ b.name }}</button><span style="--c:var(--muted)"><i></i>{{ t('map.notBlood') }}</span></span>
    <div>{{ t('map.note') }}<template v-if="lost != null"> · <button class="link" data-mapdo="lost" :style="{ visibility: lost ? null : 'hidden' }">{{ t('map.lost', { n: n(lost) }, lost) }}</button></template></div>
  </div>
</template>
