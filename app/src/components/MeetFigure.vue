<script setup>
import { useI18n } from 'vue-i18n';
import { P } from '../data/relations.js';
import { branchInfo } from '../pages/browse.js';
import { meetFigure, meetTops } from '../pages/meet.js';

const { m } = defineProps({ m: Object }); // from meetsOf()
const { t } = useI18n();
const f = meetFigure(m), info = branchInfo(), color = (i) => ({ '--c': `var(--b${i})` }), short = (i) => info[i - 1].name.split(' ').pop();
</script>

<template>
  <figure class="mt-f">
    <svg :viewBox="f.box" role="img" :aria-label="t('meet.figure')" v-html="f.svg"></svg>
    <div class="mt-k">
      <button v-for="l in f.shown" :key="l.no" :data-meetgo="l.no" :style="{ '--c': l.c }">
        <b>{{ l.no }}</b>
        <span>{{ meetTops(l) }}<small>
          <i18n-t v-if="l.cross && l.ba !== l.bb" keypath="common.and" scope="global"><template #a><i :style="color(l.ba)"></i>{{ short(l.ba) }}</template><template #b><i :style="color(l.bb)"></i>{{ short(l.bb) }}</template></i18n-t>
          <template v-else-if="l.ba"><i :style="color(l.ba)"></i>{{ t('meet.within', { name: short(l.ba) }) }}</template>, {{ t('meet.back', l.deep) }}
        </small></span>
      </button>
    </div>
    <figcaption>{{ t('meet.figureNote', { name: P(m.root).name }) }}</figcaption>
  </figure>
</template>
