<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { shortPlace } from '../data/relations.js';
import { placeKey, placeParts } from '../pages/pages.js';
import { ST_TABLES, ageShort, saveTable, sortBy, tRows, tState, yearText } from '../pages/stats-tables.js';
import { nText } from '../pages/stats.js';
import { state } from '../ui/dom.js';

const { k, b } = defineProps({ k: String, b: Number });
const { t, n } = useI18n();
const T = ST_TABLES[k], s = tState(k), cols = T.cols(), all = T.rows(b).length, year = t(`stats.col.${T.when}`);
const rows = computed(() => tRows(k, b)), filtered = computed(() => s.q || s.from || s.to || Object.values(s.pick).some(Boolean));
const set = (what, v) => { s[what] = v; s.n = 100; }, pick = (id, v) => { s.pick[id] = v; s.n = 100; };
const clear = () => Object.assign(s, { q: '', from: '', to: '', pick: {}, n: 100 });
</script>

<template>
  <div class="lh stl">
    <input type="search" data-stf="q" :value="s.q" :placeholder="`${t(`stats.filter.${k}`)}…`" :aria-label="t(`stats.filter.${k}`)" autocomplete="off" spellcheck="false" @input="set('q', $event.target.value)">
    <select v-for="p in T.picks" :key="p.id" :data-stp="p.id" :aria-label="t(`stats.pick.${p.id}.any`)" :value="s.pick[p.id] || ''" @input="pick(p.id, $event.target.value)">
      <option value="">{{ t(`stats.pick.${p.id}.any`) }}</option>
      <option v-for="v in p.of" :key="v" :value="v" :disabled="p.wide?.includes(v) && !state.page.wide">{{ t(`stats.pick.${p.id}.${v}`) }}</option>
    </select>
    <span class="yr">
      <label>{{ year }} <input type="number" data-stf="from" :value="s.from" :placeholder="t('stats.from')" :aria-label="t('stats.fromYear', { what: year })" @input="set('from', $event.target.value)"></label>
      <label>{{ t('stats.until') }} <input type="number" data-stf="to" :value="s.to" :placeholder="t('stats.year')" :aria-label="t('stats.toYear', { what: year })" @input="set('to', $event.target.value)"></label>
    </span>
  </div>
  <div id="stBody">
    <p class="hint tn" role="status">
      {{ rows.length === all ? nText(`stats.${k}`, all) : nText(`stats.ofAll.${k}`, all, { m: n(rows.length) }) }}
      <button v-if="filtered" class="link" data-stclear @click="clear">{{ t('stats.clear') }}</button>
      <button v-if="rows.length" class="link csv" data-stcsv @click="saveTable(k, b)">{{ t('stats.csv') }}</button>
    </p>
    <template v-if="rows.length">
      <div class="stw">
        <table class="sts" :style="{ minWidth: `${Math.round(56 + cols.reduce((a, c) => a + c.w, 0))}px` }">
          <colgroup><col style="width: 56px"><col v-for="c in cols" :key="c.k" :style="{ width: `${Math.round(c.w)}px` }"></colgroup>
          <thead><tr><td></td><th v-for="c in cols" :key="c.k" scope="col" :class="{ n: c.n }" :aria-sort="s.sort !== c.k ? 'none' : s.dir > 0 ? 'ascending' : 'descending'"><button :data-stsort="c.k" @click="sortBy(k, c)">{{ c.label }}<i>{{ s.sort !== c.k ? '' : s.dir > 0 ? '▲' : '▼' }}</i></button></th></tr></thead>
          <tbody>
            <tr v-for="(x, i) in rows.slice(0, s.n)" :key="i">
              <td>{{ n(i + 1) }}</td>
              <td v-for="c in cols" :key="c.k" :class="{ n: c.n }">
                <template v-if="c.of(x) == null || c.of(x) === ''"></template>
                <span v-else-if="c.kind === 'text'" :title="c.of(x)">{{ c.of(x) }}</span>
                <template v-else-if="c.kind === 'num'"><template v-if="c.of(x)">{{ n(c.of(x)) }}</template><span v-else-if="!c.blank" class="missing">0</span></template>
                <span v-else-if="c.kind === 'date'" :title="c.of(x).text">{{ c.of(x).y ? yearText(c.of(x)) : '' }}</span>
                <template v-else-if="c.kind === 'plain'">{{ c.of(x) }}</template>
                <template v-else-if="c.kind === 'age'">{{ ageShort(c.of(x)) }}</template>
                <template v-else-if="c.kind === 'length'">{{ x.sofar ? t('stats.soFar', { n: ageShort(c.of(x)) }) : ageShort(c.of(x)) }}</template>
                <button v-else-if="c.kind === 'person'" class="link" :data-go="c.of(x).id">{{ c.of(x).name }}</button>
                <button v-else-if="c.kind === 'place'" class="link q" :data-place="placeKey(c.of(x))" :title="c.of(x)">{{ shortPlace(c.of(x)) }}</button>
                <button v-else-if="c.kind === 'town'" class="link" :data-place="c.of(x)" :title="c.of(x)">{{ placeParts(c.of(x))[0] }}</button>
                <button v-else-if="c.kind === 'surname'" class="link" :data-sur="c.of(x)">{{ c.of(x) }}</button>
                <b v-else-if="c.kind === 'bold'">{{ c.of(x) }}</b>
                <template v-else-if="c.kind === 'branch'"><i v-for="br in c.of(x)" :key="br.i" class="bd" :style="{ '--c': `var(--b${br.i})` }" :title="br.name"></i></template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <button v-if="rows.length > s.n" class="btn" data-stmore @click="s.n += 200">{{ t('stats.more', { n: Math.min(200, rows.length - s.n), left: n(rows.length - s.n) }) }}</button>
    </template>
    <p v-else class="missing">{{ t('stats.noMatch') }}</p>
  </div>
</template>
