<script setup>
import { useI18n } from 'vue-i18n';
import { P, fatherOf, motherOf, siblingsOf } from '../data/relations.js';
import { bloodLabel } from '../locales/kin.js';
import { armsOf, armsSVG, armsText, crName, crest16, crestParts, crestSVG } from '../pages/crest.js';
import { firstName } from '../pages/pages.js';
import { prefs } from '../ui/dom.js';

const { pid } = defineProps({ pid: String });
const { t } = useI18n();
const p = P(pid), father = fatherOf(p), mother = motherOf(p), parts = crestParts(p);
const known = crest16(p).filter((q) => armsOf(crName(q))).length;
const kin = [[father, 1, 0], [mother, 1, 0], ...siblingsOf(p).map((x) => [x, 1, 1])].filter(([x]) => x);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const role = (q) => (q.p === p ? 'own' : q.of ? (q.of === father ? 'f' : 'm') + (q.y ? 'm' : 'f') : q.x ? 'm' : 'f');
</script>

<template>
  <h2>{{ t('crest.title', { name: p.name }) }}</h2>
  <div class="crest">
    <div class="big" v-html="crestSVG(p)"></div>
    <div>
      <h3>{{ t('crest.shield') }}</h3>
      <ul>
        <li v-for="(q, i) in parts" :key="i">
          <button :data-crest="q.p?.id" :disabled="!q.p">
            <svg viewBox="0 0 50 50" aria-hidden="true" v-html="armsSVG(crName(q.p), 0, 0, 50, 50)"></svg>
            <span><b>{{ crName(q.p) || t('common.unknown') }}</b><small>{{ t(`crest.role.${role(q)}`) }} · {{ armsText(armsOf(crName(q.p))) }}</small></span>
          </button>
        </li>
      </ul>
      <p class="hint"><b>{{ t('crest.border') }}</b> {{ t('crest.borderWhat') }} {{ known ? t('crest.known', { n: known }) : t('crest.noneKnown') }}</p>
      <p class="hint"><b>{{ t('crest.seal') }}</b> {{ t('crest.sealWhat', { name: firstName(p) }) }}</p>
    </div>
  </div>
  <template v-if="kin.length">
    <h3>{{ t('crest.family') }}</h3>
    <div class="crkin">
      <button v-for="[x, a, b] in kin" :key="x.id" :data-crest="x.id"><span v-html="crestSVG(x)"></span>{{ firstName(x) }}<small>{{ cap(bloodLabel(a, b, x.sex)) }}</small></button>
    </div>
  </template>
  <div class="acts2">
    <button class="btn primary" data-crsave="png" :data-who="pid">{{ t('common.downloadPng') }}</button>
    <button class="btn" data-crsave="svg" :data-who="pid">{{ t('common.downloadSvg') }}</button>
    <button class="btn" data-crav :aria-pressed="!!prefs.crests" :title="t('crest.avatarsWhat')">{{ t('crest.avatars') }}</button>
  </div>
  <p class="hint">{{ t('crest.madeUp') }}</p>
</template>
