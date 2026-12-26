<script setup>
import { useI18n } from 'vue-i18n';
import { D } from '../data/relations.js';
import { BACK_IC } from '../pages/pages.js';
import { prefs } from '../ui/dom.js';
import PageClose from './PageClose.vue';

// The bar of every page but the profile: Back, whatever the page puts there (slot "bar"), Close.
defineProps({ counts: Boolean }); // counts: the page counts relatives, so it says when uncertain parents count too
const { t } = useI18n();
</script>

<template>
  <nav class="pnav">
    <div class="wrap">
      <button class="tb" data-navback><span class="ic" v-html="BACK_IC"></span>{{ t('pageBar.back') }}</button>
      <slot name="bar"><span class="chips"></span></slot>
      <PageClose />
    </div>
  </nav>
  <p v-if="counts && prefs.weak && D.weak" class="wrap hint weak-n">{{ t('weak.page') }}</p>
  <slot></slot>
</template>
