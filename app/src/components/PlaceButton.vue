<script setup>
import { useI18n } from 'vue-i18n';
import { shortPlace } from '../data/relations.js';
import { placeKey } from '../pages/pages.js';

defineProps({ place: String });
const { t } = useI18n();
</script>

<template><button class="plc" :data-place="placeKey(place)" :title="t('common.everyoneIn', { place: shortPlace(place) })">{{ place }}</button></template>
