<script setup>
import { useI18n } from 'vue-i18n';
import { prefs } from '../ui/dom.js';

const { t } = useI18n();
</script>

<template>
  <button class="btn icon" data-close :title="t(`view.back.${prefs.view}`)" :aria-label="t('pageBar.close')"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
</template>
