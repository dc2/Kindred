<script setup>
import PeopleList from './PeopleList.vue';

defineProps({ fact: Object }); // from factsOf(): the text, a number for the plural, and values that may be people
</script>

<template>
  <i18n-t :keypath="`facts.${fact.k}`" :plural="fact.v.n" scope="global">
    <template v-for="(v, slot) in fact.v" :key="slot" #[slot]><PeopleList v-if="Array.isArray(v)" :ps="v" /><template v-else>{{ v }}</template></template>
  </i18n-t>
</template>
