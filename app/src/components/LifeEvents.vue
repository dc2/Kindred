<script setup>
import { useI18n } from 'vue-i18n';
import { ageBetween } from '../data/gedcom.js';
import { P } from '../data/relations.js';
import { birthOf } from '../pages/pages.js';
import { DOC_IC } from '../pages/documents.js';
import { lifeItems, srcsOf } from '../ui/panel.js';
import { code } from '../ui/steps.js';
import NoteText from './NoteText.vue';
import PersonLink from './PersonLink.vue';
import PlaceButton from './PlaceButton.vue';
import SourceButton from './SourceButton.vue';

const { p } = defineProps({ p: Object });
const { t } = useI18n();
const srcs = srcsOf(p);
const items = lifeItems(p).map((e) => ({
  ...e,
  age: birthOf(p) && e.date && e.tag !== 'BIRT' ? ageBetween(birthOf(p), e.date) : null,
  person: P(e.who || e.with),
  files: new Set((e.docs || []).map((d) => d.file)).size,
}));
</script>

<template>
  <ol class="tl">
    <li v-for="(e, i) in items" :key="i" class="ev" :class="{ minor: e.minor }">
      <div class="when">{{ e.date?.text }}</div>
      <div class="what">
        <b>{{ e.label }}</b><span v-if="e.value" class="val">: {{ e.value }}</span>
        <template v-if="e.person">{{ e.with ? ` ${t('life.with')} ` : ' ' }}<PersonLink :p="e.person" /></template>
        <span v-if="e.age" class="age">{{ t(e.age.approx ? 'life.aboutAge' : 'life.age', { n: e.age.y }) }}</span>
        <SourceButton v-for="s in e.sources" :key="s" :src="s" :no="srcs.indexOf(s) + 1" />
        <button v-if="e.files" class="cite dc" :data-doc="code(e.docs[0].file)" :data-who="p.id" :title="t('docs.count', e.files)" :aria-label="t('docs.open', e.files)"><span class="ic" v-html="DOC_IC"></span>{{ e.files > 1 ? e.files : '' }}</button>
        <div v-if="e.place" class="where"><PlaceButton :place="e.place" /></div>
        <div v-if="e.cause" class="where">{{ t('life.cause', { what: e.cause }) }}</div>
        <div v-if="e.note" class="note"><NoteText :text="e.note" /></div>
      </div>
    </li>
  </ol>
</template>
