<script setup>
import { useI18n } from 'vue-i18n';
import { showPath } from '../charts/highlights.js';
import { P, lifespan } from '../data/relations.js';
import { bloodLabel } from '../locales/kin.js';
import { directLines } from '../pages/lines.js';
import { dlg, state } from '../ui/dom.js';

const { t } = useI18n();
const root = P(state.root);
const lines = directLines(state.root).map((l) => ({ ...l, p: P(l.slot.pid), names: [...new Set(l.path.map((id) => P(id).surname).filter(Boolean))] }));
const about = (l) => [
  l.count == null ? t(`lines.${l.what}Note`) : t(`lines.${l.what}Note`, { n: l.count, y: l.count }, l.count),
  bloodLabel(l.slot.g, 0, l.p.sex),
  l.names.slice(0, 5).join(', ') + (l.names.length > 5 ? '…' : ''),
].join(' · ');
function follow(l) {
  dlg.close();
  showPath(l.path, t('lines.path', { line: t(`lines.${l.what}`), from: root.given || root.name, to: l.p.name }), { only: true });
}
</script>

<template>
  <h2>{{ t('lines.title', { name: root.name }) }}</h2>
  <template v-if="lines.length">
    <p class="missing" style="margin-top: -8px">{{ t('lines.lead') }}</p>
    <div class="dlines">
      <button v-for="l in lines" :key="l.what" @click="follow(l)">
        <b>{{ t(`lines.${l.what}`) }}</b><span class="t">{{ l.p.name }} <em>{{ lifespan(l.p) }}</em></span><span class="y">{{ about(l) }}</span>
      </button>
    </div>
  </template>
  <p v-else class="missing">{{ t('lines.none') }}</p>
</template>
