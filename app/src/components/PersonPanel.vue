<script setup>
import { useI18n } from 'vue-i18n';
import { bestPlace } from '../charts/places.js';
import { kinship } from '../data/kinship.js';
import { F, P, fatherOf, lifespan, motherOf, shortPlace, siblingsOf, spouseIn } from '../data/relations.js';
import { cap, storyOf } from '../data/story.js';
import { bloodLabel, kin } from '../locales/kin.js';
import { docsOf } from '../pages/documents.js';
import { homeSlots, placeLine } from '../pages/lines.js';
import { gmapsURL } from '../pages/map.js';
import { meetNo } from '../pages/meet.js';
import { state } from '../ui/dom.js';
import { ageText, alsoNames, srcsOf, weddingText } from '../ui/panel.js';
import { STAR_IC, quick } from '../ui/quick.js';
import DocsList from './DocsList.vue';
import KinText from './KinText.vue';
import LifeEvents from './LifeEvents.vue';
import PersonAvatar from './PersonAvatar.vue';
import PersonRow from './PersonRow.vue';
import PhotoGrid from './PhotoGrid.vue';
import SourceButton from './SourceButton.vue';

const { pid } = defineProps({ pid: String });
const { t } = useI18n();
const p = P(pid), aka = alsoNames(p), starred = quick.isStar(pid), isRoot = pid === state.root;
const born = bestPlace(p), maps = born && gmapsURL(born.key);
const k = isRoot ? null : kinship(pid, state.root);
const story = storyOf(p), srcs = srcsOf(p), docs = docsOf(p), notes = p.notes.concat(p.fams.flatMap((id) => F(id).notes));
const parents = p.famc.flatMap(({ id, pedi }) => [F(id).husb, F(id).wife].filter(Boolean).map((x) => ({ p: P(x), rel: cap(kin().parent(P(x).sex, pedi === 'birth' ? '' : pedi)) })));
const full = siblingsOf(p), known = new Set([pid, ...full.map((s) => s.id)]), half = [];
for (const par of [fatherOf(p), motherOf(p)]) for (const id of par?.fams || []) for (const c of F(id).children) if (!known.has(c)) { known.add(c); half.push(P(c)); }
const siblings = [...full.map((s) => ({ p: s, rel: cap(bloodLabel(1, 1, s.sex)) })), ...half.map((s) => ({ p: s, rel: cap(bloodLabel(1, 1, s.sex, true)) }))];
const fams = p.fams.map((id) => ({ f: F(id), partner: P(spouseIn(F(id), pid)), wedding: weddingText(F(id)) }));
</script>

<template>
  <button class="btn icon star" data-star :aria-pressed="starred" :title="t(starred ? 'panel.unstarKey' : 'panel.starKey')" :aria-label="t(starred ? 'panel.unstar' : 'panel.star', { name: p.name })" v-html="STAR_IC"></button>
  <div class="ph" :class="`s-${p.sex}`">
    <PersonAvatar :p="p" size="xl" />
    <div>
      <h2>{{ p.name }}</h2>
      <div class="sub">{{ [lifespan(p), ageText(p)].filter(Boolean).join(' · ') }}</div>
      <div v-if="born" class="born">
        <button v-if="born.sure" class="plc" :data-place="born.key" :title="t('common.everyoneIn', { place: shortPlace(born.place) })">{{ born.how }}</button>
        <button v-else class="plc" :data-place="born.key" :title="born.how" :aria-label="born.how"><!-- a dashed pin: near, not certain -->
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray="3.2 3.4" aria-hidden="true"><path d="M12 21.5C7 16 5 13 5 9.5a7 7 0 0 1 14 0c0 3.5-2 6.5-7 12z" /><circle cx="12" cy="9.5" r="1.6" fill="currentColor" stroke="none" /></svg>{{ born.place }}
        </button>
        <template v-if="maps">{{ ' ' }}<a :href="maps" target="_blank" rel="noopener noreferrer" :title="t('origin.maps', { place: shortPlace(born.place) })">Google Maps</a></template>
      </div>
      <div v-if="aka" class="aka">{{ t('common.also', { names: aka }) }}</div>
    </div>
  </div>
  <div v-if="k" class="kin">
    <b><KinText :k="k" /></b>
    <button v-if="k.path" class="link" data-showkin>{{ t('panel.connection') }}</button>
    <button class="link" data-relate>{{ t('panel.compare') }}</button>
  </div>
  <p class="place">{{ placeLine(pid) }}<template v-if="homeSlots(state.home).by.get(pid)?.slots.length > 1"> · <button class="link" :data-meetgo="meetNo(pid)">{{ t('panel.meet') }}</button></template></p>
  <div class="pact">
    <button class="btn primary" :data-profile="pid" :title="t('panel.openKey')">{{ t('panel.open') }}</button>
    <button v-if="!isRoot" class="btn" data-reroot><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" /></svg>{{ t('panel.root') }}</button>
    <button v-if="pid !== state.home" class="btn" data-home>{{ t('panel.home') }}</button>
  </div>
  <section v-if="story" class="psec story"><h3>{{ t('profile.sec.story') }}</h3><div v-html="story"></div></section>
  <section v-if="p.events.length || fams.length" class="psec"><h3>{{ t('profile.sec.life') }}</h3><LifeEvents :p="p" /></section>
  <section v-if="parents.length" class="psec"><h3>{{ t('panel.parents') }}</h3><PersonRow v-for="x in parents" :key="x.p.id" :p="x.p" :note="lifespan(x.p)" :rel="x.rel" /></section>
  <section v-if="siblings.length" class="psec"><h3>{{ t('panel.siblings') }} <span>{{ siblings.length }}</span></h3><PersonRow v-for="x in siblings" :key="x.p.id" :p="x.p" :note="lifespan(x.p)" :rel="x.rel" /></section>
  <section v-if="fams.length" class="psec">
    <h3>{{ t(fams.length > 1 ? 'panel.partners' : 'panel.partner') }}</h3>
    <div v-for="{ f, partner, wedding } in fams" :key="f.id" class="fam">
      <div v-if="wedding" class="fh">{{ wedding }}</div>
      <PersonRow v-if="partner" :p="partner" :note="lifespan(partner)" :rel="cap(kin().partner(partner.sex, f.divorced))" />
      <div v-else class="fh">{{ t('family.unknownPartner') }}</div>
      <div v-if="f.children.length" class="kids"><PersonRow v-for="c in f.children.map(P)" :key="c.id" :p="c" :note="lifespan(c)" :rel="cap(kin().child(c.sex))" /></div>
    </div>
  </section>
  <section v-if="notes.length" class="psec notes"><h3>{{ t('profile.sec.notes') }}</h3><p v-for="(x, i) in notes" :key="i">{{ x }}</p></section>
  <section v-if="srcs.length" class="psec"><h3>{{ t('profile.sec.sources') }} <span>{{ srcs.length }}</span></h3><ol class="srcs"><li v-for="s in srcs" :key="s"><SourceButton :src="s" /></li></ol></section>
  <section v-if="p.media.length" class="psec"><h3>{{ t('profile.sec.photos') }} <span>{{ p.media.length }}</span></h3><PhotoGrid :p="p" /></section>
  <section v-if="docs.length" class="psec"><h3>{{ t('profile.sec.docs') }} <span>{{ docs.length }}</span></h3><DocsList :p="p" :docs="docs" /></section>
  <div class="pfoot">{{ pid.replace(/@/g, '') }}{{ p.uid && ` · ${p.uid}` }}</div>
</template>
