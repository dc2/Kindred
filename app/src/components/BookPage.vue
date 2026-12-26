<script setup>
import { useI18n } from 'vue-i18n';
import { bookPage } from '../pages/book.js';
import { firstName } from '../pages/pages.js';
import PageFrame from './PageFrame.vue';

const { pid } = defineProps({ pid: String });
const { t, n: num } = useI18n();
const b = bookPage(pid), name = firstName(b.p);
</script>

<template>
  <PageFrame>
    <template #bar><div class="chips"><b class="pt">{{ t('book.page') }}</b></div></template>
    <div class="wrap body bk-tools">
      <h1>{{ t('book.about', { name }) }}</h1>
      <p class="lead">{{ t('book.lead', { n: num(b.count) }, b.count) }}</p>
      <div class="bk-o">
        <label>{{ t('book.depth') }} <select id="bkGens"><option v-for="i in b.max" :key="i" :selected="i === b.use">{{ i }}</option></select></label>
        <label class="chk"><input id="bkHide" type="checkbox" :checked="b.hide"><span><b>{{ t('book.hide') }}</b><br>{{ b.alive ? `${t('book.cover', { name })} ` : '' }}{{ t('book.hideNotes') }}</span></label>
        <label class="chk"><input id="bkSrc" type="checkbox" :checked="b.src"><span><b>{{ t('book.cite') }}</b></span></label>
      </div>
      <div class="pa"><button class="btn primary" data-book="print">{{ t('book.print') }}</button><button class="btn" data-book="save">{{ t('book.save') }}</button></div>
    </div>
    <article class="book" v-html="b.html"></article>
  </PageFrame>
</template>
