<script setup>
import { useI18n } from 'vue-i18n';
import { F, P, fatherOf, motherOf, siblingsOf, spouseIn } from '../data/relations.js';
import { isWeak } from '../data/weak.js';
import { cap } from '../data/story.js';
import { bloodLabel, kin } from '../locales/kin.js';
import { weddingText } from '../ui/panel.js';
import FamCard from './FamCard.vue';

const { p } = defineProps({ p: Object });
const { t } = useI18n();
const fa = fatherOf(p), mo = motherOf(p), siblings = siblingsOf(p);
const grand = [fa, mo].flatMap((x) => (x ? [fatherOf(x), motherOf(x)] : [null, null]));
const label = (a, b, sex) => cap(bloodLabel(a, b, sex));
const parents = [{ p: fa, rel: label(1, 0, 'M') }, { p: mo, rel: label(1, 0, 'F') }];
const others = p.maybe.filter((m) => m.id !== fa?.id && m.id !== mo?.id); // the switch is off, or someone else is known
const unions = p.fams.map((id) => ({ f: F(id), partner: P(spouseIn(F(id), p.id)), wedding: weddingText(F(id)) }));
</script>

<template>
  <template v-if="fa || mo">
    <template v-if="grand.some(Boolean)">
      <div class="fr g4">
        <template v-for="(x, i) in grand" :key="i">
          <FamCard v-if="x" :p="x" :rel="label(2, 0, i % 2 ? 'F' : 'M')" />
          <span v-else-if="i < 2 ? fa : mo" class="fc none">{{ t('family.missing', { who: label(2, 0, i % 2 ? 'F' : 'M') }) }}</span>
          <span v-else></span>
        </template>
      </div>
      <div class="fr g2"><span class="brk" :class="{ off: !grand[0] && !grand[1] }"></span><span class="brk" :class="{ off: !grand[2] && !grand[3] }"></span></div>
    </template>
    <div class="fr g2">
      <template v-for="x in parents" :key="x.rel"><FamCard v-if="x.p" :p="x.p" :rel="isWeak(p, x.p.id) ? t('weak.parent', { rel: x.rel }) : x.rel" :class="{ weak: isWeak(p, x.p.id) }" /><span v-else class="fc none">{{ t('family.missing', { who: x.rel }) }}</span></template>
    </div>
    <div class="fr g1"><span class="brk"></span></div>
  </template>
  <div class="fr me"><FamCard :p="p" class="self" /></div>
  <template v-if="others.length">
    <h3>{{ t('weak.title') }}</h3>
    <div class="uk"><FamCard v-for="x in others" :key="x.id" :p="P(x.id)" :rel="x.level" class="weak" /></div>
  </template>
  <div v-for="{ f, partner, wedding } in unions" :key="f.id" class="union">
    <div class="uh">
      <FamCard v-if="partner" :p="partner" :rel="cap(kin().partner(partner.sex))" /><span v-else class="fc none">{{ t('family.unknownPartner') }}</span>
      <span v-if="wedding" class="un">{{ wedding }}</span>
    </div>
    <div v-if="f.children.length" class="uk"><FamCard v-for="c in f.children.map(P)" :key="c.id" :p="c" :rel="cap(kin().child(c.sex))" /></div>
  </div>
  <template v-if="siblings.length">
    <h3>{{ t('family.siblings', siblings.length) }}</h3>
    <div class="uk"><FamCard v-for="s in siblings" :key="s.id" :p="s" :rel="label(1, 1, s.sex)" /></div>
  </template>
</template>
