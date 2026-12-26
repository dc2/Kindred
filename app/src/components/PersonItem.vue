<script setup>
import { useI18n } from 'vue-i18n';
import { lifespan, shortPlace } from '../data/relations.js';
import PersonAvatar from './PersonAvatar.vue';

// One line of a list of people. name, sub and right replace the name, the years and the birthplace.
defineProps({ p: Object, name: String, sub: String, right: String });
const { t } = useI18n();
</script>

<template>
  <button class="row" :class="`s-${p.sex}`" :data-go="p.id"><PersonAvatar :p="p" /><span class="a"><b>{{ name ?? p.name }}</b><small>{{ sub ?? (lifespan(p) || t('common.noDates')) }}</small></span><slot><span class="b">{{ right ?? shortPlace(p.birth?.place) }}</span></slot></button>
</template>
