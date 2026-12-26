<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { P } from '../data/relations.js';
import { allDocs, docSort } from '../pages/docwall.js';
import { DOC_IC, docName } from '../pages/documents.js';
import { code } from '../ui/steps.js';
import LongList from './LongList.vue';

const { t, n: num, locale } = useI18n();
const of = (d) => ({ d, doc: docName(d), what: [...new Set(d.uses.map((u) => u.what).filter(Boolean))].join(', '), who: P(d.who[0]).name, more: d.who.length - 1, year: d.year, src: [...new Set(d.uses.map((u) => u.src).filter(Boolean))].join(' · ') });
const rows = allDocs().map(of), cols = ['doc', 'what', 'who', 'year', 'src'];
const sorted = computed(() => { const { k, dir } = docSort, order = new Intl.Collator(locale.value, { numeric: true }); return [...rows].sort((a, b) => (!a[k] - !b[k]) || (k === 'year' ? a.year - b.year : order.compare(a[k], b[k])) * dir); }); // what is missing goes last
const by = (k) => { if (docSort.k === k) docSort.dir = -docSort.dir; else { docSort.k = k; docSort.dir = 1; } };
</script>

<template>
  <div class="dt">
    <div class="dtr dth"><button v-for="k in cols" :key="k" :aria-pressed="docSort.k === k" @click="by(k)">{{ t(`docwall.col.${k}`) }}<i>{{ docSort.k === k ? (docSort.dir > 0 ? '↑' : '↓') : '' }}</i></button></div>
    <LongList v-slot="{ item: r }" :items="sorted"><button class="dtr" :data-doc="code(r.d.file)" :data-who="r.d.who[0]"><span><span class="ic" v-html="DOC_IC"></span>{{ r.doc }}</span><span>{{ r.what }}</span><span>{{ r.who }}<small v-if="r.more"> +{{ num(r.more) }}</small></span><span>{{ r.year }}</span><span>{{ r.src }}</span></button></LongList>
  </div>
</template>
