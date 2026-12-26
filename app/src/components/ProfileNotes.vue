<script setup>
import { useI18n } from 'vue-i18n';
import { draftOf, notesOf } from '../pages/notebook.js';
import NoteUndo from './NoteUndo.vue';
import OwnNote from './OwnNote.vue';

const { p } = defineProps({ p: Object });
const { t } = useI18n();
const notes = notesOf(p.id);
</script>

<template>
  <NoteUndo />
  <OwnNote v-for="n in notes" :key="n.k" :n="n" />
  <div class="nadd"><textarea id="noteNew" :data-who="p.id" maxlength="20000" :placeholder="t('notes.placeholder')" :aria-label="t('notes.about', { name: p.name })" :value="draftOf(p.id)"></textarea><button class="btn sm" data-note="add" :data-who="p.id">{{ t('notes.add') }}</button></div>
</template>
