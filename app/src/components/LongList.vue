<script setup>
import { onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { grown } from '../pages/pages.js';
import { pageEl, state } from '../ui/dom.js';

// A long list that grows while scrolling. It remembers how far it had grown on this page, so that Back finds the same place at once.
const { items } = defineProps({ items: Array });
const { t, n: num } = useI18n();
const STEP = 120, seen = grown, key = JSON.stringify(state.page), n = ref(seen.get(key) || STEP), end = useTemplateRef('end');
const more = () => { n.value += STEP; seen.set(key, n.value); };
defineExpose({ show: (i) => { while (n.value <= i) more(); } }); // grow until item i is there
const watcher = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) more(); }, { root: pageEl, rootMargin: '600px' });
onMounted(() => watch(end, (el, old) => { if (old) watcher.unobserve(old); if (el) watcher.observe(el); }, { immediate: true, flush: 'post' }));
watch(n, () => { if (end.value) { watcher.unobserve(end.value); watcher.observe(end.value); } }, { flush: 'post' }); // still in sight after growing
onUnmounted(() => watcher.disconnect());
</script>

<template>
  <template v-for="(x, i) in items.slice(0, n)" :key="i"><slot :item="x" :index="i"></slot></template>
  <button v-if="items.length > n" ref="end" class="btn more-btn" @click="more">{{ t('common.more', { n: num(items.length - n) }) }}</button>
</template>
