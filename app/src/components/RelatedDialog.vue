<script setup>
import { computed, nextTick, onMounted, ref, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { linkLegend, pathSteps } from '../charts/proof.js';
import { showPath } from '../charts/highlights.js';
import { ancestorsDist, kinship, pathDiagram } from '../data/kinship.js';
import { F, P, lifespan, spouseIn } from '../data/relations.js';
import { dlg } from '../ui/dom.js';
import { relNow, relPair } from '../ui/related.js';
import RelatedPicker from './RelatedPicker.vue';

const { t } = useI18n();
const out = useTemplateRef('out'), room = ref(0);
const first = (p) => p.given || p.name;
const A = computed(() => P(relPair.a)), B = computed(() => P(relPair.b)), k = computed(() => kinship(relPair.b, relPair.a));
const common = computed(() => {
  const { kind, a, b, ca, path } = k.value;
  if (kind !== 'blood' || !a || !b) return null;
  const who = P(ca), up = [ancestorsDist(relPair.a), ancestorsDist(relPair.b)];
  const partner = path.length > 2 && who.fams.map((id) => spouseIn(F(id), ca)).find((id) => id && up.every((m) => m.has(id)));
  return { who, partner: partner && P(partner), a, b };
});
const years = (s) => !s.couple && lifespan(P(s.who[0])) ? ` (${lifespan(P(s.who[0]))})` : ''; // names repeat within a family
const diagram = computed(() => (room.value && k.value.path?.length > 1 ? pathDiagram(k.value.path, room.value) : ''));

// what the whole relationship hangs on: the steps the file sources worst
const proof = computed(() => {
  if (!(k.value.path?.length > 1)) return null;
  const steps = pathSteps(k.value.path), low = Math.min(...steps.map((s) => s.grade)), weak = steps.filter((s) => s.grade === low);
  return { low, weak: weak.slice(0, 4), more: weak.length - 4, one: weak.length === 1, wed: weak.every((s) => s.couple), key: linkLegend().map((l, i) => ({ ...l, n: steps.filter((s) => s.grade === 2 - i).length })) };
});
onMounted(() => nextTick(() => { room.value = out.value.clientWidth - 20; })); // the dialog has no width before it opens

function pick(pair) { Object.assign(relPair, pair); relNow(); }
function show() {
  dlg.close();
  showPath(k.value.path, t('common.nameIs', { name: first(B.value), kin: k.value.text }));
}
</script>

<template>
  <h2>{{ t('related.title') }}</h2>
  <div class="rpicks">
    <RelatedPicker :id="relPair.a" @pick="(a) => pick({ a })" />
    <button class="btn icon" data-swap :title="t('related.swap')" :aria-label="t('related.swapLabel')" @click="pick({ a: relPair.b, b: relPair.a })">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h13l-4-4M17 17H4l4 4" /></svg>
    </button>
    <RelatedPicker :id="relPair.b" @pick="(b) => pick({ b })" />
  </div>
  <div id="relOut" ref="out">
    <i18n-t keypath="related.is" tag="p" class="kin-big" scope="global">
      <template #name><b>{{ B.name }}</b></template>
      <template #kin>{{ k.text }}<template v-if="k.side">{{ ' ' }}<span class="side">{{ t(`related.${k.side}`) }}</span></template></template>
    </i18n-t>
    <i18n-t v-if="common" :keypath="common.partner ? 'related.commonPair' : 'related.common'" tag="p" class="missing" scope="global">
      <template #who><button class="link" :data-go="common.who.id">{{ common.who.name }}</button></template>
      <template v-if="common.partner" #with><button class="link" :data-go="common.partner.id">{{ common.partner.name }}</button></template>
      <template #a>{{ t('related.gens', common.a) }}</template>
      <template #nameA>{{ first(A) }}</template>
      <template #b>{{ t('related.gens', common.b) }}</template>
      <template #nameB>{{ first(B) }}</template>
    </i18n-t>
    <template v-if="diagram">
      <section class="weakest">
        <div class="key"><span v-for="l in proof.key" :key="l.key" :title="l.title"><svg viewBox="0 0 26 12" aria-hidden="true"><path d="M2 6h22" :stroke-dasharray="l.dash" /></svg> {{ l.label }}: {{ l.n }}</span></div>
        <p v-if="proof.low === 2">{{ t('related.allGood') }}</p>
        <template v-else>
          <i18n-t :keypath="proof.one ? 'related.weakest' : 'related.weakestMore'" tag="p" scope="global">
            <template #who><template v-for="(s, i) in proof.weak" :key="i">{{ i ? ', ' : '' }}<i18n-t :keypath="s.couple ? 'related.wedding' : 'related.toParents'" scope="global">
              <template #name><button class="link" :data-profile="s.who[0]">{{ P(s.who[0]).name }}</button>{{ years(s) }}</template>
              <template v-if="s.couple" #other><button class="link" :data-profile="s.who[1]">{{ P(s.who[1]).name }}</button></template>
            </i18n-t></template><template v-if="proof.more > 0">, {{ t('related.andMore', { n: proof.more }) }}</template></template>
            <template #grade>{{ t(`chart.link.${proof.low}`) }}</template>
          </i18n-t>
          <p class="missing">{{ t(proof.one ? 'related.asCertain' : 'related.asCertainMore', { help: t(`related.${proof.wed ? 'helpWed' : 'help'}.${proof.low}`) }) }}</p>
        </template>
      </section>
      <div v-html="diagram"></div>
      <div class="acts2"><button class="btn primary" data-showpath @click="show">{{ t('related.show') }}</button></div>
    </template>
  </div>
</template>
