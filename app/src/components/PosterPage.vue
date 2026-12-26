<script setup>
import { onUnmounted, ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { DPI } from '../charts/export.js';
import { P } from '../data/relations.js';
import { firstName } from '../pages/pages.js';
import { PAPER, POSTERS, makePoster, poster, posterMax, posterTitle, savePoster, startPoster } from '../pages/poster.js';
import { clamp, prefs, savePrefs } from '../ui/dom.js';
import PageFrame from './PageFrame.vue';
import PersonLink from './PersonLink.vue';

const { pid } = defineProps({ pid: String });
const { t, n } = useI18n();
startPoster(pid);
const p = P(pid), max = posterMax(pid), least = Math.min(2, max);
const style = ref(poster.style), title = ref(posterTitle(pid)), gens = ref(clamp(poster.gens, least, max)), hide = ref(poster.hide), size = ref(prefs.posterSize || 'A3'), job = ref('');
const pic = shallowRef(null);
const draw = () => { pic.value = makePoster(pid, gens.value); };
if (max > 0) draw();

let timer = 0;
onUnmounted(() => clearTimeout(timer));
function setTitle() { poster.title = title.value; clearTimeout(timer); timer = setTimeout(draw, 250); }
function setStyle(k) { style.value = poster.style = prefs.poster = k; savePrefs(); draw(); }
function setGens() { poster.gens = prefs.posterGens = gens.value; savePrefs(); draw(); }
function setHide() { poster.hide = hide.value; draw(); }
function setSize() { prefs.posterSize = size.value; savePrefs(); }
const save = (kind) => savePoster(pid, kind, size.value, (text) => { job.value = text; });
</script>

<template>
  <PageFrame>
    <template #bar><div class="chips"><b class="pt">{{ t('poster.title') }}</b></div></template>
    <div v-if="!pic" class="wrap body">
      <h1>{{ t('poster.none') }}</h1>
      <p class="lead">{{ t('poster.noneHint', { name: p.name }) }}</p>
    </div>
    <div v-else class="wrap body pst">
      <div class="pst-o">
        <h1>{{ t('poster.title') }}</h1>
        <i18n-t keypath="poster.lead" tag="p" class="lead" scope="global"><template #name><PersonLink :p="p" /></template></i18n-t>
        <div class="seg pst-s" role="group" :aria-label="t('poster.styleLabel')"><button v-for="(l, k) in POSTERS" :key="k" :data-poster="k" :aria-selected="k === style" @click="setStyle(k)">{{ l }}</button></div>
        <label>{{ t('poster.titleLabel') }}<input id="psTitle" v-model="title" type="text" maxlength="70" autocomplete="off" @input="setTitle"></label>
        <label>{{ t('poster.generations') }}<select id="psGens" v-model="gens" @change="setGens"><option v-for="i in max - least + 1" :key="i" :value="i + least - 1">{{ i + least - 1 }}</option></select></label>
        <label class="chk"><input id="psHide" v-model="hide" type="checkbox" @change="setHide"><span><b>{{ t('poster.hide') }}</b><br>{{ t('poster.hideHint', { name: firstName(p) }) }}</span></label>
        <p id="psNote" class="hint">{{ pic.named < pic.total ? t('poster.named', { n: n(pic.named), all: n(pic.total) }) : t('poster.allNamed') }}</p>
        <label>{{ t('poster.paper') }}<select id="psSize" v-model="size" @change="setSize"><option v-for="[name, w, h] in PAPER" :key="name" :value="name">{{ name }}, {{ n(w) }} × {{ n(h) }} cm</option></select></label>
        <div class="pa"><button class="btn primary" data-posterdo="png" @click="save('png')">{{ t('poster.png', { dpi: DPI }) }}</button><button class="btn" data-posterdo="svg" @click="save('svg')">{{ t('common.downloadSvg') }}</button></div>
        <p id="psJob" class="hint" role="status">{{ job }}</p>
      </div>
      <div class="pst-v"><img id="psImg" :src="pic.url" :alt="t('poster.preview')" :width="pic.w" :height="pic.h"></div>
    </div>
  </PageFrame>
</template>
