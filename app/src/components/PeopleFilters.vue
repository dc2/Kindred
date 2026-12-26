<script setup>
import { useI18n } from 'vue-i18n';
import { ask, asked, hasTags, lacks, rels } from '../pages/explorer.js';

const { t } = useI18n();
const open = asked() > 0, tags = hasTags(); // open to begin with; after that it stays as one leaves it
</script>

<template>
  <details class="ask" :open="open">
    <summary>{{ t('explorer.more') }}</summary>
    <div class="ask-g">
      <label>{{ t('explorer.from') }}<input v-model="ask.from" data-ask="from" inputmode="numeric" maxlength="4" placeholder="1800"></label>
      <label>{{ t('explorer.to') }}<input v-model="ask.to" data-ask="to" inputmode="numeric" maxlength="4" placeholder="1850"></label>
      <label>{{ t('explorer.place') }}<input v-model="ask.place" data-ask="place" :placeholder="t('explorer.placeHint')"></label>
      <label>{{ t('explorer.word') }}<input v-model="ask.word" data-ask="word" :placeholder="t('explorer.wordHint')"></label>
      <label>{{ t('explorer.has') }}<select data-ask="has" :value="ask.has" @input="ask.has = $event.target.value"><option value="">{{ t('explorer.anything') }}</option><option v-for="[v, l] in tags" :key="v" :value="v">{{ l }}</option></select></label>
      <label>{{ t('explorer.isMissing') }}<select data-ask="miss" :value="ask.miss" @input="ask.miss = $event.target.value"><option v-for="[v, l] in lacks()" :key="v" :value="v">{{ l }}</option></select></label>
      <label class="wide">{{ t('explorer.relation') }}<select data-ask="rel" :value="ask.rel" @input="ask.rel = $event.target.value"><option v-for="[v, l] in rels()" :key="v" :value="v">{{ l }}</option></select></label>
    </div>
  </details>
</template>
