<script setup>
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
const BUTTONS = { in: 'M6 12h12M12 6v12', out: 'M6 12h12', fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', png: 'M12 4v11M7 11l5 5 5-5M5 20h14' };
</script>

<template>
  <div class="ctl ctl-zoom">
    <button v-for="(d, k) in BUTTONS" :key="k" :data-mapdo="k" :title="t(`map.${k}`)" :aria-label="t(`map.${k}`)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path :d="d" /></svg></button>
  </div>
</template>
