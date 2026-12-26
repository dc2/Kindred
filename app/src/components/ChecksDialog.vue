<script setup>
import { useI18n } from 'vue-i18n';
import { P, lifespan, shortPlace } from '../data/relations.js';
import { bloodLabel } from '../locales/kin.js';
import { completenessHTML, pedigreeCompleteness, researchChecks } from '../pages/checks.js';
import { state } from '../ui/dom.js';
import PersonRow from './PersonRow.vue';

const MAX = 60;
const { t, n } = useI18n();
const r = researchChecks(), { name } = P(state.root), pc = pedigreeCompleteness(state.root);
const kpis = { known: pc.distinct, odd: r.odd.length, ends: r.ends.length, dups: r.dups.length };
const lifeAndPlace = (p) => [lifespan(p), p.birth?.place && shortPlace(p.birth.place)].filter(Boolean).join(' · ');
</script>

<template>
  <h2>{{ t('checks.title') }}</h2>
  <p class="missing" style="margin-top: -8px">{{ t('checks.lead') }}</p>
  <div class="kpis">
    <div v-for="(v, k) in kpis" :key="k" class="kpi"><b>{{ v }}</b><span>{{ t(`checks.kpi.${k}`) }}</span></div>
  </div>

  <h3>{{ t('checks.howFar', { name }) }}</h3>
  <div v-html="completenessHTML(pc)"></div>
  <p v-if="pc.twice.length" class="missing" style="margin-top: -12px">
    {{ t('checks.twice', pc.twice.length) }}
    <template v-for="(x, i) in pc.twice.slice(0, 6)" :key="x.p.id">{{ i ? ', ' : '' }}<button class="link" :data-go="x.p.id">{{ x.p.name }}</button> ({{ x.n }}×)</template>.
  </p>

  <h3>{{ t('checks.errors') }}</h3>
  <PersonRow v-for="(o, i) in r.odd.slice(0, MAX)" :key="i" :p="o.p" :note="t(`checks.odd.${o.what}`, o.with)" />
  <p v-if="r.odd.length > MAX" class="missing">{{ t('common.more', { n: r.odd.length - MAX }) }}</p>
  <p v-if="!r.odd.length" class="missing">{{ t('checks.noErrors') }}</p>

  <h3 style="margin-top: 20px">{{ t('checks.ends', { name }) }}</h3>
  <p class="missing" style="margin-top: -4px">{{ t('checks.endsLead') }}</p>
  <PersonRow v-for="e in r.ends.slice(0, MAX)" :key="e.p.id" :p="e.p" :note="`${bloodLabel(e.d, 0, e.p.sex)} · ${lifespan(e.p) || t('common.noDates')}`" />
  <p v-if="r.ends.length > MAX" class="missing">{{ t('common.more', { n: r.ends.length - MAX }) }}</p>
  <p v-if="!r.ends.length" class="missing">{{ t('checks.noEnds') }}</p>

  <h3 style="margin-top: 20px">{{ t('checks.dups') }}</h3>
  <div v-for="(pair, i) in r.dups.slice(0, 40)" :key="i" class="duprow"><PersonRow v-for="p in pair" :key="p.id" :p="p" :note="lifeAndPlace(p)" /></div>
  <p v-if="!r.dups.length" class="missing">{{ t('checks.noDups') }}</p>

  <h3 style="margin-top: 20px">{{ t('checks.missing') }}</h3>
  <div class="bars">
    <div v-for="(v, k) in r.miss" :key="k" class="barrow">
      <span class="lb">{{ t(`checks.miss.${k}`) }}</span><span class="tr"><i :style="{ width: `${(v / r.n * 100).toFixed(1)}%` }"></i></span><span class="v">{{ n(v) }}</span>
    </div>
  </div>
</template>
