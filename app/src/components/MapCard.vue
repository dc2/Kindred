<script setup>
import { computed, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { P } from '../data/relations.js';
import { branchBits, ofBranch } from '../pages/browse.js';
import { gmapsURL, howPlaced, mp, spotName } from '../pages/map.js';
import { placeIndex, placeParts, yearsText } from '../pages/pages.js';
import BranchShares from './BranchShares.vue';

// What was chosen on the map: one place, several close together, or the places that are not on it.
const LOST = 200, PEOPLE = 60, ALSO = 8;
const { t, n } = useI18n();
const card = useTemplateRef('card');
const lit = computed(() => mp.lit || mp.pin);
const items = computed(() => mp.sel?.items || []);
const ids = computed(() => [...new Set(items.value.flatMap((i) => [...i.pids.keys()]))]);
// the bars tell about one place while it is pointed at
const now = computed(() => { const one = items.value.length > 1 && items.value.find((i) => i.s === mp.litSpot); return one ? [...one.pids.keys()] : ids.value; });
const count = (i) => (lit.value ? ofBranch(i.pids.keys(), lit.value).length : i.pids.size);
const one = computed(() => {
  if (items.value.length !== 1) return null;
  const { s, pids } = items.value[0], people = [...pids].map(([id, stops]) => ({ p: P(id), stops })).sort((a, b) => (a.stops[0].t ?? 9e9) - (b.stops[0].t ?? 9e9));
  return {
    s, people,
    sub: [placeParts(s.key).slice(1).join(', '), t('map.people', { n: n(pids.size) }, pids.size), yearsText(people.flatMap((x) => x.stops.map((e) => e.y)))].filter(Boolean).join(' · '),
    how: howPlaced(s), also: s.how === 'file' ? s.places.filter((k) => k !== s.key) : [], google: s.how === 'area' ? null : gmapsURL(s.key),
  };
});
const what = (stops) => [...new Set(stops.map((e) => e.e.label + (e.y ? ` ${e.y}` : '')))].slice(0, 4).join(', ');
const off = (id) => !!lit.value && !(branchBits(id) & (1 << (lit.value - 1)));
watch(() => mp.sel, () => { if (one.value && card.value) card.value.scrollTop = 0; }, { flush: 'post' });
</script>

<template>
  <aside id="mapCard" ref="card" class="mapcard" :class="{ lit }" :style="{ '--c': lit ? `var(--b${lit})` : null }" :hidden="!mp.sel">
    <template v-if="mp.sel">
      <button class="btn icon x" data-mapdo="close" :aria-label="t('map.close')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
      <template v-if="mp.sel.lost">
        <h2>{{ t('map.lostTitle') }}</h2>
        <p class="hint">{{ t('map.lostHint') }}</p>
        <div class="mapl"><button v-for="k in mp.sel.lost.slice(0, LOST)" :key="k" :data-place="k"><b>{{ k }}</b><span>{{ n(placeIndex().get(k).pids.size) }}</span></button></div>
        <p v-if="mp.sel.lost.length > LOST" class="hint">{{ t('map.more', { n: n(mp.sel.lost.length - LOST) }) }}</p>
      </template>
      <template v-else-if="one">
        <h2>{{ spotName(one.s) }}</h2>
        <p class="hint">{{ one.sub }}</p>
        <p v-if="one.how" class="hint">{{ one.how }}</p>
        <p v-if="one.also.length" class="hint">{{ t('map.also') }} <template v-for="(k, i) in one.also.slice(0, ALSO)" :key="k">{{ i ? ' · ' : '' }}<button class="link" :data-place="k">{{ k }}</button></template>{{ one.also.length > ALSO ? ` ${t('map.more', { n: n(one.also.length - ALSO) })}` : '' }}</p>
        <BranchShares :ids="ids" :now="now" :lit="lit" />
        <h3>{{ t('map.peopleHere') }}</h3>
        <div class="mapl"><button v-for="{ p, stops } in one.people.slice(0, PEOPLE)" :key="p.id" :data-go="p.id" :class="{ off: off(p.id) }"><b>{{ p.name }}</b><small>{{ what(stops) }}</small></button></div>
        <p v-if="one.people.length > PEOPLE" class="hint">{{ t('map.more', { n: n(one.people.length - PEOPLE) }) }}</p>
        <div class="pa"><button class="btn sm" :data-place="one.s.key">{{ t('map.allAbout', { name: one.s.name }) }}</button><a v-if="one.google" class="btn sm" :href="one.google" target="_blank" rel="noopener noreferrer">{{ t('map.google') }}</a></div>
      </template>
      <template v-else>
        <h2>{{ t('map.together', { n: n(items.length) }) }}</h2>
        <BranchShares :ids="ids" :now="now" :lit="lit" />
        <h3>{{ t('map.places') }}</h3>
        <div class="mapl"><button v-for="i in items" :key="i.s.key" :data-mapsel="i.s.key" :class="{ off: !count(i) }"><b>{{ spotName(i.s) }}</b><span>{{ n(count(i)) }}</span></button></div>
      </template>
    </template>
  </aside>
</template>
