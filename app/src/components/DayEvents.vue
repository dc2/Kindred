<script setup>
import { shortPlace } from '../data/relations.js';
import PeopleList from './PeopleList.vue';

defineProps({ list: Array }); // from dayOf(): the event and the people it belongs to
</script>

<template>
  <ul class="dye"><li v-for="(x, i) in list" :key="i"><b>{{ x.e.date.text }}</b> {{ x.e.label }}{{ x.e.value && `, ${x.e.value}` }}: <PeopleList :ps="x.ps" />{{ x.e.place && `, ${shortPlace(x.e.place)}` }}</li></ul>
</template>
