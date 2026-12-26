<script setup>
import PersonLink from './PersonLink.vue';

defineProps({ ps: Array });
</script>

<template>
  <i18n-t v-if="ps.length > 1" keypath="common.and" scope="global">
    <template #a><template v-for="(p, i) in ps.slice(0, -1)" :key="p.id">{{ i ? ', ' : '' }}<PersonLink :p="p" /></template></template>
    <template #b><PersonLink :p="ps.at(-1)" /></template>
  </i18n-t>
  <PersonLink v-else :p="ps[0]" />
</template>
