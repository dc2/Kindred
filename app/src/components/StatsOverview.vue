<script setup>
import { useI18n } from 'vue-i18n';
import { D, P } from '../data/relations.js';
import { branchBits } from '../pages/browse.js';
import { completenessHTML } from '../pages/checks.js';
import { pct } from '../pages/lines.js';
import { median } from '../pages/patterns.js';
import { firstName, hub, kinScope } from '../pages/pages.js';
import { migrationSVG } from '../pages/stats-pictures.js';
import { bornIn, nText, onThisDay, statChains, statsOf } from '../pages/stats.js';
import BirthRiver from './BirthRiver.vue';
import MiniFan from './MiniFan.vue';
import PeopleList from './PeopleList.vue';
import PersonAvatar from './PersonAvatar.vue';
import PersonLink from './PersonLink.vue';
import StatsTop from './StatsTop.vue';

const { b } = defineProps({ b: Number });
const { t, n } = useI18n();
const s = statsOf(b), name = firstName(P(hub())), line = statChains(b)[0]?.runs[0];
const parents = s.big ? [s.big.husb, s.big.wife].filter(Boolean).map(P) : [];
const wed = [s.wf.length >= 5 && t('stats.women', { n: median(s.wf) }), s.wm.length >= 5 && t('stats.men', { n: median(s.wm) })].filter(Boolean).join(', ');
const facts = s.first || s.oldest || parents.length || line || wed || s.kids;
const day = b ? null : onThisDay(kinScope()), moves = migrationSVG(s.ppl);
const shared = b ? s.ppl.filter((p) => branchBits(p.id) !== 1 << (b - 1)).length : 0;
const foot = [...s.sex.map(([x, v]) => t(`stats.sex.${x}`, { n: n(v) })), shared && nText('stats.shared', shared), !b && D.source && t('stats.source', { name: D.source }), !b && D.version && `GEDCOM ${D.version}`].filter(Boolean).join(' · ');
</script>

<template>
  <div class="st-top">
    <figure v-if="s.anc.size"><MiniFan :b="b" :width="440" /><figcaption>{{ b ? t('stats.fanBranch') : t('stats.fan', { name }) }}</figcaption></figure>
    <div>
      <div class="kpis">
        <div class="kpi"><b>{{ n(s.ppl.length) }}</b><span>{{ b ? t('stats.kpi.share', { share: pct(s.ppl.length / kinScope().size) }) : t('stats.kpi.people') }}</span></div>
        <div class="kpi"><b>{{ n(s.anc.size) }}</b><span>{{ t('stats.kpi.ancestors') }}</span></div>
        <div class="kpi"><b>{{ s.years || '—' }}</b><span>{{ t('stats.kpi.years') }}</span></div>
        <div class="kpi"><b>{{ s.life ? Math.round(s.life) : '—' }}</b><span>{{ t('stats.kpi.life') }}</span></div>
      </div>
      <template v-if="facts">
        <dl class="stf">
          <dt>{{ t('stats.fact.earliest') }}</dt>
          <dd><i18n-t v-if="s.first" keypath="stats.fact.born" scope="global"><template #who><PersonLink :p="s.first" /></template><template #y>{{ bornIn(s.first) }}</template></i18n-t><span v-else class="missing">–</span></dd>
          <dt>{{ t('stats.fact.longest') }}</dt>
          <dd><template v-if="s.oldest"><PersonLink :p="s.oldest.p" />, {{ t(s.oldest.a.approx ? 'common.aboutYears' : 'common.years', s.oldest.a.y) }}</template><span v-else class="missing">–</span></dd>
          <dt>{{ t('stats.fact.children') }}</dt>
          <dd class="d2"><template v-if="parents.length"><PeopleList :ps="parents" />, {{ s.big.children.length }}</template><span v-else class="missing">–</span></dd>
          <dt>{{ t('stats.fact.line') }}</dt>
          <dd class="d2"><template v-if="line">{{ t('stats.generations', line.length) }}, <i18n-t keypath="stats.to" scope="global"><template #a><PersonLink :p="P(line[0])" /></template><template #b><PersonLink :p="P(line.at(-1))" /></template></i18n-t></template><span v-else class="missing">–</span></dd>
          <dt>{{ t('stats.fact.wed') }}</dt>
          <dd><template v-if="wed">{{ wed }}</template><span v-else class="missing">–</span></dd>
          <dt>{{ t('stats.fact.kids') }}</dt>
          <dd><template v-if="s.kids">{{ t('stats.average', { n: n(s.kids, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) }) }}</template><span v-else class="missing">–</span></dd>
        </dl>
        <p><button class="link" data-stsec="records">{{ t('stats.allRecords') }}</button> · <button class="link" data-stsec="chains">{{ t('stats.sec.chains') }}</button></p>
      </template>
    </div>
  </div>
  <BirthRiver :people="s.ppl" :b="b" />
  <div class="stgrid">
    <StatsTop :title="t('stats.top.surnames')" :rows="s.sur" :most="10" :none="t('stats.none')" sec="surnames" />
    <StatsTop :title="t('stats.top.given')" :rows="s.giv" :most="10" :none="t('stats.none')" sec="given" />
    <StatsTop :title="t('stats.top.births')" :rows="s.cent" :none="t('stats.noBirths')" />
    <StatsTop :title="t('stats.top.places')" :rows="s.places" :most="8" :none="t('stats.noPlaces')" sec="places" />
    <StatsTop :title="t('stats.sec.jobs')" :rows="s.jobs" :most="8" :none="t('stats.none')" sec="jobs" />
    <div v-if="s.anc.size"><h3>{{ b ? t('stats.backBranch') : t('stats.back', { name }) }}</h3><div v-html="completenessHTML(s.pc)"></div></div>
  </div>
  <template v-if="day?.rows.length">
    <h3>{{ t('stats.day', { day: day.day }) }}</h3>
    <div class="otd"><button v-for="(o, i) in day.rows" :key="i" class="pr" :class="`s-${o.p.sex}`" :data-go="o.p.id"><PersonAvatar :p="o.p" /><span class="t"><span class="n">{{ o.y }}</span><span class="y">{{ o.text }}</span></span></button></div>
  </template>
  <template v-if="moves">
    <h3>{{ t('stats.moves') }} <span class="missing">· {{ nText('stats.movesOf', moves.total) }}</span></h3>
    <div class="scroll"><svg class="sankey" :viewBox="`0 0 ${moves.W} ${moves.H}`" :width="moves.W" :height="moves.H" v-html="moves.svg"></svg></div>
  </template>
  <div v-if="b" class="pa"><button class="btn sm" data-statsdo="tree">{{ t('stats.inTree') }}</button><button class="btn sm" data-statsdo="map">{{ t('stats.onMap') }}</button></div>
  <p class="missing">{{ foot }}</p>
</template>
