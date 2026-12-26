<script setup>
import { onMounted, onUnmounted, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { P } from '../data/relations.js';
import { allDocs, docFamilies, lost, thumbOf, wantThumb } from '../pages/docwall.js';
import { docName } from '../pages/documents.js';
import { pageEl } from '../ui/dom.js';
import { code } from '../ui/steps.js';

// One column for each family, as tall as it is documented.
const { t, n: num } = useI18n();
const all = docFamilies(), cols = all.filter((f) => f.docs.length), none = all.filter((f) => !f.docs.length && f.name), docs = allDocs(), no = new Map(docs.map((d, i) => [d, i]));
const wall = useTemplateRef('wall');
const watcher = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { wantThumb(docs[e.target.dataset.no]); watcher.unobserve(e.target); } }, { root: pageEl, rootMargin: '300px' });
onMounted(() => { for (const b of wall.value.querySelectorAll('[data-no]')) watcher.observe(b); });
onUnmounted(() => watcher.disconnect());
const owner = (d, f) => d.who.find((id) => P(id).surname === f.name) || d.who[0];
const tip = (d) => [docName(d), d.year, d.who.slice(0, 3).map((id) => P(id).name).join(', ')].filter(Boolean).join(' · ');
</script>

<template>
  <div ref="wall" class="dw">
    <section v-for="f in cols" :key="f.name">
      <h3><button v-if="f.name" class="link" :data-sur="f.name">{{ f.name }}</button><template v-else>{{ t('branches.noName') }}</template></h3>
      <p><b>{{ num(f.docs.length) }}</b> <span :title="t('docwall.coverTip', { n: num(f.sourced), all: num(f.people) }, f.people)">{{ t('docwall.cover', { n: num(f.sourced), all: num(f.people) }) }}</span></p>
      <div><button v-for="d in f.docs" :key="d.file" :data-no="no.get(d)" :data-doc="code(d.file)" :data-who="owner(d, f)" :class="{ lost: lost(d) }" :data-tip="tip(d)" :aria-label="tip(d)"><img v-if="thumbOf(d)" :src="thumbOf(d)" alt=""></button></div>
    </section>
  </div>
  <template v-if="none.length">
    <h2>{{ t('docwall.none') }}</h2>
    <div class="tags"><button v-for="f in none.slice(0, 80)" :key="f.name" :data-sur="f.name">{{ f.name }} <i>{{ num(f.people) }}</i></button><span v-if="none.length > 80" class="hint">{{ t('docwall.noneMore', { n: num(none.length - 80) }) }}</span></div>
  </template>
</template>
