<script setup>
import { useI18n } from 'vue-i18n';
import { num } from '../i18n.js';
import { norm } from '../data/gedcom.js';
import { P } from '../data/relations.js';
import { peopleText } from '../pages/browse.js';
import { snippet, textHits } from '../pages/explorer.js';
import LongList from './LongList.vue';
import PersonItem from './PersonItem.vue';

const { at } = defineProps({ at: String });
const { t } = useI18n();
const toks = norm(at).split(/[\s,]+/).filter(Boolean), found = textHits(toks);
</script>

<template>
  <h1>{{ t('search.quoted', { text: at }) }}</h1>
  <p class="lead">{{ found.length ? t('search.mentions', { n: num(found.length), people: peopleText(new Set(found.map((x) => x.pid)).size) }, found.length) : t('search.noMentions') }}</p>
  <div class="rows fx"><LongList v-slot="{ item: x }" :items="found"><PersonItem :p="P(x.pid)"><span class="fx-t"><small>{{ x.what }}</small><span v-html="snippet(x, toks)"></span></span></PersonItem></LongList></div>
</template>
