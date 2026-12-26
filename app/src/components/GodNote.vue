<script setup>
import { useI18n } from 'vue-i18n';
import SourceButton from './SourceButton.vue';

defineProps({ g: Object });
const { t } = useI18n();
</script>

<template>
  <template v-if="g.as">{{ ' ' }}<small>{{ t('god.as', { word: g.as }) }}</small></template>
  <template v-if="g.note"><br>{{ g.note }}</template>
  <template v-for="s in g.sources" :key="s"><br><SourceButton :src="s" /></template>
</template>
