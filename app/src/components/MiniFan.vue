<script setup>
import { useI18n } from 'vue-i18n';
import { miniFan } from '../pages/stats-pictures.js';

// A branch at a glance: a half circle with a ring per generation, filled where the ancestor is known. b = 0: all four.
const { b } = defineProps({ b: Number, width: Number });
const { t } = useI18n();
const fan = miniFan(b);
</script>

<template><svg class="mfan" :viewBox="fan.box" :style="{ maxWidth: `${width}px` }" role="img" :aria-label="t('stats.fanLabel')" v-html="fan.svg"></svg></template>
