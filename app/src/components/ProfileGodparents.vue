<script setup>
import { useI18n } from 'vue-i18n';
import { P, fatherOf, lifespan, motherOf } from '../data/relations.js';
import { birthOf } from '../pages/pages.js';
import { godkids } from '../pages/profile.js';
import GodNote from './GodNote.vue';
import PeopleList from './PeopleList.vue';
import PersonLink from './PersonLink.vue';

const { p } = defineProps({ p: Object });
const { t } = useI18n();
const mine = p.gods.map((g) => ({ g, who: g.id && P(g.id) }));
const year = ({ c, g }) => (g.date || birthOf(c))?.y ?? 9999;
const others = (godkids().get(p.id) || []).toSorted((a, b) => year(a) - year(b)).map(({ c, g }) => ({ c, g, parents: [fatherOf(c), motherOf(c)].filter(Boolean) }));
const when = ({ c, g }) => g.date?.text || (birthOf(c) ? t('god.born', { date: birthOf(c).text }) : t('profile.noDate'));
</script>

<template>
  <dl v-if="mine.length" class="exd">
    <div v-for="({ g, who }, i) in mine" :key="i">
      <dt>{{ t(`god.${who?.sex || 'U'}`) }}</dt>
      <dd>
        <template v-if="who"><PersonLink :p="who" />{{ ' ' }}<small>{{ [lifespan(who), g.name && `“${g.name}”`].filter(Boolean).join(' · ') }}</small></template>
        <template v-else>{{ g.name || t('god.noName') }} <small>{{ t('god.bare') }}</small></template>
        <GodNote :g="g" />
      </dd>
    </div>
  </dl>
  <template v-if="others.length">
    <h3>{{ t('god.to') }}</h3>
    <dl class="exd">
      <div v-for="(x, i) in others" :key="i">
        <dt>{{ when(x) }}</dt>
        <dd><PersonLink :p="x.c" /><template v-if="x.parents.length">, {{ t('god.childOf') }} <PeopleList :ps="x.parents" /></template><GodNote :g="x.g" /></dd>
      </div>
    </dl>
  </template>
  <button class="btn sm" :data-godnet="p.id">{{ t('net.open') }}</button>
</template>
