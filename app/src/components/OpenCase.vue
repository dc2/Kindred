<script setup>
import { useI18n } from 'vue-i18n';
import { lifespan } from '../data/relations.js';
import { cap } from '../data/story.js';
import { bloodLabel } from '../locales/kin.js';
import PersonAvatar from './PersonAvatar.vue';
import PersonLink from './PersonLink.vue';

// One open question. Couples who fit are something to check, never a finding.
const { c } = defineProps({ c: Object, full: Boolean }); // c from casesOf(); full: say whom it is about
const { t } = useI18n();
const life = (p) => lifespan(p) || t('common.noDates');
</script>

<template>
  <article class="case" :class="`s-${c.p.sex}`">
    <header>
      <PersonAvatar v-if="full" :p="c.p" />
      <div>
        <h3><button v-if="full" class="link" :data-profile="c.p.id">{{ c.q }}</button><template v-else>{{ c.q }}</template></h3>
        <p v-if="full" class="hint">{{ c.d ? cap(bloodLabel(c.d, 0, c.p.sex)) : t('common.homePerson') }} · {{ life(c.p) }}</p>
      </div>
      <button v-if="full" class="btn sm" :data-notefor="c.p.id" style="margin-left: auto">{{ t('questions.note') }}</button>
    </header>
    <template v-if="c.clues.length"><h4>{{ t('questions.tells') }}</h4><ul><li v-for="(x, i) in c.clues" :key="i" v-html="x"></li></ul></template>
    <template v-if="c.cand.length">
      <h4>{{ t('questions.check') }}</h4>
      <ul class="cand">
        <li v-for="{ f, ps, why } in c.cand" :key="f.id">
          <i18n-t v-if="ps.length > 1" keypath="common.and" scope="global">
            <template #a><PersonLink :p="ps[0]" /> ({{ life(ps[0]) }})</template>
            <template #b><PersonLink :p="ps[1]" /> ({{ life(ps[1]) }})</template>
          </i18n-t>
          <template v-else><PersonLink :p="ps[0]" /> ({{ life(ps[0]) }})</template>
          <small>{{ cap(why.join('; ')) }}</small>
        </li>
      </ul>
    </template>
    <h4>{{ t('questions.where') }}</h4>
    <ul><li v-for="(x, i) in c.next" :key="i" v-html="x"></li></ul>
  </article>
</template>
