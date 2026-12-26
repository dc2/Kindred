<script setup>
import { onUnmounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { DPI, download, pngSizes, svgToPNG } from '../charts/export.js';
import { dlg, prefs, state } from '../ui/dom.js';
import { fmtBytes, toast } from '../ui/files.js';

const { ex } = defineProps({ ex: Object });
const { t, n } = useI18n();
const svg = new Blob([ex.text], { type: 'image/svg+xml' }), url = URL.createObjectURL(svg);
const sizes = pngSizes(ex), withYear = state.tt && prefs.view !== 'time' && prefs.view !== 'film';
const pick = ref(Math.max(0, sizes.findLastIndex((s) => s.k <= 4 && s.w * s.h <= 120e6))); // sharp, but quick to make and to open
const progress = ref(null); // null while nothing is being made
const cm = (px) => { const v = px / DPI * 2.54; return n(v < 10 ? +v.toFixed(1) : Math.round(v)); };
let job = null;

const stop = () => job?.abort();
dlg.addEventListener('close', stop);
onUnmounted(() => { stop(); dlg.removeEventListener('close', stop); URL.revokeObjectURL(url); });

async function savePng() {
  if (job) return;
  const { signal } = job = new AbortController(), name = `${ex.name}.png`;
  progress.value = 0;
  try {
    const r = await svgToPNG(ex, sizes[pick.value].k, { progress: (v) => { progress.value = v; }, signal });
    if (await download(r.blob, name)) toast(t('export.saved', { name, w: n(r.w), h: n(r.h), size: fmtBytes(r.blob.size) }));
  } catch (err) {
    if (!signal.aborted) toast(t('export.failed', { why: err.message }));
  }
  job = progress.value = null;
}
</script>

<template>
  <h2>{{ t(`export.${prefs.view}`) }}</h2>
  <p class="missing" style="margin-top: -8px">{{ t(withYear ? 'export.leadYear' : 'export.lead') }}</p>
  <div class="ex-prev"><img :src="url" :alt="t('export.preview')"></div>
  <fieldset class="ex-size">
    <legend>{{ t('export.resolution') }}</legend>
    <label v-for="(s, i) in sizes" :key="s.name"><input v-model="pick" type="radio" name="exk" :value="i"><b>{{ t(`export.${s.name}`) }}</b><span>{{ n(s.w) }} × {{ n(s.h) }} px</span><span>{{ t('export.prints', { w: cm(s.w), h: cm(s.h), dpi: DPI }) }}</span></label>
  </fieldset>
  <div v-if="progress === null" class="acts2 ex-acts">
    <button class="btn primary" data-ex="png" @click="savePng">{{ t('common.downloadPng') }}</button>
    <button class="btn" data-ex="svg" @click="download(svg, `${ex.name}.svg`)">{{ t('common.downloadSvg') }} <span>{{ t('export.anySize') }}</span></button>
  </div>
  <div v-else class="ex-prog">
    <progress max="1" :value="progress" :aria-label="t('export.rendering')"></progress><span>{{ t('export.progress', { pct: Math.round(progress * 100) }) }}</span>
    <button class="btn sm" data-ex="stop" @click="stop">{{ t('common.cancel') }}</button>
  </div>
</template>
