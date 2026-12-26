<script setup>
import { useI18n } from 'vue-i18n';
import { dayMonth, num } from '../i18n.js';
import { words } from '../locales/words.js';
import { byYear } from '../charts/lenses.js';
import { P, fatherOf, lifespan, motherOf } from '../data/relations.js';
import { cap, listJoin } from '../data/story.js';
import { peopleText } from '../pages/browse.js';
import { birthOf, deathOf, firstName } from '../pages/pages.js';
import { erasOf, marriedKin, patternsOf } from '../pages/patterns.js';
import LongList from './LongList.vue';
import PatternLine from './PatternLine.vue';
import PersonItem from './PersonItem.vue';

const { t } = useI18n();
const x = patternsOf(), eras = erasOf(), month = (m) => words().monthsFull[m];
const top = Math.max(...x.months), born = x.months.reduce((a, b) => a + b, 0), most = x.months.indexOf(top), least = x.months.indexOf(Math.min(...x.months.slice(1)), 1);
// lists of people, each with what its rows say
const lists = [
  { k: 'twins', items: x.twins, row: (g) => ({ p: g[0], name: `${listJoin(g.map(firstName))} ${g[0].surname}`, sub: t('patterns.childrenOf', { names: listJoin([fatherOf(g[0]), motherOf(g[0])].filter(Boolean).map((p) => p.name)) }), right: String(byYear(g[0])) }) },
  { k: 'again', items: x.again, row: ([a, b]) => ({ p: b, sub: t('patterns.after', { name: firstName(a), life: lifespan(a) }), right: String(byYear(b)) }) },
  { k: 'kin', items: x.kin, row: (c) => ({ p: P(c.f.husb), name: t('common.and', { a: P(c.f.husb).name, b: P(c.f.wife).name }), sub: `${marriedKin(c)} · ${t('patterns.shared', { name: P(c.k.ca).name })}`, right: String(c.f.marriage?.date?.y || '') }) },
  { k: 'lastDay', items: x.lastDay, row: (p) => ({ p, sub: dayMonth(birthOf(p).d, birthOf(p).m), right: t('common.years', deathOf(p).y - byYear(p)) }) },
].filter((l) => l.items.length);
const any = eras.length > 1 || x.names.length || x.trades.length || lists.length;
</script>

<template>
  <h1>{{ t('patterns.title') }}</h1>
  <p class="lead">{{ t(any ? 'patterns.lead' : 'patterns.empty') }}</p>
  <template v-if="eras.length > 1">
    <h2>{{ t('patterns.changed') }}</h2>
    <p class="hint">{{ t('patterns.changedHint') }}</p>
    <div class="pt-e">
      <table>
        <thead><tr><th>{{ t('patterns.bornIn') }}</th><th v-for="c in eras[0].cells" :key="c.k">{{ t(`patterns.col.${c.k}`) }}</th><th>{{ t('patterns.young') }}</th></tr></thead>
        <tbody>
          <tr v-for="e in eras" :key="e.c">
            <th>{{ t('patterns.century', { from: e.c, to: e.c + 99 }) }}<small>{{ peopleText(e.n) }}</small></th>
            <td v-for="c in e.cells" :key="c.k"><span v-if="c.v == null" class="missing">–</span><template v-else><b>{{ c.v }}</b><i :style="{ width: `${c.w}%` }"></i></template></td>
            <td><span v-if="e.young == null" class="missing">–</span><b v-else>{{ e.young }}%</b></td>
          </tr>
        </tbody>
      </table>
    </div>
  </template>
  <div class="two even">
    <div v-if="x.names.length"><h2>{{ t('patterns.names') }}</h2><p class="hint">{{ t('patterns.namesHint') }}</p><PatternLine v-for="(l, i) in x.names" :key="i" :ids="l.ids" :title="t('patterns.nameTimes', { name: firstName(P(l.ids.at(-1))), n: num(l.ids.length) }, l.ids.length)" /></div>
    <div v-if="x.trades.length"><h2>{{ t('patterns.trades') }}</h2><p class="hint">{{ t('patterns.tradesHint') }}</p><PatternLine v-for="(l, i) in x.trades" :key="i" :ids="l.ids" :title="t('patterns.tradeGens', { name: cap(l.k), n: num(l.ids.length) }, l.ids.length)" /></div>
  </div>
  <template v-if="born >= 60">
    <h2>{{ t('patterns.year') }}</h2>
    <p class="hint">{{ t('patterns.yearHint', { most: month(most), n: top, least: month(least), m: x.months[least] }) }}</p>
    <figure class="hist pt-m">
      <div><i v-for="m in 12" :key="m" :style="{ height: `${(x.months[m] / top * 100).toFixed(1)}%` }" :data-tip="t('patterns.birthdays', { month: month(m), n: num(x.months[m]) }, x.months[m])"></i></div>
      <figcaption><span v-for="m in 12" :key="m">{{ words().months[m] }}</span></figcaption>
    </figure>
  </template>
  <div class="two even">
    <div v-for="l in lists" :key="l.k"><h2>{{ t(`patterns.${l.k}`) }}</h2><p class="hint">{{ t(`patterns.${l.k}Hint`) }}</p><div class="rows"><LongList v-slot="{ item }" :items="l.items"><PersonItem v-bind="l.row(item)" /></LongList></div></div>
  </div>
</template>
