<script setup>
import { useI18n } from 'vue-i18n';
import { cap } from '../data/story.js';

defineProps({ k: Object }); // from kinship()
const { t } = useI18n();
</script>

<template>{{ cap(k.text) }}<template v-if="k.side">{{ ' ' }}<span class="side">{{ t(`related.${k.side}`) }}</span></template></template>
