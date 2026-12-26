<script setup>
import { useI18n } from 'vue-i18n';
import { prefs, savePrefs } from '../ui/dom.js';

const { id } = defineProps({ id: String, count: Number });
const { t } = useI18n();
const CLOSED = ['story', 'sources']; // until someone opens them: the story tells what stands under Life
const open = prefs.panelOpen?.[id] ?? !CLOSED.includes(id);
function keep(e) { prefs.panelOpen = { ...prefs.panelOpen, [id]: e.target.open }; savePrefs(); }
</script>

<template>
  <details class="psec" :class="id" :open="open" @toggle="keep">
    <summary>{{ t(`profile.sec.${id}`) }}<span v-if="count">{{ count }}</span></summary>
    <slot></slot>
  </details>
</template>
