<script setup>
import { useI18n } from 'vue-i18n';

// How many generations are shown, one way. The fan keeps its depth in the settings, the other views in the open branches (navigation.js).
const { kind, fan } = defineProps({ kind: String, fan: Boolean });
const { t } = useI18n();
const up = kind === 'up', box = up ? 'fanUpBox' : 'fanDownBox';
const by = (d) => (fan ? { 'data-step': `${up ? 'fanGens' : 'fanDown'}:${d}` } : { 'data-depth': `${kind}:${d}` });
const out = fan ? { id: up ? 'fanOut' : 'fanDownOut' } : { 'data-depth-out': kind };
</script>

<template>
  <div class="step" :id="fan ? box : null">
    <label :title="t(`shell.depth.${kind}Tip`)"><span class="lf">{{ t(`shell.depth.${kind}`) }}</span><span class="ls" aria-hidden="true">{{ kind === 'up' ? '↑' : '↓' }}</span></label>
    <button v-bind="by(-1)" :aria-label="t(`shell.depth.${kind}Less`)"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 12h12" /></svg></button>
    <output v-bind="out"></output>
    <button v-bind="by(1)" :aria-label="t(`shell.depth.${kind}More`)"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 12h12M12 6v12" /></svg></button>
  </div>
</template>
