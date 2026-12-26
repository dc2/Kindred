<script setup>
import { nextTick, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { dateText, dayMonth } from '../i18n.js';
import { P } from '../data/relations.js';
import { words } from '../locales/words.js';
import { CAL_KIND, CAL_WHO, monthOf } from '../pages/calendar.js';
import { $, prefs } from '../ui/dom.js';
import LongList from './LongList.vue';
import PageFrame from './PageFrame.vue';
import RowButton from './RowButton.vue';

const { m } = defineProps({ m: Number });
const { t, n: num } = useI18n();
const { y, per, list, total, len, lead } = monthOf(m);
const now = new Date(), today = now.getFullYear() === y && now.getMonth() + 1 === m ? now.getDate() : 0, off = new Set(prefs.calOff || []), who = prefs.calWho || 'all';
const days = Array.from({ length: len }, (_, i) => list.filter((x) => x.on === i + 1));
const weekdays = Array.from({ length: 7 }, (_, i) => dateText(Date.UTC(2001, 0, i + 1), { weekday: 'short', timeZone: 'UTC' })); // that was a Monday
const rows = useTemplateRef('rows');
async function toDay(d) {
  rows.value.show(list.findIndex((x) => x.on === d));
  await nextTick();
  $(`#cal-${d}`).scrollIntoView({ block: 'start' });
}
</script>

<template>
  <PageFrame>
    <template #bar><div class="chips"><b class="pt">{{ t('calendar.title') }}</b></div></template>
    <div class="wrap body">
      <div class="cal-t">
        <button class="btn icon" :data-cal="m === 1 ? 12 : m - 1" :aria-label="t('calendar.previous')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7" /></svg></button>
        <h1>{{ words().monthsFull[m] }} {{ y }}</h1>
        <button class="btn icon" :data-cal="m === 12 ? 1 : m + 1" :aria-label="t('calendar.next')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7" /></svg></button>
      </div>
      <div class="cal-m" role="group" :aria-label="t('calendar.month')"><button v-for="i in 12" :key="i" :data-cal="i" :aria-current="i === m">{{ words().months[i] }}<i>{{ num(per[i]) }}</i></button></div>
      <div class="pa cal-o">
        <select id="calWho" :aria-label="t('calendar.whose')"><option v-for="k in CAL_WHO" :key="k" :value="k" :selected="k === who">{{ t(`calendar.who.${k}`) }}</option></select>
        <button v-for="k in CAL_KIND" :key="k" class="btn sm" :class="`k${k}`" :data-calkind="k" :aria-pressed="!off.has(k)" :disabled="who === 'living' && k === 'DEAT'"><s></s>{{ t(`calendar.kind.${k}`) }}</button>
        <button class="btn sm" data-calact="ics" :disabled="!total">{{ t('calendar.save', { n: num(total) }, total) }}</button>
      </div>
      <div class="cal-g">
        <em v-for="d in weekdays" :key="d">{{ d }}</em>
        <div v-for="i in lead" :key="`a${i}`" class="cd no"></div>
        <component :is="l.length ? 'button' : 'div'" v-for="(l, i) in days" :key="i" class="cd" :class="{ today: i + 1 === today }" :data-calday="l.length ? i + 1 : null" :aria-label="l.length ? t('calendar.day', { day: dayMonth(i + 1, m), n: num(l.length) }, l.length) : null" @click="l.length && toDay(i + 1)">
          <b>{{ i + 1 }}</b><span v-for="(x, j) in l.slice(0, l.length > 3 ? 2 : 3)" :key="j" :class="[`k${x.e.tag}`, { rd: x.round }]">{{ x.short }}</span><small v-if="l.length > 3">+{{ l.length - 2 }}</small>
        </component>
        <div v-for="i in (7 - (lead + len) % 7) % 7" :key="`z${i}`" class="cd no"></div>
      </div>
      <div class="rows cal-l">
        <LongList v-if="list.length" ref="rows" v-slot="{ item: x, index: i }" :items="list">
          <h3 v-if="x.on !== list[i - 1]?.on" :id="`cal-${x.on}`" class="cdh">{{ dayMonth(x.on, m) }}{{ x.on === today ? ` · ${t('calendar.today')}` : '' }}</h3>
          <RowButton :p="P(x.pid)" :end="`${x.y}`"><template #name>{{ x.who }}</template>{{ x.what }}{{ x.d !== x.on ? t('calendar.leapDay') : '' }}<template v-if="x.round">{{ ' ' }}<i class="tagr">{{ t('calendar.round') }}</i></template></RowButton>
        </LongList>
        <p v-else class="missing">{{ t('calendar.none', { month: words().monthsFull[m] }) }}</p>
      </div>
      <p class="hint">{{ t('calendar.hint') }}</p>
    </div>
  </PageFrame>
</template>
