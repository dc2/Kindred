<script setup>
import { DOC_IC, docName, useText } from '../pages/documents.js';
import { isImage, mediaURL, picHint } from '../ui/photos.js';
import { code } from '../ui/steps.js';

const { docs } = defineProps({ p: Object, docs: Array });
const missing = docs.filter((d) => isImage(d) && !mediaURL(d.file)).length;
const about = (d) => [...new Set(d.uses.flatMap((u) => [useText(u), u.src]))].filter((x) => x && x !== docName(d)).join(' · ');
</script>

<template>
  <div class="docs">
    <button v-for="d in docs" :key="d.file" :data-doc="code(d.file)" :data-who="p.id" :title="docName(d)">
      <span class="ic" v-html="DOC_IC"></span><span><b>{{ docName(d) }}</b><small v-if="about(d)">{{ about(d) }}</small></span>
    </button>
  </div>
  <div v-if="missing" v-html="picHint(missing)"></div>
</template>
