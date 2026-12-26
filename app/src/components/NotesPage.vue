<script setup>
import { useI18n } from 'vue-i18n';
import { P } from '../data/relations.js';
import { loadNotes } from '../pages/notebook.js';
import { state } from '../ui/dom.js';
import NoteUndo from './NoteUndo.vue';
import OwnNote from './OwnNote.vue';
import PageFrame from './PageFrame.vue';

const { t, n: num } = useI18n();
const list = [...loadNotes()].sort((a, b) => !!a.done - !!b.done || b.at - a.at), open = list.filter((n) => !n.done).length;
</script>

<template>
  <PageFrame>
    <template #bar><div class="chips"><b class="pt">{{ t('notes.title') }}</b></div></template>
    <div class="wrap body">
      <h1>{{ t('notes.title') }}</h1>
      <p class="lead">{{ list.length ? t('notes.lead', { n: num(list.length), open: num(open) }, list.length) : t('notes.empty') }}</p>
      <div v-if="list.length" class="pa" style="margin-bottom: 18px"><button class="btn" data-note="ged" :disabled="!list.some((n) => n.id)">{{ t('notes.ged') }}</button><button class="btn" data-note="csv">{{ t('notes.csv') }}</button></div>
      <template v-else><p>{{ t('notes.how') }}</p><p><button class="btn" data-note="first">{{ t('notes.first', { name: P(state.focus).name }) }}</button></p></template>
      <NoteUndo />
      <OwnNote v-for="n in list" :key="n.k" :n="n" full />
      <p class="hint">{{ t('notes.hint') }}</p>
    </div>
  </PageFrame>
</template>
