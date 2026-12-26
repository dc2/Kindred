<script setup>
import { useI18n } from 'vue-i18n';
import { statRecords } from '../pages/stats.js';
import PersonAvatar from './PersonAvatar.vue';

// Every card is there, with room for five, whoever counts.
const { b } = defineProps({ b: Number });
const { t } = useI18n();
const groups = statRecords(b), any = groups.some(([, cards]) => cards.some((c) => c[2].length)), NB = '\u00A0';
</script>

<template>
  <p v-if="!any" class="missing">{{ t('stats.noDates') }}</p>
  <template v-for="[group, cards] in any ? groups : []" :key="group">
    <h2>{{ group }}</h2>
    <div class="recs">
      <section v-for="[title, note, [a, ...rest]] in cards" :key="title" class="rec">
        <h3>{{ title }}<template v-if="note">{{ ' ' }}<small>{{ note }}</small></template></h3>
        <button v-if="a" class="rec1" :class="`s-${a.p.sex}`" :data-go="a.p.id"><PersonAvatar :p="a.p" size="" /><span><strong>{{ a.val }}</strong><b :title="a.name">{{ a.name }}</b><small>{{ a.sub || NB }}</small></span></button>
        <div v-else class="rec1 nil"><span class="av"></span><span><strong>–</strong><b>{{ t('stats.noneKnown') }}</b><small>{{ NB }}</small></span></div>
        <ol start="2">
          <li v-for="(o, i) in rest" :key="i"><button :data-go="o.p.id"><b :title="o.name">{{ o.name }}</b><span>{{ o.val }}</span><small>{{ o.sub || NB }}</small></button></li>
          <li v-for="i in 4 - rest.length" :key="`nil${i}`" class="nil" aria-hidden="true"><button tabindex="-1"><b>–</b><span>–</span><small>–</small></button></li>
        </ol>
      </section>
    </div>
  </template>
</template>
