<script setup>
import { useI18n } from 'vue-i18n';

const { t, te } = useI18n();
const rows = [
  [['/'], 'search'],
  [['Backspace'], 'back'],
  [['H'], 'home'],
  [['Enter'], 'root'],
  [['V'], 'both'],
  [['R'], 'reset'],
  [['↑'], 'father'],
  [['⇧', '↑'], 'mother'],
  [['↓'], 'down'],
  [['←', '→'], 'siblings'],
  [['1', '2', '3', '4', '5', '6'], 'views'],
  [['7'], 'stats'],
  [['N'], 'mapNames'],
  [['P'], 'profile'],
  [['B'], 'browse'],
  [['Space'], 'film'],
  [['K'], 'chain'],
  [['L'], 'lines'],
  [['A'], 'ancestors'],
  [['T'], 'time'],
  [['M'], 'minimap'],
  [['S'], 'star'],
  [['E'], 'export'],
  [['Esc'], 'clear'],
  [['+', '−'], 'zoom'],
  [['F'], 'fit'],
  [['C'], 'center'],
  [['I'], 'panel'],
  [['O'], 'open'],
];
const keyName = (key) => (te(`keys.names.${key}`, 'en') ? t(`keys.names.${key}`) : key);
</script>

<template>
  <h2>{{ t('keys.title') }}</h2>
  <div class="keys">
    <template v-for="[keys, what] in rows" :key="what">
      <div><kbd v-for="key in keys" :key="key">{{ keyName(key) }}</kbd></div>
      <div>{{ t(`keys.does.${what}`) }}</div>
    </template>
  </div>
  <p class="missing" style="margin-top: 18px">{{ t('keys.hint') }}</p>
</template>
