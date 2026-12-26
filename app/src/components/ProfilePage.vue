<script setup>
import { nextTick, onMounted, onUnmounted, ref, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { lifeRange } from '../charts/timeline.js';
import { ageBetween } from '../data/gedcom.js';
import { kinship } from '../data/kinship.js';
import { F, P, lifespan } from '../data/relations.js';
import { storyOf } from '../data/story.js';
import { handsFromHome } from '../pages/chain.js';
import { docsOf } from '../pages/documents.js';
import { recordHTML } from '../pages/explorer.js';
import { placeLine } from '../pages/lines.js';
import { journeys } from '../pages/map.js';
import { mineHTML } from '../pages/notebook.js';
import { birthOf, deathOf, firstName, ringsSVG } from '../pages/pages.js';
import { factsOf, godkids, journeyOf, lifetimesOf } from '../pages/profile.js';
import { caseHTML, casesOf } from '../pages/questions.js';
import { pageEl, prefs, state } from '../ui/dom.js';
import { alsoNames, srcsOf } from '../ui/panel.js';
import { STAR_IC, quick } from '../ui/quick.js';
import DocsList from './DocsList.vue';
import FactText from './FactText.vue';
import KinText from './KinText.vue';
import LifeEvents from './LifeEvents.vue';
import NoteText from './NoteText.vue';
import PageClose from './PageClose.vue';
import PersonAvatar from './PersonAvatar.vue';
import PhotoGrid from './PhotoGrid.vue';
import PlaceButton from './PlaceButton.vue';
import ProfileFamily from './ProfileFamily.vue';
import ProfileGodparents from './ProfileGodparents.vue';
import ProfileLifetimes from './ProfileLifetimes.vue';
import ProfileSection from './ProfileSection.vue';
import SourceButton from './SourceButton.vue';

const { pid } = defineProps({ pid: String });
const { t } = useI18n();
const p = P(pid), name = firstName(p), aka = alsoNames(p), isHome = pid === state.home, k = isHome ? null : kinship(pid, state.home), starred = quick.isStar(pid);
const story = storyOf(p), facts = factsOf(p), rows = lifetimesOf(p), stops = journeyOf(p), docs = docsOf(p), srcs = srcsOf(p), open = casesOf(p);
const notes = p.notes.concat(p.fams.flatMap((id) => F(id).notes));
const has = {
  story: story || facts.length, family: p.famc.length || p.fams.length, god: p.gods.length || godkids().has(pid), life: p.events.length || p.fams.length, lifetimes: rows.length, places: stops.length,
  photos: p.media.length, docs: docs.length, notes: notes.length, sources: srcs.length, mine: true, open: open.length, record: true,
};
const bd = birthOf(p), dd = deathOf(p), age = ageBetween(bd, dd);
const died = dd ? (age ? t(age.approx ? 'profile.diedAbout' : 'profile.diedAt', { date: dd.text, n: age.y }) : dd.text) : p.deceased ? t('profile.noDate') : '';
const vital = [
  { l: 'born', text: bd?.text, place: p.birth?.place || p.birthAlt?.place },
  { l: 'died', text: died, place: p.death?.place || p.deathAlt?.place },
  { l: 'occupation', text: [...new Set(p.events.filter((e) => e.tag === 'OCCU' && e.value).map((e) => e.value))].join(', ') },
].filter((v) => v.text || v.place);
// the bar shows who this is once the name has scrolled away, and which section one is in
const title = useTemplateRef('title'), chips = useTemplateRef('chips'), scrolled = ref(false), here = ref('');
function look() {
  const top = pageEl.getBoundingClientRect().top + 80;
  scrolled.value = title.value.getBoundingClientRect().bottom < top - 80;
  const id = [...pageEl.querySelectorAll('.sec')].findLast((s) => s.getBoundingClientRect().top < top)?.id.slice(4) || '';
  if (id === here.value) return;
  here.value = id;
  nextTick(() => { const box = chips.value, on = box?.querySelector('[aria-current=true]'); if (on) box.scrollLeft = on.offsetLeft - box.offsetLeft - (box.clientWidth - on.offsetWidth) / 2; });
}
onMounted(() => { pageEl.addEventListener('scroll', look, { passive: true }); look(); });
onUnmounted(() => pageEl.removeEventListener('scroll', look));
</script>

<template>
  <header class="hero-p" :class="`s-${p.sex}`">
    <div class="wrap">
      <PersonAvatar :p="p" size="xxl" />
      <div class="who">
        <h1 ref="title">{{ p.name }}</h1>
        <p v-if="aka" class="aka">{{ t('common.also', { names: aka }) }}</p>
        <p class="rel"><template v-if="isHome">{{ t('common.homePerson') }}</template><template v-else><span><KinText :k="k" /></span><small>{{ placeLine(pid) }}</small></template></p>
        <dl>
          <div v-for="v in vital" :key="v.l"><dt>{{ t(`profile.${v.l}`) }}</dt><dd>{{ v.text }}<template v-if="v.place"><span v-if="v.text" class="hint"> · </span><PlaceButton :place="v.place" /></template></dd></div>
        </dl>
        <div class="pa">
          <button class="btn sm primary" data-show>{{ t(`view.show.${prefs.view}`) }}</button>
          <button v-if="k?.path" class="btn sm" data-conn>{{ t('panel.connection') }}</button>
          <span class="also">
            <button v-if="handsFromHome().get(pid)?.d" class="link" :data-chain="pid">{{ t('profile.hands') }}</button>
            <button v-if="lifeRange(p)" class="link" data-day="0" :data-who="pid">{{ t('profile.day') }}</button>
            <button class="link" :data-dnaof="pid">{{ t('profile.dna') }}</button>
            <button class="link" :data-crest="pid">{{ t('profile.crest') }}</button>
            <button v-if="!isHome" class="link" data-sethome>{{ t('panel.home') }}</button>
          </span>
        </div>
      </div>
      <button v-if="ringsSVG(pid)" class="rings" data-fan :title="t('profile.fan')" :aria-label="t('profile.fan')" v-html="ringsSVG(pid)"></button>
    </div>
  </header>
  <nav class="pnav who">
    <div class="wrap">
      <div class="pb-id" :class="[`s-${p.sex}`, { on: scrolled }]" :aria-hidden="!scrolled"><PersonAvatar :p="p" /><span><b>{{ p.name }}</b><small>{{ lifespan(p) }}</small></span></div>
      <div ref="chips" class="chips"><template v-for="(on, id) in has" :key="id"><button v-if="on" :data-sec="id" :aria-current="id === here">{{ t(`profile.sec.${id}`, { name }) }}</button></template></div>
      <button class="btn icon star" data-pstar :aria-pressed="starred" :title="t(starred ? 'panel.unstarKey' : 'panel.starKey')" :aria-label="t(starred ? 'panel.unstar' : 'panel.star', { name: p.name })" v-html="STAR_IC"></button>
      <PageClose />
    </div>
  </nav>
  <div class="wrap body">
    <ProfileSection v-if="has.story" id="story">
      <template v-if="story" #extra><button class="btn sm" data-copy>{{ t('profile.copy') }}</button></template>
      <div class="two">
        <div class="prose"><div v-if="story" v-html="story"></div><p v-else class="missing">{{ t('profile.noStory') }}</p></div>
        <aside v-if="facts.length" class="facts"><h3>{{ t('profile.facts') }}</h3><ul><li v-for="f in facts" :key="f.k"><FactText :fact="f" /></li></ul></aside>
      </div>
    </ProfileSection>
    <ProfileSection v-if="has.family" id="family"><ProfileFamily :p="p" /></ProfileSection>
    <ProfileSection v-if="has.god" id="god">
      <template #extra><span class="hint">{{ t('profile.godHint') }}</span></template>
      <ProfileGodparents :p="p" />
    </ProfileSection>
    <ProfileSection v-if="has.life" id="life"><LifeEvents :p="p" class="big" /></ProfileSection>
    <ProfileSection v-if="has.lifetimes" id="lifetimes" :name="name">
      <template #extra><span class="hint">{{ t('profile.bandHint') }}</span></template>
      <ProfileLifetimes :rows="rows" />
    </ProfileSection>
    <ProfileSection v-if="has.places" id="places">
      <template v-if="journeys().has(pid)" #extra><button class="btn sm" :data-map="`p:${pid}`">{{ t('profile.onMap') }}</button></template>
      <ol class="jy"><li v-for="(s, i) in stops" :key="i"><button :data-place="s.key"><b>{{ s.town }}</b><span>{{ s.region }}</span><em>{{ s.what }}</em></button></li></ol>
    </ProfileSection>
    <ProfileSection v-if="has.photos" id="photos"><PhotoGrid :p="p" /></ProfileSection>
    <ProfileSection v-if="has.docs" id="docs"><DocsList :p="p" :docs="docs" /></ProfileSection>
    <ProfileSection v-if="has.notes" id="notes"><div class="nts"><NoteText v-for="(x, i) in notes" :key="i" :text="x" /></div></ProfileSection>
    <ProfileSection v-if="has.sources" id="sources"><ol class="srcs"><li v-for="s in srcs" :key="s"><SourceButton :src="s" /></li></ol></ProfileSection>
    <ProfileSection id="mine">
      <template #extra><span class="hint">{{ t('profile.mineHint') }}</span></template>
      <div v-html="mineHTML(p)"></div>
    </ProfileSection>
    <ProfileSection v-if="has.open" id="open"><div v-html="open.map((c) => caseHTML(c)).join('')"></div></ProfileSection>
    <ProfileSection id="record"><div v-html="recordHTML(p)"></div></ProfileSection>
    <p class="pfoot">{{ pid.replace(/@/g, '') }}{{ p.uid && ` · ${p.uid}` }}</p>
  </div>
</template>
