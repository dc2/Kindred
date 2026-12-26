<script setup>
import { onMounted, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { num } from '../i18n.js';
import { D } from '../data/relations.js';
import { freshLists } from '../pages/browse.js';
import { PAGE_TABS, placeIndex, sourceIndex, surnameIndex } from '../pages/pages.js';
import BrowseBranches from './BrowseBranches.vue';
import BrowseFile from './BrowseFile.vue';
import BrowseList from './BrowseList.vue';
import BrowseMentions from './BrowseMentions.vue';
import BrowsePatterns from './BrowsePatterns.vue';
import BrowsePeople from './BrowsePeople.vue';
import BrowsePlace from './BrowsePlace.vue';
import BrowseSource from './BrowseSource.vue';
import BrowseStart from './BrowseStart.vue';
import BrowseSurname from './BrowseSurname.vue';
import PageFrame from './PageFrame.vue';

const { tab, at } = defineProps({ tab: String, at: String }); // at: one surname, place or source, or the words that were searched
const { t } = useI18n();
freshLists();
const n = { people: D.people.size, surnames: surnameIndex().size, places: placeIndex().size, sources: sourceIndex().size };
const ONE = { find: BrowseMentions, surnames: BrowseSurname, branches: BrowseBranches, places: BrowsePlace, sources: BrowseSource };
const ALL = { start: BrowseStart, patterns: BrowsePatterns, branches: BrowseBranches, file: BrowseFile, people: BrowsePeople };
const tabs = useTemplateRef('tabs');
onMounted(() => { const box = tabs.value, on = box.querySelector('[aria-current=true]'); if (on) box.scrollLeft = on.offsetLeft - box.offsetLeft - (box.clientWidth - on.offsetWidth) / 2; });
</script>

<template>
  <PageFrame counts>
    <template #bar>
      <div ref="tabs" class="chips tabs"><button v-for="(text, k) in PAGE_TABS" :key="k" :data-tab="k" :aria-current="k === tab">{{ t(text) }}<template v-if="n[k] != null">{{ ' ' }}<i>{{ num(n[k]) }}</i></template></button></div>
    </template>
    <div class="wrap body">
      <component :is="ONE[tab]" v-if="at != null" :at="at" />
      <component :is="ALL[tab]" v-else-if="ALL[tab]" />
      <BrowseList v-else :tab="tab" />
    </div>
  </PageFrame>
</template>
