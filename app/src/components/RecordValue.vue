<script setup>
import { useI18n } from 'vue-i18n';
import { isPtr } from '../data/gedcom.js';
import { pointed, tagName } from '../pages/explorer.js';
import PersonLink from './PersonLink.vue';

const { k } = defineProps({ k: Object, deep: Boolean }); // a line of the file; deep: with what stands under it, in the same sentence
const { t } = useI18n();
const to = isPtr(k.value) ? pointed(k) : { text: k.value };
</script>

<template>
  <PersonLink v-if="to.p" :p="to.p" />
  <button v-else-if="to.src" class="link" :data-src="to.src">{{ to.text }}</button>
  <template v-else>{{ to.text }}<template v-if="to.lost">{{ ' ' }}<span class="missing">{{ t('explorer.notInFile') }}</span></template></template>
  <template v-if="deep"><template v-for="(c, i) in k.kids" :key="i">{{ ' ' }}<small>{{ tagName(c.tag) }}:</small> <RecordValue :k="c" deep /></template></template>
</template>
