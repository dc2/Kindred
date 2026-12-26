<script setup>
import { isImage, mediaURL } from '../ui/photos.js';
import PicHint from './PicHint.vue';

const { p } = defineProps({ p: Object });
const shown = p.media.map((m) => ({ url: isImage(m) ? mediaURL(m.file) : null, title: m.title || '' })).filter((m) => m.url);
</script>

<template>
  <div v-if="shown.length" class="gal"><img v-for="(m, i) in shown" :key="i" :src="m.url" :alt="m.title" :title="m.title" loading="lazy"></div>
  <div v-if="shown.length < p.media.length"><PicHint :n="p.media.length - shown.length" /></div>
</template>
