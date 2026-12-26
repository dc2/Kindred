<script setup>
import { useI18n } from 'vue-i18n';
import { setPanel } from '../ui/panel.js';

const { t } = useI18n();
</script>

<template>
  <div class="pbar"><span class="pb-id"></span>
    <button id="panelClose" class="btn icon" :title="t('panel.close')" :aria-label="t('panel.close')" @click="setPanel(false)"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
  </div>
  <p class="missing nobody">{{ t('panel.nobody') }}</p>
</template>
