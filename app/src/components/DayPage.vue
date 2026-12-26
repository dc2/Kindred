<script setup>
import { useI18n } from 'vue-i18n';
import { P } from '../data/relations.js';
import { cap, numw, when } from '../data/story.js';
import { dayOf, dayText } from '../pages/day.js';
import { placeParts } from '../pages/pages.js';
import { clamp } from '../ui/dom.js';
import DayEvents from './DayEvents.vue';
import LongList from './LongList.vue';
import PageFrame from './PageFrame.vue';
import PersonAvatar from './PersonAvatar.vue';
import PersonLink from './PersonLink.vue';
import RowButton from './RowButton.vue';

const { pid, day } = defineProps({ pid: String, day: Number }); // day: yyyymmdd, month and day 0 when unknown
const { t, n: num } = useI18n();
const { p, on, here, groups, expecting, folk, alive, lead, stops, from, to, gens, same, year, rowOf } = dayOf(pid, day);
</script>

<template>
  <PageFrame>
    <template #bar><div class="chips"><b class="pt">{{ t('day.title') }}</b></div></template>
    <div class="wrap body dayp">
      <p class="bc"><button class="link" :data-profile="pid">{{ p.name }}</button></p>
      <h1>{{ cap(dayText(on)) }}</h1>
      <p class="lead">{{ lead }}</p>
      <div class="dyc"><label class="mapyr"><input id="dayYr" type="range" :min="from" :max="to" :value="clamp(on.y, from, to)" :aria-label="t('day.year')"><output id="dayYrT">{{ on.y }}</output></label><span class="hint">{{ t('day.known') }}</span></div>
      <div class="tags dys"><button v-for="s in stops" :key="s.s" :data-day="s.s" :aria-current="s.s === day">{{ s.l }} <i>{{ Math.floor(s.s / 10000) }}</i></button></div>
      <template v-if="same.length"><h3>{{ t('day.same') }}</h3><DayEvents :list="same.slice(0, 12)" /></template>
      <template v-if="expecting.length">
        <h3>{{ t('day.expected') }}</h3>
        <ul class="dye"><li v-for="x in expecting" :key="x.child.id"><i18n-t keypath="day.expecting" scope="global"><template #mother><PersonLink :p="x.mother" /></template><template #child><PersonLink :p="x.child" /></template><template #when>{{ x.o.txt }}</template></i18n-t></li></ul>
      </template>
      <template v-if="groups.length">
        <h2 class="dyh">{{ t('day.family') }}</h2>
        <div class="dyg">
          <div v-for="g in groups" :key="g.k">
            <h3>{{ g.title }}</h3>
            <button v-for="c in g.show" :key="c.x.id" class="row dy" :class="[c.st, `s-${c.x.sex}`]" :data-go="c.x.id"><PersonAvatar :p="c.x" /><span class="a"><b>{{ c.x.name }}</b><small>{{ c.rel }}</small></span><span class="b">{{ c.end }}</span></button>
            <p v-if="g.later" class="hint">{{ g.later }}</p>
          </div>
        </div>
      </template>
      <template v-if="folk.length">
        <h2 class="dyh">{{ t('day.alsoIn', { place: placeParts(here)[0] }) }}</h2>
        <p class="hint">{{ t('day.folk', { n: num(folk.length) }, folk.length) }}</p>
        <div class="rows"><RowButton v-for="{ x } in folk.slice(0, 12)" :key="x.id" :p="x" v-bind="rowOf(x)" /></div>
        <p v-if="folk.length > 12" class="hint">{{ t('day.more', { n: num(folk.length - 12) }) }}</p>
      </template>
      <template v-if="year.length">
        <h2 class="dyh">{{ t(on.d ? 'day.rest' : 'day.inYear', { year: on.y }) }}</h2>
        <DayEvents :list="year.slice(0, 14)" />
        <p v-if="year.length > 14" class="hint">{{ t('day.moreEvents', { n: num(year.length - 14) }, year.length - 14) }}</p>
      </template>
      <template v-if="alive.length">
        <h2 class="dyh">{{ t('day.dinner') }}</h2>
        <p class="hint">{{ t(gens > 2 ? 'day.guestsGens' : 'day.guests', { n: num(alive.length), when: when(on), g: numw(gens) }, alive.length) }} {{ t('day.order') }}</p>
        <div class="rows"><LongList v-slot="{ item }" :items="alive"><RowButton :p="P(item)" v-bind="rowOf(P(item))" /></LongList></div>
      </template>
    </div>
  </PageFrame>
</template>
