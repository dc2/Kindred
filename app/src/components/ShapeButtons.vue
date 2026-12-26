<script setup>
import { useI18n } from 'vue-i18n';

defineProps({ leafonly: Boolean });
const { t } = useI18n();
const ICONS = {
  leaf: '<path d="M5 19C4 10 10 4 20 4c0 10-6 16-15 15zM5 19l8-8" />',
  sky: '<path d="M5 18l5-7 5 3 4-9" /><circle cx="5" cy="18" r="1.6" fill="currentColor" /><circle cx="10" cy="11" r="1.6" fill="currentColor" /><circle cx="15" cy="14" r="1.6" fill="currentColor" /><circle cx="19" cy="5" r="1.6" fill="currentColor" />',
  rings: '<circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.2" fill="currentColor" />',
  river: '<path d="M12 21V3M4 3c0 9 8 7 8 15M20 3c0 9-8 7-8 15" />',
};
</script>

<template>
  <button v-for="(icon, shape) in ICONS" :key="shape" class="tog" :class="{ leafonly }" :data-shape="shape" aria-pressed="false" :aria-label="t(`shell.shape.${shape}`)" :title="t(`shell.shape.${shape}Tip`)">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" v-html="icon"></svg><span class="lf">{{ t(`shell.shape.${shape}`) }}</span>
  </button>
</template>
