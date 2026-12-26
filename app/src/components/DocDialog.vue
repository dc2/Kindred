<script setup>
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { docName, docView, useText } from '../pages/documents.js';
import { srcBtn } from '../ui/panel.js';
import { isImage, mediaURL, unpercent } from '../ui/photos.js';
import PicHint from './PicHint.vue';

const { t, te } = useI18n();
const broken = ref(false);
const doc = computed(() => docView.value.all[docView.value.i]);
const title = computed(() => docName(doc.value));
const url = computed(() => (isImage(doc.value) ? mediaURL(doc.value.file) : null));
const arrows = [{ by: -1, what: 'previous', key: '←', path: 'M15 5l-7 7 7 7' }, { by: 1, what: 'next', key: '→', path: 'M9 5l7 7-7 7' }];
watch(docView, () => { broken.value = false; }, { flush: 'sync' });
</script>

<template>
  <div :key="docView.drawn" class="dv-pic">
    <p v-if="broken" class="missing">{{ t('docs.unreadable') }} <button class="link" data-act="photos">{{ t('docs.linkAgain') }}</button></p>
    <img v-else-if="url" :src="url" :alt="title" :title="title" draggable="false" @error="broken = true">
    <div v-else-if="isImage(doc)"><PicHint :n="1" /></div>
    <p v-else class="missing">{{ t('docs.cannotShow') }}</p>
  </div>
  <div class="dv-side">
    <div class="dv-nav">
      <template v-for="a in arrows" :key="a.by">
        <span v-if="a.by > 0">{{ t('docs.of', { i: docView.i + 1, n: docView.all.length }) }}</span>
        <button class="btn icon" :data-docby="a.by" :title="`${t(`docs.${a.what}`)} (${a.key})`" :aria-label="t(`docs.${a.what}`)" :disabled="!docView.all[docView.i + a.by]">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path :d="a.path" /></svg>
        </button>
      </template>
    </div>
    <h2>{{ title }}</h2>
    <p class="missing">{{ docView.p.name }}</p>
    <div v-for="(u, i) in doc.uses.filter((x) => x.what || x.src)" :key="i" class="dv-use">
      <b v-if="u.what">{{ useText(u) }}</b>
      <div v-if="u.src" v-html="srcBtn(u.src)"></div>
      <small v-if="te(`docs.quay${u.quay}`)">{{ t('docs.evidence', { what: t(`docs.quay${u.quay}`) }) }}</small>
    </div>
    <div v-if="doc.note" class="dv-note">{{ doc.note }}</div>
    <p class="dv-file">{{ /^data:/.test(doc.file) ? t('docs.inside') : unpercent(doc.file) }}</p>
  </div>
</template>
