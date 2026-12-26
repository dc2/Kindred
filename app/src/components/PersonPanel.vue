<script setup>
import { onMounted, onUnmounted, ref, useTemplateRef } from 'vue';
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
import { panel, state } from '../ui/dom.js';
import { ageText, alsoNames, setPanel, srcsOf, weddingText } from '../ui/panel.js';
import { STAR_IC, quick } from '../ui/quick.js';
import DocsList from './DocsList.vue';
import KinText from './KinText.vue';
import LifeEvents from './LifeEvents.vue';
import NoteText from './NoteText.vue';
import PanelSection from './PanelSection.vue';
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
const parents = p.famc.flatMap(({ id, pedi }) => [F(id).husb, F(id).wife].filter(Boolean).map((x) => {
  const rel = cap(kin().parent(P(x).sex, pedi === 'birth' ? '' : pedi)), m = p.maybe.find((y) => y.id === x);
  return { p: P(x), rel: m ? t('weak.parent', { rel }) : rel, note: [lifespan(P(x)), m?.level].filter(Boolean).join(' · ') };
}));
const full = siblingsOf(p), known = new Set([pid, ...full.map((s) => s.id)]), half = [];
for (const par of [fatherOf(p), motherOf(p)]) for (const id of par?.fams || []) for (const c of F(id).children) if (!known.has(c)) { known.add(c); half.push(P(c)); }
const siblings = [...full.map((s) => ({ p: s, rel: cap(bloodLabel(1, 1, s.sex)) })), ...half.map((s) => ({ p: s, rel: cap(bloodLabel(1, 1, s.sex, true)) }))];
const fams = p.fams.map((id) => ({ f: F(id), partner: P(spouseIn(F(id), pid)), wedding: weddingText(F(id)) }));
// the bar keeps its height and lies over the head, so nothing moves when it shows the name
const title = useTemplateRef('title'), scrolled = ref(false);
const watcher = new IntersectionObserver(([e]) => { scrolled.value = !e.isIntersecting && e.boundingClientRect.top < e.rootBounds.top; }, { root: panel, rootMargin: '-56px 0px 0px' });
onMounted(() => watcher.observe(title.value));
onUnmounted(() => watcher.disconnect());
</script>

<template>
  <div class="pbar" :class="{ on: scrolled }">
    <button class="pb-id" :class="`s-${p.sex}`" :tabindex="scrolled ? 0 : -1" :aria-hidden="!scrolled" :title="t('panel.top')" @click="panel.scrollTo({ top: 0 })"><PersonAvatar :p="p" /><span><b>{{ p.name }}</b><small>{{ lifespan(p) }}</small></span></button>
    <button class="btn icon star" data-star :aria-pressed="starred" :title="t(starred ? 'panel.unstarKey' : 'panel.starKey')" :aria-label="t(starred ? 'panel.unstar' : 'panel.star', { name: p.name })" v-html="STAR_IC"></button>
    <button id="panelClose" class="btn icon" :title="t('panel.close')" :aria-label="t('panel.close')" @click="setPanel(false)"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
  </div>
  <div class="ph" :class="`s-${p.sex}`">
    <PersonAvatar :p="p" size="xl" />
    <div>
      <h2 ref="title">{{ p.name }}</h2>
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
  <PanelSection v-if="parents.length || fams.length || siblings.length" id="family">
    <PersonRow v-for="x in parents" :key="x.p.id" :p="x.p" :note="x.note" :rel="x.rel" />
    <div v-for="{ f, partner, wedding } in fams" :key="f.id" class="fam">
      <div v-if="wedding" class="fh">{{ wedding }}</div>
      <PersonRow v-if="partner" :p="partner" :note="lifespan(partner)" :rel="cap(kin().partner(partner.sex, f.divorced))" />
      <div v-else class="fh">{{ t('family.unknownPartner') }}</div>
      <div v-if="f.children.length" class="kids"><PersonRow v-for="c in f.children.map(P)" :key="c.id" :p="c" :note="lifespan(c)" :rel="cap(kin().child(c.sex))" /></div>
    </div>
    <PersonRow v-for="x in siblings" :key="x.p.id" :p="x.p" :note="lifespan(x.p)" :rel="x.rel" />
  </PanelSection>
  <PanelSection v-if="p.events.length || fams.length" id="life"><LifeEvents :p="p" /></PanelSection>
  <PanelSection v-if="story" id="story"><div v-html="story"></div></PanelSection>
  <PanelSection v-if="notes.length" id="notes" :count="notes.length"><NoteText v-for="(x, i) in notes" :key="i" :text="x" /></PanelSection>
  <PanelSection v-if="docs.length" id="docs" :count="docs.length"><DocsList :p="p" :docs="docs" /></PanelSection>
  <PanelSection v-if="p.media.length" id="photos" :count="p.media.length"><PhotoGrid :p="p" /></PanelSection>
  <PanelSection v-if="srcs.length" id="sources" :count="srcs.length"><ol class="srcs"><li v-for="s in srcs" :key="s"><SourceButton :src="s" /></li></ol></PanelSection>
  <div class="pfoot">{{ pid.replace(/@/g, '') }}{{ p.uid && ` · ${p.uid}` }}</div>
</template>
