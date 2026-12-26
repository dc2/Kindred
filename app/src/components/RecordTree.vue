<script setup>
import { tagName } from '../pages/explorer.js';
import RecordValue from './RecordValue.vue';

defineProps({ kids: Array }); // the lines under a line, as in the file
</script>

<template>
  <ul class="raw"><li v-for="(k, i) in kids" :key="i"><code :title="tagName(k.tag)">{{ k.tag }}</code><span><em>{{ tagName(k.tag) }}</em> <RecordValue :k="k" /></span><RecordTree v-if="k.kids" :kids="k.kids" /></li></ul>
</template>
