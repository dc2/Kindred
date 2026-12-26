<script setup>
import { useI18n } from 'vue-i18n';
import { num } from '../i18n.js';
import { fileFacts, fileRecords, fileTags, fullness, tagName } from '../pages/explorer.js';
import { state } from '../ui/dom.js';

const { t } = useI18n();
const { known, odd } = fileTags();
const parts = [{ k: 'recorded', hint: 'recordedHint', tags: known }, { k: 'rare', hint: odd.length ? 'rareHint' : 'rareNone', tags: odd }];
</script>

<template>
  <h1>{{ state.fileName }}</h1>
  <p class="lead">{{ fileRecords() }}.</p>
  <dl class="exd"><div v-for="[k, v] in fileFacts()" :key="k"><dt>{{ t(`explorer.head.${k}`) }}</dt><dd>{{ v }}</dd></div></dl>
  <div class="pa" style="margin:22px 0 0"><button v-for="a in ['checks', 'stats', 'compare', 'share']" :key="a" class="btn" :data-act="a">{{ t(`explorer.${a}`) }}</button></div>
  <h2>{{ t('explorer.complete') }}</h2>
  <p class="hint">{{ t('explorer.completeHint') }}</p>
  <div class="cmp"><button v-for="x in fullness()" :key="x.k" :data-missing="x.k"><span>{{ t(`explorer.full.${x.k}`) }}</span><i><u :style="{ width: `${(x.v * 100).toFixed(1)}%` }"></u></i><b>{{ x.pct }}%</b><small>{{ t('explorer.lacking', { n: num(x.lacking) }) }}</small></button></div>
  <div class="two even">
    <div v-for="x in parts" :key="x.k">
      <h2>{{ t(`explorer.${x.k}`) }}</h2>
      <p class="hint">{{ t(`explorer.${x.hint}`) }}</p>
      <div class="rows"><button v-for="[tag, n] in x.tags" :key="tag" class="row" :data-tag="tag"><code>{{ tag }}</code><span class="a"><b>{{ tagName(tag) }}</b></span><span class="b">{{ t('explorer.lines', { n: num(n) }, n) }}</span></button></div>
    </div>
  </div>
</template>
