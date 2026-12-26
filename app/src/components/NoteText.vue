<script setup>
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { md } from '../data/markdown.js';

const { text } = defineProps({ text: String });
const { t } = useI18n();
const long = text.length > 900 || text.split('\n').length > 14, open = ref(!long);
</script>

<template>
  <div class="md" :class="{ cut: !open }" v-html="md(text)"></div>
  <button v-if="long" class="link nmore" :aria-expanded="open" @click="open = !open">{{ t(open ? 'note.less' : 'note.more') }}</button>
</template>
