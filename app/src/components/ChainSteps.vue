<script setup>
import { useI18n } from 'vue-i18n';
import { P } from '../data/relations.js';
import { handSteps } from '../pages/chain.js';

defineProps({ pid: String }); // whose chain is open
const { t } = useI18n();
</script>

<template>
  <h3>{{ t('chain.reach') }}</h3>
  <div class="steps"><button v-for="s in handSteps()" :key="s.id" :data-chain="s.id" :aria-current="s.id === pid"><b>{{ s.y }}</b><span>{{ t('chain.shakes', s.d) }}</span><small>{{ P(s.id).name }}</small></button></div>
</template>
