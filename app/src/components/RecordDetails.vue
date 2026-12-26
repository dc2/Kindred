<script setup>
import { reactive } from 'vue';
import { useI18n } from 'vue-i18n';
import { F } from '../data/relations.js';
import { extrasFor, famName, rawIndex } from '../pages/explorer.js';
import { firstName } from '../pages/pages.js';
import RecordTree from './RecordTree.vue';
import RecordValue from './RecordValue.vue';

const { p } = defineProps({ p: Object });
const { t } = useI18n();
const extras = extrasFor(p), opened = reactive({}); // a record is only drawn once it was opened
const recs = [{ id: p.id, title: t('explorer.everything', { name: firstName(p) }) }, ...p.fams.map((id) => ({ id, title: t('explorer.family', { names: famName(F(id)) }) }))];
const kidsOf = (id) => rawIndex().by.get(id)?.kids;
</script>

<template>
  <div>
    <dl v-if="extras.length" class="exd"><div v-for="(x, i) in extras" :key="i"><dt>{{ x.l }}</dt><dd><RecordValue :k="x.k" deep /></dd></div></dl>
    <details v-for="r in recs" :key="r.id" class="rawd" :data-rec="r.id" @toggle="opened[r.id] ||= $event.target.open">
      <summary>{{ r.title }}</summary>
      <template v-if="opened[r.id]"><RecordTree v-if="kidsOf(r.id)" :kids="kidsOf(r.id)" /><p v-else class="missing">{{ t('explorer.nothing') }}</p></template>
    </details>
  </div>
</template>
