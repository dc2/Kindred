<script setup>
import { useI18n } from 'vue-i18n';
import StatsBars from './StatsBars.vue';

// The most common of something, with a link to the table of all (sec).
defineProps({ title: String, rows: Array, most: Number, none: String, sec: String });
const { t } = useI18n();
</script>

<template>
  <div>
    <h3>{{ title }}<template v-if="sec">{{ ' ' }}<button class="link" :data-stsec="sec">{{ t('stats.all') }}</button></template></h3>
    <StatsBars :rows="rows.slice(0, most)" :room="most" />
    <p v-if="!rows.length" class="missing">{{ none }}</p>
  </div>
</template>
